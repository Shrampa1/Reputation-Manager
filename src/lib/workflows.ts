import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { callFunction } from '@/lib/functions';
import { useLocationContext } from '@/context/LocationContext';

/** Visual workflows + email sequences (E4): migration 053 and the workflows function. */
export type TriggerKey = 'lead.created' | 'appointment.booked' | 'appointment.completed' | 'invoice.paid' | 'deal.won' | 'deal.stage_changed' | 'review.created' | 'survey.answered' | 'contact.tagged' | 'manual';
export type StepType = 'wait' | 'send_email' | 'send_whatsapp' | 'if' | 'add_tag' | 'remove_tag' | 'move_deal' | 'create_deal' | 'set_lead_stage' | 'review_request' | 'notify_team' | 'create_task';
export interface WfStep {
  id: string;
  type: StepType;
  // wait
  amount?: number; unit?: 'minutes' | 'hours' | 'days';
  // email / whatsapp / team
  subject?: string; body?: string; text?: string; template?: string; language?: string; email?: string; message?: string;
  // tags / deals / leads
  tag?: string; stage_id?: string; title?: string; stage?: string;
  // create_deal: its value; if: the value to compare with (tag, stars, score, channel)
  value?: number | string;
  // tasks
  priority?: 'low' | 'normal' | 'high' | 'urgent'; due_hours?: number; assignee?: string;
  // if
  condition?: string; yes?: WfStep[]; no?: WfStep[];
}
export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  trigger: TriggerKey;
  trigger_config: { channel?: string; stage_id?: string; tag?: string; min_rating?: number; max_rating?: number; min_score?: number; max_score?: number };
  steps: WfStep[];
  allow_reentry: boolean;
  runs_count: number;
  updated_at: string;
}
export interface WfRun {
  id: string;
  contact_id: string | null;
  context: Record<string, unknown>;
  status: 'running' | 'waiting' | 'done' | 'failed' | 'cancelled';
  next_at: string;
  log: { at: string; type: string | null; ok: boolean; text: string }[];
  last_error: string | null;
  started_at: string;
  finished_at: string | null;
}

export const TRIGGERS: { key: TriggerKey; label: string; hint: string }[] = [
  { key: 'lead.created', label: 'New lead', hint: 'From chat, a form, a booking, Square or the API' },
  { key: 'appointment.booked', label: 'Appointment booked', hint: 'Someone books online or you add a booking' },
  { key: 'appointment.completed', label: 'Appointment done', hint: 'An hour after it ends (not no-shows)' },
  { key: 'invoice.paid', label: 'Invoice paid', hint: 'Online or marked paid' },
  { key: 'deal.won', label: 'Deal won', hint: 'A deal moves into a Won stage' },
  { key: 'deal.stage_changed', label: 'Deal moves stage', hint: 'Optionally into one stage' },
  { key: 'review.created', label: 'New review', hint: 'Filter by stars, e.g. 1–2★ to follow up' },
  { key: 'survey.answered', label: 'Survey answered', hint: 'Filter by score, e.g. 0–6 unhappy' },
  { key: 'contact.tagged', label: 'Customer tagged', hint: 'A tag is added to a customer' },
  { key: 'manual', label: 'Started by you', hint: 'Pick customers and start it (newsletters, win-back)' },
];

export const STEP_TYPES: { type: StepType; label: string; hint: string }[] = [
  { type: 'send_email', label: 'Send email', hint: 'With {{first_name}}, {{business}}, {{review_link}}, {{booking_link}}, {{testimonial_link}}' },
  { type: 'wait', label: 'Wait', hint: 'Minutes, hours or days' },
  { type: 'if', label: 'If / else', hint: 'Branch on a tag, a booking, a payment…' },
  { type: 'send_whatsapp', label: 'Send WhatsApp', hint: 'Needs WhatsApp connected' },
  { type: 'add_tag', label: 'Add tag', hint: '' },
  { type: 'remove_tag', label: 'Remove tag', hint: '' },
  { type: 'review_request', label: 'Ask for a review', hint: 'Not if asked in the last 30 days' },
  { type: 'notify_team', label: 'Email the team', hint: '' },
  { type: 'create_task', label: 'S.Ops task', hint: 'For lead and review triggers' },
  { type: 'move_deal', label: 'Move deal', hint: 'For deal and invoice triggers' },
  { type: 'create_deal', label: 'Create deal', hint: '' },
  { type: 'set_lead_stage', label: 'Set lead stage', hint: 'For lead triggers' },
];
export const CONDITIONS: { key: string; label: string; needsValue?: string }[] = [
  { key: 'has_tag', label: 'Customer has tag', needsValue: 'tag' },
  { key: 'booked', label: 'Has an upcoming booking' },
  { key: 'paid_invoice', label: 'Has paid an invoice' },
  { key: 'deal_won', label: 'The deal is won' },
  { key: 'has_email', label: 'Has an email address' },
  { key: 'has_phone', label: 'Has a phone number' },
  { key: 'rating_at_least', label: 'Review rating is at least', needsValue: 'stars' },
  { key: 'score_at_least', label: 'Survey score is at least', needsValue: 'score' },
  { key: 'lead_channel', label: 'Lead came from', needsValue: 'channel' },
];

