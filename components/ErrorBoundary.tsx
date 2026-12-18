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
    let displayMessage = error.message || 'Une erreur inattendue est survenue.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        displayMessage = `Erreur Firestore (${parsed.operationType || 'operation'}): ${parsed.error}`;
      }
    } catch {
      // Not a JSON FirestoreErrorInfo payload
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-dark-bg p-6">
          <div className="max-w-md w-full bg-white dark:bg-dark-card rounded-2xl shadow-lg border border-red-200 dark:border-red-900/40 p-6 text-center">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              Une erreur est survenue
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4 break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-primary-700 transition-colors"
            >
              Recharger l'application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
