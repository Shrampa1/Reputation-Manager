import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Loader2, Play } from 'lucide-react';
import { loadWall, type WallItem } from '@/lib/testimonials';

/** E8: approved video testimonials, /t/w/:key (?embed=1 for websites and funnels). */
export function TestimonialWallPage() {
  const { key = '' } = useParams();
  const [params] = useSearchParams();
  const embed = params.get('embed') === '1';
  const [data, setData] = useState<{ businessName: string; testimonials: WallItem[] } | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    loadWall(key, Number(params.get('limit')) || 12).then((d) => { setData(d); if (!embed) document.title = `What customers say · ${d.businessName}`; }).catch(() => setMissing(true));
  }, [key, params, embed]);

  // Embedded: tell the page around us how tall we are
  useEffect(() => {
    if (!embed || !data) return;
    document.body.style.background = 'transparent';
    const send = () => window.parent?.postMessage({ reWallHeight: document.documentElement.scrollHeight, key }, '*');
    send();
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, [embed, data, key]);

  if (missing) return <p className="p-8 text-center text-slate-600">Not available.</p>;
  if (!data) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  const grid = (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {data.testimonials.map((t) => <Tile key={t.id} t={t} />)}
      {data.testimonials.length === 0 && <p className="text-sm text-slate-500">No videos yet.</p>}
    </div>
  );
  if (embed) return <div className="p-1">{grid}</div>;
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="text-center"><p className="text-sm font-semibold text-sky-700">{data.businessName}</p><h1 className="text-2xl font-bold text-slate-900">What our customers say</h1></header>
        {grid}
      </div>
    </div>
  );
}

function Tile({ t }: { t: WallItem }) {
  const [play, setPlay] = useState(false);
  return (
    <figure className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="aspect-[9/12] bg-slate-900 relative">
        {play && t.url ? <video src={t.url} controls autoPlay playsInline className="w-full h-full object-contain" /> : (
          <button type="button" className="absolute inset-0 flex items-center justify-center text-white" onClick={() => setPlay(true)} aria-label={`Play ${t.name}'s video`}>
            <span className="w-14 h-14 rounded-full bg-white/20 backdrop-blur flex items-center justify-center"><Play className="w-7 h-7 fill-white" /></span>
          </button>
        )}
      </div>
      <figcaption className="p-3">
        <p className="text-sm font-semibold text-slate-900">{t.name}{t.rating ? <span className="text-amber-500 ml-1">{'★'.repeat(t.rating)}</span> : null}</p>
        {t.title && <p className="text-sm text-slate-600">“{t.title}”</p>}
      </figcaption>
    </figure>
  );
}