export const newId = () => Math.random().toString(36).slice(2, 10);
export function newStep(type: StepType): WfStep {
  const base = { id: newId(), type };
  switch (type) {
    case 'wait': return { ...base, amount: 1, unit: 'days' };
    case 'send_email': return { ...base, subject: '', body: 'Hi {{first_name}},\n\n' };
    case 'send_whatsapp': return { ...base, text: 'Hi {{first_name}}! ', template: '', language: 'en' };
    case 'if': return { ...base, condition: 'has_tag', value: '', yes: [], no: [] };
    case 'notify_team': return { ...base, email: '', message: '' };
    case 'create_task': return { ...base, title: 'Follow up {{name}}', priority: 'normal', due_hours: 24 };
    default: return base;
  }
}

/** A step in a template: ids are added when it's used. */
type TemplateStep = Omit<WfStep, 'id' | 'yes' | 'no'> & { yes?: TemplateStep[]; no?: TemplateStep[] };

/** Starting points, including classic email sequences. */
export const TEMPLATES: { name: string; description: string; trigger: TriggerKey; config?: Workflow['trigger_config']; steps: TemplateStep[] }[] = [
  {
    name: 'Welcome series', description: '3 emails over a week for new leads', trigger: 'lead.created',
    steps: [
      { type: 'send_email', subject: 'Thanks for getting in touch, {{first_name}}', body: 'Hi {{first_name}},\n\nThanks for reaching out to {{business}}. We’ll be in touch shortly.\n\nWant to pick a time now? {{booking_link}}' },
      { type: 'wait', amount: 2, unit: 'days' },
      { type: 'if', condition: 'booked', yes: [], no: [{ type: 'send_email', subject: 'Still looking for help?', body: 'Hi {{first_name}},\n\nJust checking in. You can book a time that suits you here: {{booking_link}}' }] },
      { type: 'wait', amount: 5, unit: 'days' },
      { type: 'send_email', subject: 'Why customers choose {{business}}', body: 'Hi {{first_name}},\n\nHere’s what our customers say: {{review_link}}\n\nAny questions? Just reply to this email.' },
    ],
  },
  {
    name: 'After the appointment', description: 'Thank-you, then a review request', trigger: 'appointment.completed',
    steps: [
      { type: 'send_email', subject: 'Thanks for visiting, {{first_name}}', body: 'Hi {{first_name}},\n\nThanks for coming in for your {{service}}. We hope everything went well!' },
      { type: 'wait', amount: 1, unit: 'days' },
      { type: 'review_request' },
    ],
  },
  {
    name: 'Unhappy review follow-up', description: 'Alert the team and make a task for 1–2★ reviews', trigger: 'review.created', config: { max_rating: 2 },
    steps: [
      { type: 'notify_team', email: '', message: 'A {{name}} left a low rating. Please follow up today.' },
      { type: 'create_task', title: 'Call back about a low review', priority: 'high', due_hours: 24 },
    ],
  },
  {
    name: 'Paid: thank you + upsell', description: 'After an invoice is paid', trigger: 'invoice.paid',
    steps: [
      { type: 'add_tag', tag: 'customer' },
      { type: 'wait', amount: 14, unit: 'days' },
      { type: 'send_email', subject: 'How is everything, {{first_name}}?', body: 'Hi {{first_name}},\n\nIt’s been two weeks. Need anything else? Book a follow-up: {{booking_link}}' },
    ],
  },
  {
    name: 'Win-back', description: 'Start it for customers you haven’t seen in a while', trigger: 'manual',
    steps: [
      { type: 'send_email', subject: 'We miss you, {{first_name}}', body: 'Hi {{first_name}},\n\nIt’s been a while! Book your next visit here: {{booking_link}}' },
      { type: 'wait', amount: 7, unit: 'days' },
      { type: 'if', condition: 'booked', yes: [{ type: 'add_tag', tag: 'won-back' }], no: [{ type: 'send_email', subject: 'A last reminder from {{business}}', body: 'Hi {{first_name}},\n\nJust a reminder that we’d love to see you again: {{booking_link}}' }] },
    ],
  },
  { name: 'Blank workflow', description: 'Start from scratch', trigger: 'lead.created', steps: [] },
];

