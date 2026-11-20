import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, Clock, Loader2, MapPin, User } from 'lucide-react';
import { SlotPicker } from '@/components/bookings/SlotPicker';
import { fmtDuration, fmtWhen, getPublicBooking, postBooking, type PublicBooking, type PublicService, type PublicSlot } from '@/lib/bookings';

type Booked = { service: string; staff: string; start: string; manage_url: string };

/**
 * E1: the business's booking page, /book/:key. ?service= and ?staff= preselect; ?source=chat|funnel
 * and ?ref= say where the visitor came from; ?embed=1 is the calendar alone (for iframes and funnels).
 */
export function PublicBookingPage() {
  const { key = '' } = useParams();
  const [params] = useSearchParams();
  const embed = params.get('embed') === '1';
  const [page, setPage] = useState<PublicBooking | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [service, setService] = useState<PublicService | null>(null);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [slot, setSlot] = useState<PublicSlot | null>(null);
  const [booked, setBooked] = useState<Booked | null>(null);

  useEffect(() => {
    getPublicBooking(key)
      .then((p) => {
        setPage(p);
        if (!embed) document.title = `${p.title} · ${p.businessName}`;
        const pre = p.services.find((s) => s.id === params.get('service')) ?? (p.services.length === 1 ? p.services[0] : null);
        if (pre) {
          setService(pre);
          const wanted = params.get('staff');
          if (wanted && pre.staff.some((s) => s.id === wanted)) setStaffId(wanted);
        }
      })
      .catch((e) => setMissing(e instanceof Error ? e.message : 'This booking page isn’t available.'));
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Embedded: tell the page around us how tall we are
  useEffect(() => {
    if (!embed) return;
    document.body.style.background = 'transparent';
    const send = () => window.parent?.postMessage({ reBookingHeight: document.documentElement.scrollHeight, key }, '*');
    send();
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, [embed, key, page, service, slot, booked]);

  useEffect(() => {
    if (embed && booked) window.parent?.postMessage({ reBooked: true, key }, '*');
  }, [embed, booked, key]);

  if (missing) return <p className="p-8 text-center text-slate-600">{missing}</p>;
  if (!page) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  const tz = page.timezone;
  const staffName = (id: string | null) => service?.staff.find((s) => s.id === id)?.name ?? null;

  const body = (
    <div className="space-y-5">
      {!embed && (
        <header>
          <p className="text-sm font-semibold" style={{ color: page.accent }}>{page.businessName}</p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">{page.title}</h1>
          {page.intro && <p className="text-sm text-slate-600 mt-2 whitespace-pre-line">{page.intro}</p>}
          {page.address && <p className="text-xs text-slate-500 mt-2 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {page.address}</p>}
        </header>
      )}

      {booked ? (
        <Done booked={booked} tz={tz} accent={page.accent} />
      ) : !service ? (
        page.services.length === 0 ? <p className="text-sm text-slate-500">Nothing can be booked online right now.</p> : (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-700">Choose a service</h2>
            {page.services.map((s) => (
              <button key={s.id} type="button" onClick={() => { setService(s); setStaffId(null); }}
                className="w-full text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400">
                <p className="font-semibold text-slate-900">{s.name}</p>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {fmtDuration(s.duration)}{s.price ? ` · ${s.price}` : ''}</p>
                {s.description && <p className="text-sm text-slate-600 mt-1">{s.description}</p>}
              </button>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-2">
            {(page.services.length > 1 || slot) && (
              <button type="button" className="btn-ghost !px-2" aria-label="Back" onClick={() => (slot ? setSlot(null) : setService(null))}><ArrowLeft className="w-4 h-4" /></button>
            )}
            <div>
              <p className="font-semibold text-slate-900">{service.name}</p>
              <p className="text-xs text-slate-500">{fmtDuration(service.duration)}{service.price ? ` · ${service.price}` : ''}{slot ? ` · ${fmtWhen(slot.start, tz)}` : ''}</p>
            </div>
          </div>
          {!slot ? (
            <>
              {service.staff.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <User className="w-4 h-4 text-slate-400" />
                  {[{ id: null, name: 'Anyone' }, ...service.staff].map((s) => (
                    <button key={s.id ?? 'any'} type="button" onClick={() => setStaffId(s.id)} aria-pressed={staffId === s.id}
                      className="rounded-full border px-3 py-1 text-sm"
                      style={staffId === s.id ? { background: page.accent, borderColor: page.accent, color: '#fff' } : { borderColor: '#e2e8f0', color: '#334155' }}>
                      {s.name}
                    </button>
                  ))}
                </div>
              )}
              <SlotPicker bookingKey={key} serviceId={service.id} staffId={staffId} timezone={tz} accent={page.accent} onPick={setSlot} />
            </>
          ) : (
            <DetailsForm page={page} bookingKey={key} service={service} slot={slot} staffId={staffId}
              staffLabel={staffId ? staffName(staffId) : slot.staff.length === 1 ? staffName(slot.staff[0]) : null}
              source={params.get('source')} reference={params.get('ref')}
              onTaken={() => setSlot(null)} onBooked={setBooked} />
          )}
        </div>
      )}
      {page.showBranding && !embed && <p className="text-center text-xs text-slate-400 pt-4">Bookings by Reputation Engine</p>}
    </div>
  );

  if (embed) return <div className="p-1">{body}</div>;
  return <div className="min-h-screen bg-slate-50 py-10 px-4"><div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">{body}</div></div>;
}

function DetailsForm({ page, bookingKey, service, slot, staffId, staffLabel, source, reference, onTaken, onBooked }: {
  page: PublicBooking; bookingKey: string; service: PublicService; slot: PublicSlot; staffId: string | null; staffLabel: string | null;
  source: string | null; reference: string | null; onTaken: () => void; onBooked: (b: Booked) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const honeypot = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await postBooking<{ appointment: Booked }>({
        action: 'book', key: bookingKey, service: service.id, staff: staffId, start: slot.start, name, email, phone, notes,
        source: source === 'chat' || source === 'funnel' ? source : 'booking_page', ref: reference, website: honeypot.current?.value ?? '',
      });
      onBooked(r.appointment);
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Couldn’t book. Please try again.';
      setError(text);
      if (/just taken/i.test(text)) setTimeout(onTaken, 1800);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {staffLabel && <p className="text-sm text-slate-600">With {staffLabel}</p>}
      <div>
        <label htmlFor="bk-name" className="block text-sm font-medium text-slate-700 mb-1">Your name</label>
        <input id="bk-name" className="input-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" required />
      </div>
      <div>
        <label htmlFor="bk-email" className="block text-sm font-medium text-slate-700 mb-1">Email <span className="font-normal text-slate-400">(for your confirmation)</span></label>
        <input id="bk-email" type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" required />
      </div>
      {page.askPhone !== 'hidden' && (
        <div>
          <label htmlFor="bk-phone" className="block text-sm font-medium text-slate-700 mb-1">Phone{page.askPhone === 'optional' && <span className="font-normal text-slate-400"> (optional)</span>}</label>
          <input id="bk-phone" type="tel" className="input-field" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} autoComplete="tel" required={page.askPhone === 'required'} />
        </div>
      )}
      <div>
        <label htmlFor="bk-notes" className="block text-sm font-medium text-slate-700 mb-1">Anything we should know? <span className="font-normal text-slate-400">(optional)</span></label>
        <textarea id="bk-notes" className="input-field" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
      </div>
      {/* bots fill this in; people never see it */}
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] w-px h-px opacity-0" />
      {error && <p className="text-sm text-rose-700">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-xl py-3 text-white font-semibold disabled:opacity-60 flex items-center justify-center gap-2" style={{ background: page.accent }}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarCheck className="w-4 h-4" />} Book {fmtWhen(slot.start, page.timezone)}
      </button>
      {page.allowCancel && <p className="text-xs text-slate-400 text-center">You can change or cancel up to {page.cancelNoticeHours} hours before, from your confirmation email.</p>}
    </form>
  );
}

function Done({ booked, tz, accent }: { booked: Booked; tz: string; accent: string }) {
  return (
    <div className="text-center space-y-3 py-4">
      <CalendarCheck className="w-10 h-10 mx-auto" style={{ color: accent }} />
      <h2 className="text-xl font-bold text-slate-900">You’re booked!</h2>
      <p className="text-sm text-slate-600">{booked.service} with {booked.staff}<br /><strong>{fmtWhen(booked.start, tz)}</strong></p>
      <p className="text-xs text-slate-500">We’ve emailed you a confirmation with a calendar file.</p>
      <a href={booked.manage_url} className="text-sm font-medium hover:underline" style={{ color: accent }}>Change or cancel</a>
    </div>
  );
}
