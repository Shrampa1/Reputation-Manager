import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, Copy, ExternalLink, Loader2, Play, Save, Star, Trash2, Video, X } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { relativeTime } from '@/lib/activity';
import {
  deleteTestimonial, playUrl, recordUrl, saveTSettings, updateTestimonial, useTestimonials, wallSnippet, wallUrl,
  type TSettings, type Testimonial,
} from '@/lib/testimonials';

/** E8: collect video testimonials, approve them, show them on the website and in funnels. */
export function TestimonialsPage() {
  const { location, can } = useLocationContext();
  const canEdit = can('business.edit');
  const { items, settings, loading, missing, reload } = useTestimonials();
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing || !settings || !location) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Video testimonials</h1><p className="text-sm text-slate-600 mt-1">Run migration 056 (video testimonials) in the Supabase SQL editor, then reload.</p></div>;
  const shown = items.filter((t) => t.status === filter);
  const counts = { pending: items.filter((t) => t.status === 'pending').length, approved: items.filter((t) => t.status === 'approved').length, rejected: items.filter((t) => t.status === 'rejected').length };

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Video testimonials</h1>
        <p className="text-sm text-slate-500 mt-1">Send happy customers your link; they record a short video on their phone. Approve the best ones to show them on your website and in funnels.</p>
      </div>
      <SettingsCard settings={settings} canEdit={canEdit} publicKey={location.public_key ?? ''} onSaved={reload} />
      <div className="flex gap-2">
        {(['pending', 'approved', 'rejected'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-sm border ${filter === f ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}>
            {{ pending: 'To review', approved: 'Approved', rejected: 'Rejected' }[f]} ({counts[f]})
          </button>
        ))}
      </div>
      {shown.length === 0 ? <div className="card p-8 text-center text-sm text-slate-500"><Video className="w-8 h-8 mx-auto text-slate-300 mb-2" />Nothing here yet.</div> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {shown.map((t) => <Card key={t.id} t={t} canEdit={canEdit} onChanged={reload} />)}
        </div>
      )}
    </div>
  );
}

function Card({ t, canEdit, onChanged }: { t: Testimonial; canEdit: boolean; onChanged: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else onChanged();
  };
  return (
    <article className="card overflow-hidden">
      <div className="aspect-[9/12] bg-slate-900 flex items-center justify-center">
        {url ? <video src={url} controls autoPlay playsInline className="w-full h-full object-contain" /> : (
          <button type="button" className="text-white flex flex-col items-center gap-1" onClick={async () => setUrl((await playUrl(t.id)).url)}><Play className="w-10 h-10" /><span className="text-xs">{t.duration_seconds ? `${t.duration_seconds}s` : 'Play'}</span></button>
        )}
      </div>
      <div className="p-3 space-y-1.5">
        <p className="text-sm font-semibold text-slate-900">{t.name}{t.rating ? <span className="text-amber-500 ml-1">{'★'.repeat(t.rating)}</span> : null}</p>
        {t.title && <p className="text-sm text-slate-700">“{t.title}”</p>}
        {t.text && <p className="text-xs text-slate-600">{t.text}</p>}
        <p className="text-[11px] text-slate-400">{relativeTime(t.created_at)}{t.contact_id && <> · <Link to={`/customers/${t.contact_id}`} className="hover:underline">customer</Link></>}{!t.consent && ' · didn’t agree to it being shown publicly'}</p>
        {canEdit && (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {t.status !== 'approved' && t.consent && <button type="button" disabled={busy} className="btn-primary !py-1 text-xs" onClick={() => act(() => updateTestimonial(t.id, { status: 'approved' }))}><Check className="w-3.5 h-3.5" /> Approve</button>}
            {t.status === 'approved' && <button type="button" disabled={busy} className="btn-secondary !py-1 text-xs" onClick={() => act(() => updateTestimonial(t.id, { featured: !t.featured }))}><Star className={`w-3.5 h-3.5 ${t.featured ? 'fill-amber-400 text-amber-400' : ''}`} /> {t.featured ? 'Featured' : 'Feature'}</button>}
            {t.status !== 'rejected' && <button type="button" disabled={busy} className="btn-secondary !py-1 text-xs" onClick={() => act(() => updateTestimonial(t.id, { status: 'rejected' }))}><X className="w-3.5 h-3.5" /> {t.status === 'approved' ? 'Hide' : 'Reject'}</button>}
            <button type="button" aria-label="Delete" className="ml-auto text-slate-400 hover:text-rose-600" onClick={() => { if (confirm('Delete this video for good?')) act(() => deleteTestimonial(t.id)); }}><Trash2 className="w-4 h-4" /></button>
          </div>
        )}
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    </article>
  );
}

