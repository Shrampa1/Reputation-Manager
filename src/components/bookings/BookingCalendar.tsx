import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CalendarPlus, ChevronLeft, ChevronRight, Copy, Loader2, Mail, Phone } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useLocationContext } from '@/context/LocationContext';
import {
  SOURCE_LABEL, STATUS_LABEL, addDays, createAppointment, fmtDay, fmtDuration, fmtTime, fmtWhen, localDate, localTime,
  updateAppointment, useAppointments, weekStart, zonedToIso,
  type Appointment, type AppointmentStatus, type BookingService, type BookingSettings, type BookingStaff,
} from '@/lib/bookings';

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  booked: 'bg-sky-50 text-sky-700 border-sky-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-slate-100 text-slate-500 border-slate-200 line-through',
  no_show: 'bg-rose-50 text-rose-700 border-rose-200',
};

/** The week's appointments, day by day; click one for details. */
export function BookingCalendar({ settings, services, staff, canManage }: {
  settings: BookingSettings;
  services: BookingService[];
  staff: BookingStaff[];
  canManage: boolean;
}) {
  const tz = settings.timezone;
  const today = localDate(Date.now(), tz);
  const [week, setWeek] = useState(() => weekStart(today));
  const [staffFilter, setStaffFilter] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [open, setOpen] = useState<Appointment | null>(null);
  const [adding, setAdding] = useState(false);
  const from = zonedToIso(week, '00:00', tz);
  const to = zonedToIso(addDays(week, 7), '00:00', tz);
  const { appointments, loading, reload } = useAppointments(from, to);
  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name ?? null;

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const shown = appointments.filter((a) => (!staffFilter || a.staff_id === staffFilter) && (showCancelled || a.status !== 'cancelled'));
  const booked = appointments.filter((a) => a.status === 'booked').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          <button type="button" className="btn-secondary !px-2" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" className="btn-secondary text-sm" onClick={() => setWeek(weekStart(today))}>Today</button>
          <button type="button" className="btn-secondary !px-2" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <p className="text-sm font-semibold text-slate-900">{fmtDay(week, { day: 'numeric', month: 'short' })} – {fmtDay(addDays(week, 6), { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        <span className="text-xs text-slate-500">{booked} booked</span>
        <div className="flex-1" />
        {staff.length > 1 && (
          <select className="input-field !w-auto text-sm" value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} aria-label="Show staff">
            <option value="">Everyone</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" className="rounded border-slate-300" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> Show cancelled
        </label>
        {canManage && (
          <button type="button" className="btn-primary text-sm" onClick={() => setAdding(true)} disabled={!services.length || !staff.length}>
            <CalendarPlus className="w-4 h-4" /> New appointment
          </button>
        )}
      </div>
      <p className="text-xs text-slate-400">Times are in {tz}.</p>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
          {days.map((d) => {
            const list = shown.filter((a) => localDate(a.starts_at, tz) === d);
            return (
              <section key={d} className={`card p-2.5 min-h-[7rem] ${d === today ? 'ring-2 ring-sky-200' : ''}`}>
                <h3 className={`text-xs font-semibold mb-2 ${d === today ? 'text-sky-700' : 'text-slate-500'}`}>{fmtDay(d)}</h3>
                {list.length === 0 ? <p className="text-xs text-slate-300">—</p> : (
                  <ul className="space-y-1.5">
                    {list.map((a) => (
                      <li key={a.id}>
                        <button type="button" onClick={() => setOpen(a)} className={`w-full text-left rounded-lg border px-2 py-1.5 text-xs ${STATUS_STYLE[a.status]}`}>
                          <span className="font-semibold">{fmtTime(a.starts_at, tz)}</span> {a.customer_name}
                          <span className="block opacity-80 truncate">{a.service_name}{staffName(a.staff_id) && staff.length > 1 ? ` · ${staffName(a.staff_id)}` : ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {open && (
        <AppointmentModal appt={open} settings={settings} staff={staff} canManage={canManage}
          onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} />
      )}
      {adding && (
        <NewAppointmentModal settings={settings} services={services} staff={staff}
          onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />
      )}
    </div>
  );
}

function AppointmentModal({ appt, settings, staff, canManage, onClose, onChanged }: {
  appt: Appointment; settings: BookingSettings; staff: BookingStaff[]; canManage: boolean; onClose: () => void; onChanged: () => void;
}) {
  const tz = settings.timezone;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(localDate(appt.starts_at, tz));
  const [time, setTime] = useState(localTime(appt.starts_at, tz));
  const [staffId, setStaffId] = useState(appt.staff_id ?? '');
  const [copied, setCopied] = useState(false);
  const length = Date.parse(appt.ends_at) - Date.parse(appt.starts_at);

  const run = async (patch: Partial<Appointment>) => {
    setBusy(true);
    setError(null);
    const e = await updateAppointment(appt.id, patch);
    setBusy(false);
    if (e) setError(e);
    else onChanged();
  };
  const move = () => {
    const start = zonedToIso(date, time, tz);
    run({ starts_at: start, ends_at: new Date(Date.parse(start) + length).toISOString(), staff_id: staffId || null });
  };
  const manageLink = `${window.location.origin}/book/m/${appt.manage_token}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(manageLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* select it by hand */ }
  };
  const past = Date.parse(appt.starts_at) < Date.now();

  return (
    <Modal isOpen onClose={onClose} title={appt.customer_name} subtitle={`${appt.service_name} · ${fmtWhen(appt.starts_at, tz)}`}>
      <div className="space-y-4 text-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-xs font-medium rounded-full border px-2 py-0.5 ${STATUS_STYLE[appt.status].replace('line-through', '')}`}>{STATUS_LABEL[appt.status]}</span>
          <span className="text-xs text-slate-500">{fmtDuration(Math.round(length / 60_000))}{staff.find((s) => s.id === appt.staff_id) ? ` with ${staff.find((s) => s.id === appt.staff_id)!.name}` : ''} · {SOURCE_LABEL[appt.source]}</span>
        </div>
        <div className="space-y-1">
          {appt.email && <p className="flex items-center gap-2 text-slate-700"><Mail className="w-4 h-4 text-slate-400" /><a className="hover:underline" href={`mailto:${appt.email}`}>{appt.email}</a></p>}
          {appt.phone && <p className="flex items-center gap-2 text-slate-700"><Phone className="w-4 h-4 text-slate-400" /><a className="hover:underline" href={`tel:${appt.phone}`}>{appt.phone}</a></p>}
          {appt.notes && <p className="text-slate-600 whitespace-pre-line bg-slate-50 rounded-lg p-2">{appt.notes}</p>}
          {appt.lead_id && <Link to="/leads" className="text-xs text-sky-600 hover:underline">Open in Leads</Link>}
        </div>
        <ul className="text-xs text-slate-500 space-y-0.5">
          {appt.confirmation_sent_at && <li>Confirmation emailed</li>}
          {appt.reminder_sent_at && <li>Reminder done</li>}
          {appt.review_request_id && <li>Review request sent after the appointment</li>}
          {appt.rescheduled_from && <li>Moved from {fmtWhen(appt.rescheduled_from, tz)}</li>}
          {appt.status === 'cancelled' && <li>Cancelled{appt.cancelled_by === 'customer' ? ' by the customer' : ''}{appt.cancel_reason ? `: “${appt.cancel_reason}”` : ''}</li>}
          {appt.google_error && <li className="text-rose-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Google Calendar: {appt.google_error}</li>}
          {appt.google_event_id && !appt.google_error && <li>In Google Calendar</li>}
        </ul>

        {canManage && (
          <>
            {moving ? (
              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" className="input-field" value={date} onChange={(e) => setDate(e.target.value)} aria-label="New date" />
                  <input type="time" className="input-field" value={time} onChange={(e) => setTime(e.target.value)} aria-label="New time" step={300} />
                </div>
                {staff.length > 1 && (
                  <select className="input-field" value={staffId} onChange={(e) => setStaffId(e.target.value)} aria-label="Staff">
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                )}
                <p className="text-xs text-slate-500">The customer isn’t emailed when you move it here; let them know, or send them the change link below.</p>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary text-sm" disabled={busy} onClick={move}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Move</button>
                  <button type="button" className="btn-secondary text-sm" onClick={() => setMoving(false)}>Back</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {appt.status === 'booked' && <button type="button" className="btn-secondary text-sm" onClick={() => setMoving(true)}>Move</button>}
                {appt.status === 'booked' && past && <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={() => run({ status: 'completed' })}>Mark done</button>}
                {(appt.status === 'booked' || appt.status === 'completed') && past && <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={() => run({ status: 'no_show' })}>No-show</button>}
                {appt.status === 'booked' && <button type="button" className="btn-secondary text-sm text-rose-600" disabled={busy} onClick={() => run({ status: 'cancelled' })}>Cancel appointment</button>}
                {appt.status !== 'booked' && !past && <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={() => run({ status: 'booked' })}>Book again</button>}
              </div>
            )}
            {appt.status === 'booked' && (
              <button type="button" onClick={copy} className="text-xs font-medium text-sky-600 hover:underline inline-flex items-center gap-1">
                <Copy className="w-3 h-3" /> {copied ? 'Copied' : 'Copy the customer’s change/cancel link'}
              </button>
            )}
          </>
        )}
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </div>
    </Modal>
  );
}

function NewAppointmentModal({ settings, services, staff, onClose, onSaved }: {
  settings: BookingSettings; services: BookingService[]; staff: BookingStaff[]; onClose: () => void; onSaved: () => void;
}) {
  const { location } = useLocationContext();
  const tz = settings.timezone;
  const active = services.filter((s) => s.active);
  const [serviceId, setServiceId] = useState(active[0]?.id ?? services[0]?.id ?? '');
  const service = services.find((s) => s.id === serviceId);
  const who = staff.filter((s) => !service || service.staff_ids.includes(s.id));
  const [staffId, setStaffId] = useState(who[0]?.id ?? staff[0]?.id ?? '');
  const [date, setDate] = useState(localDate(Date.now(), tz));
  const [time, setTime] = useState('09:00');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location || !service) return;
    setSaving(true);
    setError(null);
    const start = zonedToIso(date, time, tz);
    const msg = await createAppointment(location.id, {
      service_id: service.id, staff_id: staffId || null, service_name: service.name, customer_name: name,
      email: email || null, phone: phone || null, notes, starts_at: start,
      ends_at: new Date(Date.parse(start) + service.duration_minutes * 60_000).toISOString(), buffer_minutes: service.buffer_minutes,
    });
    setSaving(false);
    if (msg) setError(msg);
    else onSaved();
  };

  return (
    <Modal isOpen onClose={onClose} title="New appointment" subtitle={`Times are in ${tz}`}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="na-service" className="block text-sm font-medium text-slate-700 mb-1">Service</label>
            <select id="na-service" className="input-field" value={serviceId} onChange={(e) => {
              setServiceId(e.target.value);
              const next = services.find((s) => s.id === e.target.value);
              if (next && !next.staff_ids.includes(staffId)) setStaffId(next.staff_ids[0] ?? '');
            }}>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({fmtDuration(s.duration_minutes)})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="na-staff" className="block text-sm font-medium text-slate-700 mb-1">With</label>
            <select id="na-staff" className="input-field" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              {(who.length ? who : staff).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="na-date" className="block text-sm font-medium text-slate-700 mb-1">Date</label>
            <input id="na-date" type="date" className="input-field" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="na-time" className="block text-sm font-medium text-slate-700 mb-1">Time</label>
            <input id="na-time" type="time" className="input-field" value={time} onChange={(e) => setTime(e.target.value)} step={300} required />
          </div>
          <div>
            <label htmlFor="na-name" className="block text-sm font-medium text-slate-700 mb-1">Customer name</label>
            <input id="na-name" className="input-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </div>
          <div>
            <label htmlFor="na-email" className="block text-sm font-medium text-slate-700 mb-1">Email <span className="font-normal text-slate-400">(for the reminder and review request)</span></label>
            <input id="na-email" type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} />
          </div>
          <div>
            <label htmlFor="na-phone" className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
            <input id="na-phone" className="input-field" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} />
          </div>
        </div>
        <div>
          <label htmlFor="na-notes" className="block text-sm font-medium text-slate-700 mb-1">Notes</label>
          <textarea id="na-notes" className="input-field" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </div>
        <p className="text-xs text-slate-500">No confirmation is emailed for appointments you add here. The reminder and the review request afterwards still go out when an email is given.</p>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />} Add appointment</button>
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
