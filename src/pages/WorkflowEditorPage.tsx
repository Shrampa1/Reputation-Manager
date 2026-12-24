import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Sparkles, X, ChevronDown, ChevronUp, Clock, Copy, GitBranch, Loader2, Mail, MessageCircle, Plus, Save, Send, Star, Tag, Trash2, Zap,
} from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { relativeTime } from '@/lib/activity';
import {
  CONDITIONS, STEP_TYPES, TRIGGERS, allSteps, cancelRun, deleteWorkflow, loadRuns, loadWorkflow, newId, newStep, saveWorkflow, sendTest, startFor,
  type StepType, type WfRun, type WfStep, type Workflow,
} from '@/lib/workflows';

type StageOpt = { id: string; label: string };
const ICON: Partial<Record<StepType, typeof Mail>> = { send_email: Mail, wait: Clock, if: GitBranch, send_whatsapp: MessageCircle, add_tag: Tag, remove_tag: Tag, review_request: Star };

/** E4: build one workflow, see who's in it. */
export function WorkflowEditorPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { location } = useLocationContext();
  const [wf, setWf] = useState<Workflow | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [stages, setStages] = useState<StageOpt[]>([]);
  const [tab, setTab] = useState<'build' | 'runs'>('build');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // a draft just made by the AI builder: what it did and what to check
  const routerState = useLocation().state as { ai?: { summary: string; notes: string[]; prompt: string } } | null;
  const [ai, setAi] = useState(routerState?.ai ?? null);

  useEffect(() => {
    loadWorkflow(id).then((w) => { setWf(w); setSaved(JSON.stringify(w)); });
  }, [id]);
  useEffect(() => {
    if (!location) return;
    supabase.from('pipeline_stages').select('id, name, pipeline:pipelines(name)').eq('location_id', location.id).order('sort')
      .then(({ data }) => setStages(((data ?? []) as unknown as { id: string; name: string; pipeline: { name: string } | null }[]).map((s) => ({ id: s.id, label: `${s.pipeline?.name ?? ''}: ${s.name}` }))));
  }, [location]);

  if (!wf) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  const dirty = JSON.stringify(wf) !== saved;
  const set = (p: Partial<Workflow>) => setWf({ ...wf, ...p });

  const problems = allSteps(wf.steps).flatMap((s) => {
    if (s.type === 'send_email' && (!s.subject?.trim() || !s.body?.trim())) return ['An email step needs a subject and a message.'];
    if (s.type === 'notify_team' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email ?? '')) return ['“Email the team” needs an email address.'];
    if ((s.type === 'move_deal' || s.type === 'create_deal') && !s.stage_id) return ['Choose a stage for the deal step.'];
    if ((s.type === 'add_tag' || s.type === 'remove_tag') && !s.tag?.trim()) return ['A tag step needs a tag.'];
    if (s.type === 'send_whatsapp' && !s.text?.trim() && !s.template?.trim()) return ['A WhatsApp step needs a message or a template.'];
    return [];
  });

  const save = async (enabled = wf.enabled) => {
    if (enabled && problems.length) { setMsg({ ok: false, text: problems[0] }); return; }
    setBusy(true);
    const next = { ...wf, enabled };
    const err = await saveWorkflow(next);
    setBusy(false);
    if (err) { setMsg({ ok: false, text: err }); return; }
    setWf(next);
    setSaved(JSON.stringify(next));
    setMsg({ ok: true, text: enabled ? 'Saved. The workflow is on.' : 'Saved.' });
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <Link to="/workflows" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Workflows</Link>
      <div className="flex items-center gap-3 flex-wrap">
        <input className="text-xl sm:text-2xl font-bold text-slate-900 bg-transparent border-0 p-0 focus:ring-0 flex-1 min-w-0" value={wf.name} maxLength={80} aria-label="Workflow name" onChange={(e) => set({ name: e.target.value })} />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="rounded border-slate-300" checked={wf.enabled} onChange={(e) => save(e.target.checked)} /> {wf.enabled ? 'On' : 'Off'}
        </label>
        <button type="button" className="btn-primary text-sm" disabled={busy || !dirty} onClick={() => save()}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
      </div>
      {msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.text}</p>}
      <div className="flex gap-1 border-b border-slate-200">
        {(['build', 'runs'] as const).map((t) => (
          <button key={t} type="button" aria-current={tab === t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {t === 'build' ? 'Steps' : `People (${wf.runs_count})`}
          </button>
        ))}
      </div>

      {tab === 'build' ? (
        <>
          {ai && (
            <section className="card p-4 border-violet-200 bg-violet-50/50 space-y-2" aria-label="AI draft">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-violet-600 mt-0.5 shrink-0" />
                <div className="flex-1 text-sm text-slate-700 space-y-1">
                  <p className="font-semibold text-slate-900">Drafted by AI. It’s off until you switch it on.</p>
                  {ai.summary && <p>{ai.summary}</p>}
                  <p className="text-xs text-slate-500">You asked: “{ai.prompt}”</p>
                </div>
                <button type="button" onClick={() => setAi(null)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Hide this note"><X className="w-4 h-4" /></button>
              </div>
              <ul className="text-sm text-slate-700 list-disc pl-10 space-y-0.5">
                {ai.notes.map((n) => <li key={n}>{n}</li>)}
                <li>Read each email before switching it on, and use “Email me a test” to see them in your inbox.</li>
              </ul>
            </section>
          )}
          <TriggerCard wf={wf} set={set} stages={stages} />
          <StepList steps={wf.steps} onChange={(steps) => set({ steps })} stages={stages} />
          <div className="flex items-center gap-3 flex-wrap text-sm pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-slate-600"><input type="checkbox" className="rounded border-slate-300" checked={wf.allow_reentry} onChange={(e) => set({ allow_reentry: e.target.checked })} /> A customer can go through it more than once</label>
            <button type="button" className="text-sky-600 hover:underline inline-flex items-center gap-1" onClick={async () => {
              try { const r = await sendTest(wf.id); setMsg({ ok: true, text: r.sent ? `Sent ${r.sent} test email${r.sent === 1 ? '' : 's'} to ${r.to}.` : 'This workflow has no emails to test.' }); }
              catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Test failed' }); }
            }}><Send className="w-3.5 h-3.5" /> Email me a test</button>
            <button type="button" className="ml-auto text-rose-600 hover:underline inline-flex items-center gap-1" onClick={async () => { if (confirm('Delete this workflow? People in it stop.')) { const err = await deleteWorkflow(wf.id); if (err) setMsg({ ok: false, text: err }); else navigate('/workflows'); } }}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      ) : <Runs wf={wf} />}
    </div>
  );
}

