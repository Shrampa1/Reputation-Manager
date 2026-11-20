import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLocationContext } from '@/context/LocationContext';
import type { Block } from '@/lib/funnels';

/** A funnel's "Video testimonials" block (E8): the business's approved videos, embedded. */
export function FunnelVideoWall({ b, preview }: { b: Block; preview: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(560);
  const key = b.booking_key ?? '';

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || e.data.key !== key) return;
      if (typeof e.data.reWallHeight === 'number') setHeight(Math.min(Math.max(e.data.reWallHeight, 200), 4000));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [key]);

  if (!/^[a-f0-9]{32}$/.test(key)) {
    return preview ? <p className="text-sm text-slate-400 text-center py-8 border-2 border-dashed border-slate-200 rounded-xl">Video testimonials: approve some videos first</p> : null;
  }
  return (
    <div>
      {b.title && <h2 className="text-2xl font-bold mb-5 text-center">{b.title}</h2>}
      <iframe ref={frame} src={`/t/w/${key}?embed=1&limit=${Math.max(1, Math.min(12, b.count ?? 6))}`} title={b.title || 'Video testimonials'} style={{ width: '100%', height, border: 0 }} loading="lazy" />
    </div>
  );
}

/** Editor fields: heading and how many videos; the business's key is filled in. */
export function VideoWallFields({ b, onChange }: { b: Block; onChange: (p: Partial<Block>) => void }) {
  const { location } = useLocationContext();
  const key = location?.public_key ?? '';
  useEffect(() => {
    if (key && b.booking_key !== key) onChange({ booking_key: key });
  }, [key, b.booking_key, onChange]);
  return (
    <div className="space-y-2">
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Heading (optional)</span>
        <input className="input-field text-sm" value={b.title ?? ''} maxLength={120} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Videos to show</span>
        <select className="input-field text-sm" value={b.count ?? 6} onChange={(e) => onChange({ count: Number(e.target.value) })}>
          {[3, 6, 9, 12].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <p className="text-xs text-slate-500">Shows your approved videos, featured ones first. <Link to="/testimonials" className="text-sky-600 hover:underline">Manage videos</Link></p>
    </div>
  );
}
