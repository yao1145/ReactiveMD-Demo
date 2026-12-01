import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  createLocalMacroStateFile,
  createLocalStateFile,
  localCompileOptionsKey,
  resolveLocalState,
  serializeLocalState,
  type LocalCompileOptions,
  type LocalDocument,
  type LocalStateFile,
  type LocalValue,
} from 'reactive-md';
import { createLocalTraceId, emitLocalDiagnostic, emitLocalTrace } from 'reactive-md/observability';
import {
  createDiagnosticScope,
  createScopedObserver,
  type DiagnosticScope,
  type ScopedObservation,
} from '../compilation/diagnostic-scope';
import { useCopy, useLanguage } from '../ui/i18n';
import type { EditorComponentMode } from 'reactive-md-editor';
import { createDemoPdf, printStaticHtml } from './export-pdf';
import { ExportAttempt, exportFailureDiagnostic } from './export-attempt';
import { resolveDocumentImages, type ImageAsset } from '../images/image-assets';
import { IMAGE_COPY } from '../images/image-copy';
import { ImageAssetsPanel } from '../images/image-assets-panel';
import {
  buildShareableHtml,
  countParameterDifferences,
  documentUsesExtensionBundle,
  formatBuildError,
  ShareableHtmlBuildError,
  prepareShareableHtmlAssets,
  DEMO_GENERATOR_NAME,
  type ShareableColorScheme,
  type ShareableHtmlMode,
} from './export-html';

type BaselineChoice = 'initial' | 'current';
type AssetsState = 'loading' | 'ready' | 'error';
type ExportFormat = ShareableHtmlMode | 'pdf';

export interface ExportDialogProps {
  open: boolean;
  componentMode?: EditorComponentMode;
  source: string;
  /** File name stem for downloaded documents, e.g. the selected example id. */
  baseName: string;
  /** Exact document for the current source; null while compiling or on errors. */
  document: LocalDocument | null;
  /** Live preview values for that same document, or null when unavailable. */
  currentState: Readonly<Record<string, LocalValue>> | null;
  pending: boolean;
  compileError: string | null;
  /** Granted document capabilities; the export carries the same grants. */
  compileOptions?: LocalCompileOptions;
  dark: boolean;
  onClose(): void;
  onDownloadMarkdown(): void;
  imageAssets: readonly ImageAsset[];
  imageBusy: boolean;
  imageError: string | null;
  imageStorageError: boolean;
  onImageFiles(files: File[], target?: string): void;
  onRemoveImage(url: string): void;
  /** Scope of the current document source; every export attempt is filed under it. */
  scope?: DiagnosticScope;
  /** Receives the structured diagnostics and traces of each export attempt. */
  onObservation?(observation: ScopedObservation): void;
}

function downloadText(name: string, text: string, type: string): void {
  downloadFile(name, new Blob([text], { type }));
}

