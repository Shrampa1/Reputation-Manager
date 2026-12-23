import { supabase } from '@/lib/supabase';

/** Referral program (migration 062, referrals function): /referrals, /ref/:code. */
export type ReferralStatus = 'new' | 'won' | 'rewarded' | 'not_a_fit';
export const REFERRAL_STATUS: Record<ReferralStatus, { label: string; badge: string }> = {
  new: { label: 'New', badge: 'bg-sky-50 text-sky-700' },
  won: { label: 'Won: reward due', badge: 'bg-amber-50 text-amber-800' },
  rewarded: { label: 'Rewarded', badge: 'bg-emerald-50 text-emerald-700' },
  not_a_fit: { label: 'Not a fit', badge: 'bg-slate-100 text-slate-600' },
};
export interface Referral {
  id: string; code: string; referrer_contact_id: string | null; referrer_name: string;
  friend_name: string; friend_email: string | null; friend_phone: string | null; note: string;
  lead_id: string | null; status: ReferralStatus; won_at: string | null; rewarded_at: string | null; created_at: string;
}
export interface ReferralSettings { enabled: boolean; reward: string; friend_offer: string; message: string }
export const EMPTY_REFERRAL_SETTINGS: ReferralSettings = { enabled: false, reward: '', friend_offer: '', message: '' };

export const referralUrl = (code: string) => `${window.location.origin}/ref/${code}`;
const api = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/referrals`;

/** null when migration 062 hasn't run. */
export async function loadReferralSettings(locationId: string): Promise<ReferralSettings | null> {
  const { data, error } = await supabase.from('referral_settings').select('enabled, reward, friend_offer, message').eq('location_id', locationId).maybeSingle();
  if (error) return null;
  return (data as ReferralSettings | null) ?? EMPTY_REFERRAL_SETTINGS;
}
export const saveReferralSettings = async (locationId: string, s: ReferralSettings) =>
  (await supabase.from('referral_settings').upsert({ location_id: locationId, enabled: s.enabled, reward: s.reward.trim(), friend_offer: s.friend_offer.trim(), message: s.message.trim(), updated_at: new Date().toISOString() })).error?.message ?? null;

export async function loadReferrals(locationId: string) {
  const { data, error } = await supabase.from('referrals')
    .select('id, code, referrer_contact_id, referrer_name, friend_name, friend_email, friend_phone, note, lead_id, status, won_at, rewarded_at, created_at')
    .eq('location_id', locationId).order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as Referral[];
}
export const setReferralStatus = async (id: string, status: ReferralStatus) => (await supabase.from('referrals').update({ status }).eq('id', id)).error?.message ?? null;
export const deleteReferral = async (id: string) => (await supabase.from('referrals').delete().eq('id', id)).error?.message ?? null;

/** A customer's code (made on first use). */
export async function getReferralCode(contactId: string) {
  const { data, error } = await supabase.rpc('referral_code', { p_contact: contactId });
  if (error) throw new Error(error.message);
  return data as string;
}

export type ReferralPage = { business: string; phone: string | null; website: string | null; referrer: string; friendOffer: string; message: string; bookKey: string | null };
/** null = wrong code or the program is off. */
export async function loadReferralPage(code: string): Promise<ReferralPage | null> {
  const r = await fetch(`${api()}?code=${encodeURIComponent(code)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Couldn’t load this page.');
  return r.json();
}
export async function joinReferral(code: string, f: { name: string; email: string; phone: string; note: string; website: string }) {
  const r = await fetch(api(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'join', code, ...f }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Something went wrong. Please try again.');
}

/** Opens the phone's share sheet; copies the link where there is none. Returns what happened. */
export async function shareLink(url: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try { await navigator.share({ text, url }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'failed'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
