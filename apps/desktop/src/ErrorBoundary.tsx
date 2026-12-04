import React from 'react';
import { reportRendererError } from './reportError';

interface ErrorBoundaryProps {
  /** When this value changes (e.g. the active module), a caught error is cleared. */
  resetKey?: unknown;
  /** Optional label shown in the fallback, e.g. the module name. */
  label?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Keeps a crash inside one module from blanking the whole app shell.
 * The sidebar/header stay usable; the user can retry or switch modules.
 */
export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary]', this.props.label ?? '', error, info.componentStack);
    reportRendererError(`ErrorBoundary ${this.props.label ?? ''}`, error, info.componentStack ?? undefined);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="mx-auto mt-10 max-w-lg rounded-xl border border-red-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-red-700">Terjadi kesalahan pada modul ini</h2>
        <p className="mt-2 text-sm text-gray-600">
          Modul{this.props.label ? ` ${this.props.label}` : ''} gagal ditampilkan. Data Anda aman — silakan coba lagi
          atau buka modul lain dari menu.
        </p>
        <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded bg-gray-50 p-2 text-xs text-gray-500">
          {error.message || String(error)}
        </pre>
        <button
          type="button"
          onClick={this.reset}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Coba lagi
        </button>
      </div>
    );
  }
}
