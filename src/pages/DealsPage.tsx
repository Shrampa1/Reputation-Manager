import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2, Plus, Settings2, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useLocationContext } from '@/context/LocationContext';
import { searchCustomers } from '@/lib/customers';
import { addPipeline, deleteDeal, deleteStage, money, saveDeal, saveStages, useDeals, type Deal, type Stage, type StageKind } from '@/lib/deals';

/** E2: deals on a drag-and-drop board, one column per stage. */
export function DealsPage() {
  const { location } = useLocationContext();
  const currency = (location as { currency?: string } | null)?.currency ?? 'USD';
  const [params, setParams] = useSearchParams();
  const [pipelineId, setPipelineId] = useState<string | null>(null);
  const { pipelines, stages, deals, loading, error, reload, move } = useDeals(pipelineId);
  const [editing, setEditing] = useState<Partial<Deal> | null>(null);
  const [editStages, setEditStages] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const current = pipelines.find((p) => p.id === pipelineId) ?? pipelines[0];

  // "New deal" from a customer page: /deals?new=1&contact=<id>
  useEffect(() => {
    if (params.get('new') !== '1' || !stages.length) return;
    setEditing({ stage_id: stages[0].id, pipeline_id: current?.id, contact_id: params.get('contact'), title: '', value: 0 });
    setParams((p) => { p.delete('new'); p.delete('contact'); return p; }, { replace: true });
  }, [params, setParams, stages, current]);

  const columns = useMemo(() => stages.map((st) => {
    const list = deals.filter((d) => d.stage_id === st.id).sort((a, b) => a.position - b.position);
    return { st, list, total: list.reduce((n, d) => n + Number(d.value), 0) };
  }), [stages, deals]);
  const open = deals.filter((d) => d.status === 'open');
  const weighted = open.reduce((n, d) => n + Number(d.value) * ((stages.find((s) => s.id === d.stage_id)?.probability ?? 0) / 100), 0);
  const wonThisMonth = deals.filter((d) => d.won_at && d.won_at.slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((n, d) => n + Number(d.value), 0);

  const drop = async (stageId: string, beforeId: string | null) => {
    if (!dragId) return;
    const col = deals.filter((d) => d.stage_id === stageId && d.id !== dragId).sort((a, b) => a.position - b.position);
    const i = beforeId ? col.findIndex((d) => d.id === beforeId) : col.length;
    const prev = col[i - 1]?.position ?? (col[0]?.position ?? 1) - 1;
    const next = col[i]?.position ?? prev + 2;
    setDragId(null);
    setMoveError(await move(dragId, stageId, (prev + next) / 2));
  };

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>;
  if (error) return <div className="card p-6 max-w-xl"><h1 className="text-lg font-bold text-slate-900">Deals</h1><p className="text-sm text-slate-600 mt-1">{error}</p></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Deals</h1>
          <p className="text-sm text-slate-500 mt-1">Drag deals between stages. Open: {money(open.reduce((n, d) => n + Number(d.value), 0), currency)} (weighted {money(weighted, currency)}) · won this month: {money(wonThisMonth, currency)}</p>
        </div>
        {pipelines.length > 1 && (
          <select className="input-field !w-auto text-sm" value={current?.id ?? ''} onChange={(e) => setPipelineId(e.target.value)} aria-label="Pipeline">
            {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <button type="button" className="btn-secondary text-sm" onClick={() => setEditStages(true)}><Settings2 className="w-4 h-4" /> Stages</button>
        <button type="button" className="btn-primary text-sm" onClick={() => setEditing({ stage_id: stages[0]?.id, pipeline_id: current?.id, title: '', value: 0 })} disabled={!stages.length}>
          <Plus className="w-4 h-4" /> New deal
        </button>
      </div>
      {moveError && <p className="text-sm text-rose-700">{moveError}</p>}

      <div className="flex gap-3 overflow-x-auto pb-3">
        {columns.map(({ st, list, total }) => (
          <section key={st.id} className="w-72 shrink-0 rounded-xl bg-slate-100/70 p-2"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); drop(st.id, null); }}>
            <header className="px-1.5 py-1 mb-1">
              <p className={`text-sm font-semibold ${st.kind === 'won' ? 'text-emerald-700' : st.kind === 'lost' ? 'text-slate-500' : 'text-slate-800'}`}>{st.name} <span className="text-xs font-normal text-slate-400">{list.length}</span></p>
              <p className="text-xs text-slate-500">{money(total, currency)}</p>
            </header>
            <ul className="space-y-2 min-h-[3rem]">
              {list.map((d) => (
                <li key={d.id} draggable onDragStart={() => setDragId(d.id)} onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(st.id, d.id); }}
                  className={`card p-3 cursor-grab active:cursor-grabbing ${dragId === d.id ? 'opacity-50' : ''}`}>
                  <button type="button" className="text-left w-full" onClick={() => setEditing(d)}>
                    <p className="text-sm font-medium text-slate-900">{d.title}</p>
                    <p className="text-xs text-slate-500">{money(Number(d.value), currency)}{d.contact ? ` · ${d.contact.name}` : ''}</p>
                    {d.expected_close && d.status === 'open' && <p className={`text-[11px] mt-0.5 ${d.expected_close < new Date().toISOString().slice(0, 10) ? 'text-rose-600' : 'text-slate-400'}`}>Close by {new Date(`${d.expected_close}T12:00:00`).toLocaleDateString()}</p>}
                  </button>
                  {/* keyboard / touch: move with a menu */}
                  <select className="mt-1.5 w-full text-[11px] text-slate-500 bg-transparent border-0 p-0 focus:ring-0" value={d.stage_id} aria-label={`Move ${d.title}`}
                    onChange={async (e) => setMoveError(await move(d.id, e.target.value, Date.now() / 1e6))}>
                    {stages.map((s) => <option key={s.id} value={s.id}>Move to: {s.name}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {editing && location && (
        <DealModal deal={editing} stages={stages} currency={currency} locationId={location.id}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
      {editStages && current && location && (
        <StagesModal pipelineId={current.id} locationId={location.id} stages={stages}
          onClose={() => setEditStages(false)} onSaved={() => { setEditStages(false); reload(); }}
          onNewPipeline={async (name) => { const r = await addPipeline(location.id, name); if (r.id) setPipelineId(r.id); setEditStages(false); reload(); }} />
      )}
    </div>
  );
}

function DealModal({ deal, stages, currency, locationId, onClose, onSaved }: {
  deal: Partial<Deal>; stages: Stage[]; currency: string; locationId: string; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState({ ...deal, title: deal.title ?? '', value: deal.value ?? 0, notes: deal.notes ?? '' });
  const [q, setQ] = useState(deal.contact?.name ?? '');
  const [found, setFound] = useState<{ id: string; name: string; email: string | null }[]>([]);
  const [contactName, setContactName] = useState(deal.contact?.name ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stage = stages.find((s) => s.id === f.stage_id);

  useEffect(() => {
    if (deal.contact_id && !contactName) {
      searchCustomers(locationId, '').then((list) => setContactName(list.find((c) => c.id === deal.contact_id)?.name ?? null));
    }
  }, [deal.contact_id, contactName, locationId]);
  useEffect(() => {
    const t = setTimeout(() => { if (q.length >= 2 && q !== contactName) searchCustomers(locationId, q).then(setFound); else setFound([]); }, 250);
    return () => clearTimeout(t);
  }, [q, locationId, contactName]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await saveDeal(locationId, { ...f, stage_id: f.stage_id!, title: f.title, value: Number(f.value) || 0, expected_close: f.expected_close || null });
    setBusy(false);
    if (err) setError(err);
    else onSaved();
  };
  return (
    <Modal isOpen onClose={onClose} title={deal.id ? 'Deal' : 'New deal'}>
      <form onSubmit={save} className="space-y-3">
        <input className="input-field" placeholder="What’s the deal? e.g. Kitchen refit" value={f.title} maxLength={120} required aria-label="Title" onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Value ({currency})</span>
            <input type="number" min={0} step="0.01" className="input-field" value={f.value} onChange={(e) => setF({ ...f, value: Number(e.target.value) })} /></label>
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Stage</span>
            <select className="input-field" value={f.stage_id} onChange={(e) => setF({ ...f, stage_id: e.target.value })}>{stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">Expected close</span>
            <input type="date" className="input-field" value={f.expected_close ?? ''} onChange={(e) => setF({ ...f, expected_close: e.target.value || null })} /></label>
          <div className="relative">
            <span className="block text-xs font-medium text-slate-600 mb-1">Customer</span>
            <input className="input-field" placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) { setF({ ...f, contact_id: null }); setContactName(null); } }} aria-label="Customer" />
            {found.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {found.map((c) => (
                  <li key={c.id}><button type="button" className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-50" onClick={() => { setF({ ...f, contact_id: c.id }); setContactName(c.name); setQ(c.name); setFound([]); }}>{c.name} <span className="text-xs text-slate-400">{c.email}</span></button></li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {f.contact_id && contactName && <p className="text-xs text-slate-500">Customer: <Link className="text-sky-600 hover:underline" to={`/customers/${f.contact_id}`}>{contactName}</Link></p>}
        {stage?.kind === 'lost' && (
          <input className="input-field" placeholder="Why was it lost? (optional)" value={f.lost_reason ?? ''} maxLength={300} onChange={(e) => setF({ ...f, lost_reason: e.target.value })} aria-label="Lost reason" />
        )}
        <textarea className="input-field" rows={3} placeholder="Notes" value={f.notes} maxLength={4000} onChange={(e) => setF({ ...f, notes: e.target.value })} aria-label="Notes" />
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="flex items-center gap-2">
          <button type="submit" className="btn-primary text-sm" disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save</button>
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button>
          {deal.id && <Link to={`/quotes/new?deal=${deal.id}${f.contact_id ? `&contact=${f.contact_id}` : ''}`} className="text-sm text-sky-600 hover:underline">Send a quote</Link>}
          {deal.id && <Link to={`/invoices/new?deal=${deal.id}${f.contact_id ? `&contact=${f.contact_id}` : ''}`} className="text-sm text-sky-600 hover:underline">Make an invoice</Link>}
          {deal.id && (
            <button type="button" className="ml-auto text-sm text-rose-600 hover:underline inline-flex items-center gap-1"
              onClick={async () => { if (confirm('Delete this deal?')) { const err = await deleteDeal(deal.id!); if (err) setError(err); else onSaved(); } }}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

function StagesModal({ pipelineId, locationId, stages, onClose, onSaved, onNewPipeline }: {
  pipelineId: string; locationId: string; stages: Stage[]; onClose: () => void; onSaved: () => void; onNewPipeline: (name: string) => void;
}) {
  const [list, setList] = useState<(Partial<Stage> & { name: string; kind: StageKind })[]>(stages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const set = (i: number, p: Partial<Stage>) => setList(list.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const save = async () => {
    setBusy(true);
    const err = await saveStages(pipelineId, locationId, list);
    setBusy(false);
    if (err) setError(err);
    else onSaved();
  };
  return (
    <Modal isOpen onClose={onClose} title="Stages" subtitle="In order, left to right on the board">
      <div className="space-y-2">
        {list.map((s, i) => (
          <div key={s.id ?? i} className="flex items-center gap-2">
            <input className="input-field text-sm flex-1" value={s.name} maxLength={40} aria-label="Stage name" onChange={(e) => set(i, { name: e.target.value })} />
            <select className="input-field !w-auto text-sm" value={s.kind} aria-label="Kind" onChange={(e) => set(i, { kind: e.target.value as StageKind })}>
              <option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option>
            </select>
            {s.kind === 'open' && <input type="number" min={0} max={100} className="input-field !w-20 text-sm" value={s.probability ?? 50} aria-label="Win chance %" title="Chance of winning (%)" onChange={(e) => set(i, { probability: Number(e.target.value) })} />}
            <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove stage"
              onClick={async () => { if (s.id) { const err = await deleteStage(s.id); if (err) return setError(err); } setList(list.filter((_, j) => j !== i)); }}>
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button type="button" className="text-sm text-sky-600 hover:underline" onClick={() => setList([...list, { name: 'New stage', kind: 'open', probability: 50 }])}>+ Add stage</button>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2 pt-2">
          <button type="button" className="btn-primary text-sm" disabled={busy} onClick={save}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Save stages</button>
          <button type="button" className="btn-secondary text-sm" onClick={onClose}>Cancel</button>
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
          <input className="input-field text-sm flex-1" placeholder="New pipeline name, e.g. Renewals" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} aria-label="New pipeline" />
          <button type="button" className="btn-secondary text-sm" disabled={!newName.trim()} onClick={() => onNewPipeline(newName.trim())}>Add pipeline</button>
        </div>
      </div>
    </Modal>
  );
}
