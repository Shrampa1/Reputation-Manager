import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Loader2, Table2, BarChart3 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { money } from '@/lib/deals';

type Summary = {
  currency: string;
  months: { month: string; paid: number; invoiced: number }[];
  paid_this_month: number;
  paid_last_month: number;
  unpaid: { total: number; count: number };
  overdue: { total: number; count: number };
  other_currency_invoices: number;
  pipeline: { count: number; value: number; weighted: number; won_this_month: number; stages: { name: string; count: number; value: number; probability: number }[] } | null;
  quotes: { open_count: number; open_value: number; accepted_90d: number; declined_90d: number };
  sources: { source: string; revenue: number; customers: number }[];
  top_customers: { name: string; contact_id: string | null; revenue: number; invoices: number }[];
};

const SOURCE_LABEL: Record<string, string> = {
  web_chat: 'Website chat', web_form: 'Lead forms', booking: 'Bookings', facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp',
  phone: 'Phone', email: 'Email', google: 'Google', referral: 'Referral', walk_in: 'Walk-in', unknown: 'No lead on record',
};
const sourceLabel = (s: string) => SOURCE_LABEL[s] ?? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const monthLabel = (m: string, long = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short' });

/** Revenue: money in by month, what's owed, the deal pipeline and where paying customers come from. */
export function RevenuePage() {
  const { location } = useLocationContext();
  const [months, setMonths] = useState(12);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    if (!location) return;
    let live = true;
    setData(null);
    supabase.rpc('revenue_summary', { p_location: location.id, p_months: months }).then(({ data: d, error: e }) => {
      if (!live) return;
      if (e) setError(e.code === 'PGRST202' ? 'Run migration 059 (quotes and revenue) in the Supabase SQL editor, then reload.' : e.message);
      else setData(d as Summary);
    });
    return () => { live = false; };
  }, [location, months]);

  if (error) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Revenue</h1><p className="text-sm text-slate-600 mt-1">{error}</p></div>;
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  const c = data.currency;
  const change = data.paid_last_month > 0 ? Math.round(((data.paid_this_month - data.paid_last_month) / data.paid_last_month) * 100) : null;
  const decided = data.quotes.accepted_90d + data.quotes.declined_90d;
  const total = data.months.reduce((s, m) => s + Number(m.paid), 0);

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Revenue</h1>
          <p className="text-sm text-slate-500 mt-1">Paid invoices, what’s still owed, and the deals on the way. Amounts in {c}.</p>
        </div>
        <label className="text-sm flex items-center gap-2">
          <span className="text-slate-500">Show</span>
          <select className="input-field !w-auto text-sm" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[3, 6, 12, 24].map((n) => <option key={n} value={n}>Last {n} months</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Money in this month" value={money(data.paid_this_month, c)}
          note={change === null ? 'Nothing paid last month' : <span className="inline-flex items-center gap-0.5">{change >= 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}{Math.abs(change)}% vs last month</span>} />
        <Stat label="Still owed" value={money(data.unpaid.total, c)} note={`${data.unpaid.count} unpaid invoice${data.unpaid.count === 1 ? '' : 's'}`} link="/invoices" />
        <Stat label="Overdue" value={money(data.overdue.total, c)} link="/invoices"
          note={data.overdue.count ? <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="w-3.5 h-3.5" /> {data.overdue.count} past the due date</span> : 'Nothing overdue'} />
        <Stat label="Pipeline (likely)" value={money(data.pipeline?.weighted ?? 0, c)} note={`${money(data.pipeline?.value ?? 0, c)} in ${data.pipeline?.count ?? 0} open deals`} link="/deals" />
      </div>

      <section className="card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900 flex-1">Money in by month <span className="text-sm font-normal text-slate-500">· {money(total, c)} in total</span></h2>
          <button type="button" className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1" onClick={() => setAsTable(!asTable)} aria-pressed={asTable}>
            {asTable ? <><BarChart3 className="w-3.5 h-3.5" /> Chart</> : <><Table2 className="w-3.5 h-3.5" /> Table</>}
          </button>
        </div>
        {asTable ? (
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500 text-left"><tr><th className="py-1">Month</th><th className="py-1 text-right">Paid</th><th className="py-1 text-right">Invoiced</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{data.months.map((m) => <tr key={m.month}><td className="py-1.5">{monthLabel(m.month, true)}</td><td className="py-1.5 text-right">{money(Number(m.paid), c)}</td><td className="py-1.5 text-right text-slate-500">{money(Number(m.invoiced), c)}</td></tr>)}</tbody>
          </table>
        ) : <MonthBars months={data.months} currency={c} />}
        {data.other_currency_invoices > 0 && <p className="text-xs text-slate-500">{data.other_currency_invoices} invoice{data.other_currency_invoices === 1 ? ' is' : 's are'} in another currency and not counted here.</p>}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Where paying customers came from</h2>
          <p className="text-xs text-slate-500 -mt-2">By the first lead we have for each customer.</p>
          <HBars rows={data.sources.map((s) => ({ label: sourceLabel(s.source), value: Number(s.revenue), note: `${s.customers} customer${s.customers === 1 ? '' : 's'}` }))} currency={c} empty="No paid invoices in this period yet." />
        </section>
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Open deals by stage</h2>
          <HBars rows={(data.pipeline?.stages ?? []).map((s) => ({ label: s.name, value: Number(s.value), note: `${s.count} deal${s.count === 1 ? '' : 's'} · ${s.probability}% likely` }))} currency={c} empty="No open deals." keepZero />
          <p className="text-xs text-slate-500">Won this month: {money(data.pipeline?.won_this_month ?? 0, c)}</p>
        </section>
        <section className="card p-5 space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Quotes</h2>
          <p className="text-sm text-slate-700">{money(data.quotes.open_value, c)} waiting for an answer ({data.quotes.open_count} quote{data.quotes.open_count === 1 ? '' : 's'}).</p>
          <p className="text-sm text-slate-700">Last 90 days: {data.quotes.accepted_90d} accepted, {data.quotes.declined_90d} declined{decided ? ` (${Math.round((data.quotes.accepted_90d / decided) * 100)}% won)` : ''}.</p>
          <Link to="/quotes" className="text-sm text-sky-600 hover:underline">Open quotes</Link>
        </section>
        <section className="card p-5 space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Top customers</h2>
          {data.top_customers.length === 0 ? <p className="text-sm text-slate-500">No paid invoices in this period yet.</p> : (
            <ol className="divide-y divide-slate-100 text-sm">
              {data.top_customers.map((t, i) => (
                <li key={`${t.contact_id ?? t.name}-${i}`} className="flex items-center gap-3 py-2">
                  <span className="w-5 text-slate-400">{i + 1}</span>
                  <span className="flex-1 truncate">{t.contact_id ? <Link to={`/customers/${t.contact_id}`} className="text-slate-900 hover:underline">{t.name}</Link> : t.name}</span>
                  <span className="text-xs text-slate-500">{t.invoices} invoice{t.invoices === 1 ? '' : 's'}</span>
                  <span className="font-medium text-slate-900">{money(Number(t.revenue), c)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, note, link }: { label: string; value: string; note: React.ReactNode; link?: string }) {
  const body = (<><p className="text-xs text-slate-500">{label}</p><p className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">{value}</p><p className="text-xs text-slate-500 mt-0.5">{note}</p></>);
  return link ? <Link to={link} className="card p-4 hover:border-slate-300">{body}</Link> : <div className="card p-4">{body}</div>;
}

/** One series (money in), one axis; hover a bar for the month's numbers. */
function MonthBars({ months, currency }: { months: Summary['months']; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...months.map((m) => Number(m.paid)));
  const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / p) * p; })();
  const h = 200;
  return (
    <div className="relative">
      <div className="flex">
        <div className="flex flex-col justify-between text-[11px] text-slate-400 pr-2 text-right" style={{ height: h }}>
          <span>{money(nice, currency)}</span><span>{money(nice / 2, currency)}</span><span>0</span>
        </div>
        <div className="flex-1 min-w-0">
        <div className="relative" style={{ height: h }}>
          {[0, 0.5, 1].map((f) => <div key={f} className="absolute left-0 right-0 border-t border-slate-100" style={{ top: `${f * 100}%` }} />)}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {months.map((m, i) => (
              <div key={m.month} className="flex-1 h-full flex items-end justify-center cursor-default" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                tabIndex={0} aria-label={`${monthLabel(m.month, true)}: ${money(Number(m.paid), currency)} paid`}>
                <div className={`w-full max-w-[28px] rounded-t-[4px] ${hover === i ? 'bg-sky-700' : 'bg-sky-600'}`} style={{ height: `${(Number(m.paid) / nice) * 100}%`, minHeight: Number(m.paid) > 0 ? 2 : 0 }} />
              </div>
            ))}
          </div>
          {hover !== null && (
            <div className="absolute z-10 -top-2 pointer-events-none bg-white border border-slate-200 shadow-lg rounded-lg px-3 py-2 text-xs"
              style={{ left: `${((hover + 0.5) / months.length) * 100}%`, transform: `translateX(${hover > months.length / 2 ? '-100%' : '0'})` }}>
              <p className="font-semibold text-slate-900">{monthLabel(months[hover].month, true)}</p>
              <p className="text-slate-700">Paid: {money(Number(months[hover].paid), currency)}</p>
              <p className="text-slate-500">Invoiced: {money(Number(months[hover].invoiced), currency)}</p>
            </div>
          )}
        </div>
        <div className="flex gap-[2px] text-[11px] text-slate-400 mt-1">
          {/* narrow screens: every other month (every fourth over two years) so names stay whole */}
          {months.map((m, i) => <span key={m.month} className={`flex-1 w-0 flex justify-center whitespace-nowrap ${months.length > 12 ? (i % 4 ? 'invisible' : '') : months.length > 6 && i % 2 ? 'invisible sm:visible' : ''}`}>{monthLabel(m.month)}</span>)}
        </div>
        </div>
      </div>
    </div>
  );
}

/** Horizontal bars for one measure (magnitude), labelled with name and value. */
function HBars({ rows, currency, empty, keepZero }: { rows: { label: string; value: number; note: string }[]; currency: string; empty: string; keepZero?: boolean }) {
  const shown = keepZero ? rows : rows.filter((r) => r.value > 0);
  if (!shown.length) return <p className="text-sm text-slate-500">{empty}</p>;
  const max = Math.max(1, ...shown.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {shown.map((r) => (
        <li key={r.label} title={`${r.label}: ${money(r.value, currency)} · ${r.note}`}>
          <div className="flex items-baseline gap-2 text-sm"><span className="flex-1 truncate text-slate-700">{r.label}</span><span className="font-medium text-slate-900">{money(r.value, currency)}</span></div>
          <div className="h-2 rounded-full bg-slate-100 mt-1"><div className="h-2 rounded-full bg-sky-600" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <p className="text-[11px] text-slate-400 mt-0.5">{r.note}</p>
        </li>
      ))}
    </ul>
  );
}
