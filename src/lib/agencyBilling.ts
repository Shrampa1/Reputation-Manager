import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Invoice, LineItem } from '@/lib/invoices';

/**
 * Agency rebilling (E9, migration 057): recurring invoices from the agency's own business to
 * its client businesses, paid through the agency's own Stripe or Square (invoices, E5).
 */
export type Every = 'month' | 'quarter' | 'year';
export const EVERY_LABEL: Record<Every, string> = { month: 'Every month', quarter: 'Every 3 months', year: 'Every year' };

export interface BillingPlan {
  id: string;
  agency_id: string;
  client_organization_id: string;
  location_id: string;
  name: string;
  items: LineItem[];
  currency: string | null;
  every: Every;
  next_date: string;
  active: boolean;
  auto_send: boolean;
  bill_to_name: string | null;
  bill_to_email: string | null;
  notes: string;
  last_invoice_id: string | null;
  last_run_at: string | null;
  invoices_count: number;
}
export interface BillingClient { organization_id: string; name: string; contact_email: string | null; open_total: number; paid_total: number }
export interface Issuer { location_id: string; organization_id: string; name: string; currency: string | null }
export type AgencyInvoice = Pick<Invoice, 'id' | 'number' | 'status' | 'total' | 'currency' | 'issue_date' | 'due_date' | 'customer_name' | 'billed_organization_id' | 'token' | 'paid_at'> & { location_id: string };

const PLAN_COLUMNS = 'id, agency_id, client_organization_id, location_id, name, items, currency, every, next_date, active, auto_send, bill_to_name, bill_to_email, notes, last_invoice_id, last_run_at, invoices_count';
const INVOICE_COLUMNS = 'id, number, status, total, currency, issue_date, due_date, customer_name, billed_organization_id, token, paid_at, location_id';

export const planTotal = (items: LineItem[]) =>
  items.reduce((sum, i) => {
    const line = Math.round((Number(i.quantity) || 0) * (Number(i.unit_price) || 0) * 100) / 100;
    return sum + line + Math.round(line * (Number(i.tax_rate) || 0)) / 100;
  }, 0);

/** The agency owner's plans, clients, own businesses (to invoice from) and recent client invoices. */
export function useAgencyBilling(agencyId: string | null, ownBusinesses: { organization_id: string; name: string }[]) {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [clients, setClients] = useState<BillingClient[]>([]);
  const [issuers, setIssuers] = useState<Issuer[]>([]);
  const [invoices, setInvoices] = useState<AgencyInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const ownKey = ownBusinesses.map((b) => b.organization_id).join(',');

  const load = useCallback(async () => {
    if (!agencyId) { setLoading(false); return; }
    const ownIds = ownKey ? ownKey.split(',') : [];
    const [p, c, l, i] = await Promise.all([
      supabase.from('agency_billing_plans').select(PLAN_COLUMNS).eq('agency_id', agencyId).order('created_at'),
      supabase.rpc('get_agency_billing_clients'),
      ownIds.length ? supabase.from('locations').select('id, organization_id, name, currency').in('organization_id', ownIds) : Promise.resolve({ data: [], error: null }),
      supabase.from('invoices').select(INVOICE_COLUMNS).not('billed_organization_id', 'is', null).order('created_at', { ascending: false }).limit(30),
    ]);
    if (p.error?.code === '42P01' || p.error?.code === 'PGRST205') { setMissing(true); setLoading(false); return; }
    setPlans((p.data ?? []) as BillingPlan[]);
    setClients(((c.data ?? []) as BillingClient[]).map((x) => ({ ...x, open_total: Number(x.open_total), paid_total: Number(x.paid_total) })));
    setIssuers(((l.data ?? []) as { id: string; organization_id: string; name: string; currency: string | null }[]).map((x) => ({ location_id: x.id, organization_id: x.organization_id, name: x.name, currency: x.currency })));
    setInvoices((i.data ?? []) as AgencyInvoice[]);
    setLoading(false);
  }, [agencyId, ownKey]);

  useEffect(() => {
    load();
  }, [load]);
  return { plans, clients, issuers, invoices, loading, missing, reload: load };
}

export async function savePlan(plan: Partial<BillingPlan> & { agency_id: string }) {
  const row = {
    agency_id: plan.agency_id, client_organization_id: plan.client_organization_id, location_id: plan.location_id, name: plan.name,
    items: (plan.items ?? []).filter((i) => i.description.trim() || Number(i.unit_price) > 0), currency: plan.currency || null, every: plan.every,
    next_date: plan.next_date, active: plan.active, auto_send: plan.auto_send, bill_to_name: plan.bill_to_name || null,
    bill_to_email: plan.bill_to_email || null, notes: plan.notes ?? '',
  };
  const res = plan.id
    ? await supabase.from('agency_billing_plans').update(row).eq('id', plan.id)
    : await supabase.from('agency_billing_plans').insert(row);
  return res.error?.message ?? null;
}
export const deletePlan = async (id: string) => (await supabase.from('agency_billing_plans').delete().eq('id', id)).error?.message ?? null;
export async function billNow(id: string) {
  const { data, error } = await supabase.rpc('bill_agency_plan_now', { p_plan: id });
  if (error) throw new Error(error.message);
  return data as string;
}

/** A client business's invoices from its agency (sent, paid or void; never drafts). */
export function useInvoicesFromAgency(organizationId: string | null) {
  const [items, setItems] = useState<AgencyInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!organizationId) return;
    let live = true;
    supabase.from('invoices').select(INVOICE_COLUMNS).eq('billed_organization_id', organizationId).neq('status', 'draft')
      .order('issue_date', { ascending: false }).limit(100)
      .then(({ data }) => { if (live) { setItems((data ?? []) as AgencyInvoice[]); setLoading(false); } });
    return () => { live = false; };
  }, [organizationId]);
  return { items, loading };
}
