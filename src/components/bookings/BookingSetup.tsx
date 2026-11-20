import { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, ExternalLink, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { useIntegrations } from '@/hooks/useSupabaseData';
import { startOAuth } from '@/lib/integrations';
import {
  DAYS, DEFAULT_HOURS, addTimeOff, bookingPageUrl, deleteService, deleteStaff, deleteTimeOff, embedSnippet, feedUrl, fmtDuration,
  fmtWhen, googleCalendars, rotateFeed, saveService, saveSettings, saveStaff, syncGoogleNow, timezones, zonedToIso,
  type BookingService, type BookingSettings, type BookingStaff, type Hours, type TimeOff,
} from '@/lib/bookings';

type Msg = { ok: boolean; text: string } | null;
const Status = ({ msg }: { msg: Msg }) => (msg ? (
  <span className={`text-sm inline-flex items-center gap-1.5 ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
    {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {msg.text}
  </span>
) : null);

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* select it by hand */ }
  };
  return { copied, copy };
}

// ================================================================ services
export function ServicesTab({ services, staff, canEdit, onChanged }: { services: BookingService[]; staff: BookingStaff[]; canEdit: boolean; onChanged: () => void }) {
  const [editing, setEditing] = useState<BookingService | 'new' | null>(null);
  return (
    <div className="space-y-3">
      {services.length === 0 && <p className="text-sm text-slate-500">Add what customers can book, e.g. “Consultation, 30 minutes”.</p>}
      <ul className="space-y-2">
        {services.map((s) => (
          <li key={s.id} className="card p-4 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{s.name} {!s.active && <span className="text-xs font-normal text-slate-400">(hidden)</span>}</p>
              <p className="text-xs text-slate-500">
                {fmtDuration(s.duration_minutes)}{s.buffer_minutes ? ` + ${s.buffer_minutes} min gap after` : ''}{s.price_label ? ` · ${s.price_label}` : ''} ·{' '}
                {s.staff_ids.length ? staff.filter((x) => s.staff_ids.includes(x.id)).map((x) => x.name).join(', ') : <span className="text-amber-700">nobody assigned, so it isn’t bookable</span>}
              </p>
              {s.description && <p className="text-xs text-slate-500 mt-1">{s.description}</p>}
            </div>
            {canEdit && <button type="button" className="text-sm font-medium text-sky-600 hover:underline" onClick={() => setEditing(s)}>Edit</button>}
          </li>
        ))}
      </ul>
      {canEdit && <button type="button" className="btn-secondary text-sm" onClick={() => setEditing('new')} disabled={!staff.length}><Plus className="w-4 h-4" /> Add service</button>}
      {canEdit && !staff.length && <p className="text-xs text-slate-500">Add a staff member first (Staff &amp; hours tab).</p>}
      {editing && (
        <ServiceForm service={editing === 'new' ? null : editing} staff={staff} onDone={() => { setEditing(null); onChanged(); }} onCancel={() => setEditing(null)} />
      )}
    </div>
  );
}

function ServiceForm({ service, staff, onDone, onCancel }: { service: BookingService | null; staff: BookingStaff[]; onDone: () => void; onCancel: () => void }) {
  const { location } = useLocationContext();
  const [f, setF] = useState<Omit<BookingService, 'id'>>(service ?? {
    name: '', description: '', duration_minutes: 30, buffer_minutes: 0, price_label: '', active: true, sort: 0, staff_ids: staff.map((s) => s.id),
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const toggle = (id: string) => setF({ ...f, staff_ids: f.staff_ids.includes(id) ? f.staff_ids.filter((x) => x !== id) : [...f.staff_ids, id] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    setSaving(true);
    const err = await saveService(location.id, { ...f, id: service?.id });
    setSaving(false);
    if (err) setMsg({ ok: false, text: err });
    else onDone();
  };
  const remove = async () => {
    if (!service || !confirm(`Delete “${service.name}”? Past appointments keep their details.`)) return;
    const err = await deleteService(service.id);
    if (err) setMsg({ ok: false, text: err });
    else onDone();
  };

  return (
    <form onSubmit={save} className="card p-4 space-y-3 border-sky-200">
      <h3 className="text-sm font-semibold text-slate-900">{service ? 'Edit service' : 'New service'}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="sv-name" className="block text-sm font-medium text-slate-700 mb-1">Name</label>
          <input id="sv-name" className="input-field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={100} required />
        </div>
        <div>
          <label htmlFor="sv-dur" className="block text-sm font-medium text-slate-700 mb-1">Length (minutes)</label>
          <input id="sv-dur" type="number" min={5} max={480} step={5} className="input-field" value={f.duration_minutes} onChange={(e) => setF({ ...f, duration_minutes: Number(e.target.value) })} required />
        </div>
        <div>
          <label htmlFor="sv-buf" className="block text-sm font-medium text-slate-700 mb-1">Gap after (minutes) <span className="font-normal text-slate-400">to tidy up or travel</span></label>
          <input id="sv-buf" type="number" min={0} max={240} step={5} className="input-field" value={f.buffer_minutes} onChange={(e) => setF({ ...f, buffer_minutes: Number(e.target.value) })} />
        </div>
        <div>
          <label htmlFor="sv-price" className="block text-sm font-medium text-slate-700 mb-1">Price <span className="font-normal text-slate-400">(shown as written, optional)</span></label>
          <input id="sv-price" className="input-field" placeholder="$95 or Free" value={f.price_label} onChange={(e) => setF({ ...f, price_label: e.target.value })} maxLength={40} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700 self-end pb-2">
          <input type="checkbox" className="rounded border-slate-300" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Customers can book it
        </label>
        <div className="sm:col-span-2">
          <label htmlFor="sv-desc" className="block text-sm font-medium text-slate-700 mb-1">Description</label>
          <textarea id="sv-desc" className="input-field" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={600} />
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700 mb-1">Who does it</legend>
        <div className="flex flex-wrap gap-3">
          {staff.map((s) => (
            <label key={s.id} className="flex items-center gap-1.5 text-sm text-slate-700">
              <input type="checkbox" className="rounded border-slate-300" checked={f.staff_ids.includes(s.id)} onChange={() => toggle(s.id)} /> {s.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-2 flex-wrap">
        <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
        <button type="button" className="btn-secondary text-sm" onClick={onCancel}>Cancel</button>
        {service && <button type="button" className="text-sm text-rose-600 hover:underline ml-auto" onClick={remove}>Delete</button>}
        <Status msg={msg} />
      </div>
    </form>
  );
}

// ================================================================ staff
export function StaffTab({ staff, timeOff, settings, canEdit, canManage, onChanged }: {
  staff: BookingStaff[]; timeOff: TimeOff[]; settings: BookingSettings; canEdit: boolean; canManage: boolean; onChanged: () => void;
}) {
  const [editing, setEditing] = useState<BookingStaff | 'new' | null>(null);
  const [calendars, setCalendars] = useState<{ id: string; name: string }[] | null>(null);
  const { copied, copy } = useCopy();
  useEffect(() => {
    if (!canEdit) return;
    googleCalendars().then((r) => setCalendars(r.connected ? r.calendars : null)).catch(() => setCalendars(null));
  }, [canEdit]);

  const summary = (h: Hours) => DAYS.filter(([d]) => h[d]?.length).map(([d, label]) => `${label.slice(0, 3)} ${h[d]!.map(([a, b]) => `${a}–${b}`).join(', ')}`).join(' · ') || 'No working hours';

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {staff.map((s) => (
          <li key={s.id} className="card p-4 space-y-2">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{s.name} {!s.active && <span className="text-xs font-normal text-slate-400">(not taking bookings)</span>}</p>
                <p className="text-xs text-slate-500">{summary(s.hours)}</p>
                {s.email && <p className="text-xs text-slate-500">Booking emails to {s.email}</p>}
                {s.google_calendar_id && <p className="text-xs text-slate-500">Google calendar: {calendars?.find((c) => c.id === s.google_calendar_id)?.name ?? s.google_calendar_id}</p>}
              </div>
              {canEdit && <button type="button" className="text-sm font-medium text-sky-600 hover:underline" onClick={() => setEditing(s)}>Edit</button>}
            </div>
            <TimeOffList staff={s} items={timeOff.filter((t) => t.staff_id === s.id)} tz={settings.timezone} canManage={canManage} onChanged={onChanged} />
            {canEdit && (
              <p className="text-xs text-slate-500 flex items-center gap-2 flex-wrap">
                Outlook / Apple calendar:
                <button type="button" className="font-medium text-sky-600 hover:underline inline-flex items-center gap-1" onClick={() => copy(s.id, feedUrl(s.ics_token))}>
                  {copied === s.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} {copied === s.id ? 'Copied' : 'Copy subscribe link'}
                </button>
                <button type="button" className="text-slate-400 hover:text-slate-600 inline-flex items-center gap-1" title="Make a new link (the old one stops working)"
                  onClick={async () => { if (confirm('Make a new link? Calendars using the old link stop updating.')) { await rotateFeed(s.id); onChanged(); } }}>
                  <RefreshCw className="w-3 h-3" /> New link
                </button>
              </p>
            )}
          </li>
        ))}
      </ul>
      {canEdit && <button type="button" className="btn-secondary text-sm" onClick={() => setEditing('new')}><Plus className="w-4 h-4" /> Add staff member</button>}
      {editing && (
        <StaffForm member={editing === 'new' ? null : editing} calendars={calendars} onDone={() => { setEditing(null); onChanged(); }} onCancel={() => setEditing(null)} />
      )}
    </div>
  );
}

function HoursEditor({ hours, onChange }: { hours: Hours; onChange: (h: Hours) => void }) {
  const set = (d: keyof Hours, ranges: [string, string][]) => onChange({ ...hours, [d]: ranges });
  return (
    <div className="space-y-1.5">
      {DAYS.map(([d, label]) => {
        const ranges = hours[d] ?? [];
        return (
          <div key={d} className="flex items-center gap-2 flex-wrap text-sm">
            <label className="flex items-center gap-1.5 w-28 text-slate-700">
              <input type="checkbox" className="rounded border-slate-300" checked={ranges.length > 0} onChange={(e) => set(d, e.target.checked ? [['09:00', '17:00']] : [])} /> {label}
            </label>
            {ranges.map(([a, b], i) => (
              <span key={i} className="flex items-center gap-1">
                <input type="time" className="input-field !w-auto !py-1 text-sm" value={a} aria-label={`${label} start ${i + 1}`} onChange={(e) => set(d, ranges.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} />
                –
                <input type="time" className="input-field !w-auto !py-1 text-sm" value={b === '24:00' ? '23:59' : b} aria-label={`${label} end ${i + 1}`} onChange={(e) => set(d, ranges.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} />
                {i > 0 && <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove break" onClick={() => set(d, ranges.filter((_, j) => j !== i))}><Trash2 className="w-3.5 h-3.5" /></button>}
              </span>
            ))}
            {ranges.length > 0 && ranges.length < 3 && (
              <button type="button" className="text-xs text-sky-600 hover:underline" onClick={() => set(d, [...ranges, ['13:00', '17:00']])}>+ add hours (e.g. after lunch)</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StaffForm({ member, calendars, onDone, onCancel }: { member: BookingStaff | null; calendars: { id: string; name: string }[] | null; onDone: () => void; onCancel: () => void }) {
  const { location } = useLocationContext();
  const [f, setF] = useState<Omit<BookingStaff, 'id' | 'ics_token'>>(() => {
    if (!member) return { name: '', email: null, hours: DEFAULT_HOURS, google_calendar_id: null, active: true, sort: 0 };
    const { id: _id, ics_token: _t, ...rest } = member;
    void _id; void _t;
    return rest;
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    setSaving(true);
    const err = await saveStaff(location.id, { ...f, id: member?.id });
    setSaving(false);
    if (err) setMsg({ ok: false, text: err });
    else onDone();
  };
  const remove = async () => {
    if (!member || !confirm(`Remove ${member.name}? Their past appointments stay, without a staff member.`)) return;
    const err = await deleteStaff(member.id);
    if (err) setMsg({ ok: false, text: err });
    else onDone();
  };
  return (
    <form onSubmit={save} className="card p-4 space-y-3 border-sky-200">
      <h3 className="text-sm font-semibold text-slate-900">{member ? `Edit ${member.name}` : 'New staff member'}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="st-name" className="block text-sm font-medium text-slate-700 mb-1">Name <span className="font-normal text-slate-400">(customers see it)</span></label>
          <input id="st-name" className="input-field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} required />
        </div>
        <div>
          <label htmlFor="st-email" className="block text-sm font-medium text-slate-700 mb-1">Email for new bookings <span className="font-normal text-slate-400">(optional)</span></label>
          <input id="st-email" type="email" className="input-field" value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value || null })} maxLength={200} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="st-cal" className="block text-sm font-medium text-slate-700 mb-1">Google calendar</label>
          {calendars ? (
            <select id="st-cal" className="input-field" value={f.google_calendar_id ?? ''} onChange={(e) => setF({ ...f, google_calendar_id: e.target.value || null })}>
              <option value="">Don’t use Google Calendar</option>
              {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          ) : (
            <p className="text-xs text-slate-500">Connect Google Calendar in the Settings tab to block times that are busy there and add bookings to it.</p>
          )}
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700 mb-1.5">Working hours</legend>
        <HoursEditor hours={f.hours} onChange={(hours) => setF({ ...f, hours })} />
      </fieldset>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" className="rounded border-slate-300" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Taking bookings
      </label>
      <div className="flex items-center gap-2 flex-wrap">
        <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
        <button type="button" className="btn-secondary text-sm" onClick={onCancel}>Cancel</button>
        {member && <button type="button" className="text-sm text-rose-600 hover:underline ml-auto" onClick={remove}>Remove</button>}
        <Status msg={msg} />
      </div>
    </form>
  );
}

function TimeOffList({ staff, items, tz, canManage, onChanged }: { staff: BookingStaff; items: TimeOff[]; tz: string; canManage: boolean; onChanged: () => void }) {
  const { location } = useLocationContext();
  const [adding, setAdding] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location || !from || !to) return;
    // whole days, in the business's time zone
    const toNext = new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const err = await addTimeOff(location.id, staff.id, zonedToIso(from, '00:00', tz), zonedToIso(toNext, '00:00', tz), note);
    if (err) setError(err);
    else {
      setAdding(false);
      setFrom(''); setTo(''); setNote('');
      onChanged();
    }
  };
  if (!items.length && !canManage) return null;
  return (
    <div className="text-xs text-slate-600 space-y-1">
      {items.map((t) => (
        <p key={t.id} className="flex items-center gap-2">
          <span className="font-medium">Time off:</span> {fmtWhen(t.starts_at, tz).replace(/,? \d.*$/, '')} – {fmtWhen(new Date(Date.parse(t.ends_at) - 1).toISOString(), tz).replace(/,? \d.*$/, '')}{t.note ? ` (${t.note})` : ''}
          {canManage && <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove time off" onClick={async () => { await deleteTimeOff(t.id); onChanged(); }}><Trash2 className="w-3 h-3" /></button>}
        </p>
      ))}
      {canManage && (adding ? (
        <form onSubmit={add} className="flex items-center gap-2 flex-wrap">
          <input type="date" className="input-field !w-auto !py-1 text-xs" value={from} onChange={(e) => { setFrom(e.target.value); if (!to) setTo(e.target.value); }} aria-label="First day off" required />
          to
          <input type="date" className="input-field !w-auto !py-1 text-xs" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="Last day off" required />
          <input className="input-field !w-40 !py-1 text-xs" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <button type="submit" className="btn-secondary !py-1 text-xs">Add</button>
          <button type="button" className="text-slate-500 hover:underline" onClick={() => setAdding(false)}>Cancel</button>
          {error && <span className="text-rose-700">{error}</span>}
        </form>
      ) : (
        <button type="button" className="text-sky-600 hover:underline" onClick={() => setAdding(true)}>+ Add time off</button>
      ))}
    </div>
  );
}

// ================================================================ settings
export function SettingsTab({ settings, canEdit, onSaved }: { settings: BookingSettings; canEdit: boolean; onSaved: () => void }) {
  const { location, can } = useLocationContext();
  const [f, setF] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const { copied, copy } = useCopy();
  useEffect(() => setF(settings), [settings]);
  const set = <K extends keyof BookingSettings>(k: K, v: BookingSettings[K]) => setF((x) => ({ ...x, [k]: v }));
  const key = location?.public_key;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    setSaving(true);
    const err = await saveSettings(location.id, f);
    setSaving(false);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: f.enabled ? 'Saved. Your booking page is live.' : 'Saved.' });
    if (!err) onSaved();
  };
  const num = (k: keyof BookingSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set(k, Number(e.target.value) as never);

  return (
    <div className="space-y-5">
      <form onSubmit={save} className="card p-5 space-y-4">
        <fieldset disabled={!canEdit} className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input type="checkbox" className="rounded border-slate-300" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Online booking is on
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bs-title" className="block text-sm font-medium text-slate-700 mb-1">Page title</label>
              <input id="bs-title" className="input-field" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={100} required />
            </div>
            <div>
              <label htmlFor="bs-tz" className="block text-sm font-medium text-slate-700 mb-1">Time zone</label>
              <select id="bs-tz" className="input-field" value={f.timezone} onChange={(e) => set('timezone', e.target.value)}>
                {[...new Set([f.timezone, ...timezones()])].map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bs-intro" className="block text-sm font-medium text-slate-700 mb-1">Intro <span className="font-normal text-slate-400">(optional)</span></label>
              <textarea id="bs-intro" className="input-field" rows={2} value={f.intro} onChange={(e) => set('intro', e.target.value)} maxLength={1000} />
            </div>
            <div>
              <label htmlFor="bs-slot" className="block text-sm font-medium text-slate-700 mb-1">Start times every</label>
              <select id="bs-slot" className="input-field" value={f.slot_minutes} onChange={num('slot_minutes')}>
                {[10, 15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{fmtDuration(m)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="bs-accent" className="block text-sm font-medium text-slate-700 mb-1">Colour</label>
              <input id="bs-accent" type="color" className="h-[42px] w-16 rounded-lg border border-slate-300 cursor-pointer" value={f.accent} onChange={(e) => set('accent', e.target.value)} />
            </div>
            <div>
              <label htmlFor="bs-notice" className="block text-sm font-medium text-slate-700 mb-1">Earliest booking</label>
              <select id="bs-notice" className="input-field" value={f.min_notice_minutes} onChange={num('min_notice_minutes')}>
                {[[0, 'Any time'], [60, '1 hour ahead'], [120, '2 hours ahead'], [240, '4 hours ahead'], [720, '12 hours ahead'], [1440, '1 day ahead'], [2880, '2 days ahead'], [10080, '1 week ahead']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="bs-ahead" className="block text-sm font-medium text-slate-700 mb-1">Latest booking</label>
              <select id="bs-ahead" className="input-field" value={f.max_days_ahead} onChange={num('max_days_ahead')}>
                {[7, 14, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days ahead</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="bs-phone" className="block text-sm font-medium text-slate-700 mb-1">Ask for a phone number</label>
              <select id="bs-phone" className="input-field" value={f.ask_phone} onChange={(e) => set('ask_phone', e.target.value as BookingSettings['ask_phone'])}>
                <option value="optional">Optional</option><option value="required">Required</option><option value="hidden">Don’t ask</option>
              </select>
            </div>
            <div>
              <label htmlFor="bs-notify" className="block text-sm font-medium text-slate-700 mb-1">Also email new bookings to <span className="font-normal text-slate-400">(optional)</span></label>
              <input id="bs-notify" type="email" className="input-field" value={f.notify_email ?? ''} onChange={(e) => set('notify_email', e.target.value || null)} maxLength={200} />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-sm text-slate-700 flex-wrap">
              <input type="checkbox" className="rounded border-slate-300" checked={f.allow_cancel} onChange={(e) => set('allow_cancel', e.target.checked)} />
              Customers can cancel or move online, up to
              <input type="number" min={0} max={336} className="input-field !w-20 !py-1 text-sm" value={f.cancel_notice_hours} onChange={num('cancel_notice_hours')} aria-label="Hours before" />
              hours before
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 flex-wrap">
              Reminder email
              <select className="input-field !w-auto !py-1 text-sm" value={f.reminder_hours} onChange={num('reminder_hours')} aria-label="Reminder">
                {[[0, 'Off'], [1, '1 hour before'], [2, '2 hours before'], [3, '3 hours before'], [6, '6 hours before'], [12, '12 hours before'], [24, '1 day before'], [48, '2 days before'], [72, '3 days before']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 flex-wrap">
              <input type="checkbox" className="rounded border-slate-300" checked={f.review_request} onChange={(e) => set('review_request', e.target.checked)} />
              Ask for a review
              <input type="number" min={0} max={168} className="input-field !w-20 !py-1 text-sm" value={f.review_delay_hours} onChange={num('review_delay_hours')} aria-label="Hours after" />
              hours after the appointment
            </label>
            <p className="text-xs text-slate-500 pl-6">Not for no-shows or cancellations, and not if the customer was asked in the last 30 days.</p>
          </div>
          <div>
            <label htmlFor="bs-note" className="block text-sm font-medium text-slate-700 mb-1">Note in the confirmation email <span className="font-normal text-slate-400">(e.g. parking, what to bring)</span></label>
            <textarea id="bs-note" className="input-field" rows={2} value={f.confirmation_note} onChange={(e) => set('confirmation_note', e.target.value)} maxLength={1000} />
          </div>
        </fieldset>
        {canEdit && (
          <div className="flex items-center gap-3 flex-wrap">
            <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
            <Status msg={msg} />
          </div>
        )}
      </form>

      {key && (
        <section className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Share your booking page</h2>
          {!settings.enabled && <p className="text-sm text-amber-700">Switch online booking on and save first.</p>}
          <div className="flex items-center gap-2 flex-wrap">
            <code className="text-xs bg-slate-100 rounded px-2 py-1 break-all">{bookingPageUrl(key)}</code>
            <button type="button" className="btn-secondary text-sm" onClick={() => copy('link', bookingPageUrl(key))}>{copied === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy link</button>
            <a href={bookingPageUrl(key)} target="_blank" rel="noreferrer" className="btn-secondary text-sm"><ExternalLink className="w-4 h-4" /> Open</a>
          </div>
          <p className="text-sm text-slate-500">To put it on your website, paste this where the booking calendar should appear:</p>
          <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap break-all">{embedSnippet(key)}</pre>
          <button type="button" className="btn-secondary text-sm" onClick={() => copy('embed', embedSnippet(key))}>{copied === 'embed' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copy code</button>
          <p className="text-xs text-slate-500">Funnels have a “Booking calendar” block, and the website chat offers a “Book a time” button when a visitor wants an appointment.</p>
        </section>
      )}

      {can('integrations.manage') && <GoogleCalendarCard />}
    </div>
  );
}

function GoogleCalendarCard() {
  const { integrations, loading } = useIntegrations();
  const conn = integrations.find((i) => i.provider === 'google_calendar');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const connect = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await startOAuth('google_calendar');
    } catch (e) {
      setBusy(false);
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t start the Google sign-in' });
    }
  };
  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncGoogleNow();
      setMsg({ ok: true, text: r.synced ? `${r.synced} updated in Google.` : 'Google Calendar is up to date.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Sync failed' });
    } finally {
      setBusy(false);
    }
  };
  if (loading) return null;
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-base font-semibold text-slate-900">Google Calendar</h2>
      <p className="text-sm text-slate-500">Times busy in Google aren’t offered to customers, and every booking is added to the staff member’s Google calendar (choose it under Staff &amp; hours). For Outlook or Apple, use each staff member’s subscribe link.</p>
      {conn && conn.status === 'connected' ? (
        <p className="text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Connected{conn.account_name ? ` as ${conn.account_name}` : ''}</p>
      ) : conn?.status === 'error' ? (
        <p className="text-sm text-rose-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> {conn.last_error ?? 'Needs reconnecting'}</p>
      ) : null}
      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" className={conn ? 'btn-secondary text-sm' : 'btn-primary text-sm'} disabled={busy} onClick={connect}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} {conn ? 'Reconnect' : 'Connect Google Calendar'}
        </button>
        {conn?.status === 'connected' && <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={sync}><RefreshCw className="w-4 h-4" /> Sync now</button>}
        <Status msg={msg} />
      </div>
    </section>
  );
}
