import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileSignature, Loader2, Plus, Search } from 'lucide-react';
import { money } from '@/lib/deals';
import { isExpired, quoteBadge, quoteLabel, useQuotes } from '@/lib/quotes';

type Filter = 'all' | 'open' | 'accepted' | 'declined' | 'draft';

/** Quotes: send a price, the customer accepts online, turn it into an invoice. */
export function QuotesPage() {
  const { quotes, loading, missing } = useQuotes();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const shown = useMemo(() => quotes.filter((q) => {
    if (filter === 'open' && !(q.status === 'sent' && !isExpired(q))) return false;
    if (filter !== 'all' && filter !== 'open' && q.status !== filter) return false;
    const s = search.trim().toLowerCase();
    return !s || q.customer_name.toLowerCase().includes(s) || q.number.toLowerCase().includes(s) || q.title.toLowerCase().includes(s);
  }), [quotes, filter, search]);
  const open = quotes.filter((q) => q.status === 'sent' && !isExpired(q));
  const decided = quotes.filter((q) => q.status === 'accepted' || q.status === 'declined');
  const winRate = decided.length ? Math.round((decided.filter((q) => q.status === 'accepted').length / decided.length) * 100) : null;
  const currency = quotes[0]?.currency ?? 'USD';

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Quotes</h1><p className="text-sm text-slate-600 mt-1">Run migration 059 (quotes and revenue) in the Supabase SQL editor, then reload.</p></div>;

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Quotes</h1>
          <p className="text-sm text-slate-500 mt-1">Send a price the customer can accept online. Accepted quotes move their deal forward and become an invoice in one click.</p>
        </div>
        <Link to="/quotes/new" className="btn-primary text-sm"><Plus className="w-4 h-4" /> New quote</Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4"><p className="text-xs text-slate-500">Waiting for an answer</p><p className="text-xl font-bold text-slate-900">{money(open.reduce((s, q) => s + Number(q.total), 0), currency)}</p><p className="text-xs text-slate-500">{open.length} quote{open.length === 1 ? '' : 's'}</p></div>
        <div className="card p-4"><p className="text-xs text-slate-500">Accepted (all time)</p><p className="text-xl font-bold text-emerald-700">{money(quotes.filter((q) => q.status === 'accepted').reduce((s, q) => s + Number(q.total), 0), currency)}</p></div>
        <div className="card p-4"><p className="text-xs text-slate-500">Win rate</p><p className="text-xl font-bold text-slate-900">{winRate === null ? '—' : `${winRate}%`}</p><p className="text-xs text-slate-500">of quotes answered</p></div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {(['all', 'open', 'accepted', 'declined', 'draft'] as Filter[]).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm border ${filter === f ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}>
            {{ all: 'All', open: 'Waiting', accepted: 'Accepted', declined: 'Declined', draft: 'Drafts' }[f]}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
          <input className="input-field !pl-8 text-sm" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search quotes" />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500"><FileSignature className="w-8 h-8 mx-auto text-slate-300 mb-2" />{quotes.length ? 'No quotes match.' : 'No quotes yet.'}</div>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {shown.map((q) => (
            <li key={q.id}>
              <Link to={`/quotes/${q.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50 text-sm flex-wrap">
                <span className="font-medium text-slate-900 w-20 shrink-0">{q.number}</span>
                <span className="flex-1 min-w-[140px] truncate"><span className="text-slate-900">{q.customer_name}</span>{q.title && <span className="text-slate-500"> · {q.title}</span>}</span>
                <span className="text-xs text-slate-500">{q.valid_until && q.status === 'sent' ? `valid to ${new Date(`${q.valid_until}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</span>
                <span className="font-medium text-slate-900">{money(Number(q.total), q.currency)}</span>
                <span className={`text-xs rounded-full px-2 py-0.5 ${quoteBadge(q)}`}>{quoteLabel(q)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
