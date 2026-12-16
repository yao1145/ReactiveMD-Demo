declare module 'reactive-md/react/code-highlights' {
  import type { LocalNode } from 'reactive-md';
  interface LocalCodeHighlights {
    readonly tape: Uint32Array<ArrayBuffer>;
  }
  export const prepareLocalCodeHighlights: ((nodes: readonly LocalNode[]) => Generator<LocalCodeHighlights>) | undefined;
  export function acceptLocalCodeHighlights(nodes: readonly LocalNode[], hints: LocalCodeHighlights): void;
}