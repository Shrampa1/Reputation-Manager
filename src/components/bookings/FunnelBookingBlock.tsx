import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import type { Block } from '@/lib/funnels';

/** A funnel's "Booking calendar" block (E1): the business's booking page, embedded. */
export function FunnelBookingBlock({ b, preview, onConvert }: { b: Block; preview: boolean; onConvert?: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(640);
  const key = b.booking_key ?? '';

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || e.data.key !== key) return;
      if (typeof e.data.reBookingHeight === 'number') setHeight(Math.min(Math.max(e.data.reBookingHeight, 300), 3000));
      // a booking counts as this step's conversion
      if (e.data.reBooked) onConvert?.();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [key, onConvert]);

  if (!/^[a-f0-9]{32}$/.test(key)) {
    return preview ? <p className="text-sm text-slate-400 text-center py-8 border-2 border-dashed border-slate-200 rounded-xl">Booking calendar: set up Bookings first</p> : null;
  }
  const src = `/book/${key}?embed=1&source=funnel&ref=${encodeURIComponent(window.location.pathname.slice(0, 180))}${b.service_id ? `&service=${encodeURIComponent(b.service_id)}` : ''}`;
  return (
    <div className="max-w-xl mx-auto">
      {b.title && <h2 className="text-2xl font-bold mb-5 text-center">{b.title}</h2>}
      <div className="rounded-2xl bg-white text-slate-800 border border-slate-200 p-4 sm:p-6">
        <iframe ref={frame} src={src} title={b.title || 'Book an appointment'} style={{ width: '100%', height, border: 0 }} loading="lazy" />
      </div>
    </div>
  );
}

/** Editor fields: heading and (optionally) one service; the business's booking key is filled in. */
export function BookingBlockFields({ b, onChange }: { b: Block; onChange: (p: Partial<Block>) => void }) {
  const { location } = useLocationContext();
  const [services, setServices] = useState<{ id: string; name: string }[] | null>(null);
  const key = location?.public_key ?? '';

  useEffect(() => {
    if (key && b.booking_key !== key) onChange({ booking_key: key });
  }, [key, b.booking_key, onChange]);
  useEffect(() => {
    if (!location) return;
    supabase.from('booking_services').select('id, name').eq('location_id', location.id).eq('active', true).order('sort')
      .then(({ data }) => setServices((data ?? []) as { id: string; name: string }[]));
  }, [location]);

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Heading (optional)</span>
        <input className="input-field text-sm" value={b.title ?? ''} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Service</span>
        <select className="input-field text-sm" value={b.service_id ?? ''} onChange={(e) => onChange({ service_id: e.target.value })}>
          <option value="">Let the visitor choose</option>
          {(services ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {services && services.length === 0 && (
        <p className="text-xs text-slate-500">No services yet. <Link to="/bookings?tab=services" className="text-sky-600 hover:underline">Set up Bookings</Link> first.</p>
      )}
      <p className="text-xs text-slate-500">A booking counts as this step’s conversion. Visitors stay on this step; add a button to move on if you like.</p>
    </div>
  );
}
