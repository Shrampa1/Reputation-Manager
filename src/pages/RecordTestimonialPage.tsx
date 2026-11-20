import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Circle, Loader2, RotateCcw, Square, Star, Upload, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { testimonialsApi } from '@/lib/testimonials';

type Page = { businessName: string; title: string; prompts: string[]; maxSeconds: number; thankYou: string };
const pickMime = () => ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) ?? 'video/webm';

/** E8: a customer records (or uploads) a short video testimonial: /t/:key */
export function RecordTestimonialPage() {
  const { key = '' } = useParams();
  const [page, setPage] = useState<Page | null>(null);
  const [missing, setMissing] = useState(false);
  const [stage, setStage] = useState<'intro' | 'recording' | 'review' | 'details' | 'uploading' | 'done'>('intro');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({ name: '', email: '', title: '', text: '', rating: 5, consent: true });
  const [progress, setProgress] = useState<string | null>(null);
  const [thanks, setThanks] = useState('');
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | null>(null);
  const preview = blob ? URL.createObjectURL(blob) : null;

  useEffect(() => {
    fetch(`${testimonialsApi()}?key=${encodeURIComponent(key)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((p: Page) => { setPage(p); document.title = `${p.title} · ${p.businessName}`; }).catch(() => setMissing(true));
    return () => stream.current?.getTracks().forEach((t) => t.stop());
  }, [key]);

  if (missing) return <p className="p-8 text-center text-slate-600">This page isn’t available.</p>;
  if (!page) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;

  const startRecording = async () => {
    setError(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } }, audio: true });
    } catch {
      setError('We couldn’t use your camera. Allow camera and microphone access, or upload a video instead.');
      return;
    }
    if (live.current) { live.current.srcObject = stream.current; live.current.play().catch(() => {}); }
    const chunks: Blob[] = [];
    const mime = pickMime();
    const r = new MediaRecorder(stream.current, { mimeType: mime, videoBitsPerSecond: 1_500_000 });
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      setBlob(new Blob(chunks, { type: mime.split(';')[0] }));
      setStage('review');
    };
    rec.current = r;
    r.start(1000);
    setSeconds(0);
    setStage('recording');
    const startedAt = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(s);
      if (s >= page.maxSeconds) stopRecording();
    }, 250);
  };
  const stopRecording = () => {
    if (timer.current) window.clearInterval(timer.current);
    if (rec.current?.state === 'recording') rec.current.stop();
  };
  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!/^video\/(mp4|webm|quicktime)$/.test(file.type)) { setError('Please choose an MP4, MOV or WebM video.'); return; }
    if (file.size > 100 * 1024 * 1024) { setError('Videos can be up to 100 MB.'); return; }
    setError(null);
    setSeconds(0);
    setBlob(file);
    setStage('review');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blob) return;
    setStage('uploading');
    setError(null);
    try {
      setProgress('Getting ready…');
      const post = async (body: Record<string, unknown>) => {
        const r = await fetch(testimonialsApi(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Please try again.');
        return j;
      };
      const s = await post({ action: 'start', key, name: f.name, email: f.email, mime: blob.type || 'video/mp4', size: blob.size, duration: seconds || undefined });
      setProgress('Uploading your video…');
      const up = await supabase.storage.from('testimonials').uploadToSignedUrl(s.path, s.token, blob, { contentType: blob.type || 'video/mp4' });
      if (up.error) throw new Error('The upload didn’t finish. Check your connection and try again.');
      const done = await post({ action: 'complete', key, id: s.id, title: f.title, text: f.text, rating: f.rating, consent: f.consent });
      setThanks(done.thankYou);
      setStage('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setStage('details');
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <header className="text-center">
          <p className="text-sm font-semibold text-sky-700">{page.businessName}</p>
          <h1 className="text-xl font-bold text-slate-900 mt-1">{page.title}</h1>
        </header>

        {stage === 'done' ? (
          <div className="text-center space-y-2 py-6"><CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" /><p className="text-slate-800">{thanks}</p></div>
        ) : (
          <>
            {(stage === 'intro' || stage === 'recording') && (
              <>
                <ul className="text-sm text-slate-600 space-y-1 list-disc pl-5">{page.prompts.map((p, i) => <li key={i}>{p}</li>)}</ul>
                <div className="relative aspect-[9/12] bg-slate-900 rounded-xl overflow-hidden">
                  <video ref={live} muted playsInline className="w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />
                  {stage === 'intro' && <div className="absolute inset-0 flex items-center justify-center text-white/70"><Video className="w-12 h-12" /></div>}
                  {stage === 'recording' && <span className="absolute top-3 left-3 bg-rose-600 text-white text-xs rounded-full px-2 py-0.5">● {seconds}s / {page.maxSeconds}s</span>}
                </div>
                {stage === 'intro' ? (
                  <div className="space-y-2">
                    <button type="button" className="w-full rounded-xl py-3 bg-rose-600 text-white font-semibold flex items-center justify-center gap-2" onClick={startRecording}><Circle className="w-4 h-4 fill-white" /> Start recording</button>
                    <label className="w-full rounded-xl py-2.5 border border-slate-200 text-slate-700 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4" /> Upload a video instead
                      <input type="file" accept="video/mp4,video/quicktime,video/webm" capture="user" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
                    </label>
                    <p className="text-xs text-slate-400 text-center">Up to {page.maxSeconds} seconds. Speak naturally, it doesn’t need to be perfect!</p>
                  </div>
                ) : (
                  <button type="button" className="w-full rounded-xl py-3 bg-slate-900 text-white font-semibold flex items-center justify-center gap-2" onClick={stopRecording}><Square className="w-4 h-4 fill-white" /> Stop</button>
                )}
              </>
            )}
            {stage === 'review' && preview && (
              <div className="space-y-2">
                <video src={preview} controls playsInline className="w-full rounded-xl bg-slate-900 aspect-[9/12] object-contain" />
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary flex-1 text-sm" onClick={() => { setBlob(null); setStage('intro'); }}><RotateCcw className="w-4 h-4" /> Try again</button>
                  <button type="button" className="btn-primary flex-1 text-sm" onClick={() => setStage('details')}>Use this video</button>
                </div>
              </div>
            )}
            {(stage === 'details' || stage === 'uploading') && (
              <form onSubmit={submit} className="space-y-3">
                <div className="flex gap-1" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={f.rating === n} aria-label={`${n} stars`} onClick={() => setF({ ...f, rating: n })}><Star className={`w-7 h-7 ${n <= f.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} /></button>)}
                </div>
                <input className="input-field" placeholder="Your name" value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} required aria-label="Your name" />
                <input type="email" className="input-field" placeholder="Email (optional, not shown)" value={f.email} maxLength={200} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Email" />
                <input className="input-field" placeholder="One line about us (optional)" value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label="Headline" />
                <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" className="rounded border-slate-300 mt-0.5" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /> {page.businessName} may show my video, name and words on their website and social media.</label>
                {error && <p className="text-sm text-rose-700">{error}</p>}
                <button type="submit" disabled={stage === 'uploading'} className="w-full rounded-xl py-3 bg-sky-600 text-white font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
                  {stage === 'uploading' ? <><Loader2 className="w-4 h-4 animate-spin" /> {progress}</> : 'Send my video'}
                </button>
              </form>
            )}
            {error && stage !== 'details' && <p className="text-sm text-rose-700">{error}</p>}
          </>
        )}
      </div>
    </div>
  );
}
