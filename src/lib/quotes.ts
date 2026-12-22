import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { useLocationContext } from '@/context/LocationContext';
import { invoicesApi, type LineItem } from '@/lib/invoices';

/** Quotes (migration 059): sent with a link the customer accepts online, then turned into an invoice. */
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined';
export interface Quote {
  id: string;
  number: string;
  contact_id: string | null;
  deal_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_address: string | null;
  title: string;
  status: QuoteStatus;
  currency: string;
  issue_date: string;
  valid_until: string | null;
  items: LineItem[];
  discount: number;
  subtotal: number;
  tax: number;
  total: number;
  notes: string;
  token: string;
  sent_at: string | null;
  viewed_at: string | null;
  responded_at: string | null;
  accepted_name: string | null;
  decline_reason: string | null;
  invoice_id: string | null;
  created_at: string;
}
export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined' };
export const isExpired = (q: Pick<Quote, 'status' | 'valid_until'>) => q.status === 'sent' && Boolean(q.valid_until) && q.valid_until! < new Date().toISOString().slice(0, 10);
export const quoteLabel = (q: Pick<Quote, 'status' | 'valid_until'>) => (isExpired(q) ? 'Expired' : QUOTE_STATUS_LABEL[q.status]);
export const quoteBadge = (q: Pick<Quote, 'status' | 'valid_until'>) =>
  isExpired(q) ? 'bg-amber-50 text-amber-700' : q.status === 'accepted' ? 'bg-emerald-50 text-emerald-700' : q.status === 'declined' ? 'bg-rose-50 text-rose-700' : q.status === 'sent' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600';
export const publicQuoteUrl = (token: string) => `${window.location.origin}/quote/${token}`;

const COLUMNS = 'id, number, contact_id, deal_id, customer_name, customer_email, customer_address, title, status, currency, issue_date, valid_until, items, discount, subtotal, tax, total, notes, token, sent_at, viewed_at, responded_at, accepted_name, decline_reason, invoice_id, created_at';

export function useQuotes() {
  const { location } = useLocationContext();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [validDays, setValidDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    if (!location) return;
    const [q, s] = await Promise.all([
      supabase.from('quotes').select(COLUMNS).eq('location_id', location.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('invoice_settings').select('quote_valid_days').eq('location_id', location.id).maybeSingle(),
    ]);
    if (q.error?.code === '42P01' || q.error?.code === 'PGRST205') { setMissing(true); setLoading(false); return; }
    setQuotes((q.data ?? []) as Quote[]);
    setValidDays((s.data as { quote_valid_days?: number } | null)?.quote_valid_days ?? 30);
    setLoading(false);
  }, [location]);
  useEffect(() => {
    load();
  }, [load]);
  return { quotes, validDays, loading, missing, reload: load };
}

export async function loadQuote(id: string) {
  const { data } = await supabase.from('quotes').select(COLUMNS).eq('id', id).maybeSingle();
  return data as Quote | null;
}

export async function saveQuote(locationId: string, q: Partial<Quote>) {
  const fields = {
    contact_id: q.contact_id ?? null, deal_id: q.deal_id ?? null, customer_name: q.customer_name, customer_email: q.customer_email || null,
    customer_address: q.customer_address || null, title: q.title ?? '', issue_date: q.issue_date, valid_until: q.valid_until || null,
    items: q.items ?? [], discount: Number(q.discount) || 0, notes: q.notes ?? '', currency: q.currency ?? '',
  };
  const { data, error } = q.id
    ? await supabase.from('quotes').update(fields).eq('id', q.id).select('id').single()
    : await supabase.from('quotes').insert({ ...fields, location_id: locationId }).select('id').single();
  return { id: (data?.id as string | undefined) ?? null, error: error?.message ?? null };
}
export const setQuoteStatus = async (id: string, status: QuoteStatus) => (await supabase.from('quotes').update({ status }).eq('id', id)).error?.message ?? null;
export const deleteQuote = async (id: string) => (await supabase.from('quotes').delete().eq('id', id)).error?.message ?? null;
export const sendQuote = (id: string, message?: string) =>
  callFunction<{ ok: boolean; url: string; emailed: boolean; emailError: string | null }>('invoices', { action: 'send_quote', quote: id, message });
export async function quoteToInvoice(id: string) {
  const { data, error } = await supabase.rpc('quote_to_invoice', { p_quote: id });
  if (error) throw new Error(error.message);
  return data as string;
}

export type PublicQuote = {
  number: string; title: string; status: QuoteStatus; currency: string; issueDate: string; validUntil: string | null; expired: boolean;
  customer: { name: string; email: string | null; address: string | null }; items: LineItem[];
  discount: number; subtotal: number; tax: number; total: number; notes: string; respondedAt: string | null; acceptedName: string | null; footer: string;
  business: { name: string; address: string | null; phone: string | null; website: string | null };
};
export const loadPublicQuote = async (token: string) => {
  const r = await fetch(`${invoicesApi()}?quote=${encodeURIComponent(token)}`);
  if (!r.ok) throw new Error('Not found');
  return (await r.json()) as PublicQuote;
};
export async function respondToQuote(token: string, accept: boolean, name: string, reason: string) {
  const r = await fetch(invoicesApi(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'quote_respond', token, accept, name, reason }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? 'Something went wrong. Please try again.');
  return body.status as QuoteStatus;
}
