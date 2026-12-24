import { supabase } from '@/lib/supabase';

// Website review widgets (migration 066). Each business can have several, each with its own code.

export type WidgetLayout = 'carousel' | 'grid' | 'list' | 'badge' | 'floating' | 'wall';
export type WidgetTheme = 'light' | 'dark' | 'auto';
export type WidgetPlatform = 'google' | 'facebook' | 'trustpilot' | 'yelp' | 'tripadvisor' | 'custom';

export interface WebsiteWidget {
  id: string;
  location_id: string;
  name: string;
  /** null = the business's first widget, which uses the business code */
  key: string | null;
  enabled: boolean;
  layout: WidgetLayout;
  theme: WidgetTheme;
  accent: string;
  min_rating: number;
  max_reviews: number;
  require_text: boolean;
  show_summary: boolean;
  platforms: WidgetPlatform[];
  include_videos: boolean;
  pinned: string[];
  hidden: string[];
  position: 'bottom-left' | 'bottom-right';
  title: string | null;
  updated_at?: string;
}

export type WidgetValues = Omit<WebsiteWidget, 'id' | 'location_id' | 'key' | 'updated_at'>;

export const NEW_WIDGET: WidgetValues = {
  name: 'Reviews widget', enabled: true, layout: 'carousel', theme: 'light', accent: '#0ea5e9', min_rating: 4, max_reviews: 9,
  require_text: true, show_summary: true, platforms: [], include_videos: false, pinned: [], hidden: [], position: 'bottom-left', title: null,
};

export const LAYOUTS: { key: WidgetLayout; label: string; hint: string }[] = [
  { key: 'carousel', label: 'Carousel', hint: 'A swipeable row. Great for home pages.' },
  { key: 'grid', label: 'Grid', hint: 'Cards in columns. A reviews page.' },
  { key: 'wall', label: 'Wall of love', hint: 'Reviews and video testimonials, stacked like a mosaic.' },
  { key: 'list', label: 'List', hint: 'One under another. Narrow spaces.' },
  { key: 'badge', label: 'Badge', hint: '“4.8★ 120 reviews” in a line. Headers, footers, product pages.' },
  { key: 'floating', label: 'Floating badge', hint: 'Sits in a corner of every page and opens your reviews.' },
];

export const PLATFORMS: { key: WidgetPlatform; label: string }[] = [
  { key: 'google', label: 'Google' }, { key: 'facebook', label: 'Facebook' }, { key: 'trustpilot', label: 'Trustpilot' },
  { key: 'yelp', label: 'Yelp' }, { key: 'tripadvisor', label: 'Tripadvisor' }, { key: 'custom', label: 'Added by hand' },
];

/** Ready-made starting points for a new widget. */
export const WIDGET_IDEAS: { label: string; values: Partial<WidgetValues> }[] = [
  { label: 'Home page carousel', values: { name: 'Home page carousel', layout: 'carousel', min_rating: 4, max_reviews: 9 } },
  { label: 'Floating badge on every page', values: { name: 'Floating badge', layout: 'floating', min_rating: 4, max_reviews: 12 } },
  { label: 'Wall of love with videos', values: { name: 'Wall of love', layout: 'wall', include_videos: true, min_rating: 5, max_reviews: 20, title: 'What our customers say' } },
  { label: 'Footer badge', values: { name: 'Footer badge', layout: 'badge' } },
];

const COLUMNS = 'id, location_id, name, key, enabled, layout, theme, accent, min_rating, max_reviews, require_text, show_summary, platforms, include_videos, pinned, hidden, position, title, updated_at';

/** null when migration 066 hasn't been run. */
export async function loadWidgets(locationId: string): Promise<WebsiteWidget[] | null> {
  const { data, error } = await supabase.from('website_widgets').select(COLUMNS).eq('location_id', locationId).order('created_at');
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return null;
    throw new Error(error.message);
  }
  return (data ?? []) as WebsiteWidget[];
}

/** Returns the saved widget, or an error message. */
export async function saveWidget(locationId: string, values: WidgetValues, id?: string): Promise<WebsiteWidget | string> {
  const row = { ...values, name: values.name.trim() || 'Reviews widget', title: values.title?.trim() || null };
  const res = id
    ? await supabase.from('website_widgets').update(row).eq('id', id).select(COLUMNS).single()
    : await supabase.from('website_widgets').insert({ ...row, location_id: locationId }).select(COLUMNS).single();
  if (res.error) return res.error.message;
  return res.data as WebsiteWidget;
}

export async function deleteWidget(id: string): Promise<string | null> {
  const { error } = await supabase.from('website_widgets').delete().eq('id', id);
  return error ? error.message : null;
}

/** A fresh code for a widget: the old snippet stops working. (The first widget uses the business code.) */
export async function newWidgetCode(id: string): Promise<WebsiteWidget | string> {
  // the database swaps any new value for a random one
  const res = await supabase.from('website_widgets').update({ key: '0'.repeat(32) }).eq('id', id).select(COLUMNS).single();
  if (res.error) return res.error.message;
  return res.data as WebsiteWidget;
}

export interface WidgetPayload {
  businessName: string;
  reviewLink: string | null;
  rating: number | null;
  total: number;
  showBranding: boolean;
  settings: Record<string, unknown>;
  reviews: { author: string; rating: number; content: string; date: string; platform: string }[];
  videos: { name: string; title: string | null; text: string | null; rating: number | null }[];
}

/** What the widget would show with these (unsaved) settings. */
export async function previewWidget(locationId: string, values: WidgetValues): Promise<WidgetPayload> {
  const { data, error } = await supabase.rpc('preview_website_widget', { p_location: locationId, p_settings: values });
  if (error) throw new Error(error.message);
  return data as WidgetPayload;
}

export interface PickableReview { id: string; author_name: string; rating: number; content: string; platform: string; review_date: string }

/** Recent reviews to pin or hide. */
export async function recentReviews(locationId: string, search = ''): Promise<PickableReview[]> {
  let q = supabase.from('reviews').select('id, author_name, rating, content, platform, review_date').eq('location_id', locationId)
    .order('review_date', { ascending: false }).limit(60);
  const s = search.trim().replace(/[%,()]/g, ' ');
  if (s) q = q.or(`author_name.ilike.%${s}%,content.ilike.%${s}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as PickableReview[];
}

/** The HTML a business pastes into their website. */
export function widgetSnippet(key: string) {
  const api = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reviews-widget`;
  return `<div class="reputation-engine-reviews" data-key="${key}"></div>
<script src="${window.location.origin}/widget.js" data-api="${api}" async></script>`;
}

type WidgetGlobal = { render: (host: HTMLElement, data: WidgetPayload) => void };
let loader: Promise<WidgetGlobal> | null = null;

/** Loads the real widget script once, for the live preview. */
export function loadWidgetScript(): Promise<WidgetGlobal> {
  const w = window as unknown as { ReputationEngineReviews?: WidgetGlobal };
  if (w.ReputationEngineReviews?.render) return Promise.resolve(w.ReputationEngineReviews);
  loader ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/widget.js';
    s.setAttribute('data-preview', '');
    s.onload = () => (w.ReputationEngineReviews?.render ? resolve(w.ReputationEngineReviews) : reject(new Error('Widget script didn’t load')));
    s.onerror = () => { loader = null; reject(new Error('Widget script didn’t load')); };
    document.head.appendChild(s);
  });
  return loader;
}
