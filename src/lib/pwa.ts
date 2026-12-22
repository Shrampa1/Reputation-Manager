import { useSyncExternalStore } from 'react';

/**
 * Installable app: the service worker (public/sw.js), the browser's install prompt, iPhone
 * instructions, and "a new version is ready". Imported early (App.tsx) because browsers fire the
 * install prompt event only once, right after the page loads.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type State = { canInstall: boolean; installed: boolean; updateReady: boolean; online: boolean };
let deferred: InstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;
let state: State = { canInstall: false, installed: false, updateReady: false, online: typeof navigator === 'undefined' ? true : navigator.onLine };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
/** iPhone/iPad Safari: no install prompt; people use Share → Add to Home Screen. */
export const isIos = () =>
  typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

if (typeof window !== 'undefined') {
  state = { ...state, installed: isStandalone() };
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini bar
    deferred = e as InstallPromptEvent;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => { deferred = null; set({ canInstall: false, installed: true }); });
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));
}

export function usePwa() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => state);
}

/** Shows the browser's install dialog. Returns whether the person installed. */
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  set({ canInstall: false });
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === 'accepted';
}

let updating = false;
/** Lets the new version take over; the page reloads once it has. */
export function applyUpdate() {
  if (!waiting) { window.location.reload(); return; }
  updating = true;
  waiting.postMessage('SKIP_WAITING');
  // if the switch doesn't come through, reload anyway: the new version then starts with the next visit
  setTimeout(() => window.location.reload(), 4000);
}

let registered = false;
/** Registers the service worker (production only, on the app's own address). */
export function registerServiceWorker() {
  if (registered || import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  registered = true;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // only the "Reload" button reloads; the first install takes control quietly
    if (!updating || reloading) return;
    reloading = true;
    window.location.reload();
  });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const watch = (w: ServiceWorker | null) => {
      if (!w) return;
      const check = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting = w; set({ updateReady: true }); } };
      check();
      w.addEventListener('statechange', check);
    };
    watch(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    // look for a new version when the app comes back to the front, at most every 30 minutes
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 30 * 60_000) { last = Date.now(); reg.update().catch(() => {}); }
    });
  }).catch((e) => console.warn('Service worker not registered:', e));
}

const DISMISS_KEY = 're-install-dismissed';
export function installDismissed() {
  try { return Number(localStorage.getItem(DISMISS_KEY) ?? 0) > Date.now() - 30 * 86_400_000; } catch { return false; }
}
/** Hides the install suggestion for 30 days (the menu item stays). */
export function dismissInstall() {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage blocked: hidden for this visit */ }
}
