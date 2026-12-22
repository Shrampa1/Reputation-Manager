import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink, Loader2, Mail, RotateCcw, UserRound } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { getPortalLink, loadPortalSettings, portalRequestUrl, savePortalSettings, sendPortalLink, type PortalSettings } from '@/lib/portal';

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <button type="button" className="btn-secondary text-sm" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setState('copied'); } catch { setState('failed'); }
      setTimeout(() => setState('idle'), 2500);
    }}>{state === 'copied' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {state === 'copied' ? 'Copied' : state === 'failed' ? 'Couldn’t copy' : label}</button>
  );
}

/** Contacts page: switch the customer portal on, a welcome message, and the "email me my link" page. */
export function PortalSettingsPanel() {
  const { location, can } = useLocationContext();
  const [saved, setSaved] = useState<PortalSettings | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locationId = location?.id;

  useEffect(() => {
    if (!locationId) return;
    let live = true;
    loadPortalSettings(locationId).then((s) => { if (live) { setSaved(s); setMessage(s?.message ?? ''); } });
    return () => { live = false; };
  }, [locationId]);

  if (!saved || !location || !can('business.edit')) return null;
  const save = async (next: PortalSettings) => {
    setBusy(true);
    setError(null);
    const err = await savePortalSettings(location.id, next);
    setBusy(false);
    if (err) setError(err); else setSaved(next);
  };
  return (
    <section className="card p-5 space-y-3">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2"><UserRound className="w-4 h-4 text-sky-600" /> Customer portal</h2>
          <p className="text-sm text-slate-500 mt-0.5">A private page for each customer with their bookings, quotes and invoices, where they can pay, accept or rebook. Send it from the customer’s page.</p>
        </div>
        <button type="button" className={saved.enabled ? 'btn-secondary text-sm' : 'btn-primary text-sm'} disabled={busy} onClick={() => save({ enabled: !saved.enabled, message })}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} {saved.enabled ? 'Turn off' : 'Turn on'}</button>
      </div>
      {saved.enabled && (
        <>
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Welcome message (optional)</span><textarea className="input-field text-sm" rows={2} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
          <div className="flex items-center gap-2 flex-wrap">
            {message.trim() !== saved.message && <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => save({ enabled: true, message: message.trim() })}>Save message</button>}
            {location.public_key && <CopyButton text={portalRequestUrl(location.public_key)} label="Copy sign-in page link" />}
            <span className="text-xs text-slate-500">Put it on your website: customers enter their email and get their link.</span>
          </div>
        </>
      )}
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
    </section>
  );
}

/** Customer page: this customer's link. */
export function PortalLinkCard({ contactId, email }: { contactId: string; email: string | null }) {
  const { location, can } = useLocationContext();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const locationId = location?.id;
  const canUse = can('leads.manage');

  useEffect(() => {
    if (!locationId || !canUse) return;
    let live = true;
    setLink(null);
    setMsg(null);
    loadPortalSettings(locationId).then(async (s) => {
      if (!live || !s) return;
      setEnabled(s.enabled);
      if (!s.enabled) return;
      try { const l = await getPortalLink(contactId); if (live) setLink(l); } catch (e) { if (live) setMsg({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t get the link' }); }
    });
    return () => { live = false; };
    // the email is here because changing it replaces the link
  }, [locationId, canUse, contactId, email]);

  if (enabled === null) return null;
  const run = async (name: string, fn: () => Promise<{ ok: boolean; text: string }>) => {
    setBusy(name);
    setMsg(null);
    try { setMsg(await fn()); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong' }); }
    setBusy(null);
  };
  return (
    <section className="card p-5 space-y-3">
      <h2 className="text-base font-semibold text-slate-900">Customer portal</h2>
      {!enabled ? <p className="text-sm text-slate-500">Give customers one page with their bookings, quotes and invoices. {can('business.edit') ? <Link to="/contacts" className="text-sky-600 hover:underline">Turn it on in Contacts</Link> : 'Ask an owner or admin to turn it on.'}</p> : (
        <>
          <p className="text-sm text-slate-500">This customer’s private page. Anyone with the link can open it.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary text-sm" disabled={busy !== null || !email} title={email ? undefined : 'Add their email first'} onClick={() => run('send', async () => {
              const r = await sendPortalLink(contactId);
              return r.emailed ? { ok: true, text: `Sent to ${email}.` } : { ok: false, text: `Not emailed: ${r.emailError}` };
            })}>{busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Email link</button>
            {link && <CopyButton text={link} label="Copy link" />}
            {link && <a href={link} target="_blank" rel="noreferrer" className="btn-secondary text-sm"><ExternalLink className="w-4 h-4" /> Open</a>}
          </div>
          {link && <button type="button" className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1" disabled={busy !== null} onClick={() => {
            if (window.confirm('Make a new link? The old one stops working.')) run('reset', async () => { setLink(await getPortalLink(contactId, true)); return { ok: true, text: 'New link made. The old one no longer works.' }; });
          }}><RotateCcw className="w-3 h-3" /> Replace the link</button>}
        </>
      )}
      {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`} role="status">{msg.text}</p>}
    </section>
  );
}
