import { supabase } from '@/lib/supabase';

/** Tasks (migration 063): the team's to-do list, /tasks and on customer pages. */
export type TaskPriority = 'low' | 'normal' | 'high';
export interface Task {
  id: string; title: string; notes: string; due_at: string | null; assigned_to: string | null;
  contact_id: string | null; deal_id: string | null; lead_id: string | null; priority: TaskPriority;
  status: 'open' | 'done'; done_at: string | null; source: 'app' | 'workflow'; created_by: string | null; created_at: string;
  contact?: { name: string } | null;
}
export interface Assignee { user_id: string; name: string; email: string }

const COLUMNS = 'id, title, notes, due_at, assigned_to, contact_id, deal_id, lead_id, priority, status, done_at, source, created_by, created_at, contact:contacts(name)';

/** null when migration 063 hasn't run. */
export async function loadTasks(locationId: string, opts: { contactId?: string; done?: boolean } = {}): Promise<Task[] | null> {
  let q = supabase.from('tasks').select(COLUMNS).eq('location_id', locationId).eq('status', opts.done ? 'done' : 'open');
  if (opts.contactId) q = q.eq('contact_id', opts.contactId);
  q = opts.done ? q.order('done_at', { ascending: false }).limit(100) : q.order('due_at', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }).limit(500);
  const { data, error } = await q;
  if (error) return null;
  // the joined customer can come back as an object or a one-item list
  return (data ?? []).map((row) => {
    const t = row as unknown as Omit<Task, 'contact'> & { contact?: { name: string } | { name: string }[] | null };
    return { ...t, contact: Array.isArray(t.contact) ? (t.contact[0] ?? null) : (t.contact ?? null) } as Task;
  });
}
export async function loadAssignees(locationId: string): Promise<Assignee[]> {
  const { data } = await supabase.rpc('task_assignees', { p_location: locationId });
  return (data ?? []) as Assignee[];
}
export async function saveTask(locationId: string, t: Partial<Task>) {
  const fields = {
    title: t.title, notes: t.notes ?? '', due_at: t.due_at || null, assigned_to: t.assigned_to || null,
    contact_id: t.contact_id || null, deal_id: t.deal_id || null, priority: t.priority ?? 'normal',
  };
  const res = t.id
    ? await supabase.from('tasks').update(fields).eq('id', t.id)
    : await supabase.from('tasks').insert({ ...fields, location_id: locationId });
  return res.error?.message ?? null;
}
export const setTaskDone = async (id: string, done: boolean) => (await supabase.from('tasks').update({ status: done ? 'done' : 'open' }).eq('id', id)).error?.message ?? null;
export const deleteTask = async (id: string) => (await supabase.from('tasks').delete().eq('id', id)).error?.message ?? null;

/** Which group a task falls in on the list. */
export function dueGroup(t: Pick<Task, 'due_at'>, now = new Date()): 'overdue' | 'today' | 'week' | 'later' | 'none' {
  if (!t.due_at) return 'none';
  const due = new Date(t.due_at);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(startToday.getTime() + 86_400_000);
  if (due < now) return 'overdue';
  if (due < endToday) return 'today';
  if (due < new Date(startToday.getTime() + 7 * 86_400_000)) return 'week';
  return 'later';
}
export const GROUP_LABEL = { overdue: 'Overdue', today: 'Today', week: 'This week', later: 'Later', none: 'No due date' } as const;

/** "Tue 24 Dec, 3:00 pm" (time left out when it's midnight, i.e. a date-only task). */
export function fmtDue(iso: string) {
  const d = new Date(iso);
  const dateOnly = d.getHours() === 0 && d.getMinutes() === 0;
  return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(dateOnly ? {} : { hour: 'numeric', minute: '2-digit' }) });
}
/** Local "YYYY-MM-DDTHH:mm" for <input type="datetime-local">. */
export const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
