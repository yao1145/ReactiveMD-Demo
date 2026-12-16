import type { LocalCompileResponse } from 'reactive-md';
import type { LocalCompiledDocument } from './use-local-compilation';

export const CODE_HINTS = 'rmd-demo:code-hints';

// Even one explicit fence may trigger a costly first grammar compilation.
// Share the filter, not the renderer or its dependencies, with the Worker.
export function codeSnapshot(message: LocalCompileResponse): LocalCompiledDocument['nodes'] | undefined {
  if (!message.ok || !message.result?.ok) return;
  const nodes = message.result.document.nodes;
  if (nodes.length >= 200 && nodes.some(node => node.type === 'code' && node.lang)) return nodes;
}
