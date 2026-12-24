import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Code2, Copy, EyeOff, LayoutGrid, Loader2, Monitor, Pencil, Pin, Plus, RefreshCw, Save, Search, Smartphone, Star, Trash2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import {
  LAYOUTS, NEW_WIDGET, PLATFORMS, WIDGET_IDEAS, deleteWidget, loadWidgetScript, loadWidgets, newWidgetCode, previewWidget, recentReviews, saveWidget,
  widgetSnippet, type PickableReview, type WebsiteWidget, type WidgetPayload, type WidgetValues,
} from '@/lib/websiteWidgets';

const WHERE: [string, string][] = [
  ['Shopify', 'Online Store → Themes → Customize → Add section → Custom Liquid, then paste.'],
  ['WordPress', 'Edit the page → add a “Custom HTML” block, then paste.'],
  ['Wix', 'Add → Embed code → Embed HTML, then paste.'],
  ['Squarespace', 'Edit the page → add a “Code” block, then paste.'],
  ['Anything else', 'Paste it into the page’s HTML where the reviews should appear. A floating badge can go anywhere, e.g. the footer.'],
];

const layoutLabel = (l: string) => LAYOUTS.find((x) => x.key === l)?.label ?? l;
const pick = (w: WebsiteWidget): WidgetValues => ({
  name: w.name, enabled: w.enabled, layout: w.layout, theme: w.theme, accent: w.accent, min_rating: w.min_rating, max_reviews: w.max_reviews,
  require_text: w.require_text, show_summary: w.show_summary, platforms: w.platforms ?? [], include_videos: w.include_videos,
  pinned: w.pinned ?? [], hidden: w.hidden ?? [], position: w.position, title: w.title,
});

