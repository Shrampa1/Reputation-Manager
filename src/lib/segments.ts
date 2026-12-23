import { supabase } from '@/lib/supabase';

/** Saved customer segments (migration 064). */
export type Rules = Partial<{
  tags_any: string[]; tags_none: string[]; has_email: boolean; has_phone: boolean;
  spent_min: number; spent_max: number; paid_invoices_min: number; bookings_min: number;
  active_within_days: number; inactive_days: number; added_within_days: number;
  lead_source: string; rating_min: number; referred_someone: boolean;
}>;
export interface Segment { id: string; name: string; rules: Rules; created_at: string }
export type Preview = { count: number; emailable: number; sample: { id: string; name: string; email: string | null }[] };

/** The rule picker: what each rule means and how it's entered. */
export const RULES: { key: keyof Rules; label: string; kind: 'number' | 'tags' | 'bool' | 'source'; unit?: string; hint?: string }[] = [
  { key: 'spent_min', label: 'Spent at least', kind: 'number', unit: 'money', hint: 'Paid invoices in total' },
  { key: 'spent_max', label: 'Spent at most', kind: 'number', unit: 'money' },
  { key: 'paid_invoices_min', label: 'Paid invoices, at least', kind: 'number' },
  { key: 'bookings_min', label: 'Bookings, at least', kind: 'number' },
  { key: 'inactive_days', label: 'No activity for at least', kind: 'number', unit: 'days', hint: 'Good for win-back emails' },
  { key: 'active_within_days', label: 'Active in the last', kind: 'number', unit: 'days' },
  { key: 'added_within_days', label: 'New customer in the last', kind: 'number', unit: 'days' },
  { key: 'tags_any', label: 'Has any of these tags', kind: 'tags' },
  { key: 'tags_none', label: 'Has none of these tags', kind: 'tags' },
  { key: 'rating_min', label: 'Rated us at least', kind: 'number', unit: 'stars' },
  { key: 'lead_source', label: 'Came from', kind: 'source' },
  { key: 'has_email', label: 'Has an email address', kind: 'bool' },
  { key: 'has_phone', label: 'Has a phone number', kind: 'bool' },
  { key: 'referred_someone', label: 'Has referred a friend', kind: 'bool' },
];
export const SOURCES: Record<string, string> = {
  web_chat: 'Website chat', web_form: 'Lead form', booking: 'Booking', referral: 'Referral', whatsapp: 'WhatsApp', messenger: 'Messenger', sms: 'SMS',
};

/** Ready-made starting points. */
export const SEGMENT_IDEAS: { name: string; rules: Rules }[] = [
  { name: 'Big spenders', rules: { spent_min: 500 } },
  { name: 'Haven’t seen in 90 days', rules: { inactive_days: 90, paid_invoices_min: 1 } },
  { name: 'New this month', rules: { added_within_days: 30 } },
  { name: 'Happy customers', rules: { rating_min: 5 } },
  { name: 'Booked but never paid', rules: { bookings_min: 1, spent_max: 0 } },
];

/** "Spent at least £500 · no activity for 90 days" */
export function describe(rules: Rules, money: (n: number) => string) {
  const parts: string[] = [];
  for (const r of RULES) {
    const v = rules[r.key];
    if (v === undefined) continue;
    if (r.kind === 'bool') parts.push(v ? r.label.toLowerCase() : `no ${r.label.toLowerCase().replace(/^has an? |^has /, '')}`);
    else if (r.kind === 'tags') parts.push(`${r.label.toLowerCase()}: ${(v as string[]).join(', ')}`);
    else if (r.kind === 'source') parts.push(`came from ${SOURCES[v as string] ?? v}`);
    else parts.push(`${r.label.toLowerCase()} ${r.unit === 'money' ? money(v as number) : `${v}${r.unit ? ` ${r.unit}` : ''}`}`);
  }
  return parts.length ? parts.join(' · ') : 'every customer';
}

/** null when migration 064 hasn't run. */
export async function loadSegments(locationId: string): Promise<Segment[] | null> {
  const { data, error } = await supabase.from('segments').select('id, name, rules, created_at').eq('location_id', locationId).order('name');
  if (error) return null;
  return (data ?? []) as Segment[];
}
export async function saveSegment(locationId: string, s: { id?: string; name: string; rules: Rules }) {
  const res = s.id
    ? await supabase.from('segments').update({ name: s.name, rules: s.rules }).eq('id', s.id)
    : await supabase.from('segments').insert({ location_id: locationId, name: s.name, rules: s.rules });
  if (res.error?.code === '23505') return 'You already have a segment with that name.';
  return res.error?.message ?? null;
}
export const deleteSegment = async (id: string) => (await supabase.from('segments').delete().eq('id', id)).error?.message ?? null;
export async function previewSegment(locationId: string, rules: Rules): Promise<Preview> {
  const { data, error } = await supabase.rpc('segment_preview', { p_location: locationId, p_rules: rules });
  if (error) throw new Error(error.message);
  return data as Preview;
}
export async function segmentMemberIds(segmentId: string): Promise<Set<string>> {
  const { data, error } = await supabase.rpc('segment_contacts', { p_segment: segmentId });
  if (error) throw new Error(error.message);
  return new Set(((data ?? []) as (string | { segment_contacts: string })[]).map((x) => (typeof x === 'string' ? x : x.segment_contacts)));
}
export async function startWorkflowForSegment(workflowId: string, segmentId: string) {
  const { data, error } = await supabase.rpc('start_workflow_for_segment', { p_workflow: workflowId, p_segment: segmentId });
  if (error) throw new Error(error.message);
  return data as number;
}
