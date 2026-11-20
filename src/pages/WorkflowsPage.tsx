import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Plus, Workflow as WorkflowIcon } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { TEMPLATES, TRIGGERS, createFromTemplate, useWorkflows } from '@/lib/workflows';

/** E4: multi-step workflows and email sequences. */
export function WorkflowsPage() {
  const { location } = useLocationContext();
  const { workflows, loading, missing } = useWorkflows();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Workflows</h1>
          <p className="text-sm text-slate-500 mt-1">When something happens (a new lead, a booking, a payment…), do a series of steps: emails, waits, WhatsApp, tags, deals, tasks, with if/else branches. Email sequences are workflows too.</p>
        </div>
        <button type="button" className="btn-primary text-sm" onClick={() => setPicking(!picking)}><Plus className="w-4 h-4" /> New workflow</button>
      </div>
      {error && <p className="text-sm text-rose-700">{error}</p>}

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
        <div className="card p-8 text-center text-sm text-slate-500"><WorkflowIcon className="w-8 h-8 mx-auto text-slate-300 mb-2" />No workflows yet. Start from a template.</div>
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
