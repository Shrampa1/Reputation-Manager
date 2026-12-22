import { supabase } from '@/lib/supabase';

/**
 * Sends app errors to the database (migration 060) so platform admins see them in
 * Super admin → Errors. Best effort, quiet, and limited: the same message once per page load,
 * at most 20 reports per page load (the database also limits each user to 30 an hour).
 */
const sent = new Set<string>();
let organizationId: string | null = null;

export function setErrorReportOrganization(id: string | null) {
  organizationId = id;
}

export function reportError(area: string, message: string, status: number | null = null, details: Record<string, unknown> = {}) {
  try {
    const key = `${area}|${status ?? ''}|${message.slice(0, 200)}`;
    if (sent.has(key) || sent.size >= 20) return;
    sent.add(key);
    const stack = typeof details.stack === 'string' ? details.stack.slice(0, 2000) : undefined;
    supabase.rpc('log_app_error', {
      p_area: area.slice(0, 200), p_status: status, p_message: message.slice(0, 1000),
      p_details: { ...details, ...(stack ? { stack } : {}), page: window.location.pathname, agent: navigator.userAgent.slice(0, 200) },
      p_org: organizationId,
    }).then(() => undefined, () => undefined);
  } catch {
    /* never let reporting break the app */
  }
}

/** Catches crashes nobody handled (once, at start-up). */
export function installErrorReporting() {
  window.addEventListener('error', (e) => {
    // resource loading errors and cross-origin "Script error." carry nothing useful
    if (!e.message || e.message === 'Script error.') return;
    reportError(`page ${window.location.pathname}`, e.message, null, { stack: e.error instanceof Error ? e.error.stack : undefined, source: e.filename, line: e.lineno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    const message = r instanceof Error ? r.message : typeof r === 'string' ? r : '';
    // a dropped connection or a user who isn't allowed isn't a bug
    if (!message || /Failed to fetch|NetworkError|Load failed|JWT|not allowed|permission/i.test(message)) return;
    reportError(`page ${window.location.pathname}`, message, null, { stack: r instanceof Error ? r.stack : undefined });
  });
}
