import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Filter, Loader2, Mail, Pencil, Play, Plus, Save, Trash2, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { money as fmtMoney } from '@/lib/deals';
import {
  RULES, SEGMENT_IDEAS, SOURCES, deleteSegment, describe, loadSegments, previewSegment, saveSegment, startWorkflowForSegment,
  type Preview, type Rules, type Segment,
} from '@/lib/segments';

/** Saved groups of customers: build with rules, see who's in, then email them or start a workflow. */
export function SegmentsPage() {
  const { location, can } = useLocationContext();
  const [segments, setSegments] = useState<Segment[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [counts, setCounts] = useState<Record<string, Preview>>({});
  const [editing, setEditing] = useState<{ id?: string; name: string; rules: Rules } | null>(null);
  const [starting, setStarting] = useState<Segment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locationId = location?.id;
  const currency = (location as { currency?: string } | null)?.currency ?? 'USD';
  const money = useCallback((n: number) => fmtMoney(n, currency), [currency]);

  const load = useCallback(async () => {
    if (!locationId) return;
    const list = await loadSegments(locationId);
    if (!list) { setMissing(true); return; }
    setSegments(list);
    // counts one by one, so a slow one doesn't hold up the list
    for (const s of list) previewSegment(locationId, s.rules).then((p) => setCounts((c) => ({ ...c, [s.id]: p }))).catch(() => {});
  }, [locationId]);
  useEffect(() => { load(); }, [load]);

  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Segments</h1><p className="text-sm text-slate-600 mt-1">Run migration 064 (segments) in the Supabase SQL editor, then reload.</p></div>;
  if (!segments || !locationId) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;

  const remove = async (s: Segment) => {
    if (!window.confirm(`Delete the segment “${s.name}”? Customers aren’t affected.`)) return;
    const err = await deleteSegment(s.id);
    if (err) setError(err); else load();
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Segments</h1>
          <p className="text-sm text-slate-500 mt-1">Saved groups of customers, like “spent over £500” or “no visit in 90 days”. They update by themselves. Email a segment from Campaigns, or start a workflow for it.</p>
        </div>
        <button type="button" className="btn-primary text-sm" onClick={() => setEditing({ name: '', rules: {} })}><Plus className="w-4 h-4" /> New segment</button>
      </div>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}

      {segments.length === 0 ? (
        <section className="card p-5 space-y-3">
          <p className="text-sm text-slate-600">No segments yet. Start from one of these:</p>
          <div className="flex gap-2 flex-wrap">
            {SEGMENT_IDEAS.map((i) => <button key={i.name} type="button" className="btn-secondary text-sm" onClick={() => setEditing({ name: i.name, rules: i.rules })}><Filter className="w-4 h-4" /> {i.name}</button>)}
          </div>
        </section>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {segments.map((s) => {
            const p = counts[s.id];
            return (
              <li key={s.id} className="p-4 flex items-start gap-3 flex-wrap">
                <div className="flex-1 min-w-[220px]">
                  <p className="text-sm font-semibold text-slate-900">{s.name}</p>
                  <p className="text-xs text-slate-500">{describe(s.rules, money)}</p>
                  <p className="text-xs text-slate-700 mt-1">{p ? <><Users className="w-3.5 h-3.5 inline -mt-0.5" /> {p.count} customer{p.count === 1 ? '' : 's'} · {p.emailable} can be emailed</> : <Loader2 className="w-3.5 h-3.5 animate-spin inline" />}</p>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  <Link to={`/contacts?segment=${s.id}`} className="btn-secondary !py-1 text-xs"><Users className="w-3.5 h-3.5" /> See them</Link>
                  {can('campaigns.send') && <Link to={`/campaigns?segment=${s.id}`} className="btn-secondary !py-1 text-xs"><Mail className="w-3.5 h-3.5" /> Email them</Link>}
                  {can('integrations.manage') && <button type="button" className="btn-secondary !py-1 text-xs" onClick={() => setStarting(s)}><Play className="w-3.5 h-3.5" /> Start a workflow</button>}
                  <button type="button" aria-label={`Edit ${s.name}`} className="p-1.5 text-slate-400 hover:text-slate-700" onClick={() => setEditing({ id: s.id, name: s.name, rules: s.rules })}><Pencil className="w-4 h-4" /></button>
                  <button type="button" aria-label={`Delete ${s.name}`} className="p-1.5 text-slate-400 hover:text-rose-600" onClick={() => remove(s)}><Trash2 className="w-4 h-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <SegmentEditor initial={editing} locationId={locationId} currency={currency} money={money} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {starting && <StartWorkflow segment={starting} locationId={locationId} count={counts[starting.id]?.count ?? null} onClose={() => setStarting(null)} />}
    </div>
  );
}

function SegmentEditor({ initial, locationId, currency, money, onClose, onSaved }: {
  initial: { id?: string; name: string; rules: Rules }; locationId: string; currency: string; money: (n: number) => string; onClose: () => void; onSaved: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [rules, setRules] = useState<Rules>(initial.rules);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState('');
  const unused = RULES.filter((r) => rules[r.key] === undefined);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      previewSegment(locationId, rules).then((p) => { if (live) { setPreview(p); setPreviewError(null); } }).catch((e) => live && setPreviewError(e.message));
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [rules, locationId]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const set = (k: keyof Rules, v: unknown) => setRules((r) => ({ ...r, [k]: v }));
  const drop = (k: keyof Rules) => setRules((r) => { const n = { ...r }; delete n[k]; return n; });
  const add = (k: string) => {
    const r = RULES.find((x) => x.key === k);
    if (!r) return;
    set(r.key, r.kind === 'bool' ? true : r.kind === 'tags' ? [] : r.kind === 'source' ? 'web_form' : r.unit === 'stars' ? 5 : r.unit === 'days' ? 90 : r.unit === 'money' ? 100 : 1);
    setAdding('');
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // empty tag rules mean nothing: leave them out
    const clean = Object.fromEntries(Object.entries(rules).filter(([, v]) => !(Array.isArray(v) && v.length === 0))) as Rules;
    setBusy(true);
    setError(null);
    const err = await saveSegment(locationId, { id: initial.id, name: name.trim(), rules: clean });
    setBusy(false);
    if (err) setError(err); else onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={initial.id ? 'Edit segment' : 'New segment'}>
      <form onSubmit={save} className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center"><h2 className="text-base font-bold text-slate-900 flex-1">{initial.id ? 'Edit segment' : 'New segment'}</h2><button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button></div>
        <input className="input-field" placeholder="Name, e.g. Lapsed VIPs" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-label="Segment name" />
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600">Customers who match all of these:</p>
          {Object.keys(rules).length === 0 && <p className="text-sm text-slate-500">No rules yet: every customer.</p>}
          {RULES.filter((r) => rules[r.key] !== undefined).map((r) => (
            <div key={r.key} className="flex items-center gap-2 flex-wrap rounded-lg bg-slate-50 px-3 py-2">
              <span className="text-sm text-slate-700 flex-1 min-w-[150px]">{r.label}</span>
              {r.kind === 'number' && (
                <span className="inline-flex items-center gap-1.5">
                  <input type="number" min={0} step={r.unit === 'money' ? '0.01' : '1'} max={r.unit === 'stars' ? 5 : undefined} className="input-field !w-28 !py-1 text-sm" value={rules[r.key] as number}
                    onChange={(e) => set(r.key, Math.max(0, Number(e.target.value) || 0))} aria-label={r.label} />
                  <span className="text-xs text-slate-500">{r.unit === 'money' ? currency : r.unit ?? ''}</span>
                </span>
              )}
              {r.kind === 'tags' && <input className="input-field !w-56 !py-1 text-sm" placeholder="vip, spring" value={(rules[r.key] as string[]).join(', ')}
                onChange={(e) => set(r.key, e.target.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20))} aria-label={r.label} />}
              {r.kind === 'source' && <select className="input-field !w-auto !py-1 text-sm" value={rules.lead_source} onChange={(e) => set('lead_source', e.target.value)} aria-label={r.label}>
                {Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
              {r.kind === 'bool' && <select className="input-field !w-auto !py-1 text-sm" value={String(rules[r.key])} onChange={(e) => set(r.key, e.target.value === 'true')} aria-label={r.label}>
                <option value="true">Yes</option><option value="false">No</option></select>}
              <button type="button" onClick={() => drop(r.key)} aria-label={`Remove “${r.label}”`} className="text-slate-400 hover:text-rose-600"><X className="w-4 h-4" /></button>
            </div>
          ))}
          {unused.length > 0 && (
            <select className="input-field !w-auto text-sm" value={adding} onChange={(e) => add(e.target.value)} aria-label="Add a rule">
              <option value="">+ Add a rule…</option>
              {unused.map((r) => <option key={r.key} value={r.key}>{r.label}{r.hint ? ` (${r.hint.toLowerCase()})` : ''}</option>)}
            </select>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 p-3 text-sm" aria-live="polite">
          {previewError ? <p className="text-rose-700">{previewError}</p> : !preview ? <Loader2 className="w-4 h-4 animate-spin text-slate-400" /> : (
            <>
              <p className="font-medium text-slate-900">{preview.count} customer{preview.count === 1 ? ' matches' : 's match'} <span className="font-normal text-slate-500">· {preview.emailable} can be emailed</span></p>
              <p className="text-xs text-slate-500 mt-0.5">{describe(rules, money)}</p>
              {preview.sample.length > 0 && <p className="text-xs text-slate-600 mt-1">e.g. {preview.sample.map((s) => s.name).join(', ')}{preview.count > preview.sample.length ? '…' : ''}</p>}
            </>
          )}
        </div>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary text-sm" disabled={busy || !name.trim()}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save segment</button>
        </div>
      </form>
    </div>
  );
}

function StartWorkflow({ segment, locationId, count, onClose }: { segment: Segment; locationId: string; count: number | null; onClose: () => void }) {
  const [workflows, setWorkflows] = useState<{ id: string; name: string; enabled: boolean }[] | null>(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    supabase.from('workflows').select('id, name, enabled').eq('location_id', locationId).order('name').then(({ data }) => setWorkflows((data ?? []) as { id: string; name: string; enabled: boolean }[]));
  }, [locationId]);
  const on = useMemo(() => (workflows ?? []).filter((w) => w.enabled), [workflows]);
  const start = async () => {
    if (!pick || !window.confirm(`Start this workflow for ${count ?? 'everyone in'} customer${count === 1 ? '' : 's'} in “${segment.name}”? Its emails and messages will go out to them.`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const n = await startWorkflowForSegment(pick, segment.id);
      setMsg({ ok: true, text: n ? `Started for ${n} customer${n === 1 ? '' : 's'}. People already in it, or who can’t re-enter, were skipped.` : 'Nobody new to start it for.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t start it' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Start a workflow">
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center"><h2 className="text-base font-bold text-slate-900 flex-1">Start a workflow for “{segment.name}”</h2><button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button></div>
        {!workflows ? <Loader2 className="w-4 h-4 animate-spin text-slate-400" /> : on.length === 0 ? (
          <p className="text-sm text-slate-600">No workflows are switched on. <Link to="/workflows" className="text-sky-600 hover:underline">Make or switch one on</Link> first.</p>
        ) : (
          <>
            <select className="input-field" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Workflow">
              <option value="">Choose a workflow…</option>
              {on.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <p className="text-xs text-slate-500">Up to 1,000 customers at a time. Each person starts at the first step.</p>
            <button type="button" className="btn-primary text-sm w-full" disabled={!pick || busy} onClick={start}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start</button>
          </>
        )}
        {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`} role="status">{msg.text}</p>}
      </div>
    </div>
  );
}
