import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { useBookingSetup } from '@/lib/bookings';
import { BookingCalendar } from '@/components/bookings/BookingCalendar';
import { ServicesTab, SettingsTab, StaffTab } from '@/components/bookings/BookingSetup';

type Tab = 'calendar' | 'services' | 'staff' | 'settings';
const TABS: [Tab, string][] = [['calendar', 'Calendar'], ['services', 'Services'], ['staff', 'Staff & hours'], ['settings', 'Settings']];

/** E1: appointments customers book online (booking page, funnels, website chat) or the team adds. */
export function BookingsPage() {
  const { can } = useLocationContext();
  const canEdit = can('business.edit');
  const canManage = can('bookings.manage');
  const [params, setParams] = useSearchParams();
  const { settings, services, staff, timeOff, loading, missing, reload } = useBookingSetup();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const ready = Boolean(settings?.enabled && services.some((s) => s.active && s.staff_ids.length));
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.some(([t]) => t === requested) ? requested : ready ? 'calendar' : canEdit ? 'settings' : 'calendar';
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p; }, { replace: true });

  // Back from the Google sign-in: /bookings?tab=settings&integration=google_calendar&status=connected|error
  useEffect(() => {
    if (params.get('integration') !== 'google_calendar') return;
    const status = params.get('status');
    setNotice(status === 'connected'
      ? { ok: true, text: 'Google Calendar is connected. Choose each staff member’s calendar under Staff & hours.' }
      : { ok: false, text: params.get('message') ?? 'Google Calendar wasn’t connected.' });
    setParams((p) => { ['integration', 'status', 'message'].forEach((k) => p.delete(k)); return p; }, { replace: true });
  }, [params, setParams]);

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing || !settings) {
    return (
      <div className="card p-6 max-w-xl">
        <h1 className="text-lg font-bold text-slate-900">Bookings</h1>
        <p className="text-sm text-slate-600 mt-1">Bookings aren’t set up in the database yet. Run migration 050 (bookings) in the Supabase SQL editor, then reload this page.</p>
      </div>
    );
  }

  const steps = [
    { done: settings.enabled, text: 'Switch online booking on (Settings)' },
    { done: staff.length > 0, text: 'Add who takes bookings and their hours (Staff & hours)' },
    { done: services.some((s) => s.active && s.staff_ids.length), text: 'Add a service and choose who does it (Services)' },
  ];

  return (
    <div className="space-y-5 max-w-6xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Bookings</h1>
        <p className="text-sm text-slate-500 mt-1">
          Customers pick a free time on your booking page, in a funnel or from the website chat. They get a confirmation and a reminder, and a review request after the appointment.
        </p>
      </div>

      {notice && (
        <p className={`text-sm flex items-center gap-2 rounded-xl border px-4 py-3 ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
          {notice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />} {notice.text}
        </p>
      )}

      {!ready && canEdit && (
        <section className="card p-4">
          <p className="text-sm font-semibold text-slate-900 mb-2">Get your booking page live</p>
          <ol className="space-y-1">
            {steps.map((s) => (
              <li key={s.text} className={`text-sm flex items-center gap-2 ${s.done ? 'text-emerald-700' : 'text-slate-700'}`}>
                {s.done ? <CheckCircle2 className="w-4 h-4" /> : <span className="w-4 h-4 rounded-full border-2 border-slate-300 inline-block" />} {s.text}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-current={tab === t}
            className={`px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${tab === t ? 'border-sky-600 text-sky-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{label}</button>
        ))}
      </div>

      {tab === 'calendar' && <BookingCalendar settings={settings} services={services} staff={staff} canManage={canManage} />}
      {tab === 'services' && <ServicesTab services={services} staff={staff} canEdit={canEdit} onChanged={reload} />}
      {tab === 'staff' && <StaffTab staff={staff} timeOff={timeOff} settings={settings} canEdit={canEdit} canManage={canManage} onChanged={reload} />}
      {tab === 'settings' && <SettingsTab settings={settings} canEdit={canEdit} onSaved={reload} />}
    </div>
  );
}
