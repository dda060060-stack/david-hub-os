import React from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error) {
    console.error('[Hub TechGenie] Runtime render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="mx-auto my-8 flex max-w-md flex-col items-center justify-center rounded-2xl border border-line-strong bg-surface p-6 text-center sm:p-8"
        >
          <h2 className="font-display text-lg font-bold text-fg-strong">
            Une erreur d’affichage est survenue
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            Le module n’a pas pu se charger correctement (par exemple après une mise à jour récente).
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="hub-btn-blue mt-5 w-full justify-center sm:w-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Recharger la page
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
