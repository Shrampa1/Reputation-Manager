import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { useLocationContext } from '@/context/LocationContext';

/** Booking calendar (E1): migration 050, the bookings function, /book/:key and /book/m/:token. */
export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type Hours = Partial<Record<Day, [string, string][]>>;
export type AppointmentStatus = 'booked' | 'completed' | 'cancelled' | 'no_show';

export interface BookingSettings {
  enabled: boolean;
  timezone: string;
  title: string;
  intro: string;
  accent: string;
  slot_minutes: number;
  min_notice_minutes: number;
  max_days_ahead: number;
  ask_phone: 'hidden' | 'optional' | 'required';
  allow_cancel: boolean;
  cancel_notice_hours: number;
  reminder_hours: number;
  review_request: boolean;
  review_delay_hours: number;
  confirmation_note: string;
  notify_email: string | null;
  updated_at?: string;
}
export interface BookingService {
  id: string;
  name: string;
  description: string;
  duration_minutes: number;
  buffer_minutes: number;
  price_label: string;
  active: boolean;
  sort: number;
  staff_ids: string[];
}
export interface BookingStaff {
  id: string;
  name: string;
  email: string | null;
  hours: Hours;
  google_calendar_id: string | null;
  ics_token: string;
  active: boolean;
  sort: number;
}
export interface TimeOff { id: string; staff_id: string; starts_at: string; ends_at: string; note: string }
export interface Appointment {
  id: string;
  service_id: string | null;
  staff_id: string | null;
  service_name: string;
  customer_name: string;
  email: string | null;
  phone: string | null;
  notes: string;
  starts_at: string;
  ends_at: string;
  buffer_minutes: number;
  status: AppointmentStatus;
  source: 'booking_page' | 'chat' | 'funnel' | 'manual' | 'api';
  manage_token: string;
  lead_id: string | null;
  confirmation_sent_at: string | null;
  reminder_sent_at: string | null;
  review_request_id: string | null;
  google_event_id: string | null;
  google_synced_at: string | null;
  google_error: string | null;
  cancelled_at: string | null;
  cancelled_by: 'customer' | 'team' | null;
  cancel_reason: string | null;
  rescheduled_from: string | null;
  created_at: string;
}

export const DAYS: [Day, string][] = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
export const STATUS_LABEL: Record<AppointmentStatus, string> = { booked: 'Booked', completed: 'Done', cancelled: 'Cancelled', no_show: 'No-show' };
export const SOURCE_LABEL: Record<Appointment['source'], string> = { booking_page: 'Booking page', chat: 'Website chat', funnel: 'Funnel', manual: 'Added by team', api: 'Connected app' };
export const DEFAULT_HOURS: Hours = { mon: [['09:00', '17:00']], tue: [['09:00', '17:00']], wed: [['09:00', '17:00']], thu: [['09:00', '17:00']], fri: [['09:00', '17:00']], sat: [], sun: [] };

export const browserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};
export const defaultSettings = (): BookingSettings => ({
  enabled: false, timezone: browserTimezone(), title: 'Book an appointment', intro: '', accent: '#0284c7', slot_minutes: 30,
  min_notice_minutes: 120, max_days_ahead: 60, ask_phone: 'optional', allow_cancel: true, cancel_notice_hours: 12,
  reminder_hours: 24, review_request: true, review_delay_hours: 2, confirmation_note: '', notify_email: null,
});

