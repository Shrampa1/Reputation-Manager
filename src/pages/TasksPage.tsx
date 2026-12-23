import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ListTodo, Loader2, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { GROUP_LABEL, dueGroup, loadAssignees, loadTasks, type Assignee, type Task } from '@/lib/tasks';
import { TaskModal, TaskRow } from '@/components/tasks/TaskList';

type View = 'mine' | 'all' | 'done';

/** The team's tasks: grouped by when they're due. */
export function TasksPage() {
  const { user } = useAuth();
  const { location } = useLocationContext();
  const [view, setView] = useState<View>('mine');
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const locationId = location?.id;

  const load = useCallback(async () => {
    if (!locationId) return;
    const list = await loadTasks(locationId, { done: view === 'done' });
    if (!list) { setMissing(true); return; }
    setTasks(list);
  }, [locationId, view]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (locationId) loadAssignees(locationId).then(setAssignees); }, [locationId]);

  const shown = useMemo(() => (tasks ?? []).filter((t) => view !== 'mine' || t.assigned_to === user?.id || (!t.assigned_to && t.created_by === user?.id)), [tasks, view, user?.id]);
  const groups = useMemo(() => {
    const g = { overdue: [] as Task[], today: [] as Task[], week: [] as Task[], later: [] as Task[], none: [] as Task[] };
    for (const t of shown) g[dueGroup(t)].push(t);
    return g;
  }, [shown]);

  if (missing) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Tasks</h1><p className="text-sm text-slate-600 mt-1">Run migration 063 (tasks) in the Supabase SQL editor, then reload.</p></div>;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[200px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Tasks</h1>
          <p className="text-sm text-slate-500 mt-1">Follow-ups and to-dos for the team. Workflows can add tasks too.</p>
        </div>
        <button type="button" className="btn-primary text-sm" onClick={() => setEditing({ priority: 'normal', assigned_to: user?.id ?? null })}><Plus className="w-4 h-4" /> New task</button>
      </div>
      <div className="flex gap-2" role="tablist">
        {(['mine', 'all', 'done'] as View[]).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { setView(v); setTasks(null); }}
            className={`rounded-full px-3 py-1 text-sm border ${view === v ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-200 text-slate-600'}`}>
            {{ mine: 'Mine', all: 'Everyone’s', done: 'Done' }[v]}
          </button>
        ))}
      </div>
      {!tasks ? <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>
        : shown.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            {view === 'done' ? <><CheckCircle2 className="w-8 h-8 mx-auto text-slate-300 mb-2" />Nothing finished yet.</> : <><ListTodo className="w-8 h-8 mx-auto text-slate-300 mb-2" />{view === 'mine' ? 'Nothing on your list. ' : 'No open tasks. '}Add one, or from a customer’s page.</>}
          </div>
        ) : view === 'done' ? (
          <ul className="card divide-y divide-slate-100">{shown.map((t) => <TaskRow key={t.id} task={t} assignees={assignees} onChanged={load} onEdit={setEditing} />)}</ul>
        ) : (
          (Object.keys(groups) as (keyof typeof groups)[]).filter((k) => groups[k].length).map((k) => (
            <section key={k}>
              <h2 className={`text-xs font-semibold uppercase tracking-wide mb-1.5 ${k === 'overdue' ? 'text-rose-600' : 'text-slate-500'}`}>{GROUP_LABEL[k]} ({groups[k].length})</h2>
              <ul className="card divide-y divide-slate-100">{groups[k].map((t) => <TaskRow key={t.id} task={t} assignees={assignees} onChanged={load} onEdit={setEditing} />)}</ul>
            </section>
          ))
        )}
      {editing && locationId && <TaskModal task={editing} locationId={locationId} assignees={assignees} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}
