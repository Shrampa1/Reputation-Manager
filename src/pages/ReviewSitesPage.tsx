import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ExternalLink, Loader2, RefreshCw, Search, Star, Trash2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { relativeTime } from '@/lib/activity';
import { PlatformIcon } from '@/components/ui/PlatformIcon';

type Platform = 'yelp' | 'trustpilot' | 'tripadvisor';
type Source = { id: string; platform: Platform; external_id: string; name: string | null; url: string | null; rating: number | null; review_count: number | null; enabled: boolean; last_synced_at: string | null; last_error: string | null };
type Listing = { id: string; name: string; address: string | null; url: string | null; rating: number | null; count: number | null };
const SITES: { id: Platform; name: string; hint: string; gives: string }[] = [
  { id: 'yelp', name: 'Yelp', hint: 'Business name', gives: 'Rating, total and the 3 newest review excerpts (Yelp’s limit)' },
  { id: 'trustpilot', name: 'Trustpilot', hint: 'Your website, e.g. example.com', gives: 'TrustScore, total and recent reviews' },
  { id: 'tripadvisor', name: 'TripAdvisor', hint: 'Business name', gives: 'Rating, total and the 5 newest reviews (TripAdvisor’s limit)' },
];
const rs = <T,>(body: Record<string, unknown>) => callFunction<T>('review-sources', body);

/** E7: Yelp, Trustpilot and TripAdvisor reviews next to Google and Facebook. */
export function ReviewSitesPage() {
  const { location, can } = useLocationContext();
  const canEdit = can('business.edit');
  const [sources, setSources] = useState<Source[] | null>(null);
  const [setup, setSetup] = useState<Record<Platform, boolean> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!location) return;
    const { data, error } = await supabase.from('review_sources').select('id, platform, external_id, name, url, rating, review_count, enabled, last_synced_at, last_error').eq('location_id', location.id);
    setSources(error ? [] : ((data ?? []) as Source[]));
    if (error?.code === '42P01') setMsg({ ok: false, text: 'Run migration 055 (review sources) in the Supabase SQL editor first.' });
  }, [location]);
  useEffect(() => {
    load();
    rs<{ sites: Record<Platform, boolean> }>({ action: 'status' }).then((r) => setSetup(r.sites)).catch(() => setSetup(null));
  }, [load]);

  const sync = async () => {
    setBusy('sync');
    setMsg(null);
    try {
      const r = await rs<Record<string, { added?: number; error?: string; skipped?: string }>>({ action: 'sync' });
      const parts = Object.entries(r).map(([p, x]) => `${SITES.find((s) => s.id === p)?.name}: ${x.error ?? x.skipped ?? `${x.added ?? 0} new`}`);
      setMsg({ ok: true, text: parts.join(' · ') || 'Nothing to sync.' });
      load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Sync failed' });
    } finally {
      setBusy(null);
    }
  };

  if (!sources) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Review sites</h1>
          <p className="text-sm text-slate-500 mt-1">Bring in reviews from Yelp, Trustpilot and TripAdvisor. They appear in <Link to="/reviews" className="text-sky-600 hover:underline">Reviews</Link> with Google and Facebook, update every 6 hours, and can start workflows (e.g. alert on a 1★).</p>
        </div>
        {sources.length > 0 && <button type="button" className="btn-secondary text-sm" disabled={busy !== null} onClick={sync}>{busy === 'sync' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Sync now</button>}
      </div>
      {msg && <p className={`text-sm ${msg.ok ? 'text-slate-600' : 'text-rose-700'}`}>{msg.text}</p>}
      <div className="space-y-3">
        {SITES.map((site) => (
          <SiteCard key={site.id} site={site} source={sources.find((s) => s.platform === site.id) ?? null} available={setup ? setup[site.id] : null} canEdit={canEdit} onChanged={load} />
        ))}
      </div>
    </div>
  );
}

function SiteCard({ site, source, available, canEdit, onChanged }: { site: (typeof SITES)[number]; source: Source | null; available: boolean | null; canEdit: boolean; onChanged: () => void }) {
  const { location } = useLocationContext();
  const [q, setQ] = useState(site.id === 'trustpilot' ? '' : location?.name ?? '');
  const [results, setResults] = useState<Listing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try { setResults((await rs<{ results: Listing[] }>({ action: 'search', platform: site.id, query: q })).results); }
    catch (err) { setError(err instanceof Error ? err.message : 'Search failed'); }
    finally { setBusy(false); }
  };
  const pick = async (l: Listing) => {
    setBusy(true);
    setError(null);
    try {
      const r = await rs<{ added: number; error?: string }>({ action: 'add', platform: site.id, external_id: l.id, name: l.name, url: l.url });
      if (r.error) setError(r.error);
      setResults(null);
      setChanging(false);
      onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t add it'); }
    finally { setBusy(false); }
  };

  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <PlatformIcon platform={site.id} size="md" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900">{site.name}</p>
          {source ? (
            <p className="text-xs text-slate-500">
              {source.name ?? source.external_id}
              {source.rating !== null && <> · <Star className="w-3 h-3 inline text-amber-400 fill-amber-400" /> {Number(source.rating).toFixed(1)}</>}
              {source.review_count !== null && ` · ${source.review_count} reviews`}
              {source.last_synced_at && ` · updated ${relativeTime(source.last_synced_at)}`}
            </p>
          ) : <p className="text-xs text-slate-500">{site.gives}</p>}
        </div>
        {source?.url && <a href={source.url} target="_blank" rel="noreferrer" className="text-xs text-sky-600 hover:underline inline-flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Open</a>}
        {source && canEdit && <button type="button" className="text-xs text-sky-600 hover:underline" onClick={() => setChanging(!changing)}>Change</button>}
        {source && canEdit && (
          <button type="button" aria-label={`Remove ${site.name}`} className="text-slate-400 hover:text-rose-600" onClick={async () => { if (confirm(`Stop syncing ${site.name}? Reviews already imported stay.`)) { await supabase.from('review_sources').delete().eq('id', source.id); onChanged(); } }}>
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {source?.last_error && <p className="text-xs text-rose-700 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> {source.last_error}</p>}
      {available === false && !source && <p className="text-xs text-amber-700">Not available yet: the app owner needs to add the {site.name} API key in Supabase secrets.</p>}
      {canEdit && available !== false && (!source || changing) && (
        <form onSubmit={find} className="space-y-2">
          <div className="flex gap-2">
            <input className="input-field text-sm flex-1" placeholder={site.hint} value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Find on ${site.name}`} />
            <button type="submit" className="btn-secondary text-sm" disabled={busy || q.trim().length < 2}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Find</button>
          </div>
          {results && (results.length === 0 ? <p className="text-xs text-slate-500">Nothing found. Try a shorter name or add the town.</p> : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {results.map((l) => (
                <li key={l.id} className="p-2 flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0"><span className="font-medium">{l.name}</span>{l.address && <span className="text-xs text-slate-500"> · {l.address}</span>}{l.rating !== null && <span className="text-xs text-slate-500"> · {l.rating}★{l.count ? ` (${l.count})` : ''}</span>}</span>
                  <button type="button" className="btn-primary !py-1 text-xs" disabled={busy} onClick={() => pick(l)}>This is us</button>
                </li>
              ))}
            </ul>
          ))}
          {error && <p className="text-xs text-rose-700">{error}</p>}
        </form>
      )}
    </section>
  );
}
