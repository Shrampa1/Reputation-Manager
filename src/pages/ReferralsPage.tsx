import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Loader2, Save, Trash2, Trophy, Users } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { relativeTime } from '@/lib/activity';
import {
  REFERRAL_STATUS, deleteReferral, loadReferralSettings, loadReferrals, saveReferralSettings, setReferralStatus,
  type Referral, type ReferralSettings, type ReferralStatus,
} from '@/lib/referrals';

type Filter = 'all' | ReferralStatus;

/** The referral program: settings, every referral, and who refers the most. */
export function ReferralsPage() {
  const { location, can } = useLocationContext();
  const [settings, setSettings] = useState<ReferralSettings | null>(null);
  const [missing, setMissing] = useState(false);
  const [list, setList] = useState<Referral[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const locationId = location?.id;

  const load = useCallback(async () => {
    if (!locationId) return;
    const s = await loadReferralSettings(locationId);
    if (!s) { setMissing(true); return; }
    setSettings(s);
    try { setList(await loadReferrals(locationId)); } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t load referrals'); setList([]); }
  }, [locationId]);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => {
    const c = { all: 0, new: 0, won: 0, rewarded: 0, not_a_fit: 0 } as Record<Filter, number>;
    for (const r of list ?? []) { c.all++; c[r.status]++; }
    return c;
  }, [list]);
  const top = useMemo(() => {
    const by = new Map<string, { name: string; contact: string | null; total: number; won: number }>();
    for (const r of list ?? []) {
      if (r.status === 'not_a_fit') continue;
      const k = r.referrer_contact_id ?? r.referrer_name;
      const e = by.get(k) ?? { name: r.referrer_name, contact: r.referrer_contact_id, total: 0, won: 0 };
      e.total++;
      if (r.status === 'won' || r.status === 'rewarded') e.won++;
      by.set(k, e);
    }
    return [...by.values()].sort((a, b) => b.won - a.won || b.total - a.total).slice(0, 5);
  }, [list]);

  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Referrals</h1><p className="text-sm text-slate-600 mt-1">Run migration 062 (referrals) in the Supabase SQL editor, then reload.</p></div>;
  if (!settings || !list) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  const shown = filter === 'all' ? list : list.filter((r) => r.status === filter);

  const change = async (r: Referral, status: ReferralStatus) => {
    setList((l) => l?.map((x) => (x.id === r.id ? { ...x, status } : x)) ?? null);
    const err = await setReferralStatus(r.id, status);
    if (err) { setError(err); load(); }
  };
  const remove = async (r: Referral) => {
    if (!window.confirm(`Remove ${r.friend_name}’s referral? Their lead stays.`)) return;
    const err = await deleteReferral(r.id);
    if (err) setError(err); else setList((l) => l?.filter((x) => x.id !== r.id) ?? null);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Referrals</h1>
        <p className="text-sm text-slate-500 mt-1">Every customer gets a personal link to share. Friends who sign up through it come in as leads, credited to them. When a friend’s first invoice is paid, the referral is marked won so you can give the reward.</p>
      </div>
      {can('business.edit') && <SettingsCard settings={settings} locationId={location!.id} onSaved={setSettings} />}
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Friends signed up" value={counts.all - counts.not_a_fit} icon={Users} />
        <Stat label="Won: reward due" value={counts.won} icon={Gift} tone={counts.won ? 'text-amber-700' : undefined} />
        <Stat label="Rewarded" value={counts.rewarded} icon={Trophy} />
        <Stat label="Top referrer" text={top[0] ? `${top[0].name.split(' ')[0]} (${top[0].total})` : '—'} icon={Trophy} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 items-start">
        <section className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            {(['all', 'new', 'won', 'rewarded', 'not_a_fit'] as Filter[]).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm border ${filter === f ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}>
                {f === 'all' ? 'All' : REFERRAL_STATUS[f].label} ({counts[f]})
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500"><Gift className="w-8 h-8 mx-auto text-slate-300 mb-2" />{list.length ? 'Nothing here.' : settings.enabled ? 'No referrals yet. Send customers their link from their customer page, or turn on the customer portal so they see it there.' : 'Turn the program on above to start.'}</div>
          ) : (
            <ul className="card divide-y divide-slate-100">
              {shown.map((r) => (
                <li key={r.id} className="p-4 flex items-start gap-3 flex-wrap">
                  <div className="flex-1 min-w-[200px]">
                    <p className="text-sm font-medium text-slate-900">{r.friend_name} <span className="font-normal text-slate-500">referred by {r.referrer_contact_id ? <Link to={`/customers/${r.referrer_contact_id}`} className="hover:underline">{r.referrer_name}</Link> : r.referrer_name}</span></p>
                    <p className="text-xs text-slate-500">{[r.friend_email, r.friend_phone].filter(Boolean).join(' · ')} · {relativeTime(r.created_at)}</p>
                    {r.note && <p className="text-xs text-slate-600 mt-1 whitespace-pre-line">“{r.note}”</p>}
                  </div>
                  <select className={`text-xs rounded-full px-2 py-1 border-0 font-medium ${REFERRAL_STATUS[r.status].badge}`} value={r.status} onChange={(e) => change(r, e.target.value as ReferralStatus)} aria-label={`Status of ${r.friend_name}’s referral`}>
                    {(Object.keys(REFERRAL_STATUS) as ReferralStatus[]).map((s) => <option key={s} value={s}>{REFERRAL_STATUS[s].label}</option>)}
                  </select>
                  <button type="button" onClick={() => remove(r)} className="text-slate-300 hover:text-rose-600" aria-label={`Remove ${r.friend_name}’s referral`}><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="card p-4">
          <h2 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5"><Trophy className="w-4 h-4 text-amber-500" /> Top referrers</h2>
          {top.length === 0 ? <p className="text-xs text-slate-500">Nobody yet.</p> : (
            <ol className="space-y-2 text-sm">
              {top.map((t, i) => (
                <li key={`${t.contact ?? t.name}-${i}`} className="flex items-center gap-2">
                  <span className="w-5 text-slate-400">{i + 1}</span>
                  <span className="flex-1 truncate">{t.contact ? <Link to={`/customers/${t.contact}`} className="hover:underline">{t.name}</Link> : t.name}</span>
                  <span className="text-xs text-slate-500">{t.total} sent · {t.won} won</span>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, text, icon: Icon, tone }: { label: string; value?: number; text?: string; icon: typeof Gift; tone?: string }) {
  return <div className="card p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`text-xl font-bold mt-0.5 truncate ${tone ?? 'text-slate-900'}`}>{text ?? value}</p></div>;
}

function SettingsCard({ settings, locationId, onSaved }: { settings: ReferralSettings; locationId: string; onSaved: (s: ReferralSettings) => void }) {
  const [f, setF] = useState(settings);
  const [open, setOpen] = useState(!settings.enabled);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => setF(settings), [settings]);
  const save = async (next: ReferralSettings) => {
    setBusy(true);
    setMsg(null);
    const err = await saveReferralSettings(locationId, next);
    setBusy(false);
    if (err) { setMsg({ ok: false, text: err }); return; }
    onSaved({ ...next, reward: next.reward.trim(), friend_offer: next.friend_offer.trim(), message: next.message.trim() });
    setMsg({ ok: true, text: 'Saved' });
  };
  const dirty = JSON.stringify(f) !== JSON.stringify(settings);
  return (
    <section className="card p-5 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm font-semibold text-slate-900 flex-1">{settings.enabled ? 'The referral program is on' : 'The referral program is off'}</p>
        <button type="button" className="text-sm text-sky-600 hover:underline" onClick={() => setOpen(!open)}>{open ? 'Hide settings' : 'Settings'}</button>
        <button type="button" className={settings.enabled ? 'btn-secondary text-sm' : 'btn-primary text-sm'} disabled={busy} onClick={() => save({ ...f, enabled: !settings.enabled })}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} {settings.enabled ? 'Turn off' : 'Turn on'}</button>
      </div>
      {open && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">What the customer gets for each friend who becomes a customer</span><input className="input-field" maxLength={200} placeholder="e.g. £20 off your next visit" value={f.reward} onChange={(e) => setF({ ...f, reward: e.target.value })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">What the friend gets (shown on their page)</span><input className="input-field" maxLength={200} placeholder="e.g. 10% off your first job" value={f.friend_offer} onChange={(e) => setF({ ...f, friend_offer: e.target.value })} /></label>
          <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">A few words for the friend (optional)</span><textarea className="input-field" rows={2} maxLength={500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button type="button" className="btn-primary text-sm" disabled={busy || !dirty} onClick={() => save(f)}><Save className="w-4 h-4" /> Save</button>
            {msg && <span className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`} role="status">{msg.text}</span>}
            <span className="text-xs text-slate-500">Rewards are given by you (a discount, a voucher, cash…): the app keeps track of who’s due one.</span>
          </div>
        </div>
      )}
      {!open && msg && <span className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`} role="status">{msg.text}</span>}
    </section>
  );
}
