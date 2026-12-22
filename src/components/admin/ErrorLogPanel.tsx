import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { relativeTime } from '@/lib/activity';

type AppError = {
  id: string; source: 'app' | 'cron' | 'function'; area: string; status: number | null; message: string; details: Record<string, unknown>;
  organization_id: string | null; count: number; first_seen: string; last_seen: string; resolved_at: string | null;
};
const SOURCE_LABEL = { app: 'App', cron: 'Background job', function: 'Function' } as const;

/** Super admin → Errors (migration 060): crashes and failed calls from the app, and failed background jobs. */
export function ErrorLogPanel({ businessName }: { businessName: (id: string) => string | undefined }) {
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState<AppError[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_app_errors', { p_days: days });
    if (error) { setMissing(true); setRows([]); return; }
    setRows((data ?? []) as AppError[]);
  }, [days]);
  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (id: string, resolved: boolean) => {
    setRows((r) => r?.map((x) => (x.id === id ? { ...x, resolved_at: resolved ? new Date().toISOString() : null } : x)) ?? null);
    await supabase.rpc('resolve_app_error', { p_id: id, p_resolved: resolved });
  };

  const shown = (rows ?? []).filter((r) => showResolved || !r.resolved_at);
  const openCount = (rows ?? []).filter((r) => !r.resolved_at).reduce((s, r) => s + r.count, 0);

  return (
    <section className="card p-5 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 flex-1"><AlertTriangle className="w-4 h-4 text-amber-500" /> Errors {rows && <span className="text-sm font-normal text-slate-500">· {openCount} in the last {days} days</span>}</h2>
        <label className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" className="rounded border-slate-300" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show fixed</label>
        <select className="input-field !w-auto !py-1 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          {[1, 7, 30].map((d) => <option key={d} value={d}>{d === 1 ? 'Today' : `${d} days`}</option>)}
        </select>
        <button type="button" className="text-slate-400 hover:text-slate-700" onClick={load} aria-label="Refresh"><RefreshCw className="w-4 h-4" /></button>
      </div>
      {missing ? <p className="text-sm text-slate-600">Run migration 060 (error log) to see errors here.</p>
        : rows === null ? <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
        : shown.length === 0 ? <p className="text-sm text-slate-500 flex items-center gap-1.5"><Check className="w-4 h-4 text-emerald-600" /> No errors. All good.</p>
        : (
          <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {shown.map((r) => (
              <li key={r.id} className={r.resolved_at ? 'opacity-60' : ''}>
                <div className="flex items-start gap-2 p-3">
                  <button type="button" className="text-slate-400 mt-0.5" onClick={() => setOpen(open === r.id ? null : r.id)} aria-label={open === r.id ? 'Hide details' : 'Show details'} aria-expanded={open === r.id}>
                    {open === r.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-900 break-words">{r.message}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {SOURCE_LABEL[r.source]} · {r.area}{r.status ? ` · HTTP ${r.status}` : ''}{r.organization_id ? ` · ${businessName(r.organization_id) ?? 'a business'}` : ''} · last {relativeTime(r.last_seen)}
                    </p>
                  </div>
                  <span className="text-xs rounded-full px-2 py-0.5 bg-slate-100 text-slate-700 shrink-0" title="Times today">{r.count}×</span>
                  {r.resolved_at
                    ? <button type="button" className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1 shrink-0" onClick={() => resolve(r.id, false)}><RotateCcw className="w-3 h-3" /> Reopen</button>
                    : <button type="button" className="text-xs text-emerald-700 hover:underline shrink-0" onClick={() => resolve(r.id, true)}>Mark fixed</button>}
                </div>
                {open === r.id && <pre className="mx-3 mb-3 p-2 rounded-lg bg-slate-900 text-slate-100 text-[11px] whitespace-pre-wrap break-all max-h-64 overflow-auto">{JSON.stringify(r.details, null, 2)}</pre>}
              </li>
            ))}
          </ul>
        )}
      <p className="text-xs text-slate-400">The same error is counted once a day. Background jobs are checked every 10 minutes. A fixed error that happens again reopens by itself.</p>
    </section>
  );
}
