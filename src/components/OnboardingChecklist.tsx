import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, Circle, Rocket, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLocationContext } from '@/context/LocationContext';
import type { Permission } from '@/lib/permissions';

type Status = Record<string, boolean>;
const STEPS: { key: string; title: string; text: string; to: string; permission?: Permission }[] = [
  // the reputation basics (website, Google, review link, first request) are in GettingStarted
  { key: 'team', title: 'Invite your team', text: 'Everyone gets their own login.', to: '/team', permission: 'team.manage' },
  { key: 'chat', title: 'Turn on website chat', text: 'Answer visitors (or let the AI do it) and catch leads.', to: '/chat/settings', permission: 'integrations.manage' },
  { key: 'booking', title: 'Set up online booking', text: 'Add a service so customers can book a time.', to: '/bookings?tab=services', permission: 'bookings.manage' },
  { key: 'lead_form', title: 'Make a lead form', text: 'A page or website form that sends you leads.', to: '/forms', permission: 'leads.manage' },
  { key: 'invoice', title: 'Send an invoice', text: 'Get paid online, then ask for a review automatically.', to: '/invoices/new', permission: 'invoices.manage' },
];

/** The second set of first steps (migration 058): shown by GettingStarted once the reputation basics are done. */
export function OnboardingChecklist() {
  const { location, can, isClient } = useLocationContext();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    if (!location || isClient) return;
    let live = true;
    supabase.rpc('get_onboarding', { p_location: location.id }).then(({ data, error }) => { if (live && !error && data) setStatus(data as Status); });
    return () => { live = false; };
  }, [location, isClient]);

  if (!status || status.hidden || !location) return null;
  const steps = STEPS.filter((s) => !s.permission || can(s.permission));
  const done = steps.filter((s) => status[s.key]).length;
  if (!steps.length || done === steps.length) return null;
  const hide = async () => {
    setStatus({ ...status, hidden: true });
    await supabase.rpc('set_onboarding_hidden', { p_location: location.id, p_hidden: true });
  };
  const next = steps.find((s) => !status[s.key]);

  return (
    <section className="card p-5 space-y-3" aria-label="Getting started">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0"><Rocket className="w-4 h-4" /></div>
        <div className="flex-1">
          <h2 className="text-base font-bold text-slate-900">Next: set up the rest</h2>
          <p className="text-sm text-slate-500">{done} of {steps.length} done{next ? `. Next: ${next.title.toLowerCase()}.` : ''}</p>
        </div>
        {can('business.edit') && <button type="button" onClick={hide} className="text-slate-400 hover:text-slate-700" aria-label="Hide the checklist" title="Hide"><X className="w-4 h-4" /></button>}
      </div>
      <div className="h-1.5 rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <div className="h-1.5 rounded-full bg-sky-600" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1">
        {steps.map((s) => (
          <li key={s.key}>
            <Link to={s.to} className={`flex items-start gap-2.5 rounded-lg p-2 hover:bg-slate-50 ${status[s.key] ? 'opacity-60' : ''}`}>
              {status[s.key] ? <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-label="Done" /> : <Circle className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" aria-label="Not done" />}
              <span className="flex-1 min-w-0">
                <span className={`block text-sm ${status[s.key] ? 'line-through text-slate-500' : 'text-slate-900 font-medium'}`}>{s.title}</span>
                {!status[s.key] && <span className="block text-xs text-slate-500">{s.text}</span>}
              </span>
              {!status[s.key] && <ChevronRight className="w-4 h-4 text-slate-300 mt-0.5" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