// ---------------------------------------------------------------- time zones
/** How far the zone's wall clock is ahead of UTC at this instant (ms). */
function zoneOffset(utcMs: number, timezone: string) {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch {
    // an unknown zone shouldn't break the page: treat it as UTC
    return 0;
  }
  const parts = fmt.formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(utcMs / 1000) * 1000;
}
/** UTC instant (ISO) of a wall-clock date + "HH:MM" in the zone. */
export function zonedToIso(date: string, time: string, timezone: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  return new Date(wall - zoneOffset(wall - zoneOffset(wall, timezone), timezone)).toISOString();
}
/** YYYY-MM-DD of an instant in the zone. */
export const localDate = (iso: string | number, timezone: string) => {
  const ms = typeof iso === 'number' ? iso : Date.parse(iso);
  return new Date(ms + zoneOffset(ms, timezone)).toISOString().slice(0, 10);
};
/** HH:MM of an instant in the zone. */
export const localTime = (iso: string, timezone: string) => {
  const ms = Date.parse(iso);
  return new Date(ms + zoneOffset(ms, timezone)).toISOString().slice(11, 16);
};
export const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
/** Monday of the week containing the date. */
export const weekStart = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(date, -((dow + 6) % 7));
};
/** The zone if the browser knows it, otherwise UTC. */
const zone = (timezone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return timezone;
  } catch {
    return 'UTC';
  }
};
export const fmtTime = (iso: string, timezone: string) =>
  new Intl.DateTimeFormat(undefined, { timeZone: zone(timezone), hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export const fmtDay = (date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
export const fmtWhen = (iso: string, timezone: string) =>
  new Intl.DateTimeFormat(undefined, { timeZone: zone(timezone), weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
export const timezones = (): string[] => {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
    // browsers leave UTC out of their list
    return list.includes('UTC') ? list : ['UTC', ...list];
  } catch {
    return ['UTC'];
  }
};

// ---------------------------------------------------------------- public API
export const bookingsApi = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bookings`;
export const bookingPageUrl = (key: string) => `${window.location.origin}/book/${key}`;
export const feedUrl = (token: string) => `${bookingsApi()}?feed=${token}`;
export const embedSnippet = (key: string) =>
  `<iframe src="${bookingPageUrl(key)}?embed=1" title="Book an appointment" style="width:100%;min-height:640px;border:0;" loading="lazy"></iframe>`;

export type PublicService = { id: string; name: string; description: string; duration: number; price: string; staff: { id: string; name: string }[] };
export type PublicBooking = {
  businessName: string; address: string | null; phone: string | null; title: string; intro: string; accent: string; timezone: string;
  askPhone: 'hidden' | 'optional' | 'required'; allowCancel: boolean; cancelNoticeHours: number; showBranding: boolean; services: PublicService[];
};
export type PublicSlot = { start: string; staff: string[] };

async function api<T>(qs: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${bookingsApi()}${qs}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Something went wrong. Please try again.');
  return body as T;
}
export const getPublicBooking = (key: string) => api<PublicBooking>(`?key=${encodeURIComponent(key)}`);
export const getSlots = (key: string, service: string, from: string, days: number, staff?: string | null) =>
  api<{ timezone: string; slots: PublicSlot[] }>(`?key=${encodeURIComponent(key)}&service=${encodeURIComponent(service)}&from=${from}&days=${days}${staff ? `&staff=${encodeURIComponent(staff)}` : ''}`);
export const postBooking = <T>(body: Record<string, unknown>) =>
  api<T>('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// ---------------------------------------------------------------- team
const SETTINGS_COLUMNS = 'enabled, timezone, title, intro, accent, slot_minutes, min_notice_minutes, max_days_ahead, ask_phone, allow_cancel, cancel_notice_hours, reminder_hours, review_request, review_delay_hours, confirmation_note, notify_email, updated_at';
const APPT_COLUMNS = 'id, service_id, staff_id, service_name, customer_name, email, phone, notes, starts_at, ends_at, buffer_minutes, status, source, manage_token, lead_id, confirmation_sent_at, reminder_sent_at, review_request_id, google_event_id, google_synced_at, google_error, cancelled_at, cancelled_by, cancel_reason, rescheduled_from, created_at';

/** Settings, services, staff and time off for the active business; `missing` when migration 050 isn't run. */
export function useBookingSetup() {
  const { location } = useLocationContext();
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [services, setServices] = useState<BookingService[]>([]);
  const [staff, setStaff] = useState<BookingStaff[]>([]);
  const [timeOff, setTimeOff] = useState<TimeOff[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    if (!location) return;
    const [s, sv, st, links, off] = await Promise.all([
      supabase.from('booking_settings').select(SETTINGS_COLUMNS).eq('location_id', location.id).maybeSingle(),
      supabase.from('booking_services').select('id, name, description, duration_minutes, buffer_minutes, price_label, active, sort').eq('location_id', location.id).order('sort').order('name'),
      supabase.from('booking_staff').select('id, name, email, hours, google_calendar_id, ics_token, active, sort').eq('location_id', location.id).order('sort').order('name'),
      supabase.from('booking_service_staff').select('service_id, staff_id'),
      supabase.from('booking_time_off').select('id, staff_id, starts_at, ends_at, note').eq('location_id', location.id)
        .gte('ends_at', new Date(Date.now() - 86_400_000).toISOString()).order('starts_at'),
    ]);
    if (s.error?.code === '42P01' || sv.error?.code === '42P01') {
      setMissing(true);
      setLoading(false);
      return;
    }
    setSettings((s.data as BookingSettings | null) ?? defaultSettings());
    const linkRows = (links.data ?? []) as { service_id: string; staff_id: string }[];
    setServices(((sv.data ?? []) as Omit<BookingService, 'staff_ids'>[]).map((x) => ({ ...x, staff_ids: linkRows.filter((l) => l.service_id === x.id).map((l) => l.staff_id) })));
    setStaff((st.data ?? []) as BookingStaff[]);
    setTimeOff((off.data ?? []) as TimeOff[]);
    setLoading(false);
  }, [location]);

  useEffect(() => {
    load();
  }, [load]);

  return { settings, services, staff, timeOff, loading, missing, reload: load };
}

/** Appointments overlapping [from, to) (ISO instants). */
export function useAppointments(from: string, to: string) {
  const { location } = useLocationContext();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!location) return;
    const { data } = await supabase.from('appointments').select(APPT_COLUMNS).eq('location_id', location.id)
      .lt('starts_at', to).gt('ends_at', from).order('starts_at');
    setAppointments((data ?? []) as Appointment[]);
    setLoading(false);
  }, [location, from, to]);
  useEffect(() => {
    load();
    // bookings made online show up without a reload
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30_000);
    return () => clearInterval(timer);
  }, [load]);
  return { appointments, loading, reload: load };
}

const err = (e: { message: string } | null) => e?.message ?? null;

export async function saveSettings(locationId: string, values: BookingSettings) {
  const { updated_at: _skip, ...rest } = values;
  void _skip;
  const { error } = await supabase.from('booking_settings').upsert({ location_id: locationId, ...rest });
  return err(error);
}

export async function saveService(locationId: string, s: Omit<BookingService, 'id'> & { id?: string }) {
  const { staff_ids, id, ...fields } = s;
  const { data, error } = id
    ? await supabase.from('booking_services').update(fields).eq('id', id).select('id').single()
    : await supabase.from('booking_services').insert({ location_id: locationId, ...fields }).select('id').single();
  if (error || !data) return err(error) ?? 'Couldn’t save the service';
  const serviceId = data.id as string;
  // Replace who does it
  const { error: delError } = await supabase.from('booking_service_staff').delete().eq('service_id', serviceId);
  if (delError) return delError.message;
  if (staff_ids.length) {
    const { error: insError } = await supabase.from('booking_service_staff').insert(staff_ids.map((staff_id) => ({ service_id: serviceId, staff_id })));
    if (insError) return insError.message;
  }
  return null;
}
export const deleteService = async (id: string) => err((await supabase.from('booking_services').delete().eq('id', id)).error);

export async function saveStaff(locationId: string, s: Omit<BookingStaff, 'id' | 'ics_token'> & { id?: string }) {
  const { id, ...fields } = s;
  const { error } = id
    ? await supabase.from('booking_staff').update(fields).eq('id', id)
    : await supabase.from('booking_staff').insert({ location_id: locationId, ...fields });
  return err(error);
}
export const deleteStaff = async (id: string) => err((await supabase.from('booking_staff').delete().eq('id', id)).error);
export const rotateFeed = async (staffId: string) => err((await supabase.rpc('rotate_booking_feed', { p_staff: staffId })).error);

export const addTimeOff = async (locationId: string, staffId: string, startsAt: string, endsAt: string, note: string) =>
  err((await supabase.from('booking_time_off').insert({ staff_id: staffId, location_id: locationId, starts_at: startsAt, ends_at: endsAt, note })).error);
export const deleteTimeOff = async (id: string) => err((await supabase.from('booking_time_off').delete().eq('id', id)).error);

export async function createAppointment(locationId: string, a: Pick<Appointment, 'service_id' | 'staff_id' | 'service_name' | 'customer_name' | 'email' | 'phone' | 'notes' | 'starts_at' | 'ends_at' | 'buffer_minutes'>) {
  const { error } = await supabase.from('appointments').insert({ location_id: locationId, ...a });
  return err(error);
}
export const updateAppointment = async (id: string, patch: Partial<Appointment>) =>
  err((await supabase.from('appointments').update(patch).eq('id', id)).error);

export const googleCalendars = () => callFunction<{ connected: boolean; calendars: { id: string; name: string; primary: boolean }[]; error?: string }>('bookings', { action: 'calendars' });
export const syncGoogleNow = () => callFunction<{ synced: number }>('bookings', { action: 'sync' });

/** "1 h 30 min" */
export const fmtDuration = (mins: number) => {
  const h = Math.floor(mins / 60), m = mins % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ') || '0 min';
};
