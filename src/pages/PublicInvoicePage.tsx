import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, Loader2, Printer } from 'lucide-react';
import { money } from '@/lib/deals';
import { invoicesApi, type PublicInvoice } from '@/lib/invoices';

/** E5: the customer's invoice, /i/:token. ?paid=1 when they come back from paying. */
export function PublicInvoicePage() {
  const { token = '' } = useParams();
  const [params] = useSearchParams();
  const [inv, setInv] = useState<PublicInvoice | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(params.get('paid') === '1');

  const load = useCallback(() => fetch(`${invoicesApi()}?token=${encodeURIComponent(token)}`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((x: PublicInvoice) => { setInv(x); document.title = `Invoice ${x.number} · ${x.business.name}`; return x; })
    .catch(() => { setMissing(true); return null; }), [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Back from paying: ask the provider a few times until the payment shows
  useEffect(() => {
    if (!checking) return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries++;
      const r = await fetch(invoicesApi(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'check', token }) }).then((x) => x.json()).catch(() => ({}));
      if (r.status === 'paid' || tries >= 6) {
        clearInterval(timer);
        setChecking(false);
        load();
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [checking, token, load]);

  if (missing) return <p className="p-8 text-center text-slate-600">This invoice isn’t available. The link may be incomplete.</p>;
  if (!inv) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(invoicesApi(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pay', token }) });
      const body = await res.json().catch(() => ({}));
      if (body.status === 'paid') { load(); return; }
      if (!res.ok || !body.url) throw new Error(body.error ?? 'Online payment isn’t available right now.');
      window.location.assign(body.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t start the payment');
      setBusy(false);
    }
  };
  const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 space-y-6 print:border-0">
        <header className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-lg font-bold text-slate-900">{inv.business.name}</p>
            {inv.business.address && <p className="text-xs text-slate-500">{inv.business.address}</p>}
            {inv.business.phone && <p className="text-xs text-slate-500">{inv.business.phone}</p>}
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-slate-900">Invoice</p>
            <p className="text-sm text-slate-500">{inv.number}</p>
          </div>
        </header>

        {inv.status === 'paid' && <p className="rounded-xl bg-emerald-50 text-emerald-800 px-4 py-3 text-sm flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Paid{inv.paidAt ? ` on ${fmt(inv.paidAt)}` : ''}. Thank you!</p>}
        {inv.status === 'void' && <p className="rounded-xl bg-slate-100 text-slate-600 px-4 py-3 text-sm">This invoice was cancelled.</p>}
        {checking && <p className="rounded-xl bg-sky-50 text-sky-800 px-4 py-3 text-sm flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Checking your payment…</p>}

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-xs text-slate-500">Billed to</p><p className="font-medium text-slate-900">{inv.customer.name}</p>{inv.customer.address && <p className="text-slate-600">{inv.customer.address}</p>}</div>
          <div className="text-right"><p className="text-xs text-slate-500">Issued</p><p>{fmt(inv.issueDate)}</p><p className="text-xs text-slate-500 mt-1">Due</p><p>{fmt(inv.dueDate)}</p></div>
        </div>

        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500 border-b border-slate-200"><tr><th className="text-left py-2">Description</th><th className="text-right py-2">Qty</th><th className="text-right py-2">Price</th><th className="text-right py-2">Amount</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {inv.items.map((it, i) => (
              <tr key={i}><td className="py-2">{it.description}{Number(it.tax_rate) > 0 && <span className="text-xs text-slate-400"> (+{it.tax_rate}% tax)</span>}</td><td className="py-2 text-right">{it.quantity}</td><td className="py-2 text-right">{money(Number(it.unit_price), inv.currency)}</td><td className="py-2 text-right">{money(Number(it.quantity) * Number(it.unit_price), inv.currency)}</td></tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto w-60 text-sm space-y-1">
          {Number(inv.discount) > 0 && <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd>−{money(Number(inv.discount), inv.currency)}</dd></div>}
          <div className="flex justify-between"><dt className="text-slate-500">Subtotal</dt><dd>{money(Number(inv.subtotal), inv.currency)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Tax</dt><dd>{money(Number(inv.tax), inv.currency)}</dd></div>
          <div className="flex justify-between text-lg font-bold border-t border-slate-200 pt-1"><dt>Total</dt><dd>{money(Number(inv.total), inv.currency)}</dd></div>
        </dl>

        {inv.notes && <p className="text-sm text-slate-600 whitespace-pre-line">{inv.notes}</p>}
        {inv.status === 'sent' && (
          <div className="space-y-2 print:hidden">
            {inv.canPay && (
              <button type="button" onClick={pay} disabled={busy || checking} className="w-full rounded-xl py-3 bg-sky-600 text-white font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />} Pay {money(Number(inv.total), inv.currency)}
              </button>
            )}
            {error && <p className="text-sm text-rose-700">{error}</p>}
          </div>
        )}
        {inv.paymentInstructions && inv.status === 'sent' && <div className="text-sm text-slate-600"><p className="text-xs font-semibold text-slate-500 mb-1">{inv.canPay ? 'Or pay by' : 'How to pay'}</p><p className="whitespace-pre-line">{inv.paymentInstructions}</p></div>}
        {inv.footer && <p className="text-xs text-slate-400 whitespace-pre-line border-t border-slate-100 pt-3">{inv.footer}</p>}
        <button type="button" onClick={() => window.print()} className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1 print:hidden"><Printer className="w-3.5 h-3.5" /> Print or save as PDF</button>
      </div>
    </div>
  );
}
