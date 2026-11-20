import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, Loader2, Plus, Save, Send, Trash2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { money } from '@/lib/deals';
import { searchCustomers } from '@/lib/customers';
import {
  STATUS_LABEL, deleteInvoice, loadInvoice, publicInvoiceUrl, saveInvoice, sendInvoice, setInvoiceStatus, totals, useInvoices,
  type Invoice, type LineItem,
} from '@/lib/invoices';

const today = () => new Date().toISOString().slice(0, 10);

/** E5: make, edit and send one invoice. /invoices/new (?contact=&deal=) or /invoices/:id */
export function InvoiceEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { location } = useLocationContext();
  const { settings } = useInvoices();
  const isNew = id === 'new';
  const [inv, setInv] = useState<Partial<Invoice> | null>(null);
  const [busy, setBusy] = useState<'save' | 'send' | 'status' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [found, setFound] = useState<{ id: string; name: string; email: string | null }[]>([]);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!location || !settings) return;
    if (!isNew && id) {
      loadInvoice(id).then((x) => setInv(x ?? null));
      return;
    }
    const blank: Partial<Invoice> = {
      customer_name: '', customer_email: '', issue_date: today(), items: [{ description: '', quantity: 1, unit_price: 0, tax_rate: settings.default_tax_rate }],
      discount: 0, notes: '', status: 'draft', contact_id: params.get('contact'), deal_id: params.get('deal'),
    };
    (async () => {
      // prefill from the customer / deal it was started from
      if (blank.contact_id) {
        const { data } = await supabase.from('contacts').select('name, email').eq('id', blank.contact_id).maybeSingle();
        if (data) { blank.customer_name = data.name; blank.customer_email = data.email; }
      }
      if (blank.deal_id) {
        const { data } = await supabase.from('deals').select('title, value').eq('id', blank.deal_id).maybeSingle();
        if (data) blank.items = [{ description: data.title, quantity: 1, unit_price: Number(data.value), tax_rate: settings.default_tax_rate }];
      }
      setInv(blank);
    })();
  }, [id, isNew, location, settings, params]);

  useEffect(() => {
    const q = inv?.customer_name ?? '';
    if (!location || !isNew || q.length < 2 || inv?.contact_id) { setFound([]); return; }
    const t = setTimeout(() => searchCustomers(location.id, q).then(setFound), 250);
    return () => clearTimeout(t);
  }, [inv?.customer_name, inv?.contact_id, location, isNew]);

  if (!inv || !location) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  const currency = inv.currency ?? (location as { currency?: string }).currency ?? 'USD';
  const locked = inv.status !== 'draft' && inv.status !== undefined;
  const items = inv.items ?? [];
  const sum = totals(items, Number(inv.discount) || 0);
  const setItem = (i: number, p: Partial<LineItem>) => setInv({ ...inv, items: items.map((it, j) => (j === i ? { ...it, ...p } : it)) });

  const save = async () => {
    setBusy('save');
    setMsg(null);
    const r = await saveInvoice(location.id, inv);
    setBusy(null);
    if (r.error) { setMsg({ ok: false, text: r.error }); return null; }
    if (isNew && r.id) navigate(`/invoices/${r.id}`, { replace: true });
    else setMsg({ ok: true, text: 'Saved' });
    return r.id;
  };
  const send = async () => {
    const savedId = locked ? inv.id! : await save();
    if (!savedId) return;
    setBusy('send');
    try {
      const r = await sendInvoice(savedId, message);
      const fresh = await loadInvoice(savedId);
      if (fresh) setInv(fresh);
      setMsg({ ok: r.emailed && !r.payError, text: [r.emailed ? `Sent to ${inv.customer_email}.` : `Not emailed: ${r.emailError}`, r.payError ? `Online payment isn’t set up: ${r.payError}` : ''].filter(Boolean).join(' ') });
      if (isNew) navigate(`/invoices/${savedId}`, { replace: true });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t send' });
    } finally {
      setBusy(null);
    }
  };
  const status = async (s: Invoice['status']) => {
    setBusy('status');
    const err = await setInvoiceStatus(inv.id!, s);
    setBusy(null);
    if (err) setMsg({ ok: false, text: err });
    else setInv((await loadInvoice(inv.id!)) ?? inv);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <Link to="/invoices" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Invoices</Link>
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex-1">{isNew ? 'New invoice' : `Invoice ${inv.number}`}</h1>
        {inv.status && <span className="text-xs rounded-full px-2 py-0.5 bg-slate-100 text-slate-700">{STATUS_LABEL[inv.status]}{inv.paid_via ? ` (${inv.paid_via === 'manual' ? 'marked paid' : `via ${inv.paid_via}`})` : ''}</span>}
      </div>

      <section className="card p-5 space-y-4">
        <fieldset disabled={locked} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <label htmlFor="iv-name" className="block text-xs font-medium text-slate-600 mb-1">Customer</label>
              <input id="iv-name" className="input-field" value={inv.customer_name ?? ''} maxLength={120} required onChange={(e) => setInv({ ...inv, customer_name: e.target.value, contact_id: null })} />
              {found.length > 0 && (
                <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {found.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => { setInv({ ...inv, customer_name: c.name, customer_email: c.email, contact_id: c.id }); setFound([]); }}>{c.name} <span className="text-xs text-slate-400">{c.email}</span></button></li>)}
                </ul>
              )}
            </div>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Email</span><input type="email" className="input-field" value={inv.customer_email ?? ''} onChange={(e) => setInv({ ...inv, customer_email: e.target.value })} /></label>
            <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">Address (optional)</span><input className="input-field" value={inv.customer_address ?? ''} maxLength={400} onChange={(e) => setInv({ ...inv, customer_address: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Issued</span><input type="date" className="input-field" value={inv.issue_date ?? today()} onChange={(e) => setInv({ ...inv, issue_date: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Due {settings && !inv.due_date ? `(default: ${settings.terms_days} days)` : ''}</span><input type="date" className="input-field" value={inv.due_date ?? ''} onChange={(e) => setInv({ ...inv, due_date: e.target.value || null })} /></label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="text-xs text-slate-500 text-left"><tr><th className="pb-1">Description</th><th className="pb-1 w-20">Qty</th><th className="pb-1 w-28">Price</th><th className="pb-1 w-20">Tax %</th><th className="pb-1 w-28 text-right">Amount</th><th className="w-8" /></tr></thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i}>
                    <td className="pr-2 py-1"><input className="input-field text-sm" value={it.description} maxLength={300} aria-label="Description" onChange={(e) => setItem(i, { description: e.target.value })} /></td>
                    <td className="pr-2 py-1"><input type="number" min={0} step="any" className="input-field text-sm" value={it.quantity} aria-label="Quantity" onChange={(e) => setItem(i, { quantity: Number(e.target.value) })} /></td>
                    <td className="pr-2 py-1"><input type="number" min={0} step="0.01" className="input-field text-sm" value={it.unit_price} aria-label="Price" onChange={(e) => setItem(i, { unit_price: Number(e.target.value) })} /></td>
                    <td className="pr-2 py-1"><input type="number" min={0} max={100} step="0.01" className="input-field text-sm" value={it.tax_rate} aria-label="Tax %" onChange={(e) => setItem(i, { tax_rate: Number(e.target.value) })} /></td>
                    <td className="py-1 text-right">{money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0), currency)}</td>
                    <td className="py-1 text-right">{!locked && items.length > 1 && <button type="button" aria-label="Remove line" className="text-slate-400 hover:text-rose-600" onClick={() => setInv({ ...inv, items: items.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!locked && <button type="button" className="text-sm text-sky-600 hover:underline inline-flex items-center gap-1" onClick={() => setInv({ ...inv, items: [...items, { description: '', quantity: 1, unit_price: 0, tax_rate: settings?.default_tax_rate ?? 0 }] })}><Plus className="w-3.5 h-3.5" /> Add line</button>}

          <div className="flex justify-end">
            <dl className="text-sm w-64 space-y-1">
              <div className="flex justify-between items-center"><dt className="text-slate-500">Discount</dt><dd><input type="number" min={0} step="0.01" className="input-field !w-28 !py-1 text-sm text-right" value={inv.discount ?? 0} aria-label="Discount" onChange={(e) => setInv({ ...inv, discount: Number(e.target.value) })} /></dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd>{money(sum.subtotal, currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{money(sum.tax, currency)}</dd></div>
              <div className="flex justify-between font-bold text-base"><dt>Total</dt><dd>{money(sum.total, currency)}</dd></div>
            </dl>
          </div>
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Notes on the invoice</span><textarea className="input-field" rows={2} maxLength={2000} value={inv.notes ?? ''} onChange={(e) => setInv({ ...inv, notes: e.target.value })} /></label>
        </fieldset>
        {locked && inv.status !== 'paid' && inv.status !== 'void' && <p className="text-xs text-slate-500">Sent invoices can’t be changed. Void it and make a new one if something’s wrong.</p>}
      </section>

      {inv.status !== 'paid' && inv.status !== 'void' && (
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{inv.status === 'sent' ? 'Send again' : 'Send'}</h2>
          <textarea className="input-field" rows={2} maxLength={1000} placeholder="A short note in the email (optional)" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Email note" />
          <div className="flex items-center gap-2 flex-wrap">
            {!locked && <button type="button" className="btn-secondary text-sm" disabled={busy !== null} onClick={save}>{busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save draft</button>}
            <button type="button" className="btn-primary text-sm" disabled={busy !== null || !inv.customer_email} onClick={send}>{busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {inv.status === 'sent' ? 'Email again' : 'Send invoice'}</button>
            {!inv.customer_email && <span className="text-xs text-slate-500">Add the customer’s email to send it.</span>}
          </div>
        </section>
      )}

      {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.ok && <CheckCircle2 className="w-4 h-4 inline mr-1" />}{msg.text}</p>}

      {!isNew && inv.id && (
        <div className="flex items-center gap-3 flex-wrap text-sm">
          {inv.token && inv.status !== 'draft' && (
            <>
              <a href={publicInvoiceUrl(inv.token)} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline inline-flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> Customer’s view</a>
              <button type="button" className="text-sky-600 hover:underline inline-flex items-center gap-1" onClick={async () => { await navigator.clipboard.writeText(publicInvoiceUrl(inv.token!)).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy link'}</button>
            </>
          )}
          {inv.status === 'sent' && <button type="button" className="text-emerald-700 hover:underline" disabled={busy !== null} onClick={() => status('paid')}>Mark as paid (cash/bank)</button>}
          {inv.status === 'paid' && inv.paid_via === 'manual' && <button type="button" className="text-slate-600 hover:underline" onClick={() => status('sent')}>Undo paid</button>}
          {inv.status === 'sent' && <button type="button" className="text-slate-600 hover:underline" onClick={() => { if (confirm('Void this invoice? The customer can’t pay it any more.')) status('void'); }}>Void</button>}
          {inv.status === 'draft' && <button type="button" className="text-rose-600 hover:underline" onClick={async () => { if (confirm('Delete this draft?')) { const err = await deleteInvoice(inv.id!); if (!err) navigate('/invoices'); else setMsg({ ok: false, text: err }); } }}>Delete draft</button>}
          {inv.contact_id && <Link to={`/customers/${inv.contact_id}`} className="text-slate-600 hover:underline">Customer</Link>}
          {inv.review_request_id && <span className="text-xs text-slate-500">Review request queued after payment</span>}
        </div>
      )}
    </div>
  );
}
