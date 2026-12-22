import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { reportError } from '@/lib/errorReport';

/**
 * If a page crashes, show a short message instead of a blank screen and report it
 * (Super admin → Errors). `resetKey` (the current path) clears it when the user moves on.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // a new version was deployed and an old page chunk is gone: reloading fixes it
    if (/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(error.message)) {
      try {
        if (!sessionStorage.getItem('re-chunk-reload')) {
          sessionStorage.setItem('re-chunk-reload', '1');
          window.location.reload();
          return;
        }
      } catch {
        /* storage blocked */
      }
    }
    reportError(`page ${window.location.pathname}`, error.message || 'Page crashed', null, { stack: error.stack, component: info.componentStack?.slice(0, 1500) });
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="card p-6 max-w-lg mx-auto mt-10 text-center space-y-3" role="alert">
        <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
        <h1 className="text-base font-bold text-slate-900">Something went wrong on this page</h1>
        <p className="text-sm text-slate-500">We’ve been told about it. Reloading usually helps; if it keeps happening, let us know what you were doing.</p>
        <button type="button" className="btn-primary text-sm" onClick={() => window.location.reload()}><RotateCcw className="w-4 h-4" /> Reload</button>
      </div>
    );
  }
}
