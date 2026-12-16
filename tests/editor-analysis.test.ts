import { describe, expect, it, vi } from 'vitest';
import { createEditorAnalysisChannel, editorAnalysisInScope, type EditorAnalysisEnvelope } from '../src/compilation/editor-analysis';

const result = { source: 'hello', documentKey: 'doc:1', revision: 3, optionsKey: 'v3:en',
  analysis: { tokens: [], bindings: [], diagnostics: [] } } satisfies EditorAnalysisEnvelope;

describe('split Worker author analysis', () => {
  it('alerts only attached editor readers, after storing a complete frame', () => {
    const channel = createEditorAnalysisChannel();
    const listener = vi.fn(() => expect(channel.read()).toBe(result));
    expect(channel.read()).toBeNull();
    const detach = channel.subscribe(listener);
    channel.publish(result);
    channel.publish(result);
    expect(listener).toHaveBeenCalledTimes(1);
    detach();
    channel.publish({ ...result, revision: 4 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(channel.read()?.revision).toBe(4);
  });

  it('rejects an old edit, away-and-back import, options change, or inactive editor', () => {
    expect(editorAnalysisInScope(result, result)).toBe(result);
    for (const changes of [{ source: 'edited' }, { documentKey: 'doc:2' },
      { revision: 4 }, { optionsKey: 'v3:zh' }]) {
      expect(editorAnalysisInScope(result, { ...result, ...changes })).toBeNull();
    }
    expect(editorAnalysisInScope(result, null)).toBeNull();
  });
});