function TriggerCard({ wf, set, stages }: { wf: Workflow; set: (p: Partial<Workflow>) => void; stages: StageOpt[] }) {
  const cfg = wf.trigger_config ?? {};
  const setCfg = (p: Workflow['trigger_config']) => set({ trigger_config: { ...cfg, ...p } });
  const num = (v: string) => (v === '' ? undefined : Number(v));
  return (
    <section className="card p-4 border-sky-200 bg-sky-50/40">
      <p className="text-xs font-semibold text-sky-700 uppercase tracking-wide flex items-center gap-1 mb-2"><Zap className="w-3.5 h-3.5" /> When</p>
      <select className="input-field text-sm" value={wf.trigger} onChange={(e) => set({ trigger: e.target.value as Workflow['trigger'], trigger_config: {} })} aria-label="Trigger">
        {TRIGGERS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
      </select>
      <p className="text-xs text-slate-500 mt-1">{TRIGGERS.find((t) => t.key === wf.trigger)?.hint}</p>
      <div className="flex gap-2 flex-wrap mt-2 text-sm">
        {wf.trigger === 'lead.created' && (
          <select className="input-field !w-auto text-sm" value={cfg.channel ?? ''} onChange={(e) => setCfg({ channel: e.target.value })} aria-label="Lead source">
            <option value="">From anywhere</option><option value="web_chat">Website chat</option><option value="web_form">Lead form</option><option value="booking">Booking</option><option value="whatsapp">WhatsApp</option><option value="referral">Referral</option><option value="messenger">Messenger</option><option value="sms">SMS</option>
          </select>
        )}
        {wf.trigger === 'deal.stage_changed' && (
          <select className="input-field !w-auto text-sm" value={cfg.stage_id ?? ''} onChange={(e) => setCfg({ stage_id: e.target.value })} aria-label="Stage">
            <option value="">Any stage</option>{stages.map((s) => <option key={s.id} value={s.id}>Into {s.label}</option>)}
          </select>
        )}
        {wf.trigger === 'contact.tagged' && <input className="input-field !w-48 text-sm" placeholder="Tag, e.g. vip" value={cfg.tag ?? ''} onChange={(e) => setCfg({ tag: e.target.value.trim().toLowerCase() })} aria-label="Tag" />}
        {wf.trigger === 'review.created' && (
          <span className="flex items-center gap-1">Stars from <input type="number" min={1} max={5} className="input-field !w-16 !py-1 text-sm" value={cfg.min_rating ?? ''} onChange={(e) => setCfg({ min_rating: num(e.target.value) })} aria-label="Min stars" /> to <input type="number" min={1} max={5} className="input-field !w-16 !py-1 text-sm" value={cfg.max_rating ?? ''} onChange={(e) => setCfg({ max_rating: num(e.target.value) })} aria-label="Max stars" /></span>
        )}
        {wf.trigger === 'survey.answered' && (
          <span className="flex items-center gap-1">Score from <input type="number" min={0} max={10} className="input-field !w-16 !py-1 text-sm" value={cfg.min_score ?? ''} onChange={(e) => setCfg({ min_score: num(e.target.value) })} aria-label="Min score" /> to <input type="number" min={0} max={10} className="input-field !w-16 !py-1 text-sm" value={cfg.max_score ?? ''} onChange={(e) => setCfg({ max_score: num(e.target.value) })} aria-label="Max score" /></span>
        )}
      </div>
    </section>
  );
}

function Inserter({ onPick }: { onPick: (t: StepType) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-center">
      <span className="w-px h-3 bg-slate-300" />
      <button type="button" onClick={() => setOpen(!open)} className="w-7 h-7 rounded-full border border-slate-300 bg-white text-slate-500 hover:text-sky-600 hover:border-sky-400 flex items-center justify-center" aria-label="Add a step" aria-expanded={open}><Plus className="w-4 h-4" /></button>
      {open && (
        <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-1 card p-2 z-10 max-w-md">
          {STEP_TYPES.map((s) => (
            <button key={s.type} type="button" title={s.hint} onClick={() => { onPick(s.type); setOpen(false); }} className="text-left text-xs px-2 py-1.5 rounded-lg hover:bg-slate-100">{s.label}</button>
          ))}
        </div>
      )}
      <span className="w-px h-3 bg-slate-300" />
    </div>
  );
}

function StepList({ steps, onChange, stages }: { steps: WfStep[]; onChange: (s: WfStep[]) => void; stages: StageOpt[] }) {
  const insert = (i: number, t: StepType) => onChange([...steps.slice(0, i), newStep(t), ...steps.slice(i)]);
  return (
    <div className="flex flex-col items-stretch">
      <Inserter onPick={(t) => insert(0, t)} />
      {steps.map((s, i) => (
        <div key={s.id} className="flex flex-col items-stretch">
          <StepCard step={s} stages={stages}
            onChange={(p) => onChange(steps.map((x, j) => (j === i ? { ...x, ...p } : x)))}
            onDelete={() => onChange(steps.filter((_, j) => j !== i))}
            onMove={(d) => { const j = i + d; if (j < 0 || j >= steps.length) return; const c = [...steps]; [c[i], c[j]] = [c[j], c[i]]; onChange(c); }}
            onCopy={() => onChange([...steps.slice(0, i + 1), JSON.parse(JSON.stringify({ ...s, id: newId() })), ...steps.slice(i + 1)])} />
          <Inserter onPick={(t) => insert(i + 1, t)} />
        </div>
      ))}
      {steps.length === 0 && <p className="text-center text-xs text-slate-400">Add the first step</p>}
    </div>
  );
}

function StepCard({ step: s, stages, onChange, onDelete, onMove, onCopy }: {
  step: WfStep; stages: StageOpt[]; onChange: (p: Partial<WfStep>) => void; onDelete: () => void; onMove: (d: number) => void; onCopy: () => void;
}) {
  const [open, setOpen] = useState(!s.subject && s.type === 'send_email');
  const Icon = ICON[s.type] ?? Zap;
  const label = STEP_TYPES.find((t) => t.type === s.type)?.label ?? s.type;
  const summary = s.type === 'wait' ? `${s.amount} ${s.unit}` : s.type === 'send_email' ? s.subject || '(no subject)' : s.type === 'if' ? CONDITIONS.find((c) => c.key === s.condition)?.label + (s.value !== undefined && s.value !== '' ? ` ${s.value}` : '') : s.tag ?? s.title ?? s.email ?? s.text ?? '';
  const field = (k: keyof WfStep, ph: string, opts: { area?: boolean; type?: string; max?: number } = {}) => opts.area
    ? <textarea className="input-field text-sm" rows={5} placeholder={ph} maxLength={opts.max ?? 5000} value={(s[k] as string) ?? ''} onChange={(e) => onChange({ [k]: e.target.value })} aria-label={ph} />
    : <input type={opts.type ?? 'text'} className="input-field text-sm" placeholder={ph} maxLength={opts.max ?? 200} value={(s[k] as string | number) ?? ''} onChange={(e) => onChange({ [k]: opts.type === 'number' ? Number(e.target.value) : e.target.value })} aria-label={ph} />;
  const stageSelect = (
    <select className="input-field text-sm" value={s.stage_id ?? ''} onChange={(e) => onChange({ stage_id: e.target.value })} aria-label="Stage">
      <option value="">Choose a stage…</option>{stages.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
    </select>
  );

  return (
    <div className={`card ${s.type === 'if' ? 'p-3' : 'p-0'} mx-auto w-full max-w-2xl`}>
      <div className={`flex items-center gap-2 ${s.type === 'if' ? '' : 'px-3 py-2'}`}>
        <Icon className="w-4 h-4 text-slate-500 shrink-0" />
        <button type="button" className="flex-1 text-left min-w-0" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide mr-2">{label}</span>
          <span className="text-sm text-slate-800 truncate">{summary}</span>
        </button>
        <button type="button" aria-label="Move up" className="text-slate-400 hover:text-slate-700" onClick={() => onMove(-1)}><ChevronUp className="w-4 h-4" /></button>
        <button type="button" aria-label="Move down" className="text-slate-400 hover:text-slate-700" onClick={() => onMove(1)}><ChevronDown className="w-4 h-4" /></button>
        <button type="button" aria-label="Copy step" className="text-slate-400 hover:text-slate-700" onClick={onCopy}><Copy className="w-3.5 h-3.5" /></button>
        <button type="button" aria-label="Delete step" className="text-slate-400 hover:text-rose-600" onClick={onDelete}><Trash2 className="w-4 h-4" /></button>
      </div>
      {open && s.type !== 'if' && (
        <div className="px-3 pb-3 space-y-2 border-t border-slate-100 pt-2">
          {s.type === 'wait' && (
            <div className="flex gap-2">
              <input type="number" min={1} max={365} className="input-field !w-24 text-sm" value={s.amount ?? 1} onChange={(e) => onChange({ amount: Number(e.target.value) })} aria-label="Amount" />
              <select className="input-field !w-auto text-sm" value={s.unit ?? 'days'} onChange={(e) => onChange({ unit: e.target.value as WfStep['unit'] })} aria-label="Unit"><option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option></select>
            </div>
          )}
          {s.type === 'send_email' && (<>{field('subject', 'Subject')}{field('body', 'Message. Use {{first_name}}, {{business}}, {{review_link}}, {{booking_link}}, {{testimonial_link}}', { area: true })}<p className="text-[11px] text-slate-400">Plain text; a blank line starts a new paragraph. An unsubscribe link is added.</p></>)}
          {s.type === 'send_whatsapp' && (<>{field('text', 'Message (sent as is within 24 h of their last WhatsApp to you)', { area: true, max: 4000 })}<div className="grid grid-cols-2 gap-2">{field('template', 'Approved template name (outside 24 h)')}{field('language', 'Template language, e.g. en')}</div><p className="text-[11px] text-slate-400">Templates get the customer’s first name as their first variable.</p></>)}
          {(s.type === 'add_tag' || s.type === 'remove_tag') && field('tag', 'Tag, e.g. vip', { max: 40 })}
          {s.type === 'move_deal' && stageSelect}
          {s.type === 'create_deal' && (<>{stageSelect}{field('title', 'Deal title, e.g. {{name}}: consultation')}{field('value', 'Value', { type: 'number' })}</>)}
          {s.type === 'set_lead_stage' && (
            <select className="input-field text-sm" value={s.stage ?? ''} onChange={(e) => onChange({ stage: e.target.value })} aria-label="Lead stage">
              <option value="">Choose…</option><option value="new_lead">New lead</option><option value="quote_sent">Quote sent</option><option value="job_booked">Job booked</option><option value="completed">Completed</option><option value="review_requested">Review requested</option>
            </select>
          )}
          {s.type === 'review_request' && <p className="text-xs text-slate-500">Sends your usual review request email (with Review Shield if it’s on).</p>}
          {s.type === 'notify_team' && (<>{field('email', 'Team email', { type: 'email' })}{field('subject', 'Subject (optional)')}{field('message', 'Message', { area: true, max: 2000 })}</>)}
          {s.type === 'create_task' && (
            <>{field('title', 'Task title')}
              <div className="grid grid-cols-3 gap-2">
                <select className="input-field text-sm" value={s.priority ?? 'normal'} onChange={(e) => onChange({ priority: e.target.value as WfStep['priority'] })} aria-label="Priority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>
                {field('due_hours', 'Due in hours', { type: 'number' })}{field('assignee', 'Assign to (name)')}
              </div></>
          )}
        </div>
      )}
      {s.type === 'if' && (
        <div className="space-y-2 mt-2">
          <div className="flex gap-2 flex-wrap">
            <select className="input-field !w-auto text-sm" value={s.condition ?? 'has_tag'} onChange={(e) => onChange({ condition: e.target.value, value: '' })} aria-label="Condition">
              {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            {CONDITIONS.find((c) => c.key === s.condition)?.needsValue && field('value', CONDITIONS.find((c) => c.key === s.condition)!.needsValue!)}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(['yes', 'no'] as const).map((b) => (
              <div key={b} className={`rounded-xl p-2 ${b === 'yes' ? 'bg-emerald-50/60' : 'bg-rose-50/60'}`}>
                <p className={`text-xs font-semibold ${b === 'yes' ? 'text-emerald-700' : 'text-rose-700'}`}>{b === 'yes' ? 'Yes' : 'No'}</p>
                <StepList steps={s[b] ?? []} onChange={(list) => onChange({ [b]: list })} stages={stages} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 text-center">Then both carry on with the next step below.</p>
        </div>
      )}
    </div>
  );
}

function Runs({ wf }: { wf: Workflow }) {
  const { location } = useLocationContext();
  const [runs, setRuns] = useState<WfRun[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tag, setTag] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(() => { loadRuns(wf.id).then(setRuns); }, [wf.id]);
  useEffect(load, [load]);

  const startByTag = async () => {
    if (!location) return;
    let q = supabase.from('contacts').select('id').eq('location_id', location.id).eq('do_not_contact', false).limit(1000);
    if (tag.trim()) q = q.contains('tags', [tag.trim().toLowerCase()]);
    const { data } = await q;
    const ids = (data ?? []).map((c) => c.id as string);
    if (!ids.length) { setMsg('No customers match.'); return; }
    if (!confirm(`Start “${wf.name}” for ${ids.length} customer${ids.length === 1 ? '' : 's'}?`)) return;
    const r = await startFor(wf.id, ids);
    setMsg('error' in r ? r.error ?? 'Failed' : `Started for ${r.started} (people already in it are skipped).`);
    load();
  };

  if (!runs) return <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></div>;
  const name = (r: WfRun) => String(r.context.name ?? r.context.email ?? 'Customer');
  return (
    <div className="space-y-3">
      {wf.trigger === 'manual' && (
        <section className="card p-4 flex items-center gap-2 flex-wrap">
          <span className="text-sm text-slate-700">Start for customers tagged</span>
          <input className="input-field !w-40 text-sm" placeholder="(everyone)" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Tag" />
          <button type="button" className="btn-primary text-sm" disabled={!wf.enabled} onClick={startByTag}>Start</button>
          {!wf.enabled && <span className="text-xs text-slate-500">Switch the workflow on first.</span>}
          {msg && <span className="text-xs text-slate-600">{msg}</span>}
        </section>
      )}
      {runs.length === 0 ? <p className="text-sm text-slate-500">Nobody has gone through this workflow yet.</p> : (
        <ul className="card divide-y divide-slate-100">
          {runs.map((r) => (
            <li key={r.id} className="p-3">
              <button type="button" className="w-full flex items-center gap-3 text-left" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                <span className="flex-1 min-w-0 text-sm font-medium text-slate-900 truncate">{r.contact_id ? <Link to={`/customers/${r.contact_id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{name(r)}</Link> : name(r)}</span>
                <span className="text-xs text-slate-500">{r.status === 'waiting' ? `next step ${relativeTime(r.next_at).replace(' ago', '')}` : r.status}</span>
                <span className="text-xs text-slate-400">{relativeTime(r.started_at)}</span>
              </button>
              {open === r.id && (
                <div className="mt-2 space-y-1">
                  {r.log.map((l, i) => <p key={i} className={`text-xs ${l.ok ? 'text-slate-600' : 'text-amber-700'}`}>{new Date(l.at).toLocaleString()}: {l.text}</p>)}
                  {r.last_error && <p className="text-xs text-rose-700">{r.last_error}</p>}
                  {(r.status === 'running' || r.status === 'waiting') && <button type="button" className="text-xs text-rose-600 hover:underline" onClick={async () => { await cancelRun(r.id); load(); }}>Stop for this customer</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
