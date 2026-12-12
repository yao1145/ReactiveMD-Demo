import { prefetchExample } from './early-example';
import type { LocalCompileWorker } from 'reactive-md';

function createWorker(): Worker {
  if (typeof Worker === 'undefined') throw new Error('This browser does not support Web Workers');
  return new Worker(
    new URL('./local-compile-worker.ts', import.meta.url),
    { type: 'module' },
  );
}

// A separate async entry can evaluate while the main module graph loads.
// No source, options or credentials leave the app before the scheduler owns it.
let spare: Worker | undefined;
function discard() {
  spare?.terminate();
  spare = undefined;
}
if (typeof window !== 'undefined') {
  try {
    spare = createWorker();
    spare.addEventListener('error', discard, { once: true });
  } catch {
    // The scheduler owns fallback and diagnostics, including blocked Workers.
    discard();
  }
  prefetchExample(spare);
}

export function createCompileWorker(): LocalCompileWorker {
  if (!spare) return createWorker();
  const worker = spare;
  spare = undefined;
  worker.removeEventListener('error', discard);
  return worker;
}
