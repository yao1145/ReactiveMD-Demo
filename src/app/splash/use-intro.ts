import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTRO_DURATIONS,
  INTRO_READY_TIMEOUT_MS,
  INTRO_SEEN_KEY,
  introMode,
  nextPhase,
  type IntroMode,
  type IntroPhase,
} from './intro-timeline';
import { INTRO_VERSION } from './intro-version';

/** The playground underneath has rendered its first complete document, or cannot render it. */
const APP_READY_SELECTOR = [
  '.workbench .local-document:not([data-rmd-progressive="pending"])',
  '.workbench .preview-error',
  '.workbench .content-load-error',
].join(', ');

function initialMode(): IntroMode {
  let seen: string | null = null;
  try {
    seen = window.localStorage.getItem(INTRO_SEEN_KEY);
  } catch {
    // Storage can be unavailable; the intro then plays in full on every load.
  }
  return introMode({
    search: window.location.search,
    seen,
    version: INTRO_VERSION,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
}

export interface IntroTimeline {
  phase: IntroPhase;
  /** Progress of the current phase, from 0 to 1. */
  progress: number;
  /** The playground underneath has rendered its first document. */
  ready: boolean;
  skipping: boolean;
  skip(): void;
}

/** Drives the intro phases, holds the reveal until the playground is ready, and skips on request. */
export function useIntroTimeline(): IntroTimeline {
  const [mode] = useState(initialMode);
  const [phase, setPhase] = useState<IntroPhase>(() => (mode === 'full' ? 'boot' : 'done'));
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  // Credit time already spent on the static wordmark.
  const [bootDuration] = useState(() => Math.max(0, INTRO_DURATIONS.boot - performance.now()));
  const readyRef = useRef(false);

  const [skipping, setSkipping] = useState(false);
  const skip = useCallback(() => setSkipping(true), []);

  useEffect(() => {
    if (mode === 'off') return;
    try {
      // Record the version the intro played for, so it returns after an update.
      window.localStorage.setItem(INTRO_SEEN_KEY, INTRO_VERSION);
    } catch {
      // Optional storage: the intro simply plays again next time.
    }
  }, [mode]);

  useEffect(() => {
    // The intro covers the page, so the page stays locked while it plays: a
    // scrollbar appearing underneath would shift the fixed overlay.
    document.documentElement.dataset.intro = phase === 'done' ? 'off' : 'on';
  }, [phase]);

  useEffect(() => {
    if (phase === 'done') return;
    const check = () => {
      if (readyRef.current || !document.querySelector(APP_READY_SELECTOR)) return;
      readyRef.current = true;
      setReady(true);
    };
    check();
    const timer = window.setInterval(check, 120);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === 'done') return;
    if (skipping) {
      const timer = window.setTimeout(() => setPhase('done'), 160);
      return () => window.clearTimeout(timer);
    }
    const duration = phase === 'boot' ? bootDuration : INTRO_DURATIONS[phase];
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      // The document stays on screen until the playground can take over.
      const waiting = phase === 'react' && !readyRef.current && elapsed < duration + INTRO_READY_TIMEOUT_MS;
      if (elapsed >= duration && !waiting) {
        // The next phase starts from its own beginning.
        setProgress(0);
        setPhase(nextPhase(phase));
        return;
      }
      if (phase === 'type' || phase === 'react') setProgress(Math.min(1, elapsed / duration));
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [phase, bootDuration, skipping]);

  useEffect(() => {
    if (phase === 'done') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, skip]);

  return { phase, progress, ready, skipping, skip };
}
