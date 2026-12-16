import { createCompileWorker, type CompilerBackend } from './worker-boot';
import { listenForCodeHints } from './code-hints';
import { RECENT_DOCUMENTS } from './recent-documents';
import { createEditorAnalysisChannel, type EditorAnalysisEnvelope } from './editor-analysis';
import { createElement, useCallback, useLayoutEffect, useMemo, useRef, useState, type EffectCallback, type ReactElement } from 'react';
import { LocalCompileScheduler, localCompileOptionsKey, localWorkerOptionsKey } from 'reactive-md';
import type {
  LocalCompileMode,
  LocalCompileOptions,
  LocalCompileOutcome,
  LocalCompileResult,
  LocalCompileEditHint,
} from 'reactive-md';
import type { LocalObserver } from 'reactive-md/observability';

export type LocalCompiledDocument = Extract<LocalCompileResult, { ok: true }>['document'];

// React runs child layout effects before their parent. Keep dispatch ahead
// of the editor sibling so Worker compilation overlaps editor measurement.
// A render abandoned before commit must never send its revision.
function CompileEffects({ publish, connect, send }: {
  publish: EffectCallback; connect: EffectCallback; send: EffectCallback;
}) {
  useLayoutEffect(publish, [publish]);
  useLayoutEffect(connect, [connect]);
  useLayoutEffect(send, [send]);
  return null;
}

export interface LocalCompilation {
  /** Mount once before the workbench, including when it is inactive. */
  dispatch: ReactElement;
  sourceRevision: number;
  analysis: EditorAnalysisEnvelope | null;
  analysisChannel: ReturnType<typeof createEditorAnalysisChannel>;
  analysisScope: Pick<EditorAnalysisEnvelope, 'source' | 'documentKey' | 'revision' | 'optionsKey'> | null;
  /** Compile result for the exact source and routing options in use, once it exists. */
  result: LocalCompileResult | null;
  duration: number;
  cached: boolean;
  roundTripMs?: number;
  /** Last successful document for the same options, kept while a newer compile runs. */
  previewDocument: LocalCompiledDocument | null;
  pending: boolean;
  mode: LocalCompileMode;
  backend?: CompilerBackend;
  route?: string;
  precompiled: boolean;
  fallbackReason?: string;
  /** Why the compile worker was abandoned, if it was. */
  failure: string | null;
}

interface CompilationScope {
  documentKey: string;
  previewKey: string;
  workerOptionsKey: string;
  backend: CompilerBackend;
}

interface CompilationRequest {
  revision: number;
  active: boolean;
  scope: CompilationScope;
  source: string;
  includeAuthorAnalysis: boolean;
  optionsKey: string;
}

interface PublishedCompilation {
  request: CompilationRequest;
  outcome: LocalCompileOutcome;
  preview: LocalCompiledDocument | null;
}

// Retain a single revision per document, never a history of keystrokes.
function mostRecent(entries: PublishedCompilation[], entry: PublishedCompilation) {
  const key = entry.request.scope.documentKey;
  return [entry, ...entries.filter(item => item.request.scope.documentKey !== key)].slice(0, RECENT_DOCUMENTS);
}

interface CompileTransport {
  mode: LocalCompileMode;
  failure: string | null;
}

interface LocalCompilationOptions {
  editSerial?: number;
  active: boolean;
  backend: CompilerBackend;
  documentKey: string;
  source: string | null;
  options?: LocalCompileOptions;
  includeAuthorAnalysis?: boolean;
  editHint?: LocalCompileEditHint;
  observer?: LocalObserver;
}

