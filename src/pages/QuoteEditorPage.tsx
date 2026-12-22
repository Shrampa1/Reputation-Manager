import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, Loader2, Plus, Receipt, Save, Send, Trash2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { money } from '@/lib/deals';
import { searchCustomers } from '@/lib/customers';
import { totals, useInvoices, type LineItem } from '@/lib/invoices';
import { deleteQuote, isExpired, loadQuote, publicQuoteUrl, quoteBadge, quoteLabel, quoteToInvoice, saveQuote, sendQuote, setQuoteStatus, useQuotes, type Quote } from '@/lib/quotes';

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Make, edit and send one quote. /quotes/new (?contact=&deal=) or /quotes/:id */
export function QuoteEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { location } = useLocationContext();
  const { settings } = useInvoices();
  const { validDays } = useQuotes();
  const isNew = id === 'new';
  const [q, setQ] = useState<Partial<Quote> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [found, setFound] = useState<{ id: string; name: string; email: string | null }[]>([]);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!location || !settings) return;
    if (!isNew && id) {
      loadQuote(id).then((x) => setQ(x ?? null));
      return;
    }
    const blank: Partial<Quote> = {
      customer_name: '', customer_email: '', title: '', issue_date: today(), valid_until: addDays(today(), validDays),
      items: [{ description: '', quantity: 1, unit_price: 0, tax_rate: settings.default_tax_rate }], discount: 0, notes: '', status: 'draft',
      contact_id: params.get('contact'), deal_id: params.get('deal'),
    };
    (async () => {
      if (blank.contact_id) {
        const { data } = await supabase.from('contacts').select('name, email').eq('id', blank.contact_id).maybeSingle();
        if (data) { blank.customer_name = data.name; blank.customer_email = data.email; }
      }
      if (blank.deal_id) {
        const { data } = await supabase.from('deals').select('title, value, contact_id').eq('id', blank.deal_id).maybeSingle();
        if (data) {
          blank.title = data.title;
          blank.items = [{ description: data.title, quantity: 1, unit_price: Number(data.value), tax_rate: settings.default_tax_rate }];
          if (!blank.contact_id && data.contact_id) {
            blank.contact_id = data.contact_id;
            const { data: c } = await supabase.from('contacts').select('name, email').eq('id', data.contact_id).maybeSingle();
            if (c) { blank.customer_name = c.name; blank.customer_email = c.email; }
          }
        }
      }
      setQ(blank);
    })();
  }, [id, isNew, location, settings, params, validDays]);

  useEffect(() => {
    const s = q?.customer_name ?? '';
    if (!location || !isNew || s.length < 2 || q?.contact_id) { setFound([]); return; }
    const t = setTimeout(() => searchCustomers(location.id, s).then(setFound), 250);
    return () => clearTimeout(t);
  }, [q?.customer_name, q?.contact_id, location, isNew]);

  if (!q || !location) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  const currency = q.currency || (location as { currency?: string }).currency || 'USD';
  const locked = q.status !== 'draft' && q.status !== undefined;
  const items = q.items ?? [];
  const sum = totals(items, Number(q.discount) || 0);
  const setItem = (i: number, p: Partial<LineItem>) => setQ({ ...q, items: items.map((it, j) => (j === i ? { ...it, ...p } : it)) });
  const reload = async () => { if (q.id) setQ((await loadQuote(q.id)) ?? q); };

  const save = async () => {
    setBusy('save');
    setMsg(null);
    const r = await saveQuote(location.id, q);
    setBusy(null);
    if (r.error) { setMsg({ ok: false, text: r.error }); return null; }
    if (isNew && r.id) navigate(`/quotes/${r.id}`, { replace: true });
    else setMsg({ ok: true, text: 'Saved' });
    return r.id;
  };
  const send = async () => {
    const savedId = locked ? q.id! : await save();
    if (!savedId) return;
    setBusy('send');
    try {
      const r = await sendQuote(savedId, message);
      setQ((await loadQuote(savedId)) ?? q);
      setMsg({ ok: r.emailed, text: r.emailed ? `Sent to ${q.customer_email}.` : `Not emailed: ${r.emailError}. You can copy the link below and send it yourself.` });
      if (isNew) navigate(`/quotes/${savedId}`, { replace: true });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t send' });
    } finally {
      setBusy(null);
    }
  };
  const status = async (s: Quote['status']) => {
    setBusy('status');
    const err = await setQuoteStatus(q.id!, s);
    setBusy(null);
    if (err) setMsg({ ok: false, text: err });
    else reload();
  };
  const toInvoice = async () => {
    setBusy('invoice');
    try {
      navigate(`/invoices/${await quoteToInvoice(q.id!)}`);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t make the invoice' });
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <Link to="/quotes" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Quotes</Link>
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex-1">{isNew ? 'New quote' : `Quote ${q.number}`}</h1>
        {q.status && !isNew && <span className={`text-xs rounded-full px-2 py-0.5 ${quoteBadge(q as Quote)}`}>{quoteLabel(q as Quote)}</span>}
      </div>

      {q.status === 'accepted' && (
        <div className="card p-4 flex items-center gap-3 flex-wrap bg-emerald-50 border-emerald-100">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="text-sm text-emerald-900 flex-1">Accepted by <strong>{q.accepted_name}</strong>{q.responded_at ? ` on ${new Date(q.responded_at).toLocaleDateString()}` : ''}.</p>
          {q.invoice_id
            ? <Link to={`/invoices/${q.invoice_id}`} className="btn-secondary text-sm"><Receipt className="w-4 h-4" /> Open the invoice</Link>
            : <button type="button" className="btn-primary text-sm" disabled={busy !== null} onClick={toInvoice}>{busy === 'invoice' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />} Turn into an invoice</button>}
        </div>
      )}
      {q.status === 'declined' && <div className="card p-4 text-sm bg-rose-50 border-rose-100 text-rose-900">Declined{q.decline_reason ? `: “${q.decline_reason}”` : '.'}</div>}

      <section className="card p-5 space-y-4">
        <fieldset disabled={locked} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="relative">
              <label htmlFor="q-name" className="block text-xs font-medium text-slate-600 mb-1">Customer</label>
              <input id="q-name" className="input-field" value={q.customer_name ?? ''} maxLength={120} required onChange={(e) => setQ({ ...q, customer_name: e.target.value, contact_id: null })} />
              {found.length > 0 && (
                <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {found.map((c) => <li key={c.id}><button type="button" className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => { setQ({ ...q, customer_name: c.name, customer_email: c.email, contact_id: c.id }); setFound([]); }}>{c.name} <span className="text-xs text-slate-400">{c.email}</span></button></li>)}
                </ul>
              )}
            </div>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Email</span><input type="email" className="input-field" value={q.customer_email ?? ''} onChange={(e) => setQ({ ...q, customer_email: e.target.value })} /></label>
            <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">What it’s for (optional)</span><input className="input-field" value={q.title ?? ''} maxLength={200} placeholder="e.g. New kitchen, supply and fit" onChange={(e) => setQ({ ...q, title: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Date</span><input type="date" className="input-field" value={q.issue_date ?? today()} onChange={(e) => setQ({ ...q, issue_date: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Valid until</span><input type="date" className="input-field" value={q.valid_until ?? ''} onChange={(e) => setQ({ ...q, valid_until: e.target.value || null })} /></label>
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
                    <td className="py-1 text-right">{!locked && items.length > 1 && <button type="button" aria-label="Remove line" className="text-slate-400 hover:text-rose-600" onClick={() => setQ({ ...q, items: items.filter((_, j) => j !== i) })}><Trash2 className="w-4 h-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!locked && <button type="button" className="text-sm text-sky-600 hover:underline inline-flex items-center gap-1" onClick={() => setQ({ ...q, items: [...items, { description: '', quantity: 1, unit_price: 0, tax_rate: settings?.default_tax_rate ?? 0 }] })}><Plus className="w-3.5 h-3.5" /> Add line</button>}

          <div className="flex justify-end">
            <dl className="text-sm w-64 space-y-1">
              <div className="flex justify-between items-center"><dt className="text-slate-500">Discount</dt><dd><input type="number" min={0} step="0.01" className="input-field !w-28 !py-1 text-sm text-right" value={q.discount ?? 0} aria-label="Discount" onChange={(e) => setQ({ ...q, discount: Number(e.target.value) })} /></dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd>{money(sum.subtotal, currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{money(sum.tax, currency)}</dd></div>
              <div className="flex justify-between font-bold text-base"><dt>Total</dt><dd>{money(sum.total, currency)}</dd></div>
            </dl>
          </div>
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Notes on the quote (scope, terms, what’s not included…)</span><textarea className="input-field" rows={3} maxLength={4000} value={q.notes ?? ''} onChange={(e) => setQ({ ...q, notes: e.target.value })} /></label>
        </fieldset>
        {locked && q.status === 'sent' && <p className="text-xs text-slate-500">Sent quotes can’t be changed. Make a new one if the price changes.</p>}
      </section>

      {(q.status === 'draft' || q.status === 'sent' || isNew) && (
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">{q.status === 'sent' ? 'Send again' : 'Send'}</h2>
          {isExpired(q as Quote) && <p className="text-xs text-amber-700">This quote has expired, so the customer can’t accept it. Make a new one with a later date.</p>}
          <textarea className="input-field" rows={2} maxLength={1000} placeholder="A short note in the email (optional)" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Email note" />
          <div className="flex items-center gap-2 flex-wrap">
            {!locked && <button type="button" className="btn-secondary text-sm" disabled={busy !== null} onClick={save}>{busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save draft</button>}
            <button type="button" className="btn-primary text-sm" disabled={busy !== null || !q.customer_email || isExpired(q as Quote)} onClick={send}>{busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {q.status === 'sent' ? 'Email again' : 'Send quote'}</button>
            {!q.customer_email && <span className="text-xs text-slate-500">Add the customer’s email to send it.</span>}
          </div>
        </section>
      )}

      {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.ok && <CheckCircle2 className="w-4 h-4 inline mr-1" />}{msg.text}</p>}

      {!isNew && q.id && (
        <div className="flex items-center gap-3 flex-wrap text-sm">
          {q.token && q.status !== 'draft' && (
            <>
              <a href={publicQuoteUrl(q.token)} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline inline-flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> Customer’s view</a>
              <button type="button" className="text-sky-600 hover:underline inline-flex items-center gap-1" onClick={async () => { await navigator.clipboard.writeText(publicQuoteUrl(q.token!)).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy link'}</button>
            </>
          )}
          {q.status === 'sent' && <button type="button" className="text-emerald-700 hover:underline" disabled={busy !== null} onClick={() => status('accepted')}>They said yes (by phone or in person)</button>}
          {q.status === 'sent' && <button type="button" className="text-slate-600 hover:underline" disabled={busy !== null} onClick={() => status('declined')}>Mark declined</button>}
          {(q.status === 'accepted' || q.status === 'declined') && !q.invoice_id && <button type="button" className="text-slate-600 hover:underline" onClick={() => status('sent')}>Undo answer</button>}
          {q.status === 'draft' && <button type="button" className="text-rose-600 hover:underline" onClick={async () => { if (confirm('Delete this draft?')) { const err = await deleteQuote(q.id!); if (!err) navigate('/quotes'); else setMsg({ ok: false, text: err }); } }}>Delete draft</button>}
          {q.contact_id && <Link to={`/customers/${q.contact_id}`} className="text-slate-600 hover:underline">Customer</Link>}
          {q.deal_id && <Link to="/deals" className="text-slate-600 hover:underline">Deal</Link>}
          {q.viewed_at && q.status === 'sent' && <span className="text-xs text-slate-500">Opened {new Date(q.viewed_at).toLocaleDateString()}</span>}
        </div>
      )}
    </div>
  );
}
