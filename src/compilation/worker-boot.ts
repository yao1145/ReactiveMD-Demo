import { prefetchExample } from './early-example';
import type { LocalCompileWorker } from 'reactive-md';

export type CompilerBackend = 'v2' | 'v3';
export const initialBackend: CompilerBackend = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('compiler') === 'v3' ? 'v3' : 'v2';

function createWorker(backend: CompilerBackend): Worker {
  if (typeof Worker === 'undefined') throw new Error('This browser does not support Web Workers');
  if (backend === 'v3') {
    return new Worker(new URL('./local-compile-worker-v3.ts', import.meta.url), { type: 'module' });
  }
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
    spare = createWorker(initialBackend);
    spare.addEventListener('error', discard, { once: true });
  } catch {
    // The scheduler owns fallback and diagnostics, including blocked Workers.
    discard();
  }
  prefetchExample(spare);
}

export function createCompileWorker(backend: CompilerBackend = initialBackend): LocalCompileWorker {
  if (backend !== initialBackend) discard();
  if (!spare) return createWorker(backend);
  const worker = spare;
  spare = undefined;
  worker.removeEventListener('error', discard);
  return worker;
}