export function useLocalCompilation({
  editSerial,
  active,
  backend,
  documentKey,
  source,
  options,
  includeAuthorAnalysis = false,
  editHint,
  observer,
}: LocalCompilationOptions): LocalCompilation {
  const { optionsKey, workerOptionsKey, previewKey } = useMemo(() => ({
    optionsKey: localCompileOptionsKey(options),
    workerOptionsKey: localWorkerOptionsKey(options),
    previewKey: localWorkerOptionsKey({
      ...options, enableCss: undefined, enableJavaScript: undefined, enableExtendedHtml: undefined,
    }),
  }), [options]);
  const sourceReady = source !== null;
  const scope = useMemo<CompilationScope | null>(
    () => sourceReady ? { documentKey, previewKey, workerOptionsKey, backend } : null,
    [sourceReady, documentKey, previewKey, workerOptionsKey, backend],
  );
  // One committed generation per source, including A→B→A within a React
  // batch. Showing the editor for a diagnostic doesn't invalidate that jump.
  const committedRevision = useRef(0);
  const sourceRevision = useMemo(() => committedRevision.current + 1, [scope, source, editSerial]);
  useLayoutEffect(() => { committedRevision.current = sourceRevision; }, [sourceRevision]);
  const request = useMemo<CompilationRequest | null>(
    () => scope && source !== null ? { scope, source, includeAuthorAnalysis, optionsKey, active, revision: sourceRevision } : null,
    [scope, source, includeAuthorAnalysis, optionsKey, active, sourceRevision],
  );
  const [analysisChannel] = useState(createEditorAnalysisChannel);
  const recentRef = useRef<PublishedCompilation[]>([]);
  const recent = recentRef.current;
  const entry = recent.find(item => item.request.scope.documentKey === documentKey);
  const previousScope = entry?.request.scope;
  // Scope identity changes across document visits. Reuse a successful result
  // only for the exact source, permissions, budgets, analysis and backend.
  const matches = request && entry && previousScope?.backend === backend
    && previousScope.workerOptionsKey === workerOptionsKey
    && entry.request.includeAuthorAnalysis === includeAuthorAnalysis
    && entry.request.source === source
    && (entry.outcome.result.ok || previousScope === scope && entry.request.revision === sourceRevision);
  // Only completed jobs enter the reusable document cache. A preview is
  // valid for one request, even when an undo returns to identical text.
  const [live, setLive] = useState<{ request: CompilationRequest; outcome: LocalCompileOutcome } | null>(null);
  const publishedPreview = useRef<typeof live>(null);
  const outcome = matches ? entry.outcome : live?.request === request ? live.outcome : null;
  const [transport, setTransport] = useState<CompileTransport>({
    mode: 'worker',
    failure: null,
  });
  const currentRequest = useRef<CompilationRequest | null>(null);
  const scheduledRequest = useRef<CompilationRequest | null>(null);
  const observerRef = useRef(observer);
  const schedulerRef = useRef<LocalCompileScheduler | null>(null);

  const publish = useCallback(() => {
    observerRef.current = observer;
    currentRequest.current = request;
    const scheduled = scheduledRequest.current;
    if (scheduled && (scheduled.scope !== scope || (!request?.active && scheduled.source !== source))) {
      scheduledRequest.current = null;
      schedulerRef.current?.cancel();
    }
  }, [scope, request, source, observer]);

  // A route change pauses dispatch. Keep the Worker and its edit baseline
  // alive until the backend changes or the app unmounts.
  const connect = useCallback(() => {
    setTransport(previous => previous.mode === 'worker' ? previous : { mode: 'worker', failure: null });
    function accepted(outcome: LocalCompileOutcome) {
      const request = currentRequest.current;
      const scheduled = scheduledRequest.current;
      if (!request || !scheduled || request.scope !== scheduled.scope
        || request.revision !== scheduled.revision
        || request.includeAuthorAnalysis !== scheduled.includeAuthorAnalysis
        || request.scope.documentKey !== outcome.documentId || request.source !== outcome.source) return;
      return request;
    }
    const scheduler = new LocalCompileScheduler({
      backend,
      createWorker: () => {
        const worker = createCompileWorker(backend);
        if (backend === 'v3') listenForCodeHints(worker);
        return worker;
      },
      shareResults: true,
      delay: 20,
      observer: {
        get onTrace() { return observerRef.current?.onTrace; },
        get onDiagnostic() { return observerRef.current?.onDiagnostic; },
      },
      onPreview: outcome => {
        const request = accepted(outcome);
        if (!request) return;
        if (import.meta.env.VITE_PREVIEW_PROBE === '1') {
          window.__rmdPreviewProbe?.('accepted', request.source, outcome.metrics);
        }
        const preview = { request, outcome };
        publishedPreview.current = preview;
        setLive(preview);
      },
      onResult: outcome => {
        const request = accepted(outcome);
        if (!request) return;
        if (import.meta.env.VITE_PREVIEW_PROBE === '1') {
          window.__rmdPreviewProbe?.('accepted', request.source, outcome.metrics);
        }
        const entries = recentRef.current;
        const last = entries.find(item => item.request.scope.documentKey === request.scope.documentKey);
        const compatible = last?.request.scope.previewKey === request.scope.previewKey
          && last.request.scope.backend === request.scope.backend;
        const preview = outcome.result.ok ? outcome.result.document : compatible ? last.preview : null;
        recentRef.current = mostRecent(entries, { request, outcome, preview });
        const early = publishedPreview.current;
        publishedPreview.current = null;
        // The split transport delivers the exact same compiled document, now
        // with editor analysis. Publish that enrichment to the editor without
        // invalidating the preview tree or the application's other panes.
        if (early?.request === request && early.outcome.result === outcome.result) {
          analysisChannel.publish(request.includeAuthorAnalysis && outcome.analysis ? {
            analysis: outcome.analysis, source: request.source, optionsKey: request.optionsKey,
            documentKey: request.scope.documentKey, revision: request.revision,
          } : null);
        } else {
          setLive({ request, outcome });
        }
      },
      onModeChange: (mode, detail) => setTransport({ mode, failure: detail ?? null }),
    });
    schedulerRef.current = scheduler;
    return () => {
      schedulerRef.current = null;
      scheduledRequest.current = null;
      publishedPreview.current = null;
      scheduler.dispose();
    };
  }, [backend, analysisChannel]);

  const send = useCallback(() => {
    const scheduler = schedulerRef.current;
    if (!scheduler || !request?.active) return;
    if (matches) {
      // Undo can return to a published revision while a newer job is busy.
      if (scheduledRequest.current && scheduledRequest.current.revision !== request.revision) {
        scheduler.cancel();
        scheduledRequest.current = null;
      }
      const entries = recentRef.current;
      if (entry !== entries[0] && entries.includes(entry)) recentRef.current = mostRecent(entries, entry);
      return;
    }
    const previous = scheduledRequest.current;
    const analysisChanged = previous?.includeAuthorAnalysis !== request.includeAuthorAnalysis;
    if (previous?.scope === request.scope && previous.source === request.source && !analysisChanged) {
      if (previous.revision === request.revision) return;
      scheduler.cancel();
    }
    scheduledRequest.current = request;
    scheduler.schedule(request.source, options, editHint, undefined, {
      documentId: request.scope.documentKey,
      // The Worker coalesces revisions while busy. An available one can
      // start immediately, without adding a fixed debounce to every edit.
      immediate: transport.mode === 'worker' || previous?.scope !== request.scope || analysisChanged,
      includeAuthorAnalysis: request.includeAuthorAnalysis,
    });
  }, [request, options, editHint, transport.mode, matches, entry]);

  // A capability-only change can keep the current preview under the new
  // mount grants. Never surface a different document's preview on a miss.
  const previousPreview = active && scope && previousScope?.backend === backend
    && previousScope.previewKey === previewKey ? entry?.preview ?? null : null;
  const previewDocument = active && outcome?.result.ok ? outcome.result.document : previousPreview;
  const work = outcome?.metrics?.worker ?? outcome?.metrics?.main;
  return {
    dispatch: createElement(CompileEffects, { publish, connect, send }),
    sourceRevision,
    analysis: includeAuthorAnalysis && source !== null && outcome?.analysis
      ? { source, optionsKey, analysis: outcome.analysis, documentKey, revision: sourceRevision } : null,
    analysisChannel,
    analysisScope: includeAuthorAnalysis && source !== null
      ? { source, documentKey, revision: sourceRevision, optionsKey } : null,
    result: outcome?.result ?? null,
    duration: outcome?.duration ?? 0,
    cached: Boolean(matches && entry.request !== request),
    roundTripMs: outcome?.metrics?.roundTripMs,
    backend: work?.backend,
    route: work?.route,
    precompiled: outcome?.metrics?.worker?.precompiledMs !== undefined,
    fallbackReason: work?.fallbackReason,
    previewDocument,
    // A missing exact result already makes the first render pending. Mirroring
    // the scheduler flag in layout would commit the whole editor a second time.
    pending: active && outcome === null,
    ...transport,
  };
}
