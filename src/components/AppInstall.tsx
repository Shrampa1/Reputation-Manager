import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, RefreshCw, Share, SquarePlus, WifiOff, X } from 'lucide-react';
import { applyUpdate, dismissInstall, installDismissed, isIos, promptInstall, registerServiceWorker, usePwa } from '@/lib/pwa';
import { LogoMark } from '@/components/Logo';

/** iPhone/iPad: how to add the app to the home screen (Safari has no install button). */
function IosSteps({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Add to Home Screen">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden="true" />
      <div className="relative bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
        <div className="flex items-center gap-3">
          <LogoMark className="w-11 h-11" />
          <div className="flex-1"><p className="font-semibold text-slate-900">Add to your Home Screen</p><p className="text-xs text-slate-500">Opens full screen, like an app.</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>
        <ol className="space-y-3 text-sm text-slate-700">
          <li className="flex items-center gap-3"><span className="w-6 h-6 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold flex items-center justify-center shrink-0">1</span><span>In Safari, tap <Share className="w-4 h-4 inline -mt-0.5 text-sky-600" aria-label="Share" /> <strong>Share</strong> (at the bottom or top of the screen).</span></li>
          <li className="flex items-center gap-3"><span className="w-6 h-6 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold flex items-center justify-center shrink-0">2</span><span>Scroll down and tap <SquarePlus className="w-4 h-4 inline -mt-0.5" aria-hidden="true" /> <strong>Add to Home Screen</strong>.</span></li>
          <li className="flex items-center gap-3"><span className="w-6 h-6 rounded-full bg-sky-50 text-sky-700 text-xs font-semibold flex items-center justify-center shrink-0">3</span><span>Tap <strong>Add</strong>.</span></li>
        </ol>
        <p className="text-xs text-slate-500">Using Chrome on iPhone? Open this page in Safari first.</p>
      </div>
    </div>,
    document.body,
  );
}

/** "Install app" in the menu: the browser's install dialog, or the iPhone steps. Hidden once installed. */
export function InstallAppButton({ className = '' }: { className?: string }) {
  const { canInstall, installed } = usePwa();
  const [steps, setSteps] = useState(false);
  if (installed || (!canInstall && !isIos())) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => (canInstall ? promptInstall() : setSteps(true))}>
        <Download className="w-[18px] h-[18px] shrink-0" />
        <span>Install app</span>
      </button>
      {steps && <IosSteps onClose={() => setSteps(false)} />}
    </>
  );
}

/**
 * In the signed-in app: registers the service worker and shows, when it applies, a bar for
 * "you're offline", "a new version is ready" or (on phones, once) "install the app".
 */
export function AppInstall() {
  const { canInstall, installed, updateReady, online } = usePwa();
  const [hidden, setHidden] = useState(installDismissed);
  const [steps, setSteps] = useState(false);
  useEffect(registerServiceWorker, []);

  const phone = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches;
  const suggest = !installed && !hidden && phone && (canInstall || isIos());
  const hide = () => { dismissInstall(); setHidden(true); };

  let bar: React.ReactNode = null;
  if (!online) {
    bar = <div className="flex items-center gap-2 text-sm"><WifiOff className="w-4 h-4 shrink-0" /><span className="flex-1">You’re offline. Changes won’t save until you’re back online.</span></div>;
  } else if (updateReady) {
    bar = (
      <div className="flex items-center gap-3 text-sm">
        <RefreshCw className="w-4 h-4 shrink-0" />
        <span className="flex-1">A new version of the app is ready.</span>
        <button type="button" className="font-semibold underline underline-offset-2" onClick={applyUpdate}>Reload</button>
      </div>
    );
  } else if (suggest) {
    bar = (
      <div className="flex items-center gap-3 text-sm">
        <LogoMark className="w-8 h-8 shrink-0" />
        <span className="flex-1">Add Reputation Engine to your home screen.</span>
        <button type="button" className="font-semibold underline underline-offset-2" onClick={async () => { if (canInstall) { if (!(await promptInstall())) hide(); } else setSteps(true); }}>Install</button>
        <button type="button" onClick={hide} aria-label="Not now" className="opacity-70 hover:opacity-100"><X className="w-4 h-4" /></button>
      </div>
    );
  }

  return (
    <>
      {bar && (
        <div role="status" className="fixed z-40 inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-4 lg:left-auto lg:right-4 lg:w-96 rounded-xl bg-slate-900 text-white shadow-xl px-4 py-3">
          {bar}
        </div>
      )}
      {steps && <IosSteps onClose={() => { setSteps(false); hide(); }} />}
    </>
  );
}
