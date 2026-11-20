import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { useLocationContext } from '@/context/LocationContext';

/** Invoices and payment links (E5): migration 052, the invoices function, public page /i/:token. */
export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'void';
export interface LineItem { description: string; quantity: number; unit_price: number; tax_rate: number }
export interface Invoice {
  id: string;
  number: string;
  contact_id: string | null;
  deal_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_address: string | null;
  status: InvoiceStatus;
  currency: string;
  issue_date: string;
  due_date: string | null;
  items: LineItem[];
  discount: number;
  subtotal: number;
  tax: number;
  total: number;
  notes: string;
  token: string;
  pay_url: string | null;
  pay_provider: 'stripe' | 'square' | null;
  paid_at: string | null;
  paid_via: 'stripe' | 'square' | 'manual' | null;
  sent_at: string | null;
  viewed_at: string | null;
  reminder_sent_at: string | null;
  review_request_id: string | null;
  billed_organization_id: string | null;
  created_at: string;
}
export interface InvoiceSettings {
  prefix: string;
  next_number: number;
  terms_days: number;
  default_tax_rate: number;
  footer: string;
  pay_with: 'manual' | 'stripe' | 'square';
  payment_instructions: string;
  review_after_payment: boolean;
  review_delay_hours: number;
}
export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  prefix: 'INV-', next_number: 1, terms_days: 14, default_tax_rate: 0, footer: '', pay_with: 'manual', payment_instructions: '', review_after_payment: true, review_delay_hours: 2,
};
export const STATUS_LABEL: Record<InvoiceStatus, string> = { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' };

const COLUMNS = 'id, number, contact_id, deal_id, customer_name, customer_email, customer_address, status, currency, issue_date, due_date, items, discount, subtotal, tax, total, notes, token, pay_url, pay_provider, paid_at, paid_via, sent_at, viewed_at, reminder_sent_at, review_request_id, billed_organization_id, created_at';

export const isOverdue = (i: Pick<Invoice, 'status' | 'due_date'>) => i.status === 'sent' && Boolean(i.due_date) && i.due_date! < new Date().toISOString().slice(0, 10);
export const invoicesApi = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/invoices`;
export const publicInvoiceUrl = (token: string) => `${window.location.origin}/i/${token}`;

/** Same maths as the database (invoice_totals) so the editor shows the right numbers before saving. */
export function totals(items: LineItem[], discount: number) {
  let subtotal = 0, tax = 0;
  for (const it of items) {
    const line = Math.round((Number(it.quantity) || 0) * (Number(it.unit_price) || 0) * 100) / 100;
    subtotal += line;
    tax += Math.round(line * (Number(it.tax_rate) || 0)) / 100;
  }
  if (discount > 0 && subtotal > 0) {
    const share = Math.min(discount, subtotal) / subtotal;
    tax = Math.round(tax * (1 - share) * 100) / 100;
    subtotal -= Math.min(discount, subtotal);
  }
  return { subtotal: Math.round(subtotal * 100) / 100, tax: Math.round(tax * 100) / 100, total: Math.round((subtotal + tax) * 100) / 100 };
}

export function useInvoices() {
  const { location } = useLocationContext();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    if (!location) return;
    const [i, s] = await Promise.all([
      supabase.from('invoices').select(COLUMNS).eq('location_id', location.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('invoice_settings').select('prefix, next_number, terms_days, default_tax_rate, footer, pay_with, payment_instructions, review_after_payment, review_delay_hours').eq('location_id', location.id).maybeSingle(),
    ]);
    if (i.error?.code === '42P01') { setMissing(true); setLoading(false); return; }
    setInvoices((i.data ?? []) as Invoice[]);
    setSettings((s.data as InvoiceSettings | null) ?? DEFAULT_INVOICE_SETTINGS);
    setLoading(false);
  }, [location]);
  useEffect(() => {
    load();
  }, [load]);
  return { invoices, settings, loading, missing, reload: load };
}

export async function loadInvoice(id: string) {
  const { data } = await supabase.from('invoices').select(COLUMNS).eq('id', id).maybeSingle();
  return data as Invoice | null;
}

export async function saveInvoice(locationId: string, inv: Partial<Invoice>) {
  const fields = {
    contact_id: inv.contact_id ?? null, deal_id: inv.deal_id ?? null, customer_name: inv.customer_name, customer_email: inv.customer_email || null,
    customer_address: inv.customer_address || null, issue_date: inv.issue_date, due_date: inv.due_date || null, items: inv.items ?? [],
    discount: Number(inv.discount) || 0, notes: inv.notes ?? '', ...(inv.currency ? { currency: inv.currency } : {}),
  };
  const { data, error } = inv.id
    ? await supabase.from('invoices').update(fields).eq('id', inv.id).select('id').single()
    : await supabase.from('invoices').insert({ ...fields, location_id: locationId }).select('id').single();
  return { id: (data?.id as string | undefined) ?? null, error: error?.message ?? null };
}
export const setInvoiceStatus = async (id: string, status: InvoiceStatus) => (await supabase.from('invoices').update({ status }).eq('id', id)).error?.message ?? null;
export const deleteInvoice = async (id: string) => (await supabase.from('invoices').delete().eq('id', id)).error?.message ?? null;
export async function saveInvoiceSettings(locationId: string, s: InvoiceSettings) {
  const { error } = await supabase.from('invoice_settings').upsert({ location_id: locationId, ...s });
  return error?.message ?? null;
}

export const sendInvoice = (id: string, message?: string) =>
  callFunction<{ ok: boolean; url: string; emailed: boolean; emailError: string | null; payError: string | null }>('invoices', { action: 'send', invoice: id, message });
export const connectStripe = (secretKey: string) => callFunction<{ account: string; mode: string }>('invoices', { action: 'connect_stripe', secret_key: secretKey });
export const disconnectStripe = () => callFunction('invoices', { action: 'disconnect_stripe' });

export type PublicInvoice = {
  number: string; status: InvoiceStatus; currency: string; issueDate: string; dueDate: string | null;
  customer: { name: string; email: string | null; address: string | null }; items: LineItem[];
  discount: number; subtotal: number; tax: number; total: number; notes: string; paidAt: string | null; canPay: boolean;
  paymentInstructions: string; footer: string; business: { name: string; address: string | null; phone: string | null; website: string | null };
};
