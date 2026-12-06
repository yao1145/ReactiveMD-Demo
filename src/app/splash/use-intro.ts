import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INTRO_BOOT_SHORT_MS,
  INTRO_BOOT_SKIP_MS,
  INTRO_DURATIONS,
  INTRO_READY_GRACE_MS,
  INTRO_SEEN_KEY,
  nextPhase,
  shouldPlayIntro,
  type IntroPhase,
} from './intro-timeline';

/** The playground underneath has rendered its first document. */
const APP_READY_SELECTOR = '.workbench .local-document, .workbench .preview-error';

function initialPhase(): IntroPhase {
  let seen = false;
  try {
    seen = window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    // Storage can be unavailable; the intro then plays on every load.
  }
  return shouldPlayIntro({
    search: window.location.search,
    seen,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }) ? 'boot' : 'done';
}

export interface IntroTimeline {
  phase: IntroPhase;
  /** Progress of the current phase, from 0 to 1. */
  progress: number;
  /** The playground underneath has rendered its first document. */
  ready: boolean;
  skip(): void;
}

/** Drives the intro phases, holds the reveal until the playground is ready, and skips on request. */
export function useIntroTimeline(): IntroTimeline {
  const [phase, setPhase] = useState<IntroPhase>(initialPhase);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [durations] = useState(() => ({
    ...INTRO_DURATIONS,
    // The boot splash already held the wordmark while the bundle loaded.
    boot: performance.now() > INTRO_BOOT_SKIP_MS ? INTRO_BOOT_SHORT_MS : INTRO_DURATIONS.boot,
  }));
  const readyRef = useRef(false);

  const skip = useCallback(() => {
    setPhase(current => (current === 'out' || current === 'done' ? current : 'out'));
  }, []);

  useEffect(() => {
    if (phase === 'done') return;
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Optional storage: the intro simply plays again next time.
    }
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

  return { phase, progress, ready, skip };
}
