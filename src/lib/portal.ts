import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';

/** Customer portal (migration 061, customer-portal function): /my/:token and /my/b/:key. */
export type PortalBooking = { service: string; start: string; end: string; status: 'booked' | 'completed' | 'cancelled' | 'no_show'; token: string };
export type PortalQuote = { number: string; title: string; total: number; currency: string; date: string; validUntil: string | null; status: 'sent' | 'expired' | 'accepted' | 'declined'; token: string };
export type PortalInvoice = { number: string; total: number; currency: string; date: string; dueDate: string | null; status: 'sent' | 'overdue' | 'paid'; token: string };
export type Portal = {
  customer: string; message: string; bookKey: string | null; timezone: string;
  business: { name: string; phone: string | null; address: string | null; website: string | null; reviewLink: string | null };
  bookings: PortalBooking[]; quotes: PortalQuote[]; invoices: PortalInvoice[];
  /** Set when the business runs referrals (migration 062). */
  referral?: { code: string; reward: string; friendOffer: string; count: number } | null;
};
export interface PortalSettings { enabled: boolean; message: string }

const api = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/customer-portal`;
export const portalUrl = (token: string) => `${window.location.origin}/my/${token}`;
export const portalRequestUrl = (key: string) => `${window.location.origin}/my/b/${key}`;

/** null = wrong link or switched off; throws when it couldn't be loaded (worth trying again). */
export async function loadPortal(token: string): Promise<Portal | null> {
  const r = await fetch(`${api()}?token=${encodeURIComponent(token)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Couldn’t load your page.');
  return r.json();
}
export async function loadPortalBusiness(key: string): Promise<string | null> {
  const r = await fetch(`${api()}?business=${encodeURIComponent(key)}`);
  return r.ok ? ((await r.json()) as { name: string }).name : null;
}
export async function requestPortalLink(key: string, email: string) {
  const r = await fetch(api(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'request_link', key, email }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Something went wrong. Please try again.');
}

/** null when migration 061 hasn't run. */
export async function loadPortalSettings(locationId: string): Promise<PortalSettings | null> {
  const { data, error } = await supabase.from('portal_settings').select('enabled, message').eq('location_id', locationId).maybeSingle();
  if (error) return null;
  return (data as PortalSettings | null) ?? { enabled: false, message: '' };
}
export const savePortalSettings = async (locationId: string, s: PortalSettings) =>
  (await supabase.from('portal_settings').upsert({ location_id: locationId, enabled: s.enabled, message: s.message.trim(), updated_at: new Date().toISOString() })).error?.message ?? null;
export async function getPortalLink(contactId: string, reset = false) {
  const { data, error } = await supabase.rpc('portal_link', { p_contact: contactId, p_reset: reset });
  if (error) throw new Error(error.message);
  return portalUrl(data as string);
}
export const sendPortalLink = (contactId: string) => callFunction<{ emailed: boolean; emailError: string | null }>('customer-portal', { action: 'send_link', contact: contactId });
