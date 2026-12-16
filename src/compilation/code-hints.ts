import { acceptLocalCodeHighlights } from 'reactive-md/react/code-highlights';
import { CODE_HINTS, codeSnapshot } from './code-hint-wire';
import type { LocalCompiledDocument } from './use-local-compilation';

/** Side-channel packets belong to the exact full result on this Worker, not
 * to the compiler's protocol. Don't retain an abandoned revision for hints. */
export function listenForCodeHints(worker: Worker): void {
  let current: { id: number; next: number; nodes: WeakRef<LocalCompiledDocument['nodes']> } | undefined;
  worker.addEventListener('message', event => {
    const message = event.data;
    if (message?.kind === CODE_HINTS) {
      event.stopImmediatePropagation();
      if (!current || current.id !== message.requestId || current.next !== message.part) return;
      const nodes = current.nodes.deref();
      current.next++;
      if (nodes) acceptLocalCodeHighlights(nodes, message.hints);
    } else if (message && typeof message.ok === 'boolean') {
      const nodes = codeSnapshot(message);
      current = nodes && typeof WeakRef !== 'undefined' ? { id: message.id, next: 0, nodes: new WeakRef(nodes) } : undefined;
    }
  });
}