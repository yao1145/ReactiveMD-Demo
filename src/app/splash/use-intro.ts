import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTRO_BOOT_SHORT_MS,
  INTRO_BOOT_SKIP_MS,
  INTRO_DURATIONS,
  INTRO_READY_GRACE_MS,
  INTRO_SEEN_KEY,
  INTRO_SHORT_HOLD_MS,
  introMode,
  nextPhase,
  type IntroMode,
  type IntroPhase,
} from './intro-timeline';
import { INTRO_VERSION } from './intro-version';

/** The playground underneath has rendered its first document. */
const APP_READY_SELECTOR = '.workbench .local-document, .workbench .preview-error';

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
  mode: IntroMode;
  phase: IntroPhase;
  /** Progress of the current phase, from 0 to 1. */
  progress: number;
  /** The playground underneath has rendered its first document. */
  ready: boolean;
  skip(): void;
}

/** Drives the intro phases, holds the reveal until the playground is ready, and skips on request. */
export function useIntroTimeline(): IntroTimeline {
  const [mode] = useState(initialMode);
  // A returning visitor joins at the brand beat and only sees the handover.
  const [phase, setPhase] = useState<IntroPhase>(() => (mode === 'full' ? 'boot' : mode === 'short' ? 'hold' : 'done'));
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [durations] = useState(() => ({
    ...INTRO_DURATIONS,
    // The boot splash already held the wordmark while the bundle loaded.
    boot: performance.now() > INTRO_BOOT_SKIP_MS ? INTRO_BOOT_SHORT_MS : INTRO_DURATIONS.boot,
    hold: mode === 'short' ? INTRO_SHORT_HOLD_MS : INTRO_DURATIONS.hold,
  }));
  const readyRef = useRef(false);

  const skip = useCallback(() => {
    // The text layer leaves first, then the backdrop; a skip during the last
    // step ends the intro at once.
    setPhase(current => (current === 'fade' ? 'done' : current === 'out' || current === 'done' ? current : 'out'));
  }, []);

  useEffect(() => {
    if (phase === 'done') return;
    try {
      // Record the version the intro played for, so it returns after an update.
      window.localStorage.setItem(INTRO_SEEN_KEY, INTRO_VERSION);
    } catch {
      // Optional storage: the intro simply plays again next time.
    }
  }, [phase]);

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
    const duration = durations[phase];
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      // The document stays on screen until the playground can take over.
      const waiting = phase === 'react' && !readyRef.current && elapsed < duration + INTRO_READY_GRACE_MS;
      if (elapsed >= duration && !waiting) {
        // The next phase starts from its own beginning.
        setProgress(0);
        setPhase(nextPhase(phase));
        return;
      }
      setProgress(Math.min(1, elapsed / duration));
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [phase, durations]);

  useEffect(() => {
    if (phase === 'done') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, skip]);

  return { mode, phase, progress, ready, skip };
}
