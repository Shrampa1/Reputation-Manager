import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Pencil, Plus, Receipt, Trash2, X } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { money } from '@/lib/deals';
import { STATUS_LABEL, isOverdue, type LineItem } from '@/lib/invoices';
import { EVERY_LABEL, billNow, deletePlan, planTotal, savePlan, useAgencyBilling, type BillingPlan, type Every } from '@/lib/agencyBilling';
import type { AgencyClientRow } from '@/lib/agency';

const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * E9: bill client businesses for the agency's work. Invoices come from one of the agency's own
 * businesses and are paid through its own Stripe or Square (set up on that business's Invoices page).
 */
export function AgencyBillingPanel({ agencyId, rows }: { agencyId: string; rows: AgencyClientRow[] }) {
  const { switchOrganization } = useLocationContext();
  const navigate = useNavigate();
  const own = useMemo(() => rows.filter((r) => r.role === 'owner' && !r.linked).map((r) => ({ organization_id: r.organization_id, name: r.name })), [rows]);
  const { plans, clients, issuers, invoices, loading, missing, reload } = useAgencyBilling(agencyId, own);
  const [editing, setEditing] = useState<Partial<BillingPlan> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clientName = (id: string | null) => clients.find((c) => c.organization_id === id)?.name ?? rows.find((r) => r.organization_id === id)?.name ?? 'Client';
  const issuer = (locationId: string) => issuers.find((i) => i.location_id === locationId);

  const openInvoice = async (locationId: string, invoiceId: string) => {
    const org = issuer(locationId)?.organization_id;
    if (org) await switchOrganization(org);
    navigate(`/invoices/${invoiceId}`);
  };

  if (loading) return <section className="card p-5"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></section>;
  if (missing) return <section className="card p-5 text-sm text-slate-600">Run migration 057 (agency billing) to bill your clients from here.</section>;

  return (
    <section className="card p-5 space-y-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2"><Receipt className="w-4 h-4 text-violet-600" /> Client billing</h2>
          <p className="text-sm text-slate-500 mt-0.5">Charge clients a monthly retainer (or anything else) automatically. Invoices come from your own business and are paid through your own Stripe or Square. Clients see them under “Agency invoices”.</p>
        </div>
        <button type="button" className="btn-primary text-sm" disabled={!clients.length || !issuers.length}
          onClick={() => setEditing({ agency_id: agencyId, client_organization_id: clients[0]?.organization_id, location_id: issuers[0]?.location_id, name: 'Monthly retainer',
            items: [{ description: 'Marketing & reputation management', quantity: 1, unit_price: 0, tax_rate: 0 }], every: 'month', next_date: today(), active: true, auto_send: true, notes: '' })}>
          <Plus className="w-4 h-4" /> New billing plan
        </button>
      </div>
      {!clients.length && <p className="text-xs text-amber-700">Add a business to your client portal first (below), then you can bill it.</p>}
      {clients.length > 0 && !issuers.length && <p className="text-xs text-amber-700">Invoices have to come from a business you own that isn’t a client (your agency’s own business).</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}

      {plans.length > 0 && (
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
          {plans.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-3 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <p className="text-sm font-semibold text-slate-900">{clientName(p.client_organization_id)} · {p.name}{!p.active && <span className="ml-2 text-xs font-normal text-slate-400">paused</span>}</p>
                <p className="text-xs text-slate-500">
                  {money(planTotal(p.items), p.currency ?? issuer(p.location_id)?.currency ?? 'USD')} {EVERY_LABEL[p.every].toLowerCase()} · next {fmtDate(p.next_date)} · {p.auto_send ? 'sent automatically' : 'made as a draft for you to send'} · from {issuer(p.location_id)?.name ?? 'your business'}
                </p>
              </div>
              <button type="button" className="btn-secondary !py-1 text-xs" disabled={busy === p.id} onClick={async () => {
                setBusy(p.id); setError(null);
                try { const id = await billNow(p.id); await openInvoice(p.location_id, id); } catch (e) { setError(e instanceof Error ? e.message : 'Could not make the invoice'); setBusy(null); }
              }}>{busy === p.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Receipt className="w-3.5 h-3.5" />} Invoice now</button>
              <button type="button" aria-label="Edit plan" className="text-slate-400 hover:text-slate-700" onClick={() => setEditing(p)}><Pencil className="w-4 h-4" /></button>
              <button type="button" aria-label="Delete plan" className="text-slate-400 hover:text-rose-600" onClick={async () => {
                if (!confirm('Delete this billing plan? Invoices already sent stay as they are.')) return;
                const err = await deletePlan(p.id);
                if (err) setError(err); else reload();
              }}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      )}

      {clients.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {clients.map((c) => (
            <div key={c.organization_id} className="rounded-xl border border-slate-100 p-3">
              <p className="text-sm font-medium text-slate-900">{c.name}</p>
              <p className="text-xs text-slate-500">Unpaid {money(c.open_total, issuers[0]?.currency ?? 'USD')} · Paid so far {money(c.paid_total, issuers[0]?.currency ?? 'USD')}</p>
            </div>
          ))}
        </div>
      )}

      {invoices.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Recent client invoices</p>
          <ul className="divide-y divide-slate-100">
            {invoices.slice(0, 10).map((i) => (
              <li key={i.id}>
                <button type="button" className="w-full flex items-center gap-3 py-2 text-left text-sm hover:bg-slate-50 rounded" onClick={() => openInvoice(i.location_id, i.id)}>
                  <span className="font-medium text-slate-900 w-24 shrink-0">{i.number}</span>
                  <span className="flex-1 truncate text-slate-600">{clientName(i.billed_organization_id)}</span>
                  <span className="text-slate-900">{money(i.total, i.currency)}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${i.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : isOverdue(i) ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{isOverdue(i) ? 'Overdue' : STATUS_LABEL[i.status]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <PlanModal plan={editing} clients={clients} issuers={issuers} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
    </section>
  );
}

function PlanModal({ plan, clients, issuers, onClose, onSaved }: {
  plan: Partial<BillingPlan>;
  clients: { organization_id: string; name: string; contact_email: string | null }[];
  issuers: { location_id: string; name: string; currency: string | null }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState(plan);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = f.items ?? [];
  const setItem = (n: number, patch: Partial<LineItem>) => setF({ ...f, items: items.map((it, i) => (i === n ? { ...it, ...patch } : it)) });
  const client = clients.find((c) => c.organization_id === f.client_organization_id);
  const currency = f.currency || issuers.find((i) => i.location_id === f.location_id)?.currency || 'USD';

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const err = await savePlan(f as BillingPlan);
    setSaving(false);
    if (err) setError(err);
    else onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Billing plan">
      <form onSubmit={save} className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-5 space-y-3">
        <div className="flex items-center"><h3 className="text-base font-bold text-slate-900 flex-1">{f.id ? 'Edit billing plan' : 'New billing plan'}</h3><button type="button" onClick={onClose} aria-label="Close"><X className="w-5 h-5 text-slate-400" /></button></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Client</span>
            <select className="input-field" value={f.client_organization_id} disabled={Boolean(f.id)} onChange={(e) => setF({ ...f, client_organization_id: e.target.value })}>
              {clients.map((c) => <option key={c.organization_id} value={c.organization_id}>{c.name}</option>)}
            </select></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Invoice from</span>
            <select className="input-field" value={f.location_id} onChange={(e) => setF({ ...f, location_id: e.target.value })}>
              {issuers.map((i) => <option key={i.location_id} value={i.location_id}>{i.name}</option>)}
            </select></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Plan name</span><input className="input-field" value={f.name ?? ''} maxLength={100} required onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">How often</span>
            <select className="input-field" value={f.every} onChange={(e) => setF({ ...f, every: e.target.value as Every })}>{(Object.keys(EVERY_LABEL) as Every[]).map((k) => <option key={k} value={k}>{EVERY_LABEL[k]}</option>)}</select></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Next invoice on</span><input type="date" className="input-field" value={f.next_date ?? ''} required onChange={(e) => setF({ ...f, next_date: e.target.value })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Currency (blank = your business’s)</span><input className="input-field uppercase" value={f.currency ?? ''} maxLength={3} placeholder={currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() || null })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Bill to (name)</span><input className="input-field" value={f.bill_to_name ?? ''} placeholder={client?.name} onChange={(e) => setF({ ...f, bill_to_name: e.target.value })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Send to (email)</span><input type="email" className="input-field" value={f.bill_to_email ?? ''} placeholder={client?.contact_email ?? 'client@example.com'} onChange={(e) => setF({ ...f, bill_to_email: e.target.value })} /></label>
        </div>
        {!f.bill_to_email && !client?.contact_email && <p className="text-xs text-amber-700">This client has no login yet: add an email so invoices can be sent.</p>}

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600">What you charge</p>
          {items.map((it, n) => (
            <div key={n} className="grid grid-cols-12 gap-2 items-center">
              <input className="input-field col-span-12 sm:col-span-6" placeholder="Description" value={it.description} maxLength={300} onChange={(e) => setItem(n, { description: e.target.value })} aria-label="Description" />
              <input type="number" min={0} step="any" className="input-field col-span-3 sm:col-span-1" value={it.quantity} onChange={(e) => setItem(n, { quantity: Number(e.target.value) })} aria-label="Quantity" />
              <input type="number" min={0} step="0.01" className="input-field col-span-4 sm:col-span-2" value={it.unit_price} onChange={(e) => setItem(n, { unit_price: Number(e.target.value) })} aria-label="Price" />
              <input type="number" min={0} max={100} step="any" className="input-field col-span-3 sm:col-span-2" value={it.tax_rate} onChange={(e) => setItem(n, { tax_rate: Number(e.target.value) })} aria-label="Tax %" title="Tax %" />
              <button type="button" className="col-span-2 sm:col-span-1 text-slate-400 hover:text-rose-600" aria-label="Remove line" onClick={() => setF({ ...f, items: items.filter((_, i) => i !== n) })} disabled={items.length <= 1}><Trash2 className="w-4 h-4 mx-auto" /></button>
            </div>
          ))}
          <div className="flex items-center">
            <button type="button" className="text-sm text-sky-600 hover:underline" onClick={() => setF({ ...f, items: [...items, { description: '', quantity: 1, unit_price: 0, tax_rate: items[0]?.tax_rate ?? 0 }] })} disabled={items.length >= 50}>+ Add a line</button>
            <span className="ml-auto text-sm font-semibold text-slate-900">{money(planTotal(items), currency)} {EVERY_LABEL[f.every ?? 'month'].toLowerCase()}</span>
          </div>
        </div>
        <label className="text-sm block"><span className="block text-xs font-medium text-slate-600 mb-1">Note on each invoice (optional)</span><textarea className="input-field" rows={2} maxLength={2000} value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="rounded border-slate-300" checked={f.auto_send ?? true} onChange={(e) => setF({ ...f, auto_send: e.target.checked })} /> Send each invoice automatically (otherwise it waits as a draft on your Invoices page)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="rounded border-slate-300" checked={f.active ?? true} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary text-sm" disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin" />} Save</button></div>
      </form>
    </div>
  );
}
