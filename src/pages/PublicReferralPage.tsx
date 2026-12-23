import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, Gift, Loader2, Phone } from 'lucide-react';
import { joinReferral, loadReferralPage, type ReferralPage } from '@/lib/referrals';

/** A friend's page from a customer's referral link: /ref/:code */
export function PublicReferralPage() {
  const { code = '' } = useParams();
  const [page, setPage] = useState<ReferralPage | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error' | 'done'>('loading');
  const [f, setF] = useState({ name: '', email: '', phone: '', note: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setState('loading');
    loadReferralPage(code)
      .then((p) => { setPage(p); setState(p ? 'ready' : 'missing'); if (p) document.title = `${p.referrer} recommends ${p.business}`; })
      .catch(() => setState('error'));
  }, [code]);
  useEffect(load, [load]);

  if (state === 'loading') return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  if (state === 'error') return <div className="p-8 text-center space-y-3"><p className="text-slate-600">We couldn’t load this page.</p><button type="button" className="btn-secondary text-sm" onClick={load}>Try again</button></div>;
  if (state === 'missing' || !page) return <p className="p-8 text-center text-slate-600">This referral link isn’t active any more.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try { await joinReferral(code, f); setState('done'); } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 flex items-start sm:items-center justify-center">
      <main className="card w-full max-w-md p-6 sm:p-8 space-y-5">
        <header className="space-y-2">
          <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center"><Gift className="w-5 h-5" /></div>
          <h1 className="text-xl font-bold text-slate-900">{page.referrer} recommends {page.business}</h1>
          {page.friendOffer && <p className="text-sm font-medium text-violet-700 bg-violet-50 rounded-lg px-3 py-2">For you: {page.friendOffer}</p>}
          {page.message && <p className="text-sm text-slate-600 whitespace-pre-line">{page.message}</p>}
        </header>
        {state === 'done' ? (
          <div className="space-y-3" role="status">
            <p className="text-sm text-slate-700 flex items-start gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> Thanks! {page.business} will be in touch soon{page.referrer ? `, and ${page.referrer} gets the credit` : ''}.</p>
            {page.bookKey && <a href={`/book/${page.bookKey}?ref=${encodeURIComponent(`referral:${code.toUpperCase()}`)}`} className="btn-primary w-full"><CalendarPlus className="w-4 h-4" /> Book a time now</a>}
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="text-sm text-slate-600">Leave your details and {page.business} will get back to you.</p>
            <input className="input-field" placeholder="Your name" required maxLength={100} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Your name" />
            <input className="input-field" type="email" placeholder="Email" maxLength={254} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Email" />
            <input className="input-field" type="tel" placeholder="Phone" maxLength={40} autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Phone" />
            <textarea className="input-field" rows={2} placeholder="What can they help with? (optional)" maxLength={1000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="What can they help with?" />
            {/* left empty by people; bots fill it in */}
            <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-hidden="true" name="website" />
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy || (!f.email.trim() && !f.phone.trim())}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Send</button>
            <p className="text-xs text-slate-400">Add an email or a phone number so they can reach you.</p>
          </form>
        )}
        {page.phone && <a href={`tel:${page.phone}`} className="text-sm text-slate-600 inline-flex items-center gap-1.5 hover:underline"><Phone className="w-4 h-4" /> Or call {page.phone}</a>}
      </main>
    </div>
  );
}
