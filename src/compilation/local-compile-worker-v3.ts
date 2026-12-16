import { startCompilerV3Worker } from 'reactive-md/compiler/v3';
import type { LocalCompileWorkerScope } from 'reactive-md';
import { CODE_HINTS, codeSnapshot } from './code-hint-wire';
import { workerOptions } from './worker-options';

// Send the ordinary result and author analysis first. Reuse this warm Worker
// for bounded syntax work while the main thread lays out the editor. Neither
// the compiler nor the renderer waits for it. New requests cancel queued work.
let pending: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
const grammars = () => import('reactive-md/react/code-highlights').catch(() => null);
const scope: LocalCompileWorkerScope = {
  onmessage: null,
  postMessage(message) {
    self.postMessage(message);
    const nodes = codeSnapshot(message);
    if (!nodes) return;
    const { id } = message;
    const job = generation;
    pending = setTimeout(async () => {
      pending = undefined;
      const api = await grammars();
      if (!api?.prepareLocalCodeHighlights || job !== generation) return;
      const batches = api.prepareLocalCodeHighlights(nodes);
      let part = 0;
      function sendBatch() {
        if (job !== generation) return;
        const next = batches.next();
        if (next.done) return;
        const hints = next.value;
        self.postMessage({ kind: CODE_HINTS, requestId: id, part: part++, hints }, { transfer: [hints.tape.buffer] });
        pending = setTimeout(sendBatch, 0);
      }
      sendBatch();
    }, 0);
  },
};
self.addEventListener('message', event => {
  generation++;
  clearTimeout(pending);
  // Fetch in parallel with compilation only when the new input could need
  // a grammar. The compiler result, not this hint, selects actual fences.
  const source = event.data?.source;
  if (typeof source === 'string' && source.length > 4096 && (source.includes('```') || source.includes('~~~'))) {
    void grammars();
  }
  scope.onmessage?.(event);
});
startCompilerV3Worker(scope, workerOptions);
