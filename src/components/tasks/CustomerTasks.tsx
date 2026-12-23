import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListTodo, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { loadAssignees, loadTasks, type Assignee, type Task } from '@/lib/tasks';
import { TaskModal, TaskRow } from '@/components/tasks/TaskList';

/** Customer page: their open tasks, and add one about them. */
export function CustomerTasks({ contactId, name }: { contactId: string; name: string }) {
  const { user } = useAuth();
  const { location, can } = useLocationContext();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [editing, setEditing] = useState<Partial<Task> | null>(null);
  const locationId = location?.id;
  const allowed = can('leads.manage');

  const load = useCallback(async () => {
    if (!locationId || !allowed) return;
    setTasks(await loadTasks(locationId, { contactId }));
  }, [locationId, allowed, contactId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (locationId && allowed) loadAssignees(locationId).then(setAssignees); }, [locationId, allowed]);

  // hidden until migration 063 (tasks === null after loading)
  if (!allowed || !tasks || !locationId) return null;
  return (
    <section className="card p-5 space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 flex-1"><ListTodo className="w-4 h-4 text-sky-600" /> Tasks</h2>
        <button type="button" className="text-sm text-sky-600 hover:underline inline-flex items-center gap-1" onClick={() => setEditing({ contact_id: contactId, contact: { name }, priority: 'normal', assigned_to: user?.id ?? null, title: `Follow up with ${name.split(' ')[0]}` })}><Plus className="w-4 h-4" /> Add</button>
      </div>
      {tasks.length === 0 ? <p className="text-sm text-slate-500">No open tasks.</p> : (
        <ul className="-mx-3 divide-y divide-slate-100">{tasks.map((t) => <TaskRow key={t.id} task={t} assignees={assignees} onChanged={load} onEdit={setEditing} showContact={false} />)}</ul>
      )}
      <Link to="/tasks" className="text-xs text-slate-500 hover:underline">All tasks</Link>
      {editing && <TaskModal task={editing} locationId={locationId} assignees={assignees} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </section>
  );
}
