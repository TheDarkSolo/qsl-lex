import { Component } from 'react';
import { LoadError } from './Status.jsx';

/**
 * Keeps the header and the menu usable when a page cannot be shown, for example when its code
 * file does not load. Without it React removes the whole site and leaves a blank screen.
 */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page">
        <LoadError
          error={{ message: 'This page could not be shown. Load it again, or pick another page from the menu.' }}
          // React remembers a code file that failed, so only a reload asks for it again.
          onRetry={() => window.location.reload()}
        />
      </main>
    );
  }
}
