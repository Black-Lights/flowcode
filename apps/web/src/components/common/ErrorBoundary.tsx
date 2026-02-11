import type { ErrorInfo, ReactNode } from 'react';
import { Component } from 'react';

// ============================================================
//  Props
// ============================================================

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
  readonly label?: string;
}

// ============================================================
//  State
// ============================================================

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

// ============================================================
//  ErrorBoundary — catches render-time errors in children
// ============================================================
//  NOTE: Error boundaries *must* be class components per React docs.
//  This is the one exception to the "functional arrow components only" rule.

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[ErrorBoundary${this.props.label ? `: ${this.props.label}` : ''}]`, error, info);
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col gap-2 p-4">
          <p className="text-sm font-medium text-danger">
            Something went wrong{this.props.label ? ` in ${this.props.label}` : ''}.
          </p>
          <pre className="max-h-40 overflow-auto rounded bg-surface-secondary p-2 text-xs text-secondary">
            {this.state.error?.message ?? 'Unknown error'}
          </pre>
          <button
            type="button"
            className="self-start rounded bg-accent-primary px-3 py-1 text-xs text-on-accent"
            onClick={() => {
              this.setState({ hasError: false, error: null });
            }}
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
