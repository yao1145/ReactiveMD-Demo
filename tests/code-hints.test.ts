import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptLocalCodeHighlights } from 'reactive-md/react/code-highlights';
import { listenForCodeHints } from '../src/compilation/code-hints';
import { CODE_HINTS } from '../src/compilation/code-hint-wire';

vi.mock('reactive-md/react/code-highlights', () => ({ acceptLocalCodeHighlights: vi.fn() }));

function fixture() {
  const worker = new EventTarget();
  const forwarded: unknown[] = [];
  listenForCodeHints(worker as Worker);
  worker.addEventListener('message', event => forwarded.push((event as MessageEvent).data));
  const send = (data: unknown) => worker.dispatchEvent(new MessageEvent('message', { data }));
  const full = (id: number, nodes: unknown[]) => send({ id, ok: true, result: { ok: true, document: { nodes } } });
  const hints = (requestId: number, part = 0) => send({ kind: CODE_HINTS, requestId, part, hints: 'tape-' + requestId });
  return { full, hints, send, forwarded };
}

const large = () => [...Array(199).fill({ type: 'paragraph' }), { type: 'code', lang: 'py' }];

describe('optional Worker highlighter channel', () => {
  afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
  it('preserves the compiler and author frames but consumes hints for the matching snapshot only once', () => {
    const { full, hints, send, forwarded } = fixture();
    const nodes = large();
    full(1, large());
    full(2, nodes);
    send({ kind: 'author-analysis', id: 2 });
    hints(1); hints(2); hints(2);
    expect(forwarded).toHaveLength(3);
    expect(forwarded[2]).toEqual({ kind: 'author-analysis', id: 2 });
    expect(acceptLocalCodeHighlights).toHaveBeenCalledExactlyOnceWith(nodes, 'tape-2');
  });

  it('discards late hints after a patch, failure or unrelated full result', () => {
    const { full, hints, send } = fixture();
    full(1, large()); send({ ok: true, id: 2, patch: {} }); hints(1);
    full(3, large()); send({ ok: false, id: 4 }); hints(3);
    full(5, large()); full(6, [{ type: 'code' }]); hints(5); hints(6);
    full(7, Array(500).fill({ type: 'paragraph' })); hints(7);
    full(8, [...Array(300).fill({ type: 'paragraph' }), { type: 'code' }]); hints(8);
    expect(acceptLocalCodeHighlights).not.toHaveBeenCalled();
  });

  it('accepts consecutive batches and invalidates the rest on a new document', () => {
    const { full, hints } = fixture();
    const first = large(), second = large();
    full(1, first);
    hints(1); hints(1, 1); hints(1, 1); hints(1, 4);
    full(2, second);
    hints(1, 2); hints(2, 1); hints(2);
    expect(vi.mocked(acceptLocalCodeHighlights).mock.calls).toEqual([
      [first, 'tape-1'], [first, 'tape-1'], [second, 'tape-2'],
    ]);
  });

  it('never retains a document on a host without weak references', () => {
    const { full, hints, forwarded } = fixture();
    vi.stubGlobal('WeakRef', undefined);
    full(1, large()); hints(1);
    expect(forwarded).toHaveLength(1);
    expect(acceptLocalCodeHighlights).not.toHaveBeenCalled();
  });
});
