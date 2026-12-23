import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, Briefcase, CalendarCheck, FileText, Inbox, Loader2, Mail, MessageCircle, MessagesSquare, Phone, Save, Send, Star, Workflow,
} from 'lucide-react';
import { saveCustomer, useCustomer, type TimelineKind } from '@/lib/customers';
import { relativeTime } from '@/lib/activity';
import { PortalLinkCard } from '@/components/customers/PortalPanels';
import { ReferralCard } from '@/components/customers/ReferralCard';
import { CustomerTasks } from '@/components/tasks/CustomerTasks';
import { PrivacyCard } from '@/components/customers/PrivacyCard';

const ICON: Record<TimelineKind, typeof Star> = {
  lead: Inbox, booking: CalendarCheck, review_request: Star, chat: MessagesSquare, survey: Star, campaign: Send,
  deal: Briefcase, invoice: FileText, whatsapp: MessageCircle, workflow: Workflow,
};
const TONE = { good: 'text-emerald-600', bad: 'text-rose-600', neutral: 'text-slate-500' };

/** E2: one customer, everything about them in one place. */
export function CustomerPage() {
  const { id } = useParams();
  const { customer, timeline, loading, missing, reload } = useCustomer(id);
  const [f, setF] = useState({ name: '', email: '', phone: '', company: '', notes: '', tags: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (customer) setF({ name: customer.name, email: customer.email ?? '', phone: customer.phone ?? '', company: customer.company ?? '', notes: customer.notes, tags: customer.tags.join(', ') });
  }, [customer]);

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (missing || !customer) return <p className="text-sm text-slate-600">This customer isn’t here. <Link to="/contacts" className="text-sky-600 hover:underline">All customers</Link></p>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await saveCustomer(customer.id, {
      name: f.name, email: f.email.trim().toLowerCase() || null, phone: f.phone.trim() || null, company: f.company.trim() || null, notes: f.notes,
      tags: f.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 10),
    });
    setSaving(false);
    setMsg(err ?? 'Saved');
    if (!err) reload();
  };

  const won = timeline.filter((t) => t.kind === 'invoice' && t.title.startsWith('Paid')).length;
  const bookings = timeline.filter((t) => t.kind === 'booking').length;

  return (
    <div className="space-y-5 max-w-5xl">
      <Link to="/contacts" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Customers</Link>
      <div className="flex items-start gap-4 flex-wrap">
        <div className="w-12 h-12 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-lg font-bold shrink-0">{customer.name.slice(0, 1).toUpperCase()}</div>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{customer.name}</h1>
          <p className="text-sm text-slate-500 flex items-center gap-3 flex-wrap">
            {customer.email && <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail className="w-3.5 h-3.5" />{customer.email}</a>}
            {customer.phone && <a href={`tel:${customer.phone}`} className="inline-flex items-center gap-1 hover:underline"><Phone className="w-3.5 h-3.5" />{customer.phone}</a>}
            {customer.company && <span>{customer.company}</span>}
          </p>
          <p className="text-xs text-slate-400 mt-1">Customer since {new Date(customer.created_at).toLocaleDateString()}{customer.last_activity_at ? ` · last active ${relativeTime(customer.last_activity_at)}` : ''}{customer.do_not_contact ? ' · asked not to be contacted' : ''}</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/deals?new=1&contact=${customer.id}`} className="btn-secondary text-sm"><Briefcase className="w-4 h-4" /> New deal</Link>
          <Link to={`/quotes/new?contact=${customer.id}`} className="btn-secondary text-sm"><FileText className="w-4 h-4" /> New quote</Link>
          <Link to={`/invoices/new?contact=${customer.id}`} className="btn-secondary text-sm"><FileText className="w-4 h-4" /> New invoice</Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 max-w-md">
        <Stat label="Activities" value={timeline.length} />
        <Stat label="Bookings" value={bookings} />
        <Stat label="Paid invoices" value={won} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Timeline</h2>
          {timeline.length === 0 ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
            <ol className="relative border-l border-slate-200 ml-2 space-y-4">
              {timeline.map((t) => {
                const Icon = ICON[t.kind];
                return (
                  <li key={t.id} className="ml-5">
                    <span className="absolute -left-[11px] w-[22px] h-[22px] rounded-full bg-white border border-slate-200 flex items-center justify-center"><Icon className={`w-3 h-3 ${TONE[t.tone ?? 'neutral']}`} /></span>
                    <p className="text-sm font-medium text-slate-900">{t.link ? <Link to={t.link} className="hover:underline">{t.title}</Link> : t.title}</p>
                    {t.detail && <p className="text-xs text-slate-600 whitespace-pre-line">{t.detail}</p>}
                    <p className="text-xs text-slate-400">{new Date(t.at).toLocaleString()}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <div className="space-y-5">
        <form onSubmit={save} className="card p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Details</h2>
          {(['name', 'email', 'phone', 'company'] as const).map((k) => (
            <div key={k}>
              <label htmlFor={`cu-${k}`} className="block text-xs font-medium text-slate-600 mb-1 capitalize">{k}</label>
              <input id={`cu-${k}`} className="input-field text-sm" value={f[k]} required={k === 'name'} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </div>
          ))}
          <div>
            <label htmlFor="cu-tags" className="block text-xs font-medium text-slate-600 mb-1">Tags <span className="text-slate-400">(comma separated)</span></label>
            <input id="cu-tags" className="input-field text-sm" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} />
          </div>
          <div>
            <label htmlFor="cu-notes" className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
            <textarea id="cu-notes" className="input-field text-sm" rows={5} maxLength={4000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-primary text-sm" disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save</button>
            {msg && <span className="text-xs text-slate-500">{msg}</span>}
          </div>
        </form>
        <CustomerTasks contactId={customer.id} name={customer.name} />
        <PortalLinkCard contactId={customer.id} email={customer.email} />
        <ReferralCard contactId={customer.id} name={customer.name} />
        <PrivacyCard contactId={customer.id} name={customer.name} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-3">
      <p className="text-xl font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}
