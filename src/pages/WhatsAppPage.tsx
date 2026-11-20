import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, CheckCheck, CheckCircle2, Copy, Loader2, MessageCircle, Send, Star } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { relativeTime } from '@/lib/activity';

type Status = { connected: boolean; webhookUrl: string; integration: { status: string; account_name: string | null; last_error: string | null; metadata: Record<string, string | null> } | null };
type Template = { name: string; language: string; category: string; body: string };
type WaMsg = { id: number; wa_id: string; direction: 'in' | 'out'; body: string; status: string; error: string | null; source: string; created_at: string };
const wa = <T,>(body: Record<string, unknown>) => callFunction<T>('whatsapp', body);

/** E3: the business's WhatsApp Business number: connect it, templates, review requests, recent messages. */
export function WhatsAppPage() {
  const { location, can } = useLocationContext();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    wa<Status>({ action: 'status' }).then(setStatus).catch((e) => setError(e instanceof Error ? e.message : 'The WhatsApp function isn’t deployed yet.'));
  }, []);
  useEffect(load, [load]);

  if (error) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">WhatsApp</h1><p className="text-sm text-slate-600 mt-1">{error}</p></div>;
  if (!status || !location) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">WhatsApp</h1>
        <p className="text-sm text-slate-500 mt-1">WhatsApp chats arrive in <Link to="/chat" className="text-sky-600 hover:underline">Live chat</Link> (the AI agent can answer them: Live chat → AI agent). Send review requests, booking reminders and workflow messages by WhatsApp too.</p>
      </div>
      {status.connected && status.integration ? (
        <>
          <p className="text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Connected: {status.integration.account_name}</p>
          <Templates metadata={status.integration.metadata} canEdit={can('integrations.manage')} onSaved={load} />
          {can('reviews.request') && <ReviewRequest />}
          <Messages locationId={location.id} />
          {can('integrations.manage') && <Connect status={status} onDone={load} />}
        </>
      ) : can('integrations.manage') ? <Connect status={status} onDone={load} /> : <p className="text-sm text-slate-500">Ask an owner or admin to connect WhatsApp.</p>}
    </div>
  );
}

function Connect({ status, onDone }: { status: Status; onDone: () => void }) {
  const [f, setF] = useState({ phone_number_id: '', waba_id: status.integration?.metadata?.waba_id ?? '', access_token: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const connected = status.connected;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await wa<{ number: string | null; name: string | null }>({ action: 'connect', ...f });
      setMsg({ ok: true, text: `Connected ${r.name ?? ''} ${r.number ?? ''}`.trim() });
      setF({ ...f, access_token: '' });
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Couldn’t connect' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="card p-5 space-y-3">
      <h2 className="text-base font-semibold text-slate-900">{connected ? 'Change the connection' : 'Connect your WhatsApp Business number'}</h2>
      {!connected && (
        <ol className="text-sm text-slate-600 list-decimal pl-5 space-y-1">
          <li>In Meta’s <strong>WhatsApp Manager → API setup</strong>, add your business number and copy its <strong>Phone number ID</strong> and the <strong>WhatsApp Business account ID</strong>.</li>
          <li>In <strong>Business settings → System users</strong>, create a permanent token with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>.</li>
          <li>In your Meta app’s <strong>WhatsApp → Configuration</strong>, set the webhook to the address below with your verify token, and subscribe to <code>messages</code>.</li>
        </ol>
      )}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <span className="text-slate-500">Webhook address:</span>
        <code className="bg-slate-100 rounded px-2 py-1 break-all">{status.webhookUrl}</code>
        <button type="button" className="text-sky-600 hover:underline inline-flex items-center gap-1" onClick={async () => { await navigator.clipboard.writeText(status.webhookUrl).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Phone number ID</span><input className="input-field" inputMode="numeric" value={f.phone_number_id} onChange={(e) => setF({ ...f, phone_number_id: e.target.value.trim() })} required /></label>
        <label className="text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">WhatsApp Business account ID</span><input className="input-field" inputMode="numeric" value={f.waba_id ?? ''} onChange={(e) => setF({ ...f, waba_id: e.target.value.trim() })} /></label>
        <label className="text-sm sm:col-span-2"><span className="block text-xs font-medium text-slate-600 mb-1">Permanent access token (stored on the server, never shown again)</span><input type="password" autoComplete="off" className="input-field" value={f.access_token} onChange={(e) => setF({ ...f, access_token: e.target.value.trim() })} required /></label>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <button type="submit" className="btn-primary text-sm" disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} {connected ? 'Update' : 'Connect'}</button>
        {connected && <button type="button" className="text-sm text-rose-600 hover:underline" onClick={async () => { if (confirm('Disconnect WhatsApp?')) { await wa({ action: 'disconnect' }); onDone(); } }}>Disconnect</button>}
        {msg && <span className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

function Templates({ metadata, canEdit, onSaved }: { metadata: Record<string, string | null>; canEdit: boolean; onSaved: () => void }) {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [f, setF] = useState({ review_template: metadata.review_template ?? '', review_language: metadata.review_language ?? 'en', reminder_template: metadata.reminder_template ?? '', reminder_language: metadata.reminder_language ?? 'en' });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    wa<{ templates: Template[]; note?: string }>({ action: 'templates' }).then((r) => { setTemplates(r.templates); setNote(r.note ?? null); }).catch((e) => setNote(e instanceof Error ? e.message : 'Couldn’t load templates'));
  }, []);
  const pick = (k: 'review' | 'reminder', value: string) => {
    const [name, language] = value.split('|');
    setF({ ...f, [`${k}_template`]: name ?? '', [`${k}_language`]: language ?? 'en' });
  };
  const select = (k: 'review' | 'reminder', hint: string) => (
    <label className="text-sm block"><span className="block text-xs font-medium text-slate-600 mb-1">{hint}</span>
      <select className="input-field" disabled={!canEdit} value={f[`${k}_template`] ? `${f[`${k}_template`]}|${f[`${k}_language`]}` : ''} onChange={(e) => pick(k, e.target.value)}>
        <option value="">None</option>
        {(templates ?? []).map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.language})</option>)}
      </select></label>
  );
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-base font-semibold text-slate-900">Message templates</h2>
      <p className="text-sm text-slate-500">Meta only allows free text within 24 hours of a customer’s last WhatsApp. Other messages need a template you’ve had approved in WhatsApp Manager.</p>
      {templates === null && !note ? <Loader2 className="w-4 h-4 text-slate-400 animate-spin" /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {select('review', 'Review requests: {{1}} first name, {{2}} review link')}
          {select('reminder', 'Booking reminders: {{1}} first name, {{2}} service, {{3}} date and time')}
        </div>
      )}
      {note && <p className="text-xs text-amber-700">{note}</p>}
      {canEdit && (
        <div className="flex items-center gap-3">
          <button type="button" className="btn-secondary text-sm" onClick={async () => { try { await wa({ action: 'settings', ...f }); setMsg('Saved'); onSaved(); } catch (e) { setMsg(e instanceof Error ? e.message : 'Failed'); } }}>Save templates</button>
          {msg && <span className="text-xs text-slate-500">{msg}</span>}
        </div>
      )}
    </section>
  );
}

