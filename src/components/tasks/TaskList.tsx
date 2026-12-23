import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, Pencil, Plus, Trash2, Workflow, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { deleteTask, fmtDue, saveTask, setTaskDone, toLocalInput, type Assignee, type Task, type TaskPriority } from '@/lib/tasks';

const PRIORITY = { high: 'text-rose-600', normal: 'text-slate-400', low: 'text-slate-300' } as const;

/** One task: tick it off, edit it, see who it's for. */
export function TaskRow({ task, assignees, onChanged, onEdit, showContact = true }: {
  task: Task; assignees: Assignee[]; onChanged: () => void; onEdit: (t: Task) => void; showContact?: boolean;
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const who = task.assigned_to ? (task.assigned_to === user?.id ? 'You' : assignees.find((a) => a.user_id === task.assigned_to)?.name ?? 'Someone') : null;
  const overdue = task.status === 'open' && task.due_at && new Date(task.due_at) < new Date();
  const toggle = async () => {
    setBusy(true);
    const err = await setTaskDone(task.id, task.status !== 'done');
    setBusy(false);
    if (err) window.alert(err); else onChanged();
  };
  return (
    <li className="flex items-start gap-3 p-3">
      <button type="button" onClick={toggle} disabled={busy} aria-label={task.status === 'done' ? `Mark “${task.title}” not done` : `Mark “${task.title}” done`}
        className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${task.status === 'done' ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 hover:border-emerald-500'}`}>
        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : task.status === 'done' && <Check className="w-3 h-3" />}
      </button>
      <div className="flex-1 min-w-0">
        <p className={`text-sm ${task.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
          {task.priority === 'high' && task.status === 'open' && <span className={`${PRIORITY.high} font-bold mr-1`} title="High priority">!</span>}
          {task.title}
        </p>
        <p className="text-xs text-slate-500 flex flex-wrap gap-x-2">
          {task.due_at && <span className={overdue ? 'text-rose-600 font-medium' : ''}>{overdue ? 'Overdue · ' : ''}{fmtDue(task.due_at)}</span>}
          {who && <span>{who}</span>}
          {showContact && task.contact_id && <Link to={`/customers/${task.contact_id}`} className="hover:underline text-sky-700">{task.contact?.name ?? 'Customer'}</Link>}
          {task.source === 'workflow' && <span className="inline-flex items-center gap-0.5"><Workflow className="w-3 h-3" /> workflow</span>}
        </p>
        {task.notes && <p className="text-xs text-slate-600 mt-0.5 whitespace-pre-line line-clamp-2">{task.notes}</p>}
      </div>
      <button type="button" onClick={() => onEdit(task)} className="text-slate-300 hover:text-slate-700" aria-label={`Edit “${task.title}”`}><Pencil className="w-4 h-4" /></button>
    </li>
  );
}

/** Add or edit a task. */
export function TaskModal({ task, locationId, assignees, onClose, onSaved }: {
  task: Partial<Task>; locationId: string; assignees: Assignee[]; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState(task);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await saveTask(locationId, f);
    setBusy(false);
    if (err) setError(err); else onSaved();
  };
  const remove = async () => {
    if (!f.id || !window.confirm('Delete this task?')) return;
    const err = await deleteTask(f.id);
    if (err) setError(err); else onSaved();
  };
  const quick = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); setF({ ...f, due_at: d.toISOString() }); };
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={f.id ? 'Edit task' : 'New task'}>
      <form onSubmit={save} className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 space-y-3 max-h-[92vh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center"><h2 className="text-base font-bold text-slate-900 flex-1">{f.id ? 'Edit task' : 'New task'}</h2><button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button></div>
        <input className="input-field" placeholder="What needs doing?" required maxLength={200} autoFocus value={f.title ?? ''} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label="Task" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Due</span><input type="datetime-local" className="input-field" value={toLocalInput(f.due_at ?? null)} onChange={(e) => setF({ ...f, due_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>
          <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">For</span>
            <select className="input-field" value={f.assigned_to ?? ''} onChange={(e) => setF({ ...f, assigned_to: e.target.value || null })}>
              <option value="">Anyone</option>
              {assignees.map((a) => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}
            </select></label>
        </div>
        <div className="flex gap-2 flex-wrap text-xs">
          {[['Today', 0], ['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([l, d]) => <button key={l} type="button" className="rounded-full border border-slate-200 px-2.5 py-1 text-slate-600 hover:border-slate-300" onClick={() => quick(Number(d))}>{l}</button>)}
          {f.due_at && <button type="button" className="rounded-full px-2.5 py-1 text-slate-500 hover:underline" onClick={() => setF({ ...f, due_at: null })}>No date</button>}
        </div>
        <label className="text-sm block"><span className="block text-xs font-medium text-slate-600 mb-1">Priority</span>
          <select className="input-field" value={f.priority ?? 'normal'} onChange={(e) => setF({ ...f, priority: e.target.value as TaskPriority })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <textarea className="input-field text-sm" rows={3} maxLength={4000} placeholder="Notes (optional)" value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} aria-label="Notes" />
        {f.contact?.name && <p className="text-xs text-slate-500">About {f.contact.name}</p>}
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex items-center gap-2">
          {f.id && <button type="button" onClick={remove} className="text-sm text-rose-600 hover:underline inline-flex items-center gap-1"><Trash2 className="w-4 h-4" /> Delete</button>}
          <span className="flex-1" />
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary text-sm" disabled={busy || !f.title?.trim()}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : !f.id && <Plus className="w-4 h-4" />} {f.id ? 'Save' : 'Add task'}</button>
        </div>
      </form>
    </div>
  );
}
