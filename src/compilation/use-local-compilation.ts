import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LocalCompileScheduler, localCompileOptionsKey, localWorkerOptionsKey } from 'reactive-md';
import type {
  LocalCompileMode,
  LocalCompileOptions,
  LocalCompileOutcome,
  LocalCompileResult,
  LocalCompileWorker,
  AuthorAnalysis, LocalCompileEditHint,
} from 'reactive-md';
import type { LocalObserver } from 'reactive-md/observability';

export type LocalCompiledDocument = Extract<LocalCompileResult, { ok: true }>['document'];

export interface LocalCompilation {
  analysis: {source:string;optionsKey:string;analysis:AuthorAnalysis}|null;
  /** Compile result for the exact source and routing options in use, once it exists. */
  result: LocalCompileResult | null;
  duration: number;
  /** Last successful document for the same options, kept while a newer compile runs. */
  previewDocument: LocalCompiledDocument | null;
  pending: boolean;
  mode: LocalCompileMode;
  /** Why the compile worker was abandoned, if it was. */
  failure: string | null;
}

interface CompilationScope {
  documentKey: string;
  previewKey: string;
}

interface CompilationRequest {
  scope: CompilationScope;
  source: string;
  includeAuthorAnalysis: boolean;
}

interface PublishedCompilation {
  current: { scope: CompilationScope; outcome: LocalCompileOutcome };
  preview: { scope: CompilationScope; document: LocalCompiledDocument } | null;
}

interface CompileTransport {
  mode: LocalCompileMode;
  failure: string | null;
}

interface LocalCompilationOptions {
  active: boolean;
  documentKey: string;
  source: string | null;
  options?: LocalCompileOptions;
  includeAuthorAnalysis?: boolean;
  editHint?: LocalCompileEditHint;
  observer?: LocalObserver;
}

function createWorker(): LocalCompileWorker {
  if (typeof Worker === 'undefined') throw new Error('This browser does not support Web Workers');
  return new Worker(
    new URL('./local-compile-worker.ts', import.meta.url),
    { type: 'module' },
  );
}

let spareWorker: LocalCompileWorker | null = null;

/** Boot the worker ahead of the first compile so its modules load in parallel with other work. */
export function prewarmCompileWorker(): void {
  try {
    spareWorker ??= createWorker();
  } catch {
    // The scheduler reports the missing worker support when it needs one.
  }
}

function createCompileWorker(): LocalCompileWorker {
  const worker = spareWorker ?? createWorker();
  spareWorker = null;
  return worker;
}

export function useLocalCompilation({
  active,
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
  const sourceReady = active && source !== null;
  const scope = useMemo<CompilationScope | null>(
    () => sourceReady ? { documentKey, previewKey } : null,
    [sourceReady, documentKey, previewKey, workerOptionsKey],
  );
  const [published, setPublished] = useState<PublishedCompilation | null>(null);
  const [schedulerPending, setSchedulerPending] = useState(false);
  const [transport, setTransport] = useState<CompileTransport>({
    mode: 'worker',
    failure: null,
  });
  const currentRequest = useRef<CompilationRequest | null>(null);
  const scheduledRequest = useRef<CompilationRequest | null>(null);
  const observerRef = useRef(observer);
  const schedulerRef = useRef<LocalCompileScheduler | null>(null);

  useLayoutEffect(() => {
    observerRef.current = observer;
    currentRequest.current = scope && source !== null ? { scope, source, includeAuthorAnalysis } : null;
    if (scheduledRequest.current && scheduledRequest.current.scope !== scope) {
      scheduledRequest.current = null;
      schedulerRef.current?.cancel();
    }
  }, [scope, source, includeAuthorAnalysis, observer]);

  // The Playground owns the Worker for the lifetime of the route. The initial
  // example and later uncached examples can load while the Worker is available.
  useEffect(() => {
    if (!active) return;
    setTransport(previous => previous.mode === 'worker' ? previous : { mode: 'worker', failure: null });
    const scheduler = new LocalCompileScheduler({
      createWorker: createCompileWorker,
      shareResults: true,
      delay: 20,
      observer: {
        get onTrace() { return observerRef.current?.onTrace; },
        get onDiagnostic() { return observerRef.current?.onDiagnostic; },
      },
      onResult: outcome => {
        const request = currentRequest.current;
        const scheduled = scheduledRequest.current;
        if (!request || !scheduled || request.scope !== scheduled.scope
          || request.includeAuthorAnalysis !== scheduled.includeAuthorAnalysis
          || request.scope.documentKey !== outcome.documentId || request.source !== outcome.source) {
          return;
        }
        const { scope } = request;
        setPublished(previous => ({
          current: { scope, outcome },
          preview: outcome.result.ok ? { scope, document: outcome.result.document } : previous?.preview ?? null,
        }));
      },
      onPendingChange: setSchedulerPending,
      onModeChange: (mode, detail) => setTransport({ mode, failure: detail ?? null }),
    });
    schedulerRef.current = scheduler;
    return () => {
      schedulerRef.current = null;
      scheduledRequest.current = null;
      scheduler.dispose();
    };
  }, [active]);

  useEffect(() => {
    const request = currentRequest.current;
    const scheduler = schedulerRef.current;
    if (!scheduler || !request) return;
    const previous = scheduledRequest.current;
    const analysisChanged = previous?.includeAuthorAnalysis !== request.includeAuthorAnalysis;
    if (previous?.scope === request.scope && previous.source === request.source && !analysisChanged) return;
    scheduledRequest.current = request;
    scheduler.schedule(request.source, options, editHint, undefined, {
      documentId: request.scope.documentKey,
      immediate: previous?.scope !== request.scope || analysisChanged,
      includeAuthorAnalysis: request.includeAuthorAnalysis,
    });
  }, [scope, source, includeAuthorAnalysis, options, editHint]);

  const current = published?.current;
  const outcome = scope !== null && current?.scope === scope && current.outcome.source === source ? current.outcome : null;
  const preview = published?.preview;
  // Keep the current document's runtime while capability-only compilation
  // catches up. The preview applies the current mount grants immediately.
  const previewDocument = scope !== null && preview?.scope.documentKey === documentKey
    && preview.scope.previewKey === previewKey ? preview.document : null;
  return {
    analysis: includeAuthorAnalysis && source !== null && outcome?.analysis ? { source, optionsKey, analysis: outcome.analysis } : null,
    result: outcome?.result ?? null,
    duration: outcome?.duration ?? 0,
    previewDocument,
    pending: active && (schedulerPending || outcome === null),
    ...transport,
  };
}
