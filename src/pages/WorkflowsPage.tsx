import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Plus, Sparkles, Workflow as WorkflowIcon } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { AI_EXAMPLES, TEMPLATES, TRIGGERS, createFromDraft, createFromTemplate, draftWithAi, useWorkflows } from '@/lib/workflows';

/** E4: multi-step workflows and email sequences. */
export function WorkflowsPage() {
  const { location } = useLocationContext();
  const { workflows, loading, missing } = useWorkflows();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Workflows</h1><p className="text-sm text-slate-600 mt-1">Run migration 053 (workflows) in the Supabase SQL editor, then reload.</p></div>;

  const create = async (t: (typeof TEMPLATES)[number]) => {
    if (!location) return;
    setBusy(t.name);
    setError(null);
    const r = await createFromTemplate(location.id, t);
    setBusy(null);
    if (r.error) setError(r.error);
    else navigate(`/workflows/${r.id}`);
  };

  const buildWithAi = async () => {
    if (!location || prompt.trim().length < 10) return;
    setAiBusy(true);
    setError(null);
    try {
      const r = await draftWithAi(location.id, prompt.trim());
      const c = await createFromDraft(location.id, r.draft);
      if (c.error) setError(c.error);
      // the editor shows what the AI made and what to check before switching it on
      else navigate(`/workflows/${c.id}`, { state: { ai: { summary: r.summary, notes: r.notes, prompt: prompt.trim() } } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The AI builder didn’t answer. Try again or start from a template.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Workflows</h1>
          <p className="text-sm text-slate-500 mt-1">When something happens (a new lead, a booking, a payment…), do a series of steps: emails, waits, WhatsApp, tags, deals, tasks, with if/else branches. Email sequences are workflows too.</p>
        </div>
        <button type="button" className="btn-primary text-sm" onClick={() => setPicking(!picking)}><Plus className="w-4 h-4" /> New workflow</button>
      </div>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}

      {(picking || workflows.length === 0) && (
        <section className="card p-4 space-y-3 border-violet-200 bg-violet-50/40" aria-label="Build with AI">
          <div>
            <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-violet-600" /> Describe it, and AI builds it</p>
            <p className="text-xs text-slate-500">Say when it starts and what should happen. You get a draft that’s switched off, so you can check every step first.</p>
          </div>
          <textarea className="input-field text-sm" rows={3} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} aria-label="Describe the workflow"
            placeholder="e.g. When someone books, send a thank-you email. The day after the appointment, ask for a review." />
          <div className="flex gap-2 flex-wrap items-center">
            {AI_EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setPrompt(ex)} className="text-xs px-2.5 py-1 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 max-w-full truncate" title={ex}>{ex.length > 48 ? `${ex.slice(0, 46)}…` : ex}</button>
            ))}
            <button type="button" className="btn-primary text-sm ml-auto" disabled={aiBusy || prompt.trim().length < 10} onClick={buildWithAi}>
              {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {aiBusy ? 'Building…' : 'Build it'}
            </button>
          </div>
        </section>
      )}

      {picking && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TEMPLATES.map((t) => (
            <button key={t.name} type="button" disabled={busy !== null} onClick={() => create(t)} className="card p-4 text-left hover:border-sky-300">
              <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">{busy === t.name && <Loader2 className="w-4 h-4 animate-spin" />}{t.name}</p>
              <p className="text-xs text-slate-500 mt-1">{t.description}</p>
              <p className="text-[11px] text-slate-400 mt-2">When: {TRIGGERS.find((x) => x.key === t.trigger)?.label}</p>
            </button>
          ))}
        </section>
      )}

      {workflows.length === 0 && !picking ? (
        <div className="card p-8 text-center text-sm text-slate-500"><WorkflowIcon className="w-8 h-8 mx-auto text-slate-300 mb-2" />No workflows yet. Describe one above, or start from a template.</div>
      ) : (
        <ul className="space-y-2">
          {workflows.map((w) => (
            <li key={w.id}>
              <Link to={`/workflows/${w.id}`} className="card p-4 flex items-center gap-3 hover:border-sky-300">
                <span className={`w-2.5 h-2.5 rounded-full ${w.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`} title={w.enabled ? 'On' : 'Off'} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{w.name}</p>
                  <p className="text-xs text-slate-500">When: {TRIGGERS.find((x) => x.key === w.trigger)?.label} · {w.steps.length} step{w.steps.length === 1 ? '' : 's'} · {w.runs_count} started</p>
                </div>
                <span className="text-xs text-slate-400">{w.enabled ? 'On' : 'Off'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
