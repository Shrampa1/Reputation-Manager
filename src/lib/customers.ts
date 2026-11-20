import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';

/** One customer record (E2, migration 051): the contact plus everything about them, newest first. */
export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  notes: string;
  tags: string[];
  source: 'app' | 'api' | 'auto';
  do_not_contact: boolean;
  last_activity_at: string | null;
  created_at: string;
}
export type TimelineKind = 'lead' | 'booking' | 'review_request' | 'chat' | 'survey' | 'campaign' | 'deal' | 'invoice' | 'whatsapp' | 'workflow';
export interface TimelineItem {
  id: string;
  kind: TimelineKind;
  at: string;
  title: string;
  detail?: string;
  link?: string;
  tone?: 'good' | 'bad' | 'neutral';
}

const CUSTOMER_COLUMNS = 'id, name, email, phone, company, notes, tags, source, do_not_contact, last_activity_at, created_at';

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : '');

/** A query on a table that may not exist yet (later migrations): no rows instead of an error. */
async function rows(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<Row[]> {
  const { data, error } = await q;
  return error ? [] : ((data as Row[]) ?? []);
}

/** Everything about one customer, by their email and phone (and links to the customer). */
export async function loadTimeline(locationId: string, c: Customer): Promise<TimelineItem[]> {
  const email = c.email;
  const phone = c.phone;
  const byContact = (table: string, cols: string) => rows(supabase.from(table).select(cols).eq('location_id', locationId).eq('contact_id', c.id).limit(100));
  const byEmail = (table: string, cols: string, col = 'email') =>
    email ? rows(supabase.from(table).select(cols).eq('location_id', locationId).eq(col, email).limit(100)) : Promise.resolve([] as Row[]);
  const leadFilter = [email && `email.eq.${email}`, phone && `phone.eq.${phone}`].filter(Boolean).join(',');
  const chatFilter = [email && `visitor_email.eq.${email}`, phone && `visitor_phone.eq.${phone}`].filter(Boolean).join(',');

  const [leads, bookings, requests, chats, surveys, campaigns, deals, invoices, whatsapp] = await Promise.all([
    leadFilter ? rows(supabase.from('leads').select('id, channel, stage, notes, created_at').eq('location_id', locationId).or(leadFilter).limit(100)) : Promise.resolve([] as Row[]),
    byEmail('appointments', 'id, service_name, starts_at, status, created_at'),
    byEmail('review_requests', 'id, status, rating, feedback, responded_at, clicked_review_at, created_at'),
    chatFilter ? rows(supabase.from('chat_conversations').select('id, channel, status, last_message_at, created_at').eq('location_id', locationId).or(chatFilter).limit(100)) : Promise.resolve([] as Row[]),
    byEmail('survey_responses', 'id, score, comment, answered_at, created_at'),
    byEmail('campaign_recipients', 'id, status, opened_at, clicked_at, sent_at, created_at'),
    byContact('deals', 'id, title, value, status, won_at, lost_at, created_at'),
    byContact('invoices', 'id, number, total, currency, status, paid_at, created_at'),
    byContact('whatsapp_messages', 'id, direction, body, created_at'),
  ]);

  const out: TimelineItem[] = [];
  for (const l of leads) out.push({ id: `lead-${l.id}`, kind: 'lead', at: s(l.created_at), title: `New lead (${s(l.channel).replace('_', ' ')})`, detail: s(l.notes).split('\n')[0], link: '/leads' });
  for (const b of bookings) {
    out.push({ id: `bk-${b.id}`, kind: 'booking', at: s(b.created_at), title: `Booked ${s(b.service_name)}`, detail: new Date(s(b.starts_at)).toLocaleString(), link: '/bookings', tone: b.status === 'no_show' ? 'bad' : b.status === 'cancelled' ? 'neutral' : 'good' });
  }
  for (const r of requests) {
    out.push({ id: `rr-${r.id}`, kind: 'review_request', at: s(r.created_at), title: 'Asked for a review', detail: r.status === 'failed' ? 'Email failed' : undefined, link: '/reviews?tab=requests' });
    if (r.rating) out.push({ id: `rr-r-${r.id}`, kind: 'review_request', at: s(r.responded_at) || s(r.created_at), title: `Rated ${r.rating}★`, detail: s(r.feedback), tone: Number(r.rating) >= 4 ? 'good' : 'bad' });
  }
  for (const ch of chats) out.push({ id: `ch-${ch.id}`, kind: 'chat', at: s(ch.created_at), title: `Chat (${s(ch.channel).replace('_', ' ')})`, link: '/chat' });
  for (const sv of surveys) {
    if (sv.score !== null && sv.score !== undefined) out.push({ id: `sv-${sv.id}`, kind: 'survey', at: s(sv.answered_at) || s(sv.created_at), title: `Survey score ${sv.score}/10`, detail: s(sv.comment), tone: Number(sv.score) >= 9 ? 'good' : Number(sv.score) <= 6 ? 'bad' : 'neutral', link: '/surveys' });
  }
  for (const cp of campaigns) out.push({ id: `cp-${cp.id}`, kind: 'campaign', at: s(cp.sent_at) || s(cp.created_at), title: `Campaign email ${s(cp.status)}`, detail: cp.clicked_at ? 'Clicked a link' : cp.opened_at ? 'Opened' : undefined });
  for (const d of deals) {
    out.push({ id: `dl-${d.id}`, kind: 'deal', at: s(d.created_at), title: `Deal: ${s(d.title)}`, link: '/deals' });
    if (d.won_at) out.push({ id: `dl-w-${d.id}`, kind: 'deal', at: s(d.won_at), title: `Deal won: ${s(d.title)}`, tone: 'good', link: '/deals' });
    if (d.lost_at) out.push({ id: `dl-l-${d.id}`, kind: 'deal', at: s(d.lost_at), title: `Deal lost: ${s(d.title)}`, tone: 'bad', link: '/deals' });
  }
  for (const i of invoices) {
    out.push({ id: `iv-${i.id}`, kind: 'invoice', at: s(i.created_at), title: `Invoice ${s(i.number)}`, detail: `${s(i.currency)} ${Number(i.total ?? 0).toFixed(2)} · ${s(i.status)}`, link: `/invoices/${i.id}` });
    if (i.paid_at) out.push({ id: `iv-p-${i.id}`, kind: 'invoice', at: s(i.paid_at), title: `Paid invoice ${s(i.number)}`, tone: 'good', link: `/invoices/${i.id}` });
  }
  for (const w of whatsapp) out.push({ id: `wa-${w.id}`, kind: 'whatsapp', at: s(w.created_at), title: w.direction === 'in' ? 'WhatsApp from them' : 'WhatsApp to them', detail: s(w.body).slice(0, 140) });
  return out.filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at));
}

