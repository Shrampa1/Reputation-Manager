import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileText, Loader2, Plus, Save } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { useIntegrations } from '@/hooks/useSupabaseData';
import { money } from '@/lib/deals';
import {
  STATUS_LABEL, connectStripe, disconnectStripe, isOverdue, saveInvoiceSettings, useInvoices,
  type InvoiceSettings, type InvoiceStatus,
} from '@/lib/invoices';

const STYLE: Record<InvoiceStatus | 'overdue', string> = {
  draft: 'bg-slate-100 text-slate-600', sent: 'bg-sky-50 text-sky-700', paid: 'bg-emerald-50 text-emerald-700', void: 'bg-slate-100 text-slate-400 line-through', overdue: 'bg-rose-50 text-rose-700',
};

/** E5: invoices with online payment (Stripe or Square), and their settings. */
export function InvoicesPage() {
  const { location } = useLocationContext();
  const { invoices, settings, loading, missing, reload } = useInvoices();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'settings' ? 'settings' : 'list';
  const [filter, setFilter] = useState<'all' | 'open' | 'paid' | 'draft'>('all');

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing || !settings) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Invoices</h1><p className="text-sm text-slate-600 mt-1">Run migration 052 (invoices) in the Supabase SQL editor, then reload.</p></div>;

  const currency = (location as { currency?: string } | null)?.currency ?? 'USD';
  const outstanding = invoices.filter((i) => i.status === 'sent').reduce((n, i) => n + Number(i.total), 0);
  const overdue = invoices.filter(isOverdue).reduce((n, i) => n + Number(i.total), 0);
  const month = new Date().toISOString().slice(0, 7);
  const paidMonth = invoices.filter((i) => i.paid_at?.slice(0, 7) === month).reduce((n, i) => n + Number(i.total), 0);
  const shown = invoices.filter((i) => filter === 'all' || (filter === 'open' ? i.status === 'sent' : i.status === filter));

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500 mt-1">Send invoices customers can pay online. A paid invoice wins its deal and asks the customer for a review.</p>
        </div>
        <Link to="/invoices/new" className="btn-primary text-sm"><Plus className="w-4 h-4" /> New invoice</Link>
      </div>
      <div className="flex gap-1 border-b border-slate-200">
        {[['list', 'Invoices'], ['settings', 'Settings']].map(([t, label]) => (
          <button key={t} type="button" aria-current={tab === t} onClick={() => setParams((p) => { p.set('tab', t); return p; }, { replace: true })}
            className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{label}</button>
        ))}
      </div>

      {tab === 'settings' ? <InvoiceSettingsForm settings={settings} onSaved={reload} /> : (
        <>
          <div className="grid grid-cols-3 gap-3 max-w-xl">
            <div className="card p-3"><p className="text-lg font-bold text-slate-900">{money(outstanding, currency)}</p><p className="text-xs text-slate-500">Waiting to be paid</p></div>
            <div className="card p-3"><p className="text-lg font-bold text-rose-700">{money(overdue, currency)}</p><p className="text-xs text-slate-500">Overdue</p></div>
            <div className="card p-3"><p className="text-lg font-bold text-emerald-700">{money(paidMonth, currency)}</p><p className="text-xs text-slate-500">Paid this month</p></div>
          </div>
          <div className="flex gap-2">
            {(['all', 'open', 'paid', 'draft'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm border ${filter === f ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}>
                {{ all: 'All', open: 'Waiting', paid: 'Paid', draft: 'Drafts' }[f]}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500"><FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />No invoices here yet.</div>
          ) : (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 text-left">
                  <tr><th className="px-4 py-2">Number</th><th className="px-4 py-2">Customer</th><th className="px-4 py-2 hidden sm:table-cell">Due</th><th className="px-4 py-2 text-right">Total</th><th className="px-4 py-2">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shown.map((i) => {
                    const st = isOverdue(i) ? 'overdue' : i.status;
                    return (
                      <tr key={i.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-medium"><Link to={`/invoices/${i.id}`} className="text-sky-700 hover:underline">{i.number}</Link></td>
                        <td className="px-4 py-2 text-slate-700">{i.customer_name}</td>
                        <td className="px-4 py-2 text-slate-500 hidden sm:table-cell">{i.due_date ? new Date(`${i.due_date}T12:00:00`).toLocaleDateString() : '—'}</td>
                        <td className="px-4 py-2 text-right font-medium">{money(Number(i.total), i.currency)}</td>
                        <td className="px-4 py-2"><span className={`text-xs rounded-full px-2 py-0.5 ${STYLE[st]}`}>{st === 'overdue' ? 'Overdue' : STATUS_LABEL[i.status]}{i.status === 'sent' && i.viewed_at ? ' · seen' : ''}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function InvoiceSettingsForm({ settings, onSaved }: { settings: InvoiceSettings; onSaved: () => void }) {
  const { location, can } = useLocationContext();
  const { integrations, refetch: reload } = useIntegrations();
  const [f, setF] = useState(settings);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(settings), [settings]);
  const stripe = integrations.find((i) => i.provider === 'stripe');
  const square = integrations.find((i) => i.provider === 'square');
  const set = <K extends keyof InvoiceSettings>(k: K, v: InvoiceSettings[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    setSaving(true);
    const err = await saveInvoiceSettings(location.id, f);
    setSaving(false);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: 'Saved' });
    if (!err) onSaved();
  };
  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await connectStripe(key.trim());
      setKey('');
      setMsg({ ok: true, text: `Stripe connected (${r.account}, ${r.mode} mode).` });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t connect Stripe' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="card p-5 space-y-4 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Number prefix</span><input className="input-field" value={f.prefix} maxLength={10} onChange={(e) => set('prefix', e.target.value)} /></label>
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Next number</span><input type="number" min={settings.next_number} className="input-field" value={f.next_number} onChange={(e) => set('next_number', Number(e.target.value))} /></label>
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Due after (days)</span><input type="number" min={0} max={365} className="input-field" value={f.terms_days} onChange={(e) => set('terms_days', Number(e.target.value))} /></label>
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Default tax %</span><input type="number" min={0} max={100} step="0.01" className="input-field" value={f.default_tax_rate} onChange={(e) => set('default_tax_rate', Number(e.target.value))} /></label>
        <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">Customers pay with</span>
          <select className="input-field" value={f.pay_with} onChange={(e) => set('pay_with', e.target.value as InvoiceSettings['pay_with'])}>
            <option value="manual">Other means (bank transfer, cash…)</option>
            <option value="stripe">Stripe (card, Apple Pay, Google Pay)</option>
            <option value="square">Square</option>
          </select></label>
      </div>
      {f.pay_with === 'stripe' && (
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          {stripe?.status === 'connected'
            ? <p className="text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Stripe connected{stripe.account_name ? `: ${stripe.account_name}` : ''}{(stripe.metadata as { mode?: string })?.mode === 'test' ? ' (test mode)' : ''}</p>
            : <p className="text-sm text-slate-600">Paste a Stripe secret key (Stripe → Developers → API keys). A restricted key with Checkout Sessions write access is best. It’s stored securely on the server and never shown again.</p>}
          {can('integrations.manage') && (
            <div className="flex gap-2 flex-wrap">
              <input type="password" autoComplete="off" className="input-field flex-1 text-sm" placeholder={stripe ? 'Replace the key: sk_live_… or rk_live_…' : 'sk_live_… or rk_live_…'} value={key} onChange={(e) => setKey(e.target.value)} aria-label="Stripe secret key" />
              <button type="button" className="btn-secondary text-sm" disabled={busy || !key.trim()} onClick={connect}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} {stripe ? 'Replace' : 'Connect'}</button>
              {stripe && <button type="button" className="text-sm text-rose-600 hover:underline" onClick={async () => { await disconnectStripe(); reload(); }}>Disconnect</button>}
            </div>
          )}
        </div>
      )}
      {f.pay_with === 'square' && (
        <p className="text-sm text-slate-600 rounded-xl border border-slate-200 p-3">
          {square?.status === 'connected' ? 'Uses your Square connection. If paying fails, reconnect Square in Integrations once so it can make payment links.' : <>Connect Square first in <Link to="/integrations" className="text-sky-600 hover:underline">Integrations</Link>.</>}
        </p>
      )}
      <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Payment instructions {f.pay_with !== 'manual' && '(shown too, e.g. bank details)'}</span>
        <textarea className="input-field" rows={2} maxLength={1000} value={f.payment_instructions} onChange={(e) => set('payment_instructions', e.target.value)} /></label>
      <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Footer (company number, VAT number…)</span>
        <textarea className="input-field" rows={2} maxLength={1000} value={f.footer} onChange={(e) => set('footer', e.target.value)} /></label>
      <label className="flex items-center gap-2 text-sm text-slate-700 flex-wrap">
        <input type="checkbox" className="rounded border-slate-300" checked={f.review_after_payment} onChange={(e) => set('review_after_payment', e.target.checked)} />
        Ask for a review
        <input type="number" min={0} max={168} className="input-field !w-20 !py-1 text-sm" value={f.review_delay_hours} onChange={(e) => set('review_delay_hours', Number(e.target.value))} aria-label="Hours after payment" />
        hours after they pay
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
        {msg && <span className={`text-sm inline-flex items-center gap-1 ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {msg.text}</span>}
      </div>
    </form>
  );
}
