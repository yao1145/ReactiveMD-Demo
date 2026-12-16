import { Component, Suspense, type PropsWithChildren, type ReactNode } from 'react';
import { useCopy } from '../ui/i18n';

export function ContentLoading() {
  const { content } = useCopy();
  return <div className="preview-loading" role="status"><p>{content.loading}</p></div>;
}

export function ContentLoadError() {
  const { content } = useCopy();
  return <div className="preview-loading content-load-error">
    <p role="alert">{content.failed}</p>
    <button type="button" className="button" onClick={() => window.location.reload()}>{content.reload}</button>
  </div>;
}

export class ContentLoadBoundary extends Component<PropsWithChildren<{ fallback?: ReactNode }>> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <ContentLoadError /> : (
      <Suspense fallback={this.props.fallback ?? <ContentLoading />}>{this.props.children}</Suspense>
    );
  }
}
