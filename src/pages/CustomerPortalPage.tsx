import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarCheck, CalendarPlus, Check, ChevronRight, FileSignature, Gift, Loader2, Mail, MapPin, Phone, Receipt, Share2, Star } from 'lucide-react';
import { money } from '@/lib/deals';
import { referralUrl, shareLink } from '@/lib/referrals';
import { loadPortal, loadPortalBusiness, requestPortalLink, type Portal } from '@/lib/portal';

const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const BADGE = { good: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-800', bad: 'bg-rose-50 text-rose-700', quiet: 'bg-slate-100 text-slate-600', info: 'bg-sky-50 text-sky-700' };

/** The customer's own page, /my/:token: bookings, quotes and invoices, each opening its own page. */
export function CustomerPortalPage() {
  const { token = '' } = useParams();
  const [p, setP] = useState<Portal | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  const load = useCallback(() => {
    setState('loading');
    loadPortal(token)
      .then((x) => { setP(x); setState(x ? 'ready' : 'missing'); if (x) document.title = `My page · ${x.business.name}`; })
      .catch(() => setState('error'));
  }, [token]);
  useEffect(load, [load]);

  if (state === 'loading') return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  if (state === 'error') return <div className="p-8 text-center space-y-3"><p className="text-slate-600">We couldn’t load your page.</p><button type="button" className="btn-secondary text-sm" onClick={load}>Try again</button></div>;
  if (!p) return <p className="p-8 text-center text-slate-600">This link doesn’t work any more. Please ask the business for a new one.</p>;

  const when = (iso: string) => {
    const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' };
    try { return new Date(iso).toLocaleString(undefined, { ...opts, timeZone: p.timezone, timeZoneName: 'short' }); } catch { return new Date(iso).toLocaleString(undefined, opts); }
  };
  const now = Date.now();
  const upcoming = p.bookings.filter((b) => b.status === 'booked' && Date.parse(b.end) > now).sort((a, b) => a.start.localeCompare(b.start));
  const past = p.bookings.filter((b) => !upcoming.includes(b));
  const toPay = p.invoices.filter((i) => i.status !== 'paid');
  const toAnswer = p.quotes.filter((q) => q.status === 'sent');
  const older = [...p.quotes.filter((q) => q.status !== 'sent').map((q) => ({ kind: 'quote' as const, date: q.date, q })), ...p.invoices.filter((i) => i.status === 'paid').map((i) => ({ kind: 'invoice' as const, date: i.date, i }))]
    .sort((a, b) => b.date.localeCompare(a.date));
  const empty = !p.bookings.length && !p.quotes.length && !p.invoices.length;

  return (
    <div className="min-h-screen bg-slate-50 py-6 sm:py-10 px-4">
      <main className="max-w-2xl mx-auto space-y-5">
        <header className="space-y-1">
          <p className="text-sm font-semibold text-sky-700">{p.business.name}</p>
          <h1 className="text-2xl font-bold text-slate-900">Hi {p.customer.split(' ')[0]}</h1>
          {p.message && <p className="text-sm text-slate-600 whitespace-pre-line">{p.message}</p>}
        </header>
        {p.bookKey && <a href={`/book/${p.bookKey}`} className="btn-primary w-full sm:w-auto"><CalendarPlus className="w-4 h-4" /> Book an appointment</a>}

        {p.referral && <ReferCard referral={p.referral} business={p.business.name} />}

        {toPay.length > 0 && (
          <Section title="To pay">
            {toPay.map((i) => <Row key={i.token} href={`/i/${i.token}`} icon={Receipt} title={`Invoice ${i.number}`} detail={i.dueDate ? `Due ${fmtDay(i.dueDate)}` : `Sent ${fmtDay(i.date)}`} amount={money(Number(i.total), i.currency)} badge={i.status === 'overdue' ? ['Overdue', BADGE.bad] : ['To pay', BADGE.info]} />)}
          </Section>
        )}
        {toAnswer.length > 0 && (
          <Section title="Quotes waiting for your answer">
            {toAnswer.map((q) => <Row key={q.token} href={`/quote/${q.token}`} icon={FileSignature} title={q.title || `Quote ${q.number}`} detail={q.validUntil ? `Valid until ${fmtDay(q.validUntil)}` : fmtDay(q.date)} amount={money(Number(q.total), q.currency)} badge={['Review', BADGE.warn]} />)}
          </Section>
        )}
        {upcoming.length > 0 && (
          <Section title="Coming up">
            {upcoming.map((b) => <Row key={b.token} href={`/book/m/${b.token}`} icon={CalendarCheck} title={b.service} detail={when(b.start)} badge={['Change or cancel', BADGE.quiet]} />)}
          </Section>
        )}
        {past.length > 0 && (
          <Section title="Past appointments">
            {past.map((b) => <Row key={b.token} icon={CalendarCheck} title={b.service} detail={when(b.start)} badge={b.status === 'cancelled' ? ['Cancelled', BADGE.quiet] : b.status === 'no_show' ? ['Missed', BADGE.quiet] : ['Done', BADGE.good]} />)}
          </Section>
        )}
        {older.length > 0 && (
          <Section title="Paid invoices and earlier quotes">
            {older.map((o) => o.kind === 'invoice'
              ? <Row key={o.i.token} href={`/i/${o.i.token}`} icon={Receipt} title={`Invoice ${o.i.number}`} detail={fmtDay(o.date)} amount={money(Number(o.i.total), o.i.currency)} badge={['Paid', BADGE.good]} />
              : <Row key={o.q.token} href={`/quote/${o.q.token}`} icon={FileSignature} title={o.q.title || `Quote ${o.q.number}`} detail={fmtDay(o.date)} amount={money(Number(o.q.total), o.q.currency)} badge={o.q.status === 'accepted' ? ['Accepted', BADGE.good] : o.q.status === 'expired' ? ['Expired', BADGE.quiet] : ['Declined', BADGE.quiet]} />)}
          </Section>
        )}
        {empty && <div className="card p-8 text-center text-sm text-slate-500">Nothing here yet. Your bookings, quotes and invoices will show up on this page.</div>}

        <footer className="card p-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
          {p.business.phone && <a href={`tel:${p.business.phone}`} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="w-4 h-4" /> {p.business.phone}</a>}
          {p.business.address && <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 shrink-0" /> {p.business.address}</span>}
          {p.business.reviewLink && /^https?:\/\//.test(p.business.reviewLink) && <a href={p.business.reviewLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline"><Star className="w-4 h-4" /> Leave a review</a>}
          <span className="basis-full text-xs text-slate-400">This page is private to you. Please don’t share the link.</span>
        </footer>
      </main>
    </div>
  );
}

/** "Refer a friend": the customer's own link, shared from their phone. */
function ReferCard({ referral, business }: { referral: NonNullable<Portal['referral']>; business: string }) {
  const [done, setDone] = useState<string | null>(null);
  const url = referralUrl(referral.code);
  const share = async () => {
    const r = await shareLink(url, `I recommend ${business}${referral.friendOffer ? ` (you get ${referral.friendOffer})` : ''}:`);
    setDone(r === 'copied' ? 'Link copied' : r === 'shared' ? 'Thanks for sharing!' : null);
    setTimeout(() => setDone(null), 3000);
  };
  return (
    <section className="card p-4 space-y-2 border-violet-100 bg-violet-50/40">
      <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><Gift className="w-4 h-4 text-violet-600" /> Refer a friend</h2>
      <p className="text-sm text-slate-600">
        Share your link with friends{referral.friendOffer ? ` (they get ${referral.friendOffer})` : ''}.{referral.reward ? ` You get ${referral.reward} for each friend who becomes a customer.` : ''}
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" className="btn-primary text-sm" onClick={share}>{done ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />} {done ?? 'Share my link'}</button>
        {referral.count > 0 && <span className="text-xs text-slate-500">{referral.count} friend{referral.count === 1 ? '' : 's'} referred so far</span>}
      </div>
    </section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h2 className="text-sm font-semibold text-slate-700 mb-2">{title}</h2><ul className="card divide-y divide-slate-100 overflow-hidden">{children}</ul></section>;
}

function Row({ href, icon: Icon, title, detail, amount, badge }: { href?: string; icon: typeof Star; title: string; detail: string; amount?: string; badge: string[] }) {
  const body = (
    <>
      <Icon className="w-5 h-5 text-slate-400 shrink-0" />
      <span className="flex-1 min-w-0"><span className="block text-sm font-medium text-slate-900">{title}</span><span className="block text-xs text-slate-500">{detail}</span></span>
      <span className="text-right shrink-0">{amount && <span className="block text-sm font-semibold text-slate-900">{amount}</span>}<span className={`inline-block text-xs rounded-full px-2 py-0.5 ${badge[1]}`}>{badge[0]}</span></span>
      {href ? <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" /> : <span className="w-4 shrink-0" />}
    </>
  );
  return <li>{href ? <a href={href} className="flex items-center gap-3 p-4 hover:bg-slate-50">{body}</a> : <div className="flex items-center gap-3 p-4">{body}</div>}</li>;
}

/** "Email me my link", /my/b/:key: for the business's website or emails. */
export function PortalRequestPage() {
  const { key = '' } = useParams();
  const [name, setName] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadPortalBusiness(key).then((n) => { if (n) { setName(n); document.title = `My page · ${n}`; } else setMissing(true); }).catch(() => setMissing(true));
  }, [key]);

  if (missing) return <p className="p-8 text-center text-slate-600">This page isn’t available.</p>;
  if (!name) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try { await requestPortalLink(key, email); setSent(true); } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <main className="card p-6 sm:p-8 w-full max-w-sm space-y-4">
        <div><p className="text-sm font-semibold text-sky-700">{name}</p><h1 className="text-xl font-bold text-slate-900">Your bookings and invoices</h1></div>
        {sent ? (
          <div className="space-y-2" role="status"><Mail className="w-8 h-8 text-sky-600" /><p className="text-sm text-slate-700">If {email} is on file with {name}, we’ve emailed a link to your page. It can take a minute; check your spam folder too.</p><button type="button" className="text-sm text-sky-600 hover:underline" onClick={() => setSent(false)}>Use a different email</button></div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">The email you use with {name}</span><input type="email" className="input-field" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {error && <p className="text-sm text-rose-700">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Email me my link</button>
          </form>
        )}
      </main>
    </div>
  );
}
