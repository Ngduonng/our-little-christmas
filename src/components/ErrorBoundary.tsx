import React from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  error: unknown;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8F0DF] px-4 py-12">
          <div className="paper-card w-full max-w-lg rounded-2xl p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#8B2838]/10 text-[#8B2838]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="font-serif-editorial mt-4 text-3xl font-semibold text-[#173D32]">
              A quiet winter hiccup
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#49635A]">
              {getFriendlyErrorMessage(this.state.error)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-medium text-[#F8F0DF] transition-colors hover:bg-[#102B23]"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Wishbook
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
