import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unbekannter Anwendungsfehler',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ASÜ ErrorBoundary:', error, info);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let parsedSummary = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          parsedSummary = `${parsed.operationType?.toUpperCase() || 'DB'} Fehler (${parsed.path || '-'}): ${parsed.error}`;
        }
      } catch {
        // plain error text
      }

      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800/70 rounded-xl p-6 space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-red-600 dark:text-red-400">
              Systemschutz · Fehler abgefangen
            </div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
              Synchronisation oder Ansicht unterbrochen
            </h1>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed break-words">
              {parsedSummary}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-medium text-sm transition-colors"
            >
              Ansicht wiederherstellen
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
