import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarCheck, CalendarX, CheckCheck, FileCheck2, FileX2, Gift, Inbox, ListTodo, MessagesSquare, Receipt, Star, Trophy, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useLocationContext } from '@/context/LocationContext';
import { relativeTime } from '@/lib/activity';

type Note = { id: string; kind: string; title: string; body: string; link: string | null; created_at: string; read: boolean };
const ICONS: Record<string, typeof Bell> = {
  review: Star, lead: Inbox, booking: CalendarCheck, booking_cancelled: CalendarX, invoice_paid: Receipt, testimonial: Video,
  chat: MessagesSquare, quote_accepted: FileCheck2, quote_declined: FileX2, referral: Gift, referral_won: Trophy, task: ListTodo,
};

/** The bell (migration 058): the business's latest events, live, with read/unread per person. */
export function NotificationBell({ align = 'left' }: { align?: 'left' | 'right' }) {
  const { user } = useAuth();
  const { organization } = useLocationContext();
  const navigate = useNavigate();
  const [items, setItems] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // the sidebar and the phone header each have a bell: separate live channels, or closing one cuts the other
  const bellId = useId();
  const orgId = organization?.id ?? null;

  const load = useCallback(async () => {
    if (!orgId || !user) return;
    const { data, error } = await supabase.from('notifications').select('id, kind, title, body, link, created_at').eq('organization_id', orgId).order('created_at', { ascending: false }).limit(30);
    if (error) return; // migration 058 not run yet: no bell content
    const ids = (data ?? []).map((n) => n.id);
    const { data: reads } = ids.length ? await supabase.from('notification_reads').select('notification_id').in('notification_id', ids) : { data: [] };
    const read = new Set((reads ?? []).map((r) => r.notification_id as string));
    setItems((data ?? []).map((n) => ({ ...(n as Omit<Note, 'read'>), read: read.has(n.id) })));
    setReady(true);
  }, [orgId, user]);

  useEffect(() => {
    load();
    if (!orgId) return;
    const channel = supabase.channel(`notifications:${orgId}:${bellId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `organization_id=eq.${orgId}` }, () => load())
      .subscribe();
    // in case realtime is off for the table: look again now and then
    const timer = setInterval(load, 120_000);
    return () => { supabase.removeChannel(channel); clearInterval(timer); };
  }, [orgId, load, bellId]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (!ready) return null;
  const unread = items.filter((n) => !n.read).length;
  const markRead = async (ids: string[] | null) => {
    if (!orgId) return;
    setItems((list) => list.map((n) => (ids === null || ids.includes(n.id) ? { ...n, read: true } : n)));
    await supabase.rpc('mark_notifications_read', { p_org: orgId, p_ids: ids });
  };
  const openNote = (n: Note) => {
    if (!n.read) markRead([n.id]);
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div className={align === 'right' ? 'sm:relative' : 'relative'} ref={box}>
      <button type="button" onClick={() => setOpen(!open)} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open}
        className="relative flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100">
        <Bell className="w-[18px] h-[18px]" />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className={`absolute z-50 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl ${align === 'right' ? 'inset-x-3 top-12 sm:inset-x-auto sm:right-0 sm:top-auto sm:w-[22rem]' : 'left-0 w-[22rem]'}`} role="dialog" aria-label="Notifications">
          <div className="flex items-center px-4 py-2.5 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900 flex-1">Notifications</p>
            {unread > 0 && <button type="button" className="text-xs text-sky-600 hover:underline inline-flex items-center gap-1" onClick={() => markRead(null)}><CheckCheck className="w-3.5 h-3.5" /> Mark all read</button>}
          </div>
          {items.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">Nothing yet. New reviews, leads, bookings and payments show up here.</p> : (
            <ul className="max-h-[60vh] overflow-y-auto divide-y divide-slate-50">
              {items.map((n) => {
                const Icon = ICONS[n.kind] ?? Bell;
                return (
                  <li key={n.id}>
                    <button type="button" onClick={() => openNote(n)} className={`w-full text-left flex gap-3 px-4 py-3 hover:bg-slate-50 ${n.read ? '' : 'bg-sky-50/40'}`}>
                      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${n.read ? 'text-slate-400' : 'text-sky-600'}`} />
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm ${n.read ? 'text-slate-700' : 'text-slate-900 font-medium'}`}>{n.title}</span>
                        {n.body && <span className="block text-xs text-slate-500 truncate">{n.body}</span>}
                        <span className="block text-[11px] text-slate-400 mt-0.5">{relativeTime(n.created_at)}</span>
                      </span>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-sky-500 mt-1.5 shrink-0" aria-label="Unread" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