function ReviewRequest() {
  const [f, setF] = useState({ to: '', name: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await wa({ action: 'review_request', ...f });
      setMsg({ ok: true, text: `Review request sent to ${f.to}` });
      setF({ to: '', name: '' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Couldn’t send' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="card p-5 space-y-3">
      <h2 className="text-base font-semibold text-slate-900 flex items-center gap-1.5"><Star className="w-4 h-4 text-amber-500" /> Ask for a review by WhatsApp</h2>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
        <input className="input-field" placeholder="Name" value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Name" />
        <input className="input-field" placeholder="+92 300 1234567" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="WhatsApp number" required />
        <button type="submit" className="btn-primary text-sm" disabled={busy}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send</button>
      </div>
      {msg && <p className={`text-sm flex items-center gap-1 ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{!msg.ok && <AlertCircle className="w-4 h-4" />}{msg.text}</p>}
    </form>
  );
}

function Messages({ locationId }: { locationId: string }) {
  const [rows, setRows] = useState<WaMsg[] | null>(null);
  useEffect(() => {
    supabase.from('whatsapp_messages').select('id, wa_id, direction, body, status, error, source, created_at').eq('location_id', locationId).order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setRows((data ?? []) as WaMsg[]));
  }, [locationId]);
  if (!rows) return null;
  const tick = (m: WaMsg) => m.direction === 'in' ? null : m.status === 'read' ? <CheckCheck className="w-3.5 h-3.5 text-sky-500" /> : m.status === 'delivered' ? <CheckCheck className="w-3.5 h-3.5 text-slate-400" /> : m.status === 'failed' ? <AlertCircle className="w-3.5 h-3.5 text-rose-500" /> : <Check className="w-3.5 h-3.5 text-slate-400" />;
  return (
    <section className="card p-5 space-y-2">
      <h2 className="text-base font-semibold text-slate-900 flex items-center gap-1.5"><MessageCircle className="w-4 h-4 text-emerald-600" /> Recent messages</h2>
      {rows.length === 0 ? <p className="text-sm text-slate-500">No WhatsApp messages yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((m) => (
            <li key={m.id} className="py-2 flex items-start gap-2 text-sm">
              <span className={`text-xs rounded-full px-1.5 py-0.5 shrink-0 ${m.direction === 'in' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{m.direction === 'in' ? 'In' : m.source.replace('_', ' ')}</span>
              <span className="flex-1 min-w-0"><span className="text-xs text-slate-500">+{m.wa_id} · </span>{m.body}{m.error && <span className="block text-xs text-rose-600">{m.error}</span>}</span>
              {tick(m)}
              <span className="text-xs text-slate-400 shrink-0">{relativeTime(m.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
