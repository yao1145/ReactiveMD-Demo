import { useCopy } from '../ui/i18n';
import './view-loading.css';

/**
 * Plays while a view loads the resources it needs. It reuses the intro's
 * opening beat, so a page switch reads as the same brand moment, and the
 * Suspense fallback keeps it on screen exactly as long as the load takes.
 */
export function ViewLoading({ view }: { view: 'streaming' | 'guide' }) {
  const copy = useCopy();
  return (
    <div className="view-loading" role="status" aria-live="polite">
      <div className="view-loading-brand">
        <span className="view-loading-mark">Reactive MD</span>
        <span className="view-loading-label">{copy.viewLoading[view]}</span>
        <span className="loading-bar" aria-hidden="true" />
      </div>
    </div>
  );
}