const withIds = (steps: TemplateStep[]): WfStep[] =>
  steps.map((s) => ({ ...s, id: newId(), ...(s.yes ? { yes: withIds(s.yes) } : {}), ...(s.no ? { no: withIds(s.no) } : {}) } as WfStep));

const COLUMNS = 'id, name, enabled, trigger, trigger_config, steps, allow_reentry, runs_count, updated_at';

export function useWorkflows() {
  const { location } = useLocationContext();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const load = useCallback(async () => {
    if (!location) return;
    const { data, error } = await supabase.from('workflows').select(COLUMNS).eq('location_id', location.id).order('created_at');
    if (error?.code === '42P01') setMissing(true);
    setWorkflows((data ?? []) as Workflow[]);
    setLoading(false);
  }, [location]);
  useEffect(() => {
    load();
  }, [load]);
  return { workflows, loading, missing, reload: load };
}

export async function createFromTemplate(locationId: string, t: (typeof TEMPLATES)[number]) {
  const { data, error } = await supabase.from('workflows').insert({
    location_id: locationId, name: t.name, trigger: t.trigger, trigger_config: t.config ?? {}, steps: withIds(t.steps), enabled: false,
  }).select('id').single();
  return { id: (data?.id as string | undefined) ?? null, error: error?.message ?? null };
}
export const loadWorkflow = async (id: string) => (await supabase.from('workflows').select(COLUMNS).eq('id', id).maybeSingle()).data as Workflow | null;
export async function saveWorkflow(w: Workflow) {
  const { error } = await supabase.from('workflows').update({
    name: w.name, enabled: w.enabled, trigger: w.trigger, trigger_config: w.trigger_config, steps: w.steps, allow_reentry: w.allow_reentry,
  }).eq('id', w.id);
  return error?.message ?? null;
}
export const deleteWorkflow = async (id: string) => (await supabase.from('workflows').delete().eq('id', id)).error?.message ?? null;
export async function loadRuns(workflowId: string) {
  const { data } = await supabase.from('workflow_runs').select('id, contact_id, context, status, next_at, log, last_error, started_at, finished_at')
    .eq('workflow_id', workflowId).order('started_at', { ascending: false }).limit(100);
  return (data ?? []) as WfRun[];
}
export const cancelRun = async (id: string) => (await supabase.from('workflow_runs').update({ status: 'cancelled' }).eq('id', id)).error?.message ?? null;
export async function startFor(workflowId: string, contactIds: string[]) {
  const { data, error } = await supabase.rpc('start_workflow_for', { p_workflow: workflowId, p_contacts: contactIds });
  return error ? { error: error.message } : { started: Number(data) };
}
export const sendTest = (workflowId: string) => callFunction<{ sent: number; to: string }>('workflows', { action: 'test', workflow: workflowId });
export const workflowsApi = () => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/workflows`;

/** Every step in the tree, for checks. */
export const allSteps = (steps: WfStep[]): WfStep[] => steps.flatMap((s) => [s, ...allSteps(s.yes ?? []), ...allSteps(s.no ?? [])]);

// ---------------- AI workflow builder (workflow-ai function) ----------------
export interface AiDraft { name: string; trigger: TriggerKey; trigger_config: Workflow['trigger_config']; steps: WfStep[] }
export interface AiResult { draft: AiDraft; summary: string; notes: string[] }

export const AI_EXAMPLES = [
  'When someone books, send a thank-you email right away. The day after the appointment, ask for a review.',
  'When a 1 or 2 star review comes in, create an urgent task to call them back today.',
  'Welcome new leads from my website form: an email now, a reminder in 2 days if they haven’t booked, tag them “cold” after a week.',
  'Two weeks after an invoice is paid, check in by email and offer to book a follow-up.',
];

/** Asks the AI for a draft (checked and cleaned on the server). */
export const draftWithAi = (locationId: string, prompt: string) => callFunction<AiResult>('workflow-ai', { locationId, prompt });

/** Saves an AI draft switched off, ready to check in the editor. */
export async function createFromDraft(locationId: string, d: AiDraft) {
  const { data, error } = await supabase.from('workflows').insert({
    location_id: locationId, name: d.name.slice(0, 80) || 'New workflow', trigger: d.trigger, trigger_config: d.trigger_config ?? {}, steps: d.steps, enabled: false,
  }).select('id').single();
  return { id: (data?.id as string | undefined) ?? null, error: error?.message ?? null };
}
