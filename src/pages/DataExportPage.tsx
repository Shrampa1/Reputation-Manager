import { useState } from 'react';
import { Check, Download, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import { downloadText } from '@/lib/liveChat';

type Table = { key: string; label: string; table: string; columns: string; byLocation?: boolean; order?: string };
const TABLES: Table[] = [
  { key: 'contacts', label: 'Customers', table: 'contacts', columns: 'name, email, phone, company, tags, notes, source, do_not_contact, last_activity_at, created_at' },
  { key: 'leads', label: 'Leads', table: 'leads', columns: 'customer_name, email, phone, channel, stage, estimated_value, notes, created_at' },
  { key: 'reviews', label: 'Reviews', table: 'reviews', columns: 'platform, author_name, rating, content, review_date, is_replied, ai_reply_draft', order: 'review_date' },
  { key: 'appointments', label: 'Bookings', table: 'appointments', columns: 'service_name, customer_name, email, phone, starts_at, ends_at, status, source, notes, created_at', order: 'starts_at' },
  { key: 'invoices', label: 'Invoices', table: 'invoices', columns: 'number, customer_name, customer_email, status, currency, issue_date, due_date, subtotal, tax, total, paid_at, paid_via', order: 'issue_date' },
  { key: 'quotes', label: 'Quotes', table: 'quotes', columns: 'number, title, customer_name, customer_email, status, currency, issue_date, valid_until, total, responded_at', order: 'issue_date' },
  { key: 'deals', label: 'Deals', table: 'deals', columns: 'title, value, status, expected_close, won_at, lost_at, lost_reason, notes, created_at' },
  { key: 'review_requests', label: 'Review requests', table: 'review_requests', columns: 'customer_name, email, channel, status, rating, feedback, source, created_at' },
  { key: 'tasks', label: 'Tasks', table: 'tasks', columns: 'title, notes, priority, status, due_at, done_at, source, created_at' },
  { key: 'referrals', label: 'Referrals', table: 'referrals', columns: 'referrer_name, friend_name, friend_email, friend_phone, status, won_at, rewarded_at, created_at' },
];

const cell = (v: unknown) => {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
  // also stops spreadsheet formulas (=, +, -, @) running when the file is opened
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Download the business's data as spreadsheets (CSV), one table at a time. Owners and admins. */
export function DataExportPage() {
  const { location, organization } = useLocationContext();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  const exportTable = async (t: Table) => {
    if (!location) return;
    setBusy(t.key);
    setError(null);
    const rows: Record<string, unknown>[] = [];
    try {
      for (let from = 0; from < 50_000; from += 1000) {
        const { data, error: e } = await supabase.from(t.table).select(t.columns).eq('location_id', location.id)
          .order(t.order ?? 'created_at', { ascending: true }).range(from, from + 999);
        if (e) throw new Error(e.code === '42P01' || e.code === 'PGRST205' ? `${t.label}: this feature isn’t set up yet (run its migration).` : `${t.label}: ${e.message}`);
        rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
        if (!data || data.length < 1000) break;
      }
      const cols = t.columns.split(',').map((c) => c.trim());
      const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
      const biz = (organization?.name ?? 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      // a byte-order mark so Excel reads accents and £ correctly
      downloadText(`${biz}-${t.key}-${new Date().toISOString().slice(0, 10)}.csv`, `\ufeff${csv}`);
      setDone((d) => ({ ...d, [t.key]: rows.length }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t export');
    } finally {
      setBusy(null);
    }
  };
  const exportAll = async () => { for (const t of TABLES) await exportTable(t); };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Export your data</h1>
          <p className="text-sm text-slate-500 mt-1">Download {organization?.name ?? 'your business'}’s data as spreadsheets (CSV, opens in Excel, Google Sheets or Numbers). For one customer’s data, or to delete it, use “Their data” on that customer’s page.</p>
        </div>
        <button type="button" className="btn-primary text-sm" disabled={busy !== null} onClick={exportAll}><Download className="w-4 h-4" /> Download everything</button>
      </div>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      <ul className="card divide-y divide-slate-100">
        {TABLES.map((t) => (
          <li key={t.key} className="flex items-center gap-3 p-4">
            <span className="flex-1 text-sm font-medium text-slate-900">{t.label}</span>
            {done[t.key] !== undefined && <span className="text-xs text-emerald-700 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> {done[t.key]} row{done[t.key] === 1 ? '' : 's'}</span>}
            <button type="button" className="btn-secondary !py-1 text-xs" disabled={busy !== null} onClick={() => exportTable(t)}>{busy === t.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} CSV</button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-400">Your browser may ask to allow several downloads for “Download everything”. Up to 50,000 rows per table.</p>
    </div>
  );
}
