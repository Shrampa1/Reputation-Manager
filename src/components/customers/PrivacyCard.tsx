import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { downloadText } from '@/lib/liveChat';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'customer';
// [one, many]
const LABELS: Record<string, [string, string]> = {
  leads_anonymised: ['lead made anonymous', 'leads made anonymous'], bookings_anonymised: ['booking made anonymous', 'bookings made anonymous'],
  invoices_anonymised: ['invoice kept, made anonymous', 'invoices kept, made anonymous'], quotes_anonymised: ['quote kept, made anonymous', 'quotes kept, made anonymous'],
  chats_deleted: ['chat deleted', 'chats deleted'], review_requests_deleted: ['review request deleted', 'review requests deleted'],
  survey_answers_deleted: ['survey answer deleted', 'survey answers deleted'], campaign_sends_deleted: ['campaign send deleted', 'campaign sends deleted'],
  whatsapp_messages_deleted: ['WhatsApp message deleted', 'WhatsApp messages deleted'], form_answers_deleted: ['form answer deleted', 'form answers deleted'],
  referrals_as_friend_deleted: ['referral deleted', 'referrals deleted'],
};

/** Customer page (owners and admins): a copy of everything about them, or erase it (migration 065). */
export function PrivacyCard({ contactId, name }: { contactId: string; name: string }) {
  const { can } = useLocationContext();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'export' | 'forget' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    if (!asking) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) setAsking(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [asking, busy]);

  if (!can('business.edit')) return null;
  const exportData = async () => {
    setBusy('export');
    setError(null);
    const { data, error: e } = await supabase.rpc('customer_data_export', { p_contact: contactId });
    setBusy(null);
    if (e) { setError(e.code === 'PGRST202' ? 'Run migration 065 first.' : e.message); return; }
    downloadText(`${slug(name)}-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
  };
  const forget = async () => {
    setBusy('forget');
    setError(null);
    const { data, error: e } = await supabase.rpc('forget_customer', { p_contact: contactId, p_confirm_name: typed });
    setBusy(null);
    if (e) { setError(e.message); return; }
    setDone(data as Record<string, number>);
  };

  if (done) {
    const lines = Object.entries(done).filter(([k, v]) => v > 0 && LABELS[k]).map(([k, v]) => `${v} ${LABELS[k][v === 1 ? 0 : 1]}`);
    return createDone(lines, done.video_testimonials_to_delete_by_hand ?? 0, () => navigate('/contacts'));
  }
  return (
    <section className="card p-5 space-y-2">
      <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-slate-500" /> Their data</h2>
      <p className="text-sm text-slate-500">If a customer asks what you hold about them, or asks you to delete it.</p>
      <div className="flex gap-2 flex-wrap">
        <button type="button" className="btn-secondary text-sm" disabled={busy !== null} onClick={exportData}>{busy === 'export' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download a copy</button>
        <button type="button" className="btn-secondary text-sm text-rose-700" disabled={busy !== null} onClick={() => { setTyped(''); setAsking(true); }}><Trash2 className="w-4 h-4" /> Delete their data</button>
      </div>
      {error && !asking && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      {asking && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:items-center justify-center" role="alertdialog" aria-modal="true" aria-label="Delete this customer’s data">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 space-y-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center"><h2 className="text-base font-bold text-slate-900 flex-1">Delete {name}’s data?</h2><button type="button" onClick={() => setAsking(false)} disabled={busy !== null} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button></div>
            <ul className="text-sm text-slate-600 list-disc pl-5 space-y-1">
              <li>Their customer record, chats, messages, review requests and survey answers are <strong>deleted</strong>.</li>
              <li>Their leads, bookings, invoices and quotes stay for your records, but with their name, email and phone removed.</li>
              <li>They won’t be emailed again.</li>
            </ul>
            <p className="text-sm font-medium text-rose-700">This can’t be undone. Download a copy first if they asked for one.</p>
            <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Type <strong>{name}</strong> to confirm</span>
              <input className="input-field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={() => setAsking(false)} disabled={busy !== null}>Cancel</button>
              <button type="button" className="btn-primary text-sm !bg-rose-600 hover:!bg-rose-700" disabled={busy !== null || typed.trim().toLowerCase() !== name.trim().toLowerCase()} onClick={forget}>
                {busy === 'forget' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Delete for good
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function createDone(lines: string[], videos: number, back: () => void) {
  return (
    <section className="card p-5 space-y-2" role="status">
      <h2 className="text-base font-semibold text-slate-900">Their data was deleted</h2>
      {lines.length > 0 && <p className="text-sm text-slate-600">{lines.join(' · ')}.</p>}
      {videos > 0 && <p className="text-sm text-amber-800">They also have {videos} video testimonial{videos === 1 ? '' : 's'}: delete {videos === 1 ? 'it' : 'them'} on the Video testimonials page.</p>}
      <button type="button" className="btn-secondary text-sm" onClick={back}>Back to contacts</button>
    </section>
  );
}
