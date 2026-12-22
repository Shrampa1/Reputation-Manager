import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Loader2, Printer, XCircle } from 'lucide-react';
import { money } from '@/lib/deals';
import { loadPublicQuote, respondToQuote, type PublicQuote } from '@/lib/quotes';

/** The customer's quote, /quote/:token: read it, then accept (typing their name) or decline. */
export function PublicQuotePage() {
  const { token = '' } = useParams();
  const [qt, setQt] = useState<PublicQuote | null>(null);
  const [missing, setMissing] = useState(false);
  const [mode, setMode] = useState<'idle' | 'accept' | 'decline'>('idle');
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => loadPublicQuote(token)
    .then((x) => { setQt(x); setName((n) => n || x.customer.name); document.title = `Quote ${x.number} · ${x.business.name}`; })
    .catch(() => setMissing(true)), [token]);
  useEffect(() => {
    load();
  }, [load]);

  if (missing) return <p className="p-8 text-center text-slate-600">This quote isn’t available. The link may be incomplete.</p>;
  if (!qt) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
  const answer = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await respondToQuote(token, accept, name, reason);
      setMode('idle');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const canAnswer = qt.status === 'sent' && !qt.expired;

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 space-y-6 print:border-0">
        <header className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-lg font-bold text-slate-900">{qt.business.name}</p>
            {qt.business.address && <p className="text-xs text-slate-500">{qt.business.address}</p>}
            {qt.business.phone && <p className="text-xs text-slate-500">{qt.business.phone}</p>}
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-slate-900">Quote</p>
            <p className="text-sm text-slate-500">{qt.number}</p>
          </div>
        </header>

        {qt.status === 'accepted' && <p className="rounded-xl bg-emerald-50 text-emerald-800 px-4 py-3 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /> <span>Accepted{qt.acceptedName ? ` by ${qt.acceptedName}` : ''}{qt.respondedAt ? ` on ${fmt(qt.respondedAt)}` : ''}. Thank you! {qt.business.name} will be in touch.</span></p>}
        {qt.status === 'declined' && <p className="rounded-xl bg-slate-100 text-slate-600 px-4 py-3 text-sm">You declined this quote. Thanks for letting us know.</p>}
        {qt.expired && <p className="rounded-xl bg-amber-50 text-amber-800 px-4 py-3 text-sm">This quote expired on {fmt(qt.validUntil)}. Please contact {qt.business.name} for an updated one.</p>}

        {qt.title && <p className="text-base font-semibold text-slate-900">{qt.title}</p>}
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-xs text-slate-500">Prepared for</p><p className="font-medium text-slate-900">{qt.customer.name}</p>{qt.customer.address && <p className="text-slate-600">{qt.customer.address}</p>}</div>
          <div className="text-right"><p className="text-xs text-slate-500">Date</p><p>{fmt(qt.issueDate)}</p><p className="text-xs text-slate-500 mt-1">Valid until</p><p>{fmt(qt.validUntil)}</p></div>
        </div>

        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 border-b border-slate-200"><tr><th className="text-left py-2">Description</th><th className="text-right py-2">Qty</th><th className="text-right py-2">Price</th><th className="text-right py-2">Amount</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {qt.items.map((it, i) => (
              <tr key={i}><td className="py-2">{it.description}{Number(it.tax_rate) > 0 && <span className="text-xs text-slate-400"> (+{it.tax_rate}% tax)</span>}</td><td className="py-2 text-right">{it.quantity}</td><td className="py-2 text-right">{money(Number(it.unit_price), qt.currency)}</td><td className="py-2 text-right">{money(Number(it.quantity) * Number(it.unit_price), qt.currency)}</td></tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto w-60 text-sm space-y-1">
          {Number(qt.discount) > 0 && <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd>−{money(Number(qt.discount), qt.currency)}</dd></div>}
          <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd>{money(Number(qt.subtotal), qt.currency)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{money(Number(qt.tax), qt.currency)}</dd></div>
          <div className="flex justify-between text-lg font-bold border-t border-slate-200 pt-1"><dt>Total</dt><dd>{money(Number(qt.total), qt.currency)}</dd></div>
        </dl>
        {qt.notes && <p className="text-sm text-slate-600 whitespace-pre-line">{qt.notes}</p>}

        {canAnswer && (
          <div className="space-y-3 print:hidden border-t border-slate-100 pt-5">
            {mode === 'idle' && (
              <div className="flex gap-2 flex-wrap">
                <button type="button" className="flex-1 rounded-xl py-3 bg-emerald-600 text-white font-semibold flex items-center justify-center gap-2" onClick={() => setMode('accept')}><CheckCircle2 className="w-4 h-4" /> Accept quote</button>
                <button type="button" className="rounded-xl px-4 py-3 border border-slate-200 text-slate-700 text-sm font-medium flex items-center gap-2" onClick={() => setMode('decline')}><XCircle className="w-4 h-4" /> Decline</button>
              </div>
            )}
            {mode === 'accept' && (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); answer(true); }}>
                <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Your full name</span><input className="input-field" value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} /></label>
                <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="rounded border-slate-300 mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I accept this quote for {money(Number(qt.total), qt.currency)} from {qt.business.name}.</label>
                <div className="flex gap-2">
                  <button type="submit" disabled={busy || !agree || name.trim().length < 2} className="flex-1 rounded-xl py-3 bg-emerald-600 text-white font-semibold disabled:opacity-50 flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Confirm</button>
                  <button type="button" className="rounded-xl px-4 py-3 text-sm text-slate-600" onClick={() => setMode('idle')}>Back</button>
                </div>
              </form>
            )}
            {mode === 'decline' && (
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); answer(false); }}>
                <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Anything we should know? (optional)</span><textarea className="input-field" rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className="flex-1 rounded-xl py-3 bg-slate-800 text-white font-semibold disabled:opacity-50 flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Decline quote</button>
                  <button type="button" className="rounded-xl px-4 py-3 text-sm text-slate-600" onClick={() => setMode('idle')}>Back</button>
                </div>
              </form>
            )}
            {error && <p className="text-sm text-rose-700">{error}</p>}
          </div>
        )}
        {qt.footer && <p className="text-xs text-slate-400 whitespace-pre-line border-t border-slate-100 pt-3">{qt.footer}</p>}
        <button type="button" onClick={() => window.print()} className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1 print:hidden"><Printer className="w-3.5 h-3.5" /> Print or save as PDF</button>
      </div>
    </div>
  );
}
