import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

type Props = { children: React.ReactNode };
type State = { error: Error | null };

/**
 * Stops a render failure from blanking the whole editor. The course is autosaved on every change,
 * so the safest recovery is a reload rather than trying to keep a half-rendered tree alive.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[app] render failed', error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-rose-500/40 bg-slate-900 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-sm font-bold text-slate-100">The editor stopped unexpectedly</h1>
              <p className="text-[12px] text-slate-400 mt-1">
                Your course is saved after every edit, so nothing should be lost. Reload to carry on.
              </p>
            </div>
          </div>

          <pre className="max-h-40 overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[10px] text-rose-300 whitespace-pre-wrap">
            {this.state.error.message}
          </pre>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reload editor
            </button>
            <button
              onClick={() => this.setState({ error: null })}
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
