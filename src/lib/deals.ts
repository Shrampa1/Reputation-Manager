import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';

/** Deals pipeline (E2, migration 051). */
export type StageKind = 'open' | 'won' | 'lost';
export interface Pipeline { id: string; name: string; sort: number }
export interface Stage { id: string; pipeline_id: string; name: string; kind: StageKind; probability: number; sort: number }
export interface Deal {
  id: string;
  pipeline_id: string;
  stage_id: string;
  title: string;
  value: number;
  contact_id: string | null;
  lead_id: string | null;
  owner_id: string | null;
  expected_close: string | null;
  status: StageKind;
  won_at: string | null;
  lost_at: string | null;
  lost_reason: string | null;
  notes: string;
  position: number;
  created_at: string;
  contact?: { id: string; name: string; email: string | null } | null;
}

const DEAL_COLUMNS = 'id, pipeline_id, stage_id, title, value, contact_id, lead_id, owner_id, expected_close, status, won_at, lost_at, lost_reason, notes, position, created_at, contact:contacts(id, name, email)';

export const money = (n: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
};

/** The business's pipelines (made on first use), the chosen one's stages and deals. */
export function useDeals(pipelineId: string | null) {
  const { location } = useLocationContext();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!location) return;
    const ensured = await supabase.rpc('ensure_default_pipeline', { p_location: location.id });
    if (ensured.error) {
      setError(ensured.error.code === 'PGRST202' || ensured.error.code === '42883'
        ? 'Deals aren’t set up in the database yet. Run migration 051 in the Supabase SQL editor.'
        : ensured.error.message);
      setLoading(false);
      return;
    }
    const { data: pl } = await supabase.from('pipelines').select('id, name, sort').eq('location_id', location.id).order('sort').order('created_at');
    const list = (pl ?? []) as Pipeline[];
    setPipelines(list);
    const current = list.find((p) => p.id === pipelineId)?.id ?? list[0]?.id;
    if (!current) { setLoading(false); return; }
    const [{ data: st }, { data: dl }] = await Promise.all([
      supabase.from('pipeline_stages').select('id, pipeline_id, name, kind, probability, sort').eq('pipeline_id', current).order('sort'),
      supabase.from('deals').select(DEAL_COLUMNS).eq('pipeline_id', current).order('position').limit(2000),
    ]);
    setStages((st ?? []) as Stage[]);
    setDeals((dl ?? []) as unknown as Deal[]);
    setLoading(false);
  }, [location, pipelineId]);

  useEffect(() => {
    load();
  }, [load]);

  /** Optimistic move between columns; puts the card at `position`. */
  const move = useCallback(async (dealId: string, stageId: string, position: number) => {
    const before = deals;
    setDeals((ds) => ds.map((d) => (d.id === dealId ? { ...d, stage_id: stageId, position } : d)));
    const { error: e } = await supabase.from('deals').update({ stage_id: stageId, position }).eq('id', dealId);
    if (e) {
      setDeals(before);
      return e.message;
    }
    load();
    return null;
  }, [deals, load]);

  return { pipelines, stages, deals, loading, error, reload: load, move };
}

export async function saveDeal(locationId: string, d: Partial<Deal> & { stage_id: string; title: string }) {
  const { id, contact: _c, status: _s, won_at: _w, lost_at: _l, created_at: _ca, ...fields } = d;
  void _c; void _s; void _w; void _l; void _ca;
  const { error } = id
    ? await supabase.from('deals').update(fields).eq('id', id)
    : await supabase.from('deals').insert({ ...fields, location_id: locationId, pipeline_id: d.pipeline_id });
  return error?.message ?? null;
}
export const deleteDeal = async (id: string) => (await supabase.from('deals').delete().eq('id', id)).error?.message ?? null;

export async function saveStages(pipelineId: string, locationId: string, list: (Partial<Stage> & { name: string; kind: StageKind })[]) {
  for (const [i, st] of list.entries()) {
    const row = { name: st.name, kind: st.kind, probability: st.probability ?? 50, sort: i };
    const { error } = st.id
      ? await supabase.from('pipeline_stages').update(row).eq('id', st.id)
      : await supabase.from('pipeline_stages').insert({ ...row, pipeline_id: pipelineId, location_id: locationId });
    if (error) return error.message;
  }
  return null;
}
export const deleteStage = async (id: string) => {
  const { error } = await supabase.from('pipeline_stages').delete().eq('id', id);
  if (error?.code === '23503') return 'Move this stage’s deals to another stage first.';
  return error?.message ?? null;
};
export async function addPipeline(locationId: string, name: string) {
  const { data, error } = await supabase.from('pipelines').insert({ location_id: locationId, name }).select('id').single();
  if (error || !data) return { error: error?.message ?? 'Couldn’t add the pipeline' };
  await supabase.from('pipeline_stages').insert([
    { pipeline_id: data.id, location_id: locationId, name: 'New', kind: 'open', probability: 20, sort: 0 },
    { pipeline_id: data.id, location_id: locationId, name: 'Won', kind: 'won', sort: 1 },
    { pipeline_id: data.id, location_id: locationId, name: 'Lost', kind: 'lost', sort: 2 },
  ]);
  return { id: data.id as string };
}
