import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { compactWidget, withDefaults, type ChatSettings, type WidgetConfig } from '@/lib/websiteChat';
import type { AgentConfig } from '@/lib/aiAgent';

/**
 * Extra chat widgets (migration 046). Since 049 each one is a separate live chat with its own
 * details ("About your business"), AI agent, help articles and saved replies; the Live chat pages
 * switch between them (lib/chatScope.ts). The main widget stays in chat_settings (lib/websiteChat.ts).
 */
export interface ChatWidget {
  id: string;
  name: string;
  key: string;
  enabled: boolean;
  greeting: string;
  accent: string;
  position: 'left' | 'right';
  widget: WidgetConfig;
  extra_info: string;
  ai_enabled: boolean;
  agent_name: string | null;
  collect_leads: boolean;
  assign_to: string | null;
  /** 049 (missing until the migration is run) */
  business_info?: string;
  agent?: AgentConfig;
  created_at: string;
  updated_at: string;
}
/** The widget-only fields the Settings page edits next to the shared ChatSettings shape. */
export type WidgetExtras = Pick<ChatWidget, 'name' | 'assign_to'> & { business_info: string };

export const MAX_EXTRA_INFO = 4000;

/** A widget as the Settings form sees it (same shape as the main widget's settings). */
export const widgetToSettings = (w: ChatWidget): ChatSettings =>
  withDefaults({ enabled: w.enabled, greeting: w.greeting, accent: w.accent, position: w.position, business_info: w.business_info ?? '', collect_leads: w.collect_leads, widget: w.widget, updated_at: w.updated_at });
export const widgetExtras = (w: ChatWidget): WidgetExtras => ({ name: w.name, assign_to: w.assign_to, business_info: w.business_info ?? w.extra_info ?? '' });

// One shared list per business, so the chat selector, Settings and the Inbox stay in step
type State = { locationId: string | null; widgets: ChatWidget[]; loading: boolean; error: string | null };
let state: State = { locationId: null, widgets: [], loading: true, error: null };
const listeners = new Set<() => void>();
const emit = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
let inflight: { locationId: string; promise: Promise<void> } | null = null;

async function loadWidgets(locationId: string, force = false) {
  if (!force && inflight?.locationId === locationId) return inflight.promise;
  if (!force && state.locationId === locationId && !state.loading) return;
  if (state.locationId !== locationId) emit({ locationId, widgets: [], loading: true, error: null });
  const promise = (async () => {
    // '*' so this works before and after migration 049 adds columns
    const { data, error } = await supabase.from('chat_widgets').select('*').eq('location_id', locationId).order('created_at');
    if (state.locationId !== locationId) return;
    // An error usually means migration 046 hasn't been run yet
    emit({ widgets: (data as ChatWidget[]) ?? [], loading: false, error: error?.message ?? null });
  })();
  inflight = { locationId, promise };
  await promise;
  inflight = null;
}

export function useChatWidgets() {
  const { location } = useLocationContext();
  const locationId = location?.id ?? null;
  const snap = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (locationId) loadWidgets(locationId);
  }, [locationId]);
  const mine = snap.locationId === locationId;
  const widgets = mine ? snap.widgets : [];

  /** A new chat starts as a copy of the main widget (look, behaviour, details and AI agent). */
  const create = useCallback(async (name: string, from: ChatSettings, agent?: AgentConfig) => {
    if (!locationId) throw new Error('No business selected');
    const base = {
      location_id: locationId, name: name.trim() || 'New chat', greeting: from.greeting, accent: from.accent, position: from.position,
      collect_leads: from.collect_leads, widget: compactWidget(from.widget),
    };
    const copy = { business_info: from.business_info, agent: { ...(agent ?? {}), channels: undefined } };
    let res = await supabase.from('chat_widgets').insert({ ...base, ...copy }).select('*').single();
    // Before migration 049 the widget has no details / agent of its own
    if (res.error && /business_info|agent/.test(res.error.message)) res = await supabase.from('chat_widgets').insert(base).select('*').single();
    if (res.error) throw new Error(res.error.message);
    const w = res.data as ChatWidget;
    emit({ widgets: [...state.widgets, w] });
    return w;
  }, [locationId]);

  const update = useCallback(async (id: string, patch: Record<string, unknown>) => {
    const { data, error } = await supabase.from('chat_widgets').update(patch).eq('id', id).select('*').single();
    if (error) return { error: error.message, widget: null };
    const w = data as ChatWidget;
    emit({ widgets: state.widgets.map((x) => (x.id === id ? w : x)) });
    return { error: null, widget: w };
  }, []);

  const save = useCallback((id: string, s: ChatSettings, x: WidgetExtras) => update(id, {
    name: x.name, business_info: x.business_info, assign_to: x.assign_to || null,
    enabled: s.enabled, greeting: s.greeting, accent: s.accent, position: s.position, collect_leads: s.collect_leads, widget: compactWidget(s.widget),
  }), [update]);

  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from('chat_widgets').delete().eq('id', id);
    if (!error) emit({ widgets: state.widgets.filter((w) => w.id !== id) });
    return error?.message ?? null;
  }, []);

  const reload = useCallback(() => (locationId ? loadWidgets(locationId, true) : Promise.resolve()), [locationId]);

  return { widgets, loading: !mine || snap.loading, error: mine ? snap.error : null, create, save, update, remove, reload };
}
