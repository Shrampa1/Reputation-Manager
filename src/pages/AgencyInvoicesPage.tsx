import { ExternalLink, Loader2, Receipt } from 'lucide-react';
import { useLocationContext } from '@/context/LocationContext';
import { money } from '@/lib/deals';
import { STATUS_LABEL, isOverdue, publicInvoiceUrl } from '@/lib/invoices';
import { useInvoicesFromAgency } from '@/lib/agencyBilling';

/** E9: a client business's invoices from its agency (/agency-invoices). */
export function AgencyInvoicesPage() {
  const { organization, branding } = useLocationContext();
  const { items, loading } = useInvoicesFromAgency(organization?.id ?? null);
  const agency = branding?.name ?? 'your agency';
  const unpaid = items.filter((i) => i.status === 'sent');

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Invoices from {agency}</h1>
        <p className="text-sm text-slate-500 mt-1">Your invoices for {agency}’s services. Open one to see it in full or pay it.</p>
      </div>
      {loading ? <Loader2 className="w-6 h-6 text-slate-400 animate-spin" /> : items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500"><Receipt className="w-8 h-8 mx-auto text-slate-300 mb-2" />No invoices yet.</div>
      ) : (
        <>
          {unpaid.length > 0 && (
            <div className="card p-4 text-sm text-slate-700">
              {unpaid.length === 1 ? 'One invoice is' : `${unpaid.length} invoices are`} waiting to be paid: {unpaid.map((i) => money(i.total, i.currency)).join(', ')}.
            </div>
          )}
          <ul className="card divide-y divide-slate-100">
            {items.map((i) => (
              <li key={i.id}>
                <a href={publicInvoiceUrl(i.token)} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4 hover:bg-slate-50 text-sm">
                  <span className="font-medium text-slate-900 w-24 shrink-0">{i.number}</span>
                  <span className="flex-1 text-slate-500">{new Date(`${i.issue_date}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  <span className="text-slate-900 font-medium">{money(i.total, i.currency)}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${i.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : isOverdue(i) ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{isOverdue(i) ? 'Overdue' : i.status === 'sent' ? 'To pay' : STATUS_LABEL[i.status]}</span>
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