/** Reputation → Website widgets: show your best reviews on your own website, as many widgets as you need. */
export function WebsiteWidgetsPage() {
  const { location } = useLocationContext();
  const [widgets, setWidgets] = useState<WebsiteWidget[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState<{ widget?: WebsiteWidget; values: WidgetValues } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const locationId = location?.id;
  const businessKey = (location as { public_key?: string } | null)?.public_key ?? '';

  const load = useCallback(async () => {
    if (!locationId) return;
    try {
      const list = await loadWidgets(locationId);
      if (!list) setMissing(true); else setWidgets(list);
    } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t load widgets'); }
  }, [locationId]);
  useEffect(() => { load(); }, [load]);

  const keyOf = (w: WebsiteWidget) => w.key ?? businessKey;
  const copy = async (w: WebsiteWidget) => {
    try { await navigator.clipboard.writeText(widgetSnippet(keyOf(w))); setCopied(w.id); setTimeout(() => setCopied(null), 2000); }
    catch { setError('Couldn’t copy. Open the widget and select the code yourself.'); }
  };
  const remove = async (w: WebsiteWidget) => {
    if (!window.confirm(`Delete “${w.name}”? It disappears from any website it’s on.`)) return;
    const err = await deleteWidget(w.id);
    if (err) setError(err); else load();
  };

  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Website widgets</h1><p className="text-sm text-slate-600 mt-1">Run migration 066 (review widgets) in the Supabase SQL editor, then reload.</p></div>;
  if (!widgets || !locationId) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;

  if (editing) {
    return (
      <WidgetEditor
        locationId={locationId}
        widget={editing.widget}
        initial={editing.values}
        businessKey={businessKey}
        onDone={(saved) => { if (saved) setWidgets((ws) => ws && (ws.some((w) => w.id === saved.id) ? ws.map((w) => (w.id === saved.id ? saved : w)) : [...ws, saved])); }}
        onBack={() => { setEditing(null); load(); }}
      />
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Website widgets</h1>
          <p className="text-sm text-slate-500 mt-1">Show your best reviews on your own website or online store. Paste the code once; new reviews appear by themselves.</p>
        </div>
        <button type="button" className="btn-primary text-sm" onClick={() => setEditing({ values: { ...NEW_WIDGET } })}><Plus className="w-4 h-4" /> New widget</button>
      </div>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}

      {widgets.length === 0 ? (
        <section className="card p-5 space-y-3">
          <p className="text-sm text-slate-600">No widgets yet. Start from one of these:</p>
          <div className="flex gap-2 flex-wrap">
            {WIDGET_IDEAS.map((i) => (
              <button key={i.label} type="button" className="btn-secondary text-sm" onClick={() => setEditing({ values: { ...NEW_WIDGET, ...i.values } })}>
                <LayoutGrid className="w-4 h-4" /> {i.label}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <ul className="space-y-3">
          {widgets.map((w) => (
            <li key={w.id} className="card p-4 flex items-start gap-3 flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <p className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                  {w.name}
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${w.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{w.enabled ? 'On' : 'Off'}</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {layoutLabel(w.layout)} · {w.min_rating === 1 ? 'all ratings' : w.min_rating === 5 ? '5★ only' : `${w.min_rating}★ and up`}
                  {w.platforms?.length ? ` · ${w.platforms.map((p) => PLATFORMS.find((x) => x.key === p)?.label ?? p).join(', ')}` : ''}
                  {w.pinned?.length ? ` · ${w.pinned.length} pinned` : ''}{w.include_videos && w.layout === 'wall' ? ' · with videos' : ''}
                  {w.key === null ? ' · uses your business code' : ''}
                </p>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => copy(w)}>
                  {copied === w.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied === w.id ? 'Copied' : 'Copy code'}
                </button>
                <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => setEditing({ widget: w, values: pick(w) })}><Pencil className="w-3.5 h-3.5" /> Edit</button>
                <button type="button" className="p-1.5 text-slate-400 hover:text-rose-600" aria-label={`Delete ${w.name}`} onClick={() => remove(w)}><Trash2 className="w-4 h-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">The overall rating counts every review on the chosen platforms, including ones a widget doesn’t show.</p>
    </div>
  );
}

function WidgetEditor({ locationId, widget: initialWidget, initial, businessKey, onDone, onBack }: {
  locationId: string; widget?: WebsiteWidget; initial: WidgetValues; businessKey: string;
  onDone: (w: WebsiteWidget) => void; onBack: () => void;
}) {
  const [widget, setWidget] = useState<WebsiteWidget | undefined>(initialWidget);
  const [v, setV] = useState<WidgetValues>(initial);
  const [saved, setSaved] = useState<string>(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop');
  const [payload, setPayload] = useState<WidgetPayload | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const set = <K extends keyof WidgetValues>(k: K, val: WidgetValues[K]) => setV((x) => ({ ...x, [k]: val }));
  const dirty = JSON.stringify(v) !== saved;

  // live preview: what the widget would show with these settings, drawn by the real widget script
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      previewWidget(locationId, v)
        .then((p) => { if (live) { setPayload(p); setPreviewError(null); } })
        .catch((e) => live && setPreviewError(e instanceof Error ? e.message : 'Preview failed'));
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [locationId, v]);
  useEffect(() => {
    if (!payload || !host.current) return;
    const el = host.current;
    loadWidgetScript().then((w) => w.render(el, payload)).catch((e) => setPreviewError(e.message));
  }, [payload, device]);

  const save = async () => {
    setBusy(true); setStatus(null);
    const res = await saveWidget(locationId, v, widget?.id);
    setBusy(false);
    if (typeof res === 'string') { setStatus({ kind: 'error', text: res }); return; }
    setWidget(res); setV(pick(res)); setSaved(JSON.stringify(pick(res))); onDone(res);
    setStatus({ kind: 'ok', text: widget ? 'Saved. Websites show the change within 5 minutes.' : 'Widget created. Copy the code below into your website.' });
  };
  const rotate = async () => {
    if (!widget?.key || !window.confirm('Make a new code? The old code stops working on any website it’s pasted on, until you paste the new one.')) return;
    const res = await newWidgetCode(widget.id);
    if (typeof res === 'string') setStatus({ kind: 'error', text: res }); else { setWidget(res); onDone(res); setStatus({ kind: 'ok', text: 'New code made. Paste it into your website.' }); }
  };
  const key = widget ? widget.key ?? businessKey : '';
  const snippet = key ? widgetSnippet(key) : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(snippet); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the code is shown, they can select it */ }
  };
  const togglePin = (id: string) => setV((x) => ({ ...x, pinned: x.pinned.includes(id) ? x.pinned.filter((p) => p !== id) : [...x.pinned, id], hidden: x.hidden.filter((h) => h !== id) }));
  const toggleHide = (id: string) => setV((x) => ({ ...x, hidden: x.hidden.includes(id) ? x.hidden.filter((h) => h !== id) : [...x.hidden, id], pinned: x.pinned.filter((p) => p !== id) }));

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onBack(); }} className="btn-secondary !py-1.5 text-sm"><ArrowLeft className="w-4 h-4" /> Widgets</button>
        <h1 className="flex-1 text-xl font-bold text-slate-900 truncate">{widget ? v.name || 'Widget' : 'New widget'}</h1>
        {status && <p role={status.kind === 'error' ? 'alert' : 'status'} className={`text-sm ${status.kind === 'error' ? 'text-rose-700' : 'text-emerald-700'}`}>{status.text}</p>}
        <button type="button" className="btn-primary text-sm" disabled={busy || (!dirty && !!widget)} onClick={save}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {widget ? 'Save' : 'Create widget'}</button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-5 items-start">
        <section className="card p-5 space-y-4" aria-label="Widget settings">
          <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="ww-name" className="block text-sm font-medium text-slate-700 mb-1.5">Name (only you see it)</label>
              <input id="ww-name" className="input-field" maxLength={60} value={v.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 pb-2.5">
              <input type="checkbox" checked={v.enabled} onChange={(e) => set('enabled', e.target.checked)} className="rounded border-slate-300" /> On
            </label>
          </div>

          <div>
            <p className="block text-sm font-medium text-slate-700 mb-1.5">Layout</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Layout">
              {LAYOUTS.map((l) => (
                <button key={l.key} type="button" role="radio" aria-checked={v.layout === l.key} onClick={() => set('layout', l.key)}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${v.layout === l.key ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <span className="block text-sm font-semibold text-slate-900">{l.label}</span>
                  <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{l.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {v.layout === 'floating' && (
            <div>
              <label htmlFor="ww-pos" className="block text-sm font-medium text-slate-700 mb-1.5">Corner</label>
              <select id="ww-pos" className="input-field" value={v.position} onChange={(e) => set('position', e.target.value as WidgetValues['position'])}>
                <option value="bottom-left">Bottom left (keeps clear of chat buttons)</option>
                <option value="bottom-right">Bottom right</option>
              </select>
            </div>
          )}
          {v.layout === 'wall' && (
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={v.include_videos} onChange={(e) => set('include_videos', e.target.checked)} className="rounded border-slate-300 mt-0.5" />
              <span>Include video testimonials<span className="block text-xs text-slate-500">Approved videos whose customers agreed to be shown, featured ones first.</span></span>
            </label>
          )}
          {v.layout !== 'badge' && (
            <div>
              <label htmlFor="ww-title" className="block text-sm font-medium text-slate-700 mb-1.5">Heading <span className="font-normal text-slate-400">(optional)</span></label>
              <input id="ww-title" className="input-field" maxLength={80} placeholder="What our customers say" value={v.title ?? ''} onChange={(e) => set('title', e.target.value || null)} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ww-theme" className="block text-sm font-medium text-slate-700 mb-1.5">Theme</label>
              <select id="ww-theme" className="input-field" value={v.theme} onChange={(e) => set('theme', e.target.value as WidgetValues['theme'])}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="auto">Match the visitor</option>
              </select>
            </div>
            <div>
              <label htmlFor="ww-accent" className="block text-sm font-medium text-slate-700 mb-1.5">Your colour</label>
              <input id="ww-accent" type="color" value={v.accent} onChange={(e) => set('accent', e.target.value)} className="h-[42px] w-full rounded-xl border border-slate-200 p-1 cursor-pointer" />
            </div>
            <div>
              <label htmlFor="ww-min" className="block text-sm font-medium text-slate-700 mb-1.5">Show reviews</label>
              <select id="ww-min" className="input-field" value={v.min_rating} onChange={(e) => set('min_rating', Number(e.target.value))}>
                <option value={5}>5 stars only</option>
                <option value={4}>4 stars and up</option>
                <option value={3}>3 stars and up</option>
                <option value={1}>All reviews</option>
              </select>
            </div>
            <div>
              <label htmlFor="ww-max" className="block text-sm font-medium text-slate-700 mb-1.5">How many</label>
              <select id="ww-max" className="input-field" value={v.max_reviews} onChange={(e) => set('max_reviews', Number(e.target.value))}>
                {[3, 6, 9, 12, 20, 30, 50].map((n) => <option key={n} value={n}>Up to {n}</option>)}
              </select>
            </div>
          </div>

          <fieldset>
            <legend className="block text-sm font-medium text-slate-700 mb-1.5">From</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate-700">
              <label className="flex items-center gap-2"><input type="checkbox" checked={v.platforms.length === 0} onChange={() => set('platforms', [])} className="rounded border-slate-300" /> Everywhere</label>
              {PLATFORMS.map((p) => (
                <label key={p.key} className="flex items-center gap-2">
                  <input type="checkbox" checked={v.platforms.includes(p.key)} className="rounded border-slate-300"
                    onChange={(e) => set('platforms', e.target.checked ? [...v.platforms, p.key] : v.platforms.filter((x) => x !== p.key))} /> {p.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1.5 text-sm text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" checked={v.require_text} onChange={(e) => set('require_text', e.target.checked)} className="rounded border-slate-300" /> Only reviews with written comments</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={v.show_summary} onChange={(e) => set('show_summary', e.target.checked)} className="rounded border-slate-300" /> Show the overall rating</label>
          </div>
        </section>

        <div className="space-y-5 min-w-0">
          <section className="card p-4 space-y-3" aria-label="Preview">
            <div className="flex items-center gap-2">
              <p className="flex-1 text-sm font-semibold text-slate-900">Live preview</p>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Preview size">
                <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')} className={`px-2 py-1 rounded-md text-xs inline-flex items-center gap-1 ${device === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}><Monitor className="w-3.5 h-3.5" /> Computer</button>
                <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')} className={`px-2 py-1 rounded-md text-xs inline-flex items-center gap-1 ${device === 'phone' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}><Smartphone className="w-3.5 h-3.5" /> Phone</button>
              </div>
            </div>
            {previewError && <p className="text-sm text-rose-700" role="alert">{previewError}</p>}
            {/* the transform keeps a floating badge inside this box instead of the app's corner */}
            <div className={`relative mx-auto rounded-xl border border-slate-200 overflow-auto ${v.theme === 'dark' ? 'bg-slate-900' : 'bg-slate-50'} ${device === 'phone' ? 'w-[375px] max-w-full' : 'w-full'}`}
              style={{ transform: 'translateZ(0)', height: v.layout === 'badge' ? 140 : 520 }}>
              <div className="p-4"><div ref={host} key={device} /></div>
              {payload && payload.reviews.length === 0 && (payload.videos?.length ?? 0) === 0 && v.layout !== 'badge' && v.layout !== 'floating' && (
                <p className="px-4 text-sm text-slate-500">No reviews match these settings yet. Try “All reviews” or more platforms.</p>
              )}
            </div>
            {v.layout === 'wall' && v.include_videos && <p className="text-xs text-slate-400">Videos show as ▶ here; on your website they play.</p>}
          </section>

          <HandPick locationId={locationId} pinned={v.pinned} hidden={v.hidden} onPin={togglePin} onHide={toggleHide} />

          <section className="card p-4 space-y-3" aria-label="Code for your website">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Code2 className="w-4 h-4" /> Code for your website</p>
              {snippet && (
                <div className="flex gap-2">
                  {widget?.key && <button type="button" onClick={rotate} className="btn-secondary !py-1.5 text-xs"><RefreshCw className="w-3.5 h-3.5" /> New code</button>}
                  <button type="button" onClick={copy} className="btn-secondary !py-1.5 text-xs">{copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy code'}</button>
                </div>
              )}
            </div>
            {snippet ? (
              <>
                <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap break-all">{snippet}</pre>
                {widget?.key === null && <p className="text-xs text-slate-500">This is your first widget: it uses your business code, so code you pasted before keeps working.</p>}
                <details className="text-xs text-slate-500">
                  <summary className="cursor-pointer text-sky-600 hover:underline w-fit">Where do I paste it?</summary>
                  <ul className="mt-2 space-y-1">{WHERE.map(([n, how]) => <li key={n}><span className="font-semibold text-slate-700">{n}:</span> {how}</li>)}</ul>
                </details>
              </>
            ) : (
              <p className="text-sm text-slate-500">Create the widget to get its code.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function HandPick({ locationId, pinned, hidden, onPin, onHide }: { locationId: string; pinned: string[]; hidden: string[]; onPin: (id: string) => void; onHide: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [reviews, setReviews] = useState<PickableReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      recentReviews(locationId, search).then((r) => live && setReviews(r)).catch((e) => live && setError(e.message));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [locationId, search]);

  return (
    <section className="card p-4 space-y-3" aria-label="Pick reviews">
      <div>
        <p className="text-sm font-semibold text-slate-900">Pick your favourites</p>
        <p className="text-xs text-slate-500">Pinned reviews always show first, in the order you pin them. Hidden ones never show.{pinned.length || hidden.length ? ` ${pinned.length} pinned · ${hidden.length} hidden.` : ''}</p>
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
        <input className="input-field !pl-9" placeholder="Search reviews" aria-label="Search reviews" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      {!reviews ? <Loader2 className="w-5 h-5 text-slate-400 animate-spin mx-auto" /> : reviews.length === 0 ? <p className="text-sm text-slate-500">No reviews found.</p> : (
        <ul className="divide-y divide-slate-100 max-h-[320px] overflow-auto -mx-1 px-1">
          {reviews.map((r) => {
            const isPinned = pinned.includes(r.id);
            const isHidden = hidden.includes(r.id);
            return (
              <li key={r.id} className={`py-2.5 flex items-start gap-3 ${isHidden ? 'opacity-50' : ''}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900 flex items-center gap-1.5">
                    {r.author_name}
                    <span className="inline-flex items-center text-amber-500 text-xs" aria-label={`${r.rating} stars`}>{r.rating}<Star className="w-3 h-3 fill-current" /></span>
                    <span className="text-xs text-slate-400 capitalize">{r.platform === 'custom' ? 'added by hand' : r.platform}</span>
                  </p>
                  <p className="text-xs text-slate-500 line-clamp-2">{r.content || <em>No written comment</em>}</p>
                </div>
                <button type="button" aria-pressed={isPinned} onClick={() => onPin(r.id)} className={`shrink-0 inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border ${isPinned ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <Pin className="w-3.5 h-3.5" /> {isPinned ? `Pinned #${pinned.indexOf(r.id) + 1}` : 'Pin'}
                </button>
                <button type="button" aria-pressed={isHidden} onClick={() => onHide(r.id)} className={`shrink-0 inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border ${isHidden ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <EyeOff className="w-3.5 h-3.5" /> {isHidden ? 'Hidden' : 'Hide'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