function downloadFile(name: string, file: Blob): void {
  const url = URL.createObjectURL(file);
  const link = globalThis.document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportDialog({
  open,
  componentMode = 'default',
  source,
  baseName,
  document: compiledDocument,
  currentState,
  pending,
  compileError,
  compileOptions,
  dark,
  onClose,
  onDownloadMarkdown,
  imageAssets, imageBusy, imageError, imageStorageError, onImageFiles, onRemoveImage,
  scope, onObservation,
}: ExportDialogProps) {
  const copy = useCopy().exportDialog;
  const language = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const taskRef = useRef(0);
  // The attempt that owns the running export. It is cleared once the attempt
  // reaches a terminal event, so closing the dialog cannot cancel it twice.
  const activeAttemptRef = useRef<ExportAttempt | null>(null);
  const titleId = useId();
  const summaryId = useId();
  const [format, setFormat] = useState<ExportFormat>('interactive');
  const mode: ShareableHtmlMode = format === 'pdf' ? 'static' : format;
  const [baseline, setBaseline] = useState<BaselineChoice>('initial');
  const [assetsState, setAssetsState] = useState<AssetsState>('loading');
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const [packageVersion, setPackageVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  // Routing is a stable boolean, so recompiling the same kind of document does
  // not restart preparation or refetch anything.
  const extensionRoute = documentUsesExtensionBundle(compiledDocument, componentMode);
  const documentReady = compiledDocument !== null && !pending;
  // Each dialog operation is filed under the source and compile configuration
  // it exports. Without an explicit scope (tests, embedded hosts), derive one
  // from the current props with the same stable option key as the app scope.
  const compileKey = localCompileOptionsKey(compileOptions);
  const dialogScope = useMemo(
    () => scope ?? createDiagnosticScope('export', baseName, source, compileKey),
    [scope, baseName, source, compileKey],
  );

  const cancelActiveExport = useCallback(() => {
    const attempt = activeAttemptRef.current;
    if (!attempt) return;
    activeAttemptRef.current = null;
    attempt.cancel();
  }, []);

  const requestClose = useCallback(() => {
    // Cancel the running attempt while its observer is still current, then
    // invalidate it so nothing from the closed dialog can write back later.
    cancelActiveExport();
    taskRef.current += 1;
    onClose();
  }, [cancelActiveExport, onClose]);

  // Reset the dialog choices after each close so reopening starts from the
  // documented defaults (interactive HTML, author initial values).
  useEffect(() => {
    if (open) return;
    cancelActiveExport();
    taskRef.current += 1;
    setFormat('interactive');
    setBaseline('initial');
    setAssetsState('loading');
    setAssetsError(null);
    setPackageVersion(null);
    setBusy(false);
    setBuildError(null);
  }, [open, cancelActiveExport]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!open) {
      if (dialog.open) dialog.close();
      const target = previousFocus.current;
      previousFocus.current = null;
      if (target?.isConnected) target.focus();
      return;
    }
    previousFocus.current = globalThis.document.activeElement instanceof HTMLElement
      ? globalThis.document.activeElement
      : null;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-export-initial-focus]')?.focus();
  }, [open]);

  useEffect(() => () => {
    cancelActiveExport();
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    const target = previousFocus.current;
    previousFocus.current = null;
    if (target?.isConnected) target.focus();
  }, [cancelActiveExport]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const operationId = createLocalTraceId();
    // Preparation belongs to the dialog's own operation: its failures are kept
    // with their structured reason instead of the preview's diagnostics.
    const observer = createScopedObserver({
      scope: dialogScope,
      operationId,
      isCurrent: () => !cancelled,
      onObservation,
    });
    setAssetsState('loading');
    setAssetsError(null);
    prepareShareableHtmlAssets(mode, componentMode, { documentReady, usesExtensionBundle: extensionRoute })
      .then((prepared) => {
        if (cancelled) return;
        setPackageVersion(prepared.version);
        setAssetsState('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Resource preparation ends this dialog operation, so its wrapper is
        // not a recoverable diagnostic even though the engine default is.
        const diagnostic = exportFailureDiagnostic({ stage: 'assets' });
        emitLocalDiagnostic(observer, diagnostic);
        emitLocalTrace(observer, { type: 'export-error', traceId: operationId, timestamp: Date.now(), stage: 'assets', code: diagnostic.code });
        setAssetsError(formatBuildError(error));
        setAssetsState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, componentMode, documentReady, extensionRoute, dialogScope, onObservation]);

  useEffect(() => {
    if (!currentState && baseline === 'current') setBaseline('initial');
  }, [currentState, baseline]);

  const resolvedImages = useMemo(
    () => compiledDocument ? resolveDocumentImages(compiledDocument, imageAssets) : { references: [], missing: [], images: {} },
    [compiledDocument, imageAssets],
  );
  const publicNames = useMemo(
    () => (compiledDocument
      ? Object.keys(compiledDocument.bindings).filter((name) => !name.startsWith('@')).sort()
      : []),
    [compiledDocument],
  );
  const differences = useMemo(
    () => (compiledDocument && currentState
      ? countParameterDifferences(compiledDocument.initialState, currentState, publicNames)
      : null),
    [compiledDocument, currentState, publicNames],
  );
  const effectiveBaseline: BaselineChoice = currentState && compiledDocument
    ? baseline
    : 'initial';
  const staticMacroState = format === 'static' && compiledDocument?.macroConfigKey
    && Object.keys(compiledDocument.bindings).some(name => name.startsWith('@'));
  const compileProblem = compiledDocument
    ? null
    : pending
      ? copy.compilePending
      : compileError
        ? copy.compileFailed(compileError)
        : copy.compileUnavailable;

  let parameterSummary = copy.noParameters;
  if (compiledDocument && publicNames.length > 0) {
    parameterSummary = currentState
      ? differences === 0
        ? copy.unchanged(publicNames.length)
        : copy.changed(differences ?? 0, publicNames.length)
      : copy.noCurrent;
  }
  const imageSummary = resolvedImages.references.length === 0
    ? copy.imageNone
    : IMAGE_COPY[language].summary(resolvedImages.references.length - resolvedImages.missing.length, resolvedImages.references.length);
  const htmlDisabled = !compiledDocument
    || resolvedImages.missing.length > 0
    || imageBusy
    || assetsState !== 'ready'
    || packageVersion === null
    || busy;

  const handleExport = async () => {
    if (!compiledDocument || !packageVersion || htmlDisabled) return;
    const task = taskRef.current + 1;
    taskRef.current = task;
    setBusy(true);
    setBuildError(null);
    // One attempt owns the start event, the scoped observer and the eventual
    // terminal event. Everything the build reports stays in this operation's
    // scope, and a closed dialog cancels it before the task is invalidated.
    const attempt = new ExportAttempt({
      scope: dialogScope,
      isCurrent: () => task === taskRef.current,
      onObservation,
    });
    activeAttemptRef.current = attempt;
    let state: LocalStateFile | undefined;
    try {
      const generator = { name: DEMO_GENERATOR_NAME, version: packageVersion };
      const values = effectiveBaseline === 'current' && currentState
        ? currentState
        : compiledDocument.initialState;
      state = createLocalStateFile(compiledDocument, values, generator);
      const macroState = mode === 'interactive' && effectiveBaseline === 'current' && compiledDocument.macroConfigKey
        ? createLocalMacroStateFile(compiledDocument, values)
        : undefined;
      const colorScheme: ShareableColorScheme = dark ? 'dark' : 'light';
      const result = await buildShareableHtml({
        source,
        state,
        macroState,
        mode,
        locale: language,
        colorScheme,
        compileOptions: { ...compileOptions, observer: attempt.observer },
        componentMode,
        imageAssets,
        onStage: next => { attempt.setStage(next); },
      });
      if (task !== taskRef.current) return;
      if (format === 'pdf') {
        attempt.setStage('pdf');
        if (import.meta.env.DEV) {
          const pdf = await createDemoPdf(result.html);
          if (task !== taskRef.current) return;
          attempt.setStage('download');
          downloadFile(`${baseName}.pdf`, pdf);
          attempt.succeed('ok');
        } else {
          await printStaticHtml(result.html, () => task === taskRef.current);
          if (task !== taskRef.current) return;
          // The browser dialog controls saving, so a completed print
          // interaction is all this path can confirm.
          attempt.succeed('printed');
        }
      } else {
        attempt.setStage('download');
        downloadText(`${baseName}.html`, result.html, 'text/html;charset=utf-8');
        attempt.succeed('ok');
      }
      onClose();
    } catch (error) {
      if (task !== taskRef.current) return;
      const diagnostic = exportFailureDiagnostic({ stage: attempt.stage, format: format === 'pdf' ? 'pdf' : 'html', mode });
      const diagnostics = error instanceof ShareableHtmlBuildError
        // Keep each compiler, bundle or SSR diagnostic with its own phase and
        // details; the report and panel show the reason, not just the wrapper.
        ? [diagnostic, ...error.diagnostics]
        : [diagnostic];
      attempt.fail(diagnostic.code, diagnostics);
      let message = formatBuildError(error);
      if (staticMacroState && effectiveBaseline === 'current' && currentState && state
        && diagnostics.some(item => item.messageKey === 'local.runtime.value.range-order')) {
        try {
          const macroState = createLocalMacroStateFile(compiledDocument, currentState);
          if (resolveLocalState(compiledDocument, state, { macroState }).ok) {
            message += ` ${copy.staticMacroRangeRecovery}`;
          }
        } catch { /* Show the original error if the full snapshot cannot be captured. */ }
      }
      setBuildError(message);
    } finally {
      if (activeAttemptRef.current === attempt) activeAttemptRef.current = null;
      if (task === taskRef.current) setBusy(false);
    }
  };

  const handleMarkdown = () => {
    if (busy) return;
    cancelActiveExport();
    taskRef.current += 1;
    onDownloadMarkdown();
    onClose();
  };

  const handleState = () => {
    if (!compiledDocument || !currentState || !packageVersion || busy) return;
    setBuildError(null);
    try {
      const file = createLocalStateFile(
        compiledDocument,
        currentState,
        { name: DEMO_GENERATOR_NAME, version: packageVersion },
      );
      downloadText(
        `${baseName}.state.json`,
        `${serializeLocalState(file)}\n`,
        'application/json;charset=utf-8',
      );
    } catch (error) {
      setBuildError(formatBuildError(error));
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="export-dialog"
      aria-labelledby={titleId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose();
      }}
    >
      <header className="export-dialog-head">
        <div>
          <h2 id={titleId}>{copy.title}</h2>
        </div>
        <button
          type="button"
          className="export-dialog-close"
          aria-label={copy.close}
          onClick={requestClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>

      <div className="export-dialog-body">
        <fieldset className="export-fieldset" disabled={busy}>
          <legend>{copy.formatLegend}</legend>
          <label className={`export-option${format === 'interactive' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={`${titleId}-format`}
              value="interactive"
              checked={format === 'interactive'}
              data-export-initial-focus
              onChange={() => setFormat('interactive')}
            />
            <span className="export-option-copy">
              <strong>{copy.interactive}</strong>
            </span>
          </label>
          <label className={`export-option${format === 'static' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={`${titleId}-format`}
              value="static"
              checked={format === 'static'}
              onChange={() => setFormat('static')}
            />
            <span className="export-option-copy">
              <strong>{copy.static}</strong>
            </span>
          </label>
          <label className={`export-option${format === 'pdf' ? ' is-selected' : ''}`}>
            <input type="radio" name={`${titleId}-format`} value="pdf"
              checked={format === 'pdf'} onChange={() => setFormat('pdf')} />
            <span className="export-option-copy">
              <strong>{copy.pdf}</strong>
            </span>
          </label>
        </fieldset>

        {format === 'pdf' ? (
          <p className="export-status export-pdf-hint">
            {import.meta.env.DEV ? copy.pdfDownloadHint : copy.pdfPrintHint}
          </p>
        ) : null}

        <fieldset
          className="export-fieldset"
          disabled={busy}
        >
          <legend>{copy.stateLegend}</legend>
          <label className={`export-option${effectiveBaseline === 'initial' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={`${titleId}-baseline`}
              value="initial"
              checked={effectiveBaseline === 'initial'}
              onChange={() => setBaseline('initial')}
            />
            <span className="export-option-copy">
              <strong>{copy.authorInitial}</strong>
            </span>
          </label>
          <label
            className={
              `export-option${effectiveBaseline === 'current' ? ' is-selected' : ''}` +
              (currentState ? '' : ' is-disabled')
            }
          >
            <input
              type="radio"
              name={`${titleId}-baseline`}
              value="current"
              checked={effectiveBaseline === 'current'}
              disabled={!currentState}
              onChange={() => setBaseline('current')}
            />
            <span className="export-option-copy">
              <strong>{copy.currentPreview}</strong>
              {!currentState
                ? <span className="export-option-hint">{copy.currentUnavailable}</span>
                : staticMacroState && <span className="export-option-hint">{copy.staticMacroState}</span>}
            </span>
          </label>
        </fieldset>

        <section className="export-summary" aria-labelledby={summaryId}>
          <h3 id={summaryId}>{copy.summaryLegend}</h3>
          <dl className="export-summary-list">
            <div className="export-summary-row">
              <dt>{copy.summaryParameters}</dt>
              <dd>{parameterSummary}</dd>
            </div>
            <div className="export-summary-row">
              <dt>{copy.summaryImages}</dt>
              <dd>{imageSummary}</dd>
            </div>
          </dl>
        </section>

        {resolvedImages.references.length > 0 || imageAssets.length > 0 ? (
          <ImageAssetsPanel assets={imageAssets} references={resolvedImages.references}
            busy={busy || imageBusy} error={imageError} storageError={imageStorageError}
            onFiles={onImageFiles} onRemove={onRemoveImage} allowInsert={false} />
        ) : null}

        {compileProblem ? (
          <p className="export-status is-error" role="alert">{compileProblem}</p>
        ) : null}
        {assetsState === 'loading' ? (
          <p className="export-status" role="status">{copy.assetsLoading}</p>
        ) : null}
        {assetsState === 'error' ? (
          <p className="export-status is-error" role="alert">
            {copy.assetsFailed(assetsError ?? '')}
          </p>
        ) : null}
        {buildError ? (
          <p className="export-status is-error" role="alert">
            {copy.buildFailed(buildError)}
          </p>
        ) : null}
      </div>

      <footer className="export-dialog-actions">
        <div className="export-secondary-actions">
          <button
            type="button"
            className="button button-quiet export-markdown"
            onClick={handleMarkdown}
            disabled={busy}
          >
            {copy.exportMarkdown}
          </button>
          <button
            type="button"
            className="button button-quiet export-state"
            onClick={handleState}
            disabled={busy || !compiledDocument || !currentState || !packageVersion}
            title={currentState ? copy.exportStateHint : copy.exportStateUnavailable}
          >
            {copy.exportState}
          </button>
        </div>
        <div className="export-action-group">
          <button type="button" className="button button-secondary" onClick={requestClose}>
            {copy.cancel}
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={handleExport}
            disabled={htmlDisabled}
          >
            {busy ? copy.preparing : format === 'pdf' ? (import.meta.env.DEV ? copy.exportPdf : copy.printPdf) : copy.exportHtml}
          </button>
        </div>
      </footer>
    </dialog>
  );
}