function SettingsCard({ settings, canEdit, publicKey, onSaved }: { settings: TSettings; canEdit: boolean; publicKey: string; onSaved: () => void }) {
  const { location } = useLocationContext();
  const [f, setF] = useState(settings);
  const [open, setOpen] = useState(!settings.enabled);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => setF(settings), [settings]);
  const copy = async (id: string, text: string) => { await navigator.clipboard.writeText(text).catch(() => {}); setCopied(id); setTimeout(() => setCopied(null), 2000); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    setSaving(true);
    const err = await saveTSettings(location.id, f);
    setSaving(false);
    setMsg(err ?? 'Saved');
    if (!err) onSaved();
  };
  return (
    <section className="card p-5 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="text-sm font-semibold text-slate-900 flex-1 flex items-center gap-1.5">{settings.enabled ? <><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Collecting videos</> : 'Switched off'}</p>
        {settings.enabled && publicKey && (
          <>
            <button type="button" className="btn-secondary text-sm" onClick={() => copy('link', recordUrl(publicKey))}>{copied === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy recording link</button>
            <a className="btn-secondary text-sm" href={wallUrl(publicKey)} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" /> Testimonial wall</a>
          </>
        )}
        {canEdit && <button type="button" className="text-sm text-sky-600 hover:underline" onClick={() => setOpen(!open)}>{open ? 'Close settings' : 'Settings'}</button>}
      </div>
      {settings.enabled && publicKey && (
        <div className="space-y-1">
          <p className="text-xs text-slate-500">Show approved videos on your website with this code, or add the “Video testimonials” block to a funnel. Tip: use <code>{'{{testimonial_link}}'}</code> in a workflow email after a job.</p>
          <div className="flex gap-2 items-start">
            <pre className="flex-1 p-2 rounded-lg bg-slate-900 text-slate-100 text-[11px] whitespace-pre-wrap break-all">{wallSnippet(publicKey)}</pre>
            <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => copy('embed', wallSnippet(publicKey))}>{copied === 'embed' ? 'Copied' : 'Copy'}</button>
          </div>
        </div>
      )}
      {open && canEdit && (
        <form onSubmit={save} className="space-y-3 pt-2 border-t border-slate-100">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="rounded border-slate-300" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Collect video testimonials</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Page title</span><input className="input-field" value={f.title} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Longest video</span>
              <select className="input-field" value={f.max_seconds} onChange={(e) => setF({ ...f, max_seconds: Number(e.target.value) })}>{[30, 45, 60, 90, 120, 180].map((s) => <option key={s} value={s}>{s} seconds</option>)}</select></label>
            <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">Questions to answer (one per line, up to 5)</span>
              <textarea className="input-field" rows={3} value={f.prompts.join('\n')} onChange={(e) => setF({ ...f, prompts: e.target.value.split('\n').slice(0, 5) })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Thank-you message</span><input className="input-field" value={f.thank_you} maxLength={300} onChange={(e) => setF({ ...f, thank_you: e.target.value })} /></label>
            <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Email me new videos (optional)</span><input type="email" className="input-field" value={f.notify_email ?? ''} onChange={(e) => setF({ ...f, notify_email: e.target.value || null })} /></label>
          </div>
          <div className="flex items-center gap-3"><button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>{msg && <span className="text-xs text-slate-500">{msg}</span>}</div>
        </form>
      )}
    </section>
  );
}