export function useCustomer(id: string | undefined) {
  const { location } = useLocationContext();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    if (!location || !id) return;
    const { data } = await supabase.from('contacts').select(CUSTOMER_COLUMNS).eq('id', id).eq('location_id', location.id).maybeSingle();
    if (!data) {
      setMissing(true);
      setLoading(false);
      return;
    }
    setCustomer(data as Customer);
    setTimeline(await loadTimeline(location.id, data as Customer));
    setLoading(false);
  }, [location, id]);
  useEffect(() => {
    load();
  }, [load]);
  return { customer, timeline, loading, missing, reload: load };
}

export async function saveCustomer(id: string, patch: Partial<Pick<Customer, 'name' | 'email' | 'phone' | 'company' | 'notes' | 'tags' | 'do_not_contact'>>) {
  const { error } = await supabase.from('contacts').update(patch).eq('id', id);
  return error?.message ?? null;
}

/** Customers matching a search (name, email or phone), for pickers. */
export async function searchCustomers(locationId: string, q: string) {
  const term = q.trim().replace(/[%,()]/g, ' ');
  let query = supabase.from('contacts').select('id, name, email, phone').eq('location_id', locationId).order('last_activity_at', { ascending: false, nullsFirst: false }).limit(20);
  if (term) query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
  const { data } = await query;
  return (data ?? []) as Pick<Customer, 'id' | 'name' | 'email' | 'phone'>[];
}
