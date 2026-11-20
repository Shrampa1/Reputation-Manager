import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { addDays, fmtDay, fmtTime, getSlots, localDate, type PublicSlot } from '@/lib/bookings';

const SPAN = 14;

/** Dates with free times, then the times on the chosen date (in the business's time zone). */
export function SlotPicker({ bookingKey, serviceId, staffId, timezone, accent, onPick }: {
  bookingKey: string;
  serviceId: string;
  staffId: string | null;
  timezone: string;
  accent: string;
  onPick: (slot: PublicSlot) => void;
}) {
  const today = localDate(Date.now(), timezone);
  const [from, setFrom] = useState(today);
  const [slots, setSlots] = useState<PublicSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSlots(null);
    setError(null);
    getSlots(bookingKey, serviceId, from, SPAN, staffId)
      .then((r) => {
        if (cancelled) return;
        setSlots(r.slots);
        const first = r.slots[0] ? localDate(r.slots[0].start, timezone) : null;
        setDay((d) => (d && r.slots.some((s) => localDate(s.start, timezone) === d) ? d : first));
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Couldn’t load times'));
    return () => { cancelled = true; };
  }, [bookingKey, serviceId, staffId, from, timezone]);

  const byDay = useMemo(() => {
    const m = new Map<string, PublicSlot[]>();
    for (const s of slots ?? []) {
      const d = localDate(s.start, timezone);
      m.set(d, [...(m.get(d) ?? []), s]);
    }
    return m;
  }, [slots, timezone]);
  const dates = Array.from({ length: SPAN }, (_, i) => addDays(from, i));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" className="btn-secondary !px-2" disabled={from <= today} onClick={() => setFrom(addDays(from, -SPAN) < today ? today : addDays(from, -SPAN))} aria-label="Earlier dates">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="text-sm font-medium text-slate-700 flex-1 text-center">{fmtDay(from, { day: 'numeric', month: 'short' })} – {fmtDay(addDays(from, SPAN - 1), { day: 'numeric', month: 'short' })}</p>
        <button type="button" className="btn-secondary !px-2" onClick={() => setFrom(addDays(from, SPAN))} aria-label="Later dates"><ChevronRight className="w-4 h-4" /></button>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : !slots ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1.5">
            {dates.map((d) => {
              const n = byDay.get(d)?.length ?? 0;
              const on = d === day;
              return (
                <button key={d} type="button" disabled={!n} onClick={() => setDay(d)} aria-pressed={on}
                  className={`rounded-lg border px-1 py-2 text-center text-xs ${n ? 'border-slate-200 hover:border-slate-400 text-slate-800' : 'border-transparent text-slate-300 cursor-default'}`}
                  style={on ? { background: accent, borderColor: accent, color: '#fff' } : undefined}>
                  <span className="block font-medium">{fmtDay(d, { weekday: 'short' })}</span>
                  <span className="block text-base font-semibold">{fmtDay(d, { day: 'numeric' })}</span>
                </button>
              );
            })}
          </div>
          {slots.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">No free times in these two weeks. Try later dates.</p>
          ) : day && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">{fmtDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {(byDay.get(day) ?? []).map((s) => (
                  <button key={s.start} type="button" onClick={() => onPick(s)}
                    className="rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-800 hover:text-white transition-colors"
                    onMouseEnter={(e) => { e.currentTarget.style.background = accent; e.currentTarget.style.borderColor = accent; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = ''; e.currentTarget.style.borderColor = ''; }}>
                    {fmtTime(s.start, timezone)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="text-xs text-slate-400">Times shown in {timezone.replace(/_/g, ' ')}.</p>
        </>
      )}
    </div>
  );
}
