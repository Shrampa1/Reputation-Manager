import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { useLocationContext } from '@/context/LocationContext';

/** Video testimonials (E8): migration 056, the testimonials function, /t/:key and /t/w/:key. */
export type TStatus = 'uploading' | 'pending' | 'approved' | 'rejected';
export interface Testimonial {
  id: string; name: string; email: string | null; title: string | null; text: string | null; rating: number | null;
  duration_seconds: number | null; consent: boolean; status: TStatus; featured: boolean; contact_id: string | null; created_at: string;
}
export interface TSettings { enabled: boolean; title: string; prompts: string[]; max_seconds: number; thank_you: string; notify_email: string | null }
export const DEFAULT_T_SETTINGS: TSettings = {
  enabled: false, title: 'Share your experience', prompts: ['What did we help you with?', 'How was it working with us?', 'Would you recommend us, and why?'],
  max_seconds: 60, thank_you: 'Thank you! Your video means a lot to us.', notify_email: null,
};

export const testimonialsApi = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/testimonials`;
export const recordUrl = (key: string) => `${window.location.origin}/t/${key}`;
export const wallUrl = (key: string) => `${window.location.origin}/t/w/${key}`;
export const wallSnippet = (key: string) => `<iframe src="${wallUrl(key)}?embed=1" title="Video testimonials" style="width:100%;min-height:520px;border:0;" loading="lazy"></iframe>`;

export function useTestimonials() {
  const { location } = useLocationContext();
  const [items, setItems] = useState<Testimonial[]>([]);
  const [settings, setSettings] = useState<TSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    if (!location) return;
    const [t, s] = await Promise.all([
      supabase.from('testimonials').select('id, name, email, title, text, rating, duration_seconds, consent, status, featured, contact_id, created_at').eq('location_id', location.id).neq('status', 'uploading').order('created_at', { ascending: false }).limit(200),
      supabase.from('testimonial_settings').select('enabled, title, prompts, max_seconds, thank_you, notify_email').eq('location_id', location.id).maybeSingle(),
    ]);
    if (t.error?.code === '42P01') { setMissing(true); setLoading(false); return; }
    setItems((t.data ?? []) as Testimonial[]);
    setSettings((s.data as TSettings | null) ?? DEFAULT_T_SETTINGS);
    setLoading(false);
  }, [location]);
  useEffect(() => {
    load();
  }, [load]);
  return { items, settings, loading, missing, reload: load };
}

export async function saveTSettings(locationId: string, s: TSettings) {
  const { error } = await supabase.from('testimonial_settings').upsert({ location_id: locationId, ...s, prompts: s.prompts.map((p) => p.trim()).filter(Boolean).slice(0, 5) });
  return error?.message ?? null;
}
export const updateTestimonial = async (id: string, patch: Partial<Pick<Testimonial, 'status' | 'featured' | 'title'>>) =>
  (await supabase.from('testimonials').update(patch).eq('id', id)).error?.message ?? null;
export const deleteTestimonial = async (id: string) => (await supabase.from('testimonials').delete().eq('id', id)).error?.message ?? null;
export const playUrl = (id: string) => callFunction<{ url: string | null }>('testimonials', { action: 'play', id });

export type WallItem = { id: string; name: string; title: string | null; text: string | null; rating: number | null; duration: number | null; featured: boolean; url: string | null };
export const loadWall = async (key: string, limit = 12) => {
  const r = await fetch(`${testimonialsApi()}?wall=${encodeURIComponent(key)}&limit=${limit}`);
  if (!r.ok) throw new Error('Not available');
  return (await r.json()) as { businessName: string; testimonials: WallItem[] };
};
