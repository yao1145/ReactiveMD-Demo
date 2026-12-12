import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { notifyLocalRuntime, type Diagnostic, type LocalHtmlOptions, type LocalRuntime } from 'reactive-md';
import { LocalDocumentView, type LocalReactConfig, type LocalSourceTarget } from 'reactive-md/react';
import type { NetworkConfig } from 'reactive-md/runtime';
import { flushComponentStateOnPageHide } from 'reactive-md/runtime/browser';
import { reactConfig as demoReactConfig } from 'virtual:reactive-md/host';
import { useCopy, useLanguage } from '../ui/i18n';
import { imagePolicy, type ImageAsset } from '../images/image-assets';
import type { LocalCompiledDocument } from '../compilation/use-local-compilation';
import type { PreviewStateSession } from '../compilation/preview-state';
import { COMPONENT_STATE_WRITE_DELAY, createSavedComponentStateStorage, hasSavableComponents } from '../compilation/component-state-storage';
import { unexpectedDiagnostic } from '../compilation/diagnostics';

interface LocalPreviewProps {
  workerFallback?: boolean;
  document: LocalCompiledDocument;
  session: PreviewStateSession;
  /** Stable document identity used to scope saved component progress. */
  stateId: string;
  /**
   * Trusted mount grants for a precompiled document. They can only narrow the
   * permissions recorded at compile time; omitting them keeps the CSS default.
   */
  capabilityGrants?: LocalHtmlOptions;
  authorScriptPaused?: boolean;
  recoverRenderErrors?: boolean;
  onDiagnostics: (diagnostics: Diagnostic[]) => void;
  images: readonly ImageAsset[];
  reactConfig?: LocalReactConfig;
  network?: NetworkConfig;
  colorScheme?: 'light' | 'dark';
  onSourceNavigate?(target: LocalSourceTarget): void;
  trackOutlineHeadings?: boolean;
}

export function PreviewSourceFallback({ source }: { source: string }) {
  return <article className="md-document local-document local-static" data-render-mode="static">
    <pre className="local-fallback local-fallback-block" data-local-fallback="">{source}</pre>
  </article>;
}

export const LocalPreview = memo(function LocalPreview({ workerFallback = false, document, session, stateId, capabilityGrants, authorScriptPaused, recoverRenderErrors, onDiagnostics, images, network, colorScheme, reactConfig = demoReactConfig, onSourceNavigate, trackOutlineHeadings }: LocalPreviewProps) {
  // With no Worker the first render already runs in the main-thread compile
  // turn. For prose and simple leaf controls a second pass costs more than it
  // saves. Keep expensive nested projections interruptible on either route.
  const progressive = useMemo(() => !workerFallback || document.nodes.some(root =>
    root.type === 'component' && ((root.children?.length ?? 0) > 1
      || root.name === 'chart' || root.name === 'plot' || root.name === 'diagram' || root.name === 'data-table')),
  [workerFallback, document]);
  const language = useLanguage();
  const copy = useCopy();
  const imageProps = useMemo(() => imagePolicy(Object.fromEntries(images.map(a => [a.url, a.dataUrl]))), [images]);
  const [instance, setInstance] = useState<{
    document: LocalCompiledDocument;
    runtime: LocalRuntime;
    session: PreviewStateSession;
  } | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const reportRef = useRef(onDiagnostics);
  reportRef.current = onDiagnostics;
  const activeRef = useRef<{session:PreviewStateSession; lease:ReturnType<PreviewStateSession['open']>} | null>(null);

  useLayoutEffect(() => () => {
    const active = activeRef.current;
    if (active?.session === session) {
      active.lease.release();
      activeRef.current = null;
    }
  }, [session]);

  useLayoutEffect(() => {
    try {
      let active = activeRef.current;
      if (!active || active.session !== session || !active.lease.update(document)) {
        // The replacement runtime reads stored progress while it is created;
        // write any coalesced save first so it does not restore stale state.
        active?.lease.runtime.services?.state.flush();
        // Component progress is restored only while creating a runtime; later
        // document updates keep the existing registry.
        const lease = session.open(
          document,
          hasSavableComponents(document)
            ? {
                documentId: stateId,
                componentStateStorage: createSavedComponentStateStorage(stateId),
                componentStateWriteDelayMs: COMPONENT_STATE_WRITE_DELAY,
              }
            : {},
        );
        const previous = active;
        active = {session,lease};
        activeRef.current = active;
        previous?.lease.release();
      }
      setInstance({document,runtime:active.lease.runtime,session});
      setInitError(null);
    } catch (error) {
      setInitError(error instanceof Error ? error.message : String(error));
      reportRef.current([unexpectedDiagnostic(error, copy.status.unexpectedError)]);
      return;
    }
  }, [document, session, stateId, copy.status.unexpectedError]);

  useLayoutEffect(() => {
    if (instance?.document === document) notifyLocalRuntime(instance.runtime);
  }, [instance, document]);

  // Coalesced game saves stop with the page; flush the newest snapshot before
  // the browser discards it.
  useEffect(() => flushComponentStateOnPageHide({
    flush: () => activeRef.current?.lease.runtime.services?.state.flush(),
  }), []);

  const navigateToSource = useCallback((target: LocalSourceTarget) => {
    if (!onSourceNavigate) return;
    if (target.nodeType === 'heading' && instance?.document.macroConfigKey) {
      const pending = [...instance.document.nodes];
      while (pending.length) {
        const node = pending.pop()!;
        if (node.id === target.nodeId) {
          onSourceNavigate({ ...target, range: node.macroUseRange ?? target.range });
          return;
        }
        if (node.children) pending.push(...node.children);
      }
    }
    onSourceNavigate(target);
  }, [instance, onSourceNavigate]);

  if (initError) {
    if (recoverRenderErrors) return <PreviewSourceFallback source={document.source} />;
    return <div className="preview-error" role="alert">
      <h3>{copy.preview.startErrorTitle}</h3>
      <p>{initError}</p>
    </div>;
  }
  if (!instance || instance.session !== session) {
    return <div className="preview-loading" role="status"><p>{copy.preview.preparing}</p></div>;
  }
  return (
    <LocalDocumentView
      progressive={progressive}
      reactConfig={reactConfig}
      network={network}
      {...imageProps}
      document={instance.document}
      runtime={instance.runtime}
      colorScheme={colorScheme}
      capabilityGrants={capabilityGrants}
      authorScriptPaused={authorScriptPaused || instance.document !== document}
      recoverRenderErrors={recoverRenderErrors}
      onDiagnostics={onDiagnostics}
      locale={language}
      onSourceNavigate={onSourceNavigate || trackOutlineHeadings ? navigateToSource : undefined}
    />
  );
});
