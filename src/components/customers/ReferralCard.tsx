import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Gift, Loader2, Share2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { getReferralCode, loadReferralSettings, referralUrl, shareLink } from '@/lib/referrals';

/** Customer page: their referral link and how many friends they've sent. Hidden while the program is off. */
export function ReferralCard({ contactId, name }: { contactId: string; name: string }) {
  const { location, can } = useLocationContext();
  const [url, setUrl] = useState<string | null>(null);
  const [counts, setCounts] = useState<{ sent: number; won: number } | null>(null);
  const [state, setState] = useState<'loading' | 'off' | 'ready' | 'error'>('loading');
  const [done, setDone] = useState<string | null>(null);
  const locationId = location?.id;
  const allowed = can('leads.manage');

  useEffect(() => {
    if (!locationId || !allowed) return;
    let live = true;
    (async () => {
      const s = await loadReferralSettings(locationId);
      if (!live) return;
      if (!s?.enabled) { setState('off'); return; }
      try {
        const [code, { data }] = await Promise.all([getReferralCode(contactId), supabase.from('referrals').select('status').eq('referrer_contact_id', contactId)]);
        if (!live) return;
        const rows = (data ?? []) as { status: string }[];
        setUrl(referralUrl(code));
        setCounts({ sent: rows.filter((r) => r.status !== 'not_a_fit').length, won: rows.filter((r) => r.status === 'won' || r.status === 'rewarded').length });
        setState('ready');
      } catch {
        if (live) setState('error');
      }
    })();
    return () => { live = false; };
  }, [locationId, allowed, contactId]);

  if (!allowed || state === 'loading' || state === 'off') return null;
  const act = async () => {
    if (!url) return;
    const r = await shareLink(url, `${name.split(' ')[0]}, here’s your referral link for ${location?.name ?? 'us'}:`);
    setDone(r === 'copied' ? 'Copied' : r === 'shared' ? 'Shared' : null);
    setTimeout(() => setDone(null), 2500);
  };
  return (
    <section className="card p-5 space-y-2">
      <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2"><Gift className="w-4 h-4 text-violet-600" /> Referrals</h2>
      {state === 'error' ? <p className="text-sm text-rose-700">Couldn’t load the referral link.</p> : (
        <>
          <p className="text-sm text-slate-600">{counts?.sent ? `${counts.sent} friend${counts.sent === 1 ? '' : 's'} referred, ${counts.won} won.` : 'No friends referred yet.'} <Link to="/referrals" className="text-sky-600 hover:underline">All referrals</Link></p>
          <p className="text-xs text-slate-500 break-all">{url}</p>
          <button type="button" className="btn-secondary text-sm" onClick={act} disabled={!url}>
            {done ? <Check className="w-4 h-4" /> : 'share' in navigator ? <Share2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {done ?? ('share' in navigator ? 'Share link' : 'Copy link')}
          </button>
        </>
      )}
      {state !== 'error' && !url && <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />}
    </section>
  );
}
