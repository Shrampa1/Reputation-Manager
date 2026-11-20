import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarCheck, CalendarX, Loader2, MapPin, Phone } from 'lucide-react';
import { SlotPicker } from '@/components/bookings/SlotPicker';
import { bookingsApi, fmtWhen, postBooking, type PublicSlot } from '@/lib/bookings';

type Manage = {
  businessName: string; address: string | null; phone: string | null; accent: string; timezone: string; key: string;
  service: string; serviceId: string | null; staff: string | null; customer: string; start: string; end: string;
  status: 'booked' | 'completed' | 'cancelled' | 'no_show'; canCancel: boolean; canReschedule: boolean; cancelNoticeHours: number;
};

/** E1: the customer's own appointment, from the link in their confirmation email: /book/m/:token. */
export function ManageBookingPage() {
  const { token = '' } = useParams();
  const [a, setA] = useState<Manage | null>(null);
  const [missing, setMissing] = useState(false);
  const [mode, setMode] = useState<'view' | 'cancel' | 'move'>('view');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`${bookingsApi()}?manage=${encodeURIComponent(token)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((m: Manage) => { setA(m); document.title = `${m.service} · ${m.businessName}`; })
      .catch(() => setMissing(true));
  }, [token]);
  useEffect(load, [load]);

  if (missing) return <p className="p-8 text-center text-slate-600">We couldn’t find this appointment. The link may be incomplete.</p>;
  if (!a) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      await postBooking({ action: 'cancel', token, reason });
      setDone('Your appointment is cancelled. We’ve emailed you a confirmation.');
      setMode('view');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t cancel');
    } finally {
      setBusy(false);
    }
  };
  const move = async (slot: PublicSlot) => {
    setBusy(true);
    setError(null);
    try {
      await postBooking({ action: 'reschedule', token, start: slot.start });
      setDone(`Moved to ${fmtWhen(slot.start, a.timezone)}. We’ve emailed you the new details.`);
      setMode('view');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t move it');
    } finally {
      setBusy(false);
    }
  };

  const statusText = { booked: null, completed: 'This appointment has taken place.', cancelled: 'This appointment is cancelled.', no_show: 'This appointment was missed.' }[a.status];

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
        <header>
          <p className="text-sm font-semibold" style={{ color: a.accent }}>{a.businessName}</p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Your appointment</h1>
        </header>
        <div className="rounded-xl bg-slate-50 p-4 space-y-1">
          <p className={`font-semibold text-slate-900 ${a.status === 'cancelled' ? 'line-through' : ''}`}>{a.service}{a.staff ? ` with ${a.staff}` : ''}</p>
          <p className="text-sm text-slate-700">{fmtWhen(a.start, a.timezone)}</p>
          {a.address && <p className="text-xs text-slate-500 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {a.address}</p>}
        </div>
        {done && <p className="text-sm text-emerald-700">{done}</p>}
        {statusText && <p className="text-sm text-slate-600">{statusText}</p>}
        {error && <p className="text-sm text-rose-700">{error}</p>}

        {a.status === 'booked' && mode === 'view' && (a.canCancel ? (
          <div className="flex flex-wrap gap-2">
            {a.canReschedule && <button type="button" className="btn-secondary text-sm" onClick={() => setMode('move')}><CalendarCheck className="w-4 h-4" /> Change time</button>}
            <button type="button" className="btn-secondary text-sm text-rose-600" onClick={() => setMode('cancel')}><CalendarX className="w-4 h-4" /> Cancel</button>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            Changes online are possible up to {a.cancelNoticeHours} hours before.{a.phone ? <> To change or cancel now, call <a className="font-medium underline" href={`tel:${a.phone}`}><Phone className="w-3.5 h-3.5 inline" /> {a.phone}</a>.</> : ' Please contact the business to change it.'}
          </p>
        ))}

        {mode === 'cancel' && (
          <div className="space-y-2">
            <label htmlFor="mb-reason" className="block text-sm font-medium text-slate-700">Reason <span className="font-normal text-slate-400">(optional, helps the team)</span></label>
            <textarea id="mb-reason" className="input-field" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            <div className="flex gap-2">
              <button type="button" className="rounded-xl px-4 py-2 text-sm font-semibold text-white bg-rose-600 disabled:opacity-60 inline-flex items-center gap-2" disabled={busy} onClick={cancel}>
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Cancel appointment
              </button>
              <button type="button" className="btn-secondary text-sm" onClick={() => setMode('view')}>Keep it</button>
            </div>
          </div>
        )}
        {mode === 'move' && a.serviceId && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Pick a new time</p>
            {busy ? <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></div> : (
              <SlotPicker bookingKey={a.key} serviceId={a.serviceId} staffId={null} timezone={a.timezone} accent={a.accent} onPick={move} />
            )}
            <button type="button" className="btn-secondary text-sm" onClick={() => setMode('view')}>Back</button>
          </div>
        )}
        {(a.status === 'cancelled' || a.status === 'completed') && (
          <Link to={`/book/${a.key}`} className="text-sm font-medium hover:underline" style={{ color: a.accent }}>Book another appointment</Link>
        )}
      </div>
    </div>
  );
}
