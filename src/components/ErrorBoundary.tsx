import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Metro Dash ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-gutter-lg font-body">
          <div className="max-w-md w-full rounded-xl bg-light-surface-container-lowest border-2 border-light-error p-gutter-lg text-center flex flex-col gap-gutter-md shadow-xl">
            <h1 className="font-headline text-headline-lg text-light-error leading-none">
              TRACKS BLOCKED
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="py-3 px-gutter-lg rounded-full bg-light-primary text-light-on-primary border-b-4 border-light-secondary font-body text-label-lg cursor-pointer"
            >
              Return to Metro Dash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
