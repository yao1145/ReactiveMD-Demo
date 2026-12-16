import { useSyncExternalStore, type ReactNode } from 'react';
import type { AuthorAnalysis } from 'reactive-md';

export interface EditorAnalysisEnvelope {
  source: string;
  optionsKey: string;
  analysis: AuthorAnalysis;
  documentKey: string;
  revision: number;
}

interface Scope {
  source: string;
  documentKey: string;
  revision: number;
  optionsKey: string;
}

export function createEditorAnalysisChannel() {
  let current: EditorAnalysisEnvelope | null = null;
  const listeners = new Set<() => void>();
  return {
    read: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish(next: EditorAnalysisEnvelope | null) {
      if (current === next) return;
      current = next;
      for (const listener of [...listeners]) listener();
    },
  };
}
type EditorAnalysisChannel = ReturnType<typeof createEditorAnalysisChannel>;

export function editorAnalysisInScope(value: EditorAnalysisEnvelope | null, scope: Scope | null) {
  return scope && value?.documentKey === scope.documentKey && value.revision === scope.revision
    && value.source === scope.source && value.optionsKey === scope.optionsKey ? value : null;
}

// An enriched response whose compiled result is already committed only updates
// the editor. Do not reconcile the app, status panes and preview again.
export function EditorAnalysisBridge({ channel, cached, scope, children }: {
  channel: EditorAnalysisChannel;
  cached: EditorAnalysisEnvelope | null;
  scope: Scope | null;
  children(analysis: EditorAnalysisEnvelope | null): ReactNode;
}) {
  const latest = useSyncExternalStore(channel.subscribe, channel.read, channel.read);
  return children(editorAnalysisInScope(cached, scope) ?? editorAnalysisInScope(latest, scope));
}
