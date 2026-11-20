import { useCallback, useSyncExternalStore } from 'react';
import { useLocationContext } from '@/context/LocationContext';
import { useChatWidgets, type ChatWidget } from '@/lib/chatWidgets';

/**
 * Which live chat the Live chat pages show (049): the main widget or one of the extra widgets,
 * each a separate chat with its own inbox, visitors, AI agent, knowledge, replies, analytics and
 * settings. Remembered per business in this browser.
 */
const listeners = new Set<() => void>();
const keyFor = (locationId: string) => `re-chat-scope-${locationId}`;
const read = (locationId: string) => {
  try {
    return localStorage.getItem(keyFor(locationId)) ?? 'main';
  } catch {
    return 'main';
  }
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function setChatScope(locationId: string, scope: string) {
  try {
    localStorage.setItem(keyFor(locationId), scope);
  } catch {
    /* only for this visit */
  }
  listeners.forEach((l) => l());
}

export function useChatScope() {
  const { location } = useLocationContext();
  const chatWidgets = useChatWidgets();
  const locationId = location?.id ?? '';
  const stored = useSyncExternalStore(subscribe, () => (locationId ? read(locationId) : 'main'));
  // A deleted widget (or one from another browser's choice) falls back to the main chat
  const widget: ChatWidget | null = stored === 'main' ? null : chatWidgets.widgets.find((w) => w.id === stored) ?? null;
  const ready = !chatWidgets.loading;
  const scope = widget ? widget.id : 'main';
  const setScope = useCallback((s: string) => locationId && setChatScope(locationId, s), [locationId]);
  return {
    /** 'main' or a widget id */
    scope,
    /** null = the main widget */
    widgetId: widget?.id ?? null,
    widget,
    /** The selected chat's name */
    name: widget?.name ?? 'Main widget',
    ready,
    setScope,
    ...chatWidgets,
  };
}
