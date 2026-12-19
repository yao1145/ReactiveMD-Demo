import { earlyExampleSource } from '../compilation/early-example';
import { exampleDocumentFunctions, exampleExpressionOptions } from '../compilation/document-functions';
import { LocalPreview, PreviewSourceFallback } from '../preview/local-preview';
export { LocalPreview } from '../preview/local-preview';
import { ContentLoadBoundary, ContentLoadError, ContentLoading } from '../content/content-load';
import { DiagnosticList } from '../compilation/diagnostic-list';
import { dedupeDiagnostics, hasSourceVersionError } from '../compilation/diagnostics';
import {
  DiagnosticJournal,
  createDiagnosticScope,
  type ScopedObservation,
} from '../compilation/diagnostic-scope';
import { SELECTION_KEY, browserStorage, clearSavedDraft, savedItem, initialLanguage, initialExampleId, initialThemeMode, savedDraft, writeLibraryMode, THEME_STORAGE_KEY, type ThemeMode } from '../documents/workspace-storage';
import { useDraftPersistence } from '../documents/use-draft-persistence';
import {
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { localCompileOptionsKey, type Diagnostic, type SourceRange } from 'reactive-md';
import type { LocalObserver } from 'reactive-md/observability';
import { getDemoHost } from '../settings/component-mode';
import { getQuestionnaireNetwork } from '../network/questionnaire-network';
import { SURVEY_EXAMPLE_ID } from '../network/survey-contract';
import type { LocalSourceTarget } from 'reactive-md/react';
import type { NetworkConfig } from 'reactive-md/runtime';
import type {
  ReactiveMarkdownEditorHandle,
  EditorTransaction,
  EditorComponentMode,
  EditorViewMode,
} from 'reactive-md-editor';
import type {LocalCompileEditHint} from 'reactive-md';
import {
  DocumentLibrary,
  LIBRARY_MODE_STORAGE_KEY,
  activeDocuments,
  documentFileStem,
  scheduleBrowserLibraryCompaction,
  trashedRoots,
  uniqueDocumentName,
  type LibraryMode,
} from '../documents/document-library';
import { DocumentTree, TREE_COPY } from '../documents/document-tree';
import { OutlineWorkspace, type SidebarTab } from '../documents/document-outline';
import { CompileStatusIcon, DownloadIcon, MenuIcon, PanelLeftIcon } from '../ui/icons';
import { PreviewFullscreenToggle, PreviewOverlayControls, usePreviewFullscreen } from '../preview/preview-fullscreen';
import { createImageAsset, ImageAssetError, MAX_IMAGE_BYTES, MAX_IMAGE_TOTAL_BYTES, validateImageManifest, type ImageAsset } from '../images/image-assets';
import { IMAGE_COPY } from '../images/image-copy';
import { useDocumentImages } from '../images/use-document-images';
import {
  freshHtmlOptions,
  toCompileOptions,
  type DemoHtmlOptions,
} from '../settings/html-options';
import {
  DEFAULT_EXAMPLE,
  EXAMPLES,
  exampleSource,
  localizedExample,
  localizedExamples,
} from '../content/examples';
import {
  COPY,
  LANGUAGE_STORAGE_KEY,
  LanguageProvider,
  type Language,
} from '../ui/i18n';
import { useLocalCompilation } from '../compilation/use-local-compilation';
import { EditorAnalysisBridge } from '../compilation/editor-analysis';
import { initialBackend, type CompilerBackend } from '../compilation/worker-boot';
import { PreviewStateSession } from '../compilation/preview-state';
import { PreviewWorkbenchFrame, WorkbenchMobileBar, WORKBENCH_HEIGHT } from './preview-workbench';
import { SplashIntro } from './splash/splash-intro';
import { ViewLoading } from './view-loading';

const ExportDialog = lazy(() => import('../export/export-dialog').then(({ ExportDialog }) => ({ default: ExportDialog })));
const GuideView = lazy(() => import('../content/guide-view').then(({ GuideView }) => ({ default: GuideView })));
const StreamingSample = lazy(() => import('../streaming/streaming-sample').then(({ StreamingSample }) => ({ default: StreamingSample })));
const DeveloperTools = lazy(() => import('../developer/developer-tools').then(({ DeveloperTools }) => ({ default: DeveloperTools })));

type WorkbenchEditorComponent = typeof import('./workbench-editor').WorkbenchEditor;
type EditorAction = (editor: ReactiveMarkdownEditorHandle) => void;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SunIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>;
}

function MoonIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z" />
  </svg>;
}

function SystemIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </svg>;
}

function withThemeTransition(update: () => void) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const viewDocument = document as Document & { startViewTransition?: (callback: () => void) => unknown };
  if (reduced || typeof viewDocument.startViewTransition !== 'function') {
    update();
    return;
  }
  viewDocument.startViewTransition(() => { flushSync(update); });
}

function GitHubIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .31.21.67.8.56A10.52 10.52 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
  </svg>;
}

const isAuthorScriptDiagnostic = (diagnostic: Diagnostic) => diagnostic.code === 'local.author.javascript';

/** Preview network grants stay scoped to the example that owns them. */
function exampleNetwork(exampleId: string): NetworkConfig | undefined {
  if (exampleId === SURVEY_EXAMPLE_ID) return getQuestionnaireNetwork();
  return undefined;
}

export default function App() {
  const [view, setView] = useState<'playground' | 'streaming' | 'guide'>('playground');
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    window.scrollTo(0, 0);
  }, [view]);
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [library] = useState(() => new DocumentLibrary({
    storage: browserStorage,
    scheduleCompaction: scheduleBrowserLibraryCompaction,
  }));
  const libraryState = useSyncExternalStore(library.subscribe, library.getSnapshot);
  const [initial] = useState(() => {
    const snapshot = library.getSnapshot();
    const documents = activeDocuments(snapshot);
    const requestedExample = new URLSearchParams(window.location.search).get('example');
    const reopenDocuments = !requestedExample
      && savedItem(LIBRARY_MODE_STORAGE_KEY) === 'documents'
      && documents.length > 0;
    const exampleId = initialExampleId();
    return {
      mode: (reopenDocuments ? 'documents' : 'example') as LibraryMode,
      exampleId,
    };
  });
  const [libraryMode, setLibraryMode] = useState<LibraryMode>(initial.mode);
  const [selectedExample, setSelectedExample] = useState(initial.exampleId);
  const [exampleDraft, setExampleDraft] = useState(() => ({
    source: initial.mode === 'example'
      ? savedDraft(initial.exampleId, language) ?? earlyExampleSource(initial.exampleId, language)
      : null,
    failed: false,
  }));
  const setExampleSource = useCallback((source: string | null) => setExampleDraft({ source, failed: false }), []);
  const example = EXAMPLES.find(item => item.id === selectedExample) ?? DEFAULT_EXAMPLE;
  useEffect(() => {
    if (view !== 'playground' || libraryMode !== 'example' || exampleDraft.source !== null || exampleDraft.failed) return;
    let cancelled = false;
    async function load() {
      let next;
      try {
        next = { source: await exampleSource(example, language), failed: false };
      } catch {
        next = { source: null, failed: true };
      }
      if (!cancelled) setExampleDraft(current => current === exampleDraft ? next : current);
    }
    void load();
    return () => { cancelled = true; };
  }, [view, libraryMode, example, language, exampleDraft]);
  const currentDocument = useMemo(() => libraryState.documents.find(
    item => item.id === libraryState.selectedId,
  ) ?? null, [libraryState.documents, libraryState.selectedId]);
  const activeDocument = libraryMode === 'documents' ? currentDocument : null;
  const activeSource = libraryMode === 'documents' ? activeDocument?.source ?? '' : exampleDraft.source;
  const sourceReady = activeSource !== null;
  const source = activeSource ?? '';
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => initialThemeMode());
  const themeModeRef = useRef(themeMode);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const dark = themeMode === 'system' ? systemDark : themeMode === 'dark';
  const [editorView, updateEditorView] = useState<EditorViewMode>(() =>
    initial.mode === 'documents' || EXAMPLES.find((item) => item.id === selectedExample)?.section === 'debug' ? 'split' : 'preview');
  const [editorActivated, setEditorActivated] = useState(editorView !== 'preview');
  const [WorkbenchEditor, setWorkbenchEditor] = useState<WorkbenchEditorComponent | null>(null);
  const [editorLoadFailed, setEditorLoadFailed] = useState(false);
  useEffect(() => {
    if (!editorActivated || WorkbenchEditor) return;
    let active = true;
    void import('./workbench-editor').then(
      ({ WorkbenchEditor: Editor }) => { if (active) setWorkbenchEditor(() => Editor); },
      () => { if (active) setEditorLoadFailed(true); },
    );
    return () => { active = false; };
  }, [editorActivated, WorkbenchEditor]);
  const [editorActions, setEditorActions] = useState<EditorAction[]>([]);
  const setEditorView = useCallback((mode: EditorViewMode) => {
    if (mode !== 'preview') setEditorActivated(true);
    else setEditorActions(actions => actions.length ? [] : actions);
    updateEditorView(mode);
  }, []);
  const runInEditor = useCallback((action: EditorAction, mode?: 'edit') => {
    setEditorActivated(true);
    updateEditorView(current => mode ?? (current === 'preview' ? 'split' : current));
    setEditorActions(actions => [...actions, action]);
  }, []);
  const simple = editorView === 'preview';
  const [sidebarOpen, setSidebarOpen] = useState(() => window.matchMedia('(min-width: 1100px)').matches);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('documents');
  const [devtoolsActivated, setDevtoolsActivated] = useState(false);
  const selectSidebarTab = useCallback((tab: SidebarTab) => {
    if (tab === 'devtools') setDevtoolsActivated(true);
    setSidebarTab(tab);
  }, []);
  const [instanceKey, setInstanceKey] = useState(0);
  const [retainPreviewState, setRetainPreviewState] = useState(true);
  const [previewSession, setPreviewSession] = useState(() => new PreviewStateSession());
  const [exportActivated, setExportActivated] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [runtimeDiagnostics, setRuntimeDiagnostics] = useState<Diagnostic[]>([]);
  // Capabilities are session-only: they start from the documented defaults on
  // every load and are reset whenever the document switches. CSS is granted by
  // default; author JavaScript and extended HTML start disabled.
  const [htmlOptions, setHtmlOptions] = useState<DemoHtmlOptions>(freshHtmlOptions);
  const [markdownBreaks, setMarkdownBreaks] = useState(true);
  const [strict, setStrict] = useState(true);
  const [backend, setBackend] = useState<CompilerBackend>(initialBackend);
  const changeBackend = useCallback((next: CompilerBackend) => {
    const url = new URL(window.location.href);
    if (next === 'v2') url.searchParams.set('compiler', next);
    else url.searchParams.delete('compiler');
    window.history.replaceState(window.history.state, '', url);
    setBackend(next);
  }, []);
  const [componentMode, setComponentMode] = useState<EditorComponentMode>('default');
  const [editorToolbar, setEditorToolbar] = useState(true);
  const [editorAuthoring, setEditorAuthoring] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const copy = COPY[language];
  const treeCopy = TREE_COPY[language];
  const editorHandle = useRef<ReactiveMarkdownEditorHandle|null>(null);
  const [editorMounted, setEditorMounted] = useState(false);
  const registerEditor = useCallback((editor: ReactiveMarkdownEditorHandle | null) => {
    editorHandle.current = editor;
    setEditorMounted(editor !== null);
  }, []);
  useEffect(() => {
    const editor = editorHandle.current;
    if (!editorMounted || !editor || editorView === 'preview' || editorActions.length === 0) return;
    const frame = window.requestAnimationFrame(() => {
      if (editorHandle.current !== editor) return;
      for (const action of editorActions) action(editor);
      setEditorActions(actions => actions.slice(editorActions.length));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [editorMounted, editorView, editorActions]);
  const documentKey = activeDocument ? `document:${activeDocument.id}` : `example:${selectedExample}`;
  const currentDocumentKey = useRef(documentKey);
  // Keep the preview's React subtree and runtime alive when the editor shell takes over.
  const [previewHost] = useState(() => document.createElement('div'));
  const previewScroll = useRef<{ documentKey: string; top: number } | null>(null);
  const attachPreview = useCallback((slot: HTMLDivElement | null) => {
    if (!slot) return;
    slot.appendChild(previewHost);
    return () => {
      const scroller = slot.closest<HTMLElement>('.editor-preview');
      if (scroller?.isConnected && scroller.getClientRects().length) {
        previewScroll.current = { documentKey: currentDocumentKey.current, top: scroller.scrollTop };
      }
    };
  }, [previewHost]);
  useLayoutEffect(() => {
    currentDocumentKey.current = documentKey;
    const saved = previewScroll.current;
    if (!saved) return;
    // A newly mounted scroller already starts at zero. Reading its geometry
    // here would synchronously lay out CodeMirror before its own measurement.
    if (saved.documentKey !== documentKey || saved.top === 0) {
      previewScroll.current = null;
      return;
    }
    const scroller = previewHost.closest<HTMLElement>('.editor-preview');
    if (!scroller?.getClientRects().length) return;
    scroller.scrollTop = saved.top;
    previewScroll.current = null;
  }, [documentKey, editorMounted, editorView, previewHost, sourceReady, view]);
  const [editSerial, setEditSerial] = useState(0);
  const activeRevision = useRef(0);
  const mobileMenuRef = useRef<HTMLDivElement|null>(null);
  const imagePicker = useRef<HTMLInputElement>(null);
  const editHint=useRef<LocalCompileEditHint|undefined>(undefined);
  const onEditorTransaction=useCallback((transaction:EditorTransaction)=>{
    // Invalidate queued navigation before React handles a batched edit/undo.
    activeRevision.current = -1;
    setEditSerial(serial => serial + 1);
    const changes=transaction.changes;
    if(!changes.length){editHint.current=undefined;return;}
    const from=changes[0].from,to=changes[changes.length-1].to;
    const end=transaction.source.length-(transaction.previousSource.length-to);
    editHint.current={baseSource:transaction.previousSource,edit:{from,to,insert:transaction.source.slice(from,end)}};
  },[]);
  const imageKey = `${language}:${selectedExample}`;
  const documentImages = useDocumentImages(imageKey);
  const imageContext = useRef({ key: imageKey, assets: documentImages.assets, ready: documentImages.ready });
  imageContext.current = { key: imageKey, assets: documentImages.assets, ready: documentImages.ready };
  const imageBusyRef = useRef(false);
  const imageTask = useRef(0);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  useEffect(() => { setImageError(null); }, [imageKey]);

  const addImages = useCallback(async (files: File[], target?: string) => {
    if (imageBusyRef.current || !imageContext.current.ready) return;
    const context = imageContext.current;
    const task = ++imageTask.current;
    const messages = IMAGE_COPY[language];
    imageBusyRef.current = true;
    setImageBusy(true);
    setImageError(null);
    try {
      if (files.length > 64) throw new ImageAssetError('count');
      const selected = target ? files.slice(0, 1) : files;
      let total = context.assets.filter(a => a.url !== target).reduce((sum, a) => sum + a.size, 0);
      for (const file of selected) {
        if (file.size > MAX_IMAGE_BYTES) throw new ImageAssetError('size');
        total += file.size;
        if (total > MAX_IMAGE_TOTAL_BYTES) throw new ImageAssetError('total');
      }
      const added: ImageAsset[] = [];
      for (const file of selected) {
        // Validate before decoding, hashing or retaining any file data.
        const asset = await createImageAsset(file, target ?? 'pending');
        let decoded: ImageBitmap;
        try { decoded = await createImageBitmap(file); }
        catch { throw new Error('decode'); }
        decoded.close();
        if (!target) {
          const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
          const suffix = [...hash.subarray(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('');
          const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60).replace(/[^a-zA-Z0-9_-]/g, '-') || 'image';
          asset.url = `assets/${name}-${suffix}.${asset.mime === 'image/jpeg' ? 'jpg' : asset.mime.slice(6)}`;
        }
        added.push(asset);
      }
      if (imageContext.current.key !== context.key || imageTask.current !== task) return;
      const merged = new Map(imageContext.current.assets.map(a => [a.url, a]));
      for (const asset of added) merged.set(asset.url, asset);
      const assets = validateImageManifest([...merged.values()]);
      documentImages.replace(assets);
      if (!target) {
        const markdown = added.map(a => `![${a.name.replace(/[\[\]\\\r\n]/g, '')}](${a.url})`).join('\n\n');
        runInEditor(editor => {
          if (imageContext.current.key === context.key && imageTask.current === task) editor.insertText(`\n\n${markdown}\n\n`);
        });
      }
    } catch (error) {
      if (imageContext.current.key !== context.key || imageTask.current !== task) return;
      const code = error instanceof ImageAssetError ? error.code : error instanceof Error && error.message === 'decode' ? 'decode' : 'read';
      setImageError(messages.errors[code]);
    } finally {
      imageBusyRef.current = false;
      setImageBusy(false);
    }
  }, [documentImages.replace, language, runInEditor]);

  const removeImage = useCallback((url: string) => {
    if (imageBusyRef.current) return;
    documentImages.replace(imageContext.current.assets.filter(a => a.url !== url));
    setImageError(null);
  }, [documentImages.replace]);

  /** Route the editor toolbar's image action to a local file picker. */
  const captureImageInsert = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const item = target.closest('.editor-toolbar-insert-menu .editor-toolbar-insert-item');
    if (!item) return;
    const label = item.textContent?.trim();
    if (label !== 'Image' && label !== '图片') return;
    event.preventDefault();
    event.stopPropagation();
    // Dismiss the editor's Insert menu before the native picker takes focus.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    imagePicker.current?.click();
  }, []);

  const flushSourceWrite = useDraftPersistence(libraryMode, selectedExample, activeSource, language, library);

  const { config: demoConfig, reactConfig } = getDemoHost(componentMode);
  const network = libraryMode === 'example' ? exampleNetwork(selectedExample) : undefined;
  const documentExpressions = exampleDocumentFunctions(libraryMode === 'example' ? selectedExample : undefined);
  const compileOptions = useMemo(() => ({
    ...toCompileOptions(htmlOptions), markdownBreaks, strict, config: demoConfig,
    ...exampleExpressionOptions(documentExpressions),
  }), [htmlOptions, markdownBreaks, strict, demoConfig, documentExpressions]);
  // The engine's stable option signature names the compile configuration. The
  // options object itself never enters a scope, so observers and fresh objects
  // cannot split or merge generations by identity.
  const compileKey = useMemo(() => localCompileOptionsKey(compileOptions), [compileOptions]);
  const currentExample = localizedExample(example, language);
  const documentName = activeDocument?.name ?? currentExample.title;
  // One scope per compiled source generation. The journal keeps history for
  // the panel, but the report only ever combines entries with this identity.
  const scope = useMemo(
    () => createDiagnosticScope(documentKey, documentName, source, compileKey),
    [documentKey, documentName, source, compileKey],
  );
  const journalRef = useRef<DiagnosticJournal | null>(null);
  journalRef.current ??= new DiagnosticJournal(scope);
  const journal = journalRef.current;
  journal.setScope(scope);
  const observer = useMemo<LocalObserver>(() => ({
    onTrace: event => journal.recordCompileEvent(event),
    onDiagnostic: diagnostic => journal.recordCompileDiagnostic(diagnostic),
  }), [journal]);
  const recordObservation = useCallback((observation: ScopedObservation) => journal.record(observation), [journal]);
  const editorDocumentKey = libraryMode === 'example' ? `${documentKey}:${language}` : documentKey;
  const compilation = useLocalCompilation({
    active: view === 'playground',
    backend,
    documentKey: editorDocumentKey,
    editSerial,
    source: activeSource,
    options: compileOptions,
    includeAuthorAnalysis: editorActivated,
    editHint: editHint.current,
    observer,
  });
  const compiled = compilation.result;
  const { sourceRevision } = compilation;
  useLayoutEffect(() => { activeRevision.current = sourceRevision; }, [sourceRevision]);
  const focusDiagnostic = useCallback((range: SourceRange, mode?: 'edit') => {
    runInEditor(editor => {
      if (activeRevision.current === sourceRevision && currentDocumentKey.current === documentKey
        && editor.getSource() === source) editor.selectRange(range);
    }, mode);
  }, [documentKey, runInEditor, source, sourceRevision]);
  const revealSource = useCallback((target: LocalSourceTarget) => {
    focusDiagnostic(target.range);
  }, [focusDiagnostic]);
  const exampleOptions = useMemo(() => localizedExamples(language), [language]);
  const activeDocumentCount = useMemo(() => activeDocuments(libraryState).length, [libraryState]);
  const trashItemCount = useMemo(() => {
    const roots = trashedRoots(libraryState);
    return roots.documents.length + roots.folders.length;
  }, [libraryState]);
  const extensionExamples = useMemo(() => exampleOptions
    .filter(example => example.section === 'integration')
    .map(example => ({ id: example.id, title: example.title })), [exampleOptions]);
  const exportBaseName = activeDocument ? documentFileStem(activeDocument.name) : selectedExample;

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => {
      if (themeModeRef.current === 'system') withThemeTransition(() => setSystemDark(event.matches));
      else setSystemDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141517' : '#f5f3f1');
  }, [dark]);

  const selectTheme = useCallback((next: ThemeMode) => {
    if (next === themeModeRef.current) return;
    themeModeRef.current = next;
    withThemeTransition(() => {
      setThemeMode(next);
      try { browserStorage()?.setItem(THEME_STORAGE_KEY, next); } catch { /* optional storage */ }
    });
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    document.documentElement.lang = copy.htmlLang;
    document.title = copy.documentTitle;
    try { browserStorage()?.setItem(LANGUAGE_STORAGE_KEY, language); } catch { /* optional storage */ }
  }, [copy, language]);

  const report = useCallback((diagnostics: Diagnostic[]) => {
    if (diagnostics.length === 0) return;
    setRuntimeDiagnostics((previous) => dedupeDiagnostics([...previous, ...diagnostics]).slice(-8));
  }, []);

  const replaceSource = useCallback((next: string) => {
    setRuntimeDiagnostics(previous => previous.filter(isAuthorScriptDiagnostic));
    if (libraryMode === 'documents') {
      const id = library.getSnapshot().selectedId;
      if (id) library.updateSource(id, next);
    } else {
      setExampleSource(next);
    }
  }, [library, libraryMode, setExampleSource]);

  const beginPreviewSession = useCallback(() => {
    setPreviewSession(new PreviewStateSession(retainPreviewState));
    setInstanceKey((key) => key + 1);
  }, [retainPreviewState]);

  const resetHtmlOptions = useCallback(() => setHtmlOptions(freshHtmlOptions()), []);

  const resetDefaults = useCallback(() => {
    changeBackend('v3');
    setHtmlOptions(freshHtmlOptions());
    setMarkdownBreaks(true);
    setStrict(true);
    setComponentMode('default');
    setEditorToolbar(true);
    setEditorAuthoring(true);
    setRetainPreviewState(true);
    setPreviewSession(new PreviewStateSession(true));
    setInstanceKey((key) => key + 1);
    setRuntimeDiagnostics([]);
  }, [changeBackend]);

  // The preview applies grants now and adopts the recompiled document into
  // its current runtime when the worker responds.
  const changeHtmlOptions = useCallback((next: DemoHtmlOptions) => {
    setHtmlOptions(next);
    setRuntimeDiagnostics(previous => next.enableJavaScript ? previous.filter(isAuthorScriptDiagnostic) : []);
  }, []);

  // Imports always become a new personal document. The current example or
  // document is left untouched.
  const importSource = useCallback((next: string, Editor: WorkbenchEditorComponent) => {
    imageTask.current += 1;
    flushSourceWrite();
    const documents = library.getSnapshot().documents;
    const name = uniqueDocumentName(documents.map((item) => item.name), treeCopy.importedName);
    // The external library snapshot is a synchronous React update. Publish
    // the mode, source editor and new preview session in that same commit so
    // the intermediate view doesn't lay out the old document.
    flushSync(() => {
      const document = library.createDocument({ name, source: next });
      if (!document) return;
      // Developer tools already imported the editor for their API inventory.
      setWorkbenchEditor(() => Editor);
      setEditorView('split');
      setLibraryMode('documents');
      writeLibraryMode('documents');
      resetHtmlOptions();
      setRuntimeDiagnostics([]);
      beginPreviewSession();
    });
  }, [
    flushSourceWrite,
    library,
    treeCopy.importedName,
    resetHtmlOptions,
    beginPreviewSession,
  ]);

  const exportSource = useCallback(() => {
    if (activeSource !== null) download(`${exportBaseName}.reactive.md`, activeSource, 'text/markdown;charset=utf-8');
  }, [exportBaseName, activeSource]);

  const changeComponentMode = useCallback((mode: EditorComponentMode) => {
    setRuntimeDiagnostics([]);
    setComponentMode(mode);
  }, []);
  const openExportDialog = useCallback(() => {
    if (sourceReady) {
      setExportActivated(true);
      setExportOpen(true);
    }
  }, [sourceReady]);
  const closeExportDialog = useCallback(() => setExportOpen(false), []);

  const loadExample = useCallback((exampleId: string) => {
    const example = EXAMPLES.find((item) => item.id === exampleId);
    if (!example) return;
    imageTask.current += 1;
    if (example.section === 'debug') setEditorView('split');
    flushSourceWrite();
    const next = savedDraft(example.id, language);
    resetHtmlOptions();
    setLibraryMode('example');
    writeLibraryMode('example');
    setSelectedExample(example.id);
    setExampleSource(next);
    setRuntimeDiagnostics([]);
    beginPreviewSession();
    try { browserStorage()?.setItem(SELECTION_KEY, example.id); } catch { /* optional storage */ }
  }, [flushSourceWrite, resetHtmlOptions, beginPreviewSession, language, setExampleSource]);

  const restoreExample = useCallback(() => {
    imageTask.current += 1;
    flushSourceWrite();
    clearSavedDraft(selectedExample, language);
    resetHtmlOptions();
    setExampleSource(null);
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [flushSourceWrite, selectedExample, language, resetHtmlOptions, setExampleSource, beginPreviewSession]);

  const resetInstance = useCallback(() => {
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [beginPreviewSession]);

  const openDocument = useCallback((id: string) => {
    flushSourceWrite();
    const document = library.select(id);
    if (!document) return;
    setEditorView('split');
    setLibraryMode('documents');
    writeLibraryMode('documents');
    resetHtmlOptions();
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [flushSourceWrite, library, resetHtmlOptions, beginPreviewSession]);

  /** Reload the current source after a document or folder leaves the tree. */
  const refreshAfterRemoval = useCallback(() => {
    const snapshot = library.getSnapshot();
    const next = snapshot.selectedId ? library.getDocument(snapshot.selectedId) : null;
    if (next) {
      setLibraryMode('documents');
      writeLibraryMode('documents');
    } else {
      setLibraryMode('example');
      writeLibraryMode('example');
      setExampleSource(savedDraft(selectedExample, language));
    }
    resetHtmlOptions();
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [library, selectedExample, language, resetHtmlOptions, beginPreviewSession, setExampleSource]);

  const createDocument = useCallback((folderId: string | null) => {
    flushSourceWrite();
    const snapshot = library.getSnapshot();
    const name = uniqueDocumentName(snapshot.documents.map(item => item.name), treeCopy.untitled);
    const document = library.createDocument({ name, source: '', folderId });
    if (!document) return null;
    setEditorView('split');
    setLibraryMode('documents');
    writeLibraryMode('documents');
    resetHtmlOptions();
    setRuntimeDiagnostics([]);
    beginPreviewSession();
    return document.id;
  }, [
    flushSourceWrite,
    library,
    treeCopy.untitled,
    resetHtmlOptions,
    beginPreviewSession,
  ]);

  const createFolder = useCallback((parentId: string | null) => {
    const folder = library.createFolder({ name: treeCopy.newFolderName, parentId });
    return folder ? { id: folder.id, name: folder.name } : null;
  }, [library, treeCopy.newFolderName]);

  const renameNode = useCallback((kind: 'document' | 'folder', id: string, name: string) => {
    if (kind === 'folder') library.renameFolder(id, name);
    else library.rename(id, name);
  }, [library]);

  const trashNode = useCallback((kind: 'document' | 'folder', id: string) => {
    const changed = kind === 'folder' ? library.trashFolder(id) : library.trashDocument(id);
    if (changed) refreshAfterRemoval();
  }, [library, refreshAfterRemoval]);

  const restoreNode = useCallback((kind: 'document' | 'folder', id: string) => {
    if (kind === 'folder') library.restoreFolder(id);
    else library.restoreDocument(id);
  }, [library]);

  const deleteNode = useCallback((kind: 'document' | 'folder', id: string) => {
    const changed = kind === 'folder' ? library.deleteFolder(id) : library.deleteDocument(id);
    if (changed) refreshAfterRemoval();
  }, [library, refreshAfterRemoval]);

  const emptyTrash = useCallback(() => {
    if (library.emptyTrash()) refreshAfterRemoval();
  }, [library, refreshAfterRemoval]);

  // Copy the example exactly as it currently appears in the editor, including
  // any unpublished edits in the draft.
  const copyExampleToDocuments = useCallback(() => {
    if (activeSource === null) return;
    flushSourceWrite();
    const documents = library.getSnapshot().documents;
    const name = uniqueDocumentName(
      documents.map((item) => item.name),
      `${currentExample.title}${treeCopy.copySuffix}`,
    );
    const document = library.createDocument({ name, source: activeSource });
    if (!document) return;
    setEditorView('split');
    setLibraryMode('documents');
    writeLibraryMode('documents');
    resetHtmlOptions();
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [
    flushSourceWrite,
    library,
    currentExample.title,
    treeCopy.copySuffix,
    activeSource,
    resetHtmlOptions,
    beginPreviewSession,
  ]);

  // Keep the example selected, but save the current draft under the old
  // language and load that example's draft (or default source) in the new one.
  // Personal documents keep one source for both UI languages.
  const switchLanguage = useCallback(() => {
    imageTask.current += 1;
    const nextLanguage: Language = language === 'en' ? 'zh' : 'en';
    if (libraryMode === 'documents') {
      setLanguage(nextLanguage);
      return;
    }
    flushSourceWrite(activeSource === null ? undefined : { exampleId: selectedExample, source: activeSource, language });
    resetHtmlOptions();
    setLanguage(nextLanguage);
    setExampleSource(savedDraft(selectedExample, nextLanguage));
    setRuntimeDiagnostics([]);
    beginPreviewSession();
  }, [
    language,
    libraryMode,
    selectedExample,
    activeSource,
    flushSourceWrite,
    resetHtmlOptions,
    beginPreviewSession,
    setExampleSource,
  ]);

  const currentDiagnostics = useMemo(
    () => compiled ? dedupeDiagnostics([...compiled.diagnostics, ...runtimeDiagnostics]) : [],
    [compiled, runtimeDiagnostics],
  );

  const compiling = compilation.pending;
  const compileFailed = compiled !== null && !compiled.ok;
  const previewFailed = compileFailed && (strict || hasSourceVersionError(compiled.diagnostics));
  const previewShowsSource = compileFailed && !previewFailed;
  const previewDocument = !previewShowsSource && compilation.previewDocument && previewSession.canPreview(compilation.previewDocument, source)
    ? compilation.previewDocument
    : null;
  const previewScripts = htmlOptions.enableJavaScript ? previewDocument?.capabilities?.scripts : undefined;
  const previewScriptKey = previewScripts?.length ? JSON.stringify(previewScripts.map(block => block.text)) : '';
  const previousScriptView = useRef({ key: previewScriptKey, instanceKey, document: previewDocument });
  useLayoutEffect(() => {
    const previous = previousScriptView.current;
    previousScriptView.current = { key: previewScriptKey, instanceKey, document: previewDocument };
    if (previous.key !== previewScriptKey || previous.instanceKey !== instanceKey) {
      setRuntimeDiagnostics(items => items.some(isAuthorScriptDiagnostic) ? items.filter(item => !isAuthorScriptDiagnostic(item)) : items);
      return;
    }
    if (!previewScripts?.length || !previewDocument || !previous.document || previous.document === previewDocument) return;
    const oldScripts = previous.document.capabilities?.scripts ?? [];
    setRuntimeDiagnostics(items => items.some(isAuthorScriptDiagnostic) ? items.map(item => {
      if (!isAuthorScriptDiagnostic(item)) return item;
      const block = oldScripts.findIndex(script => script.range.start === item.range.start);
      if (block < 0) return item;
      const range = previewScripts[block].range;
      const before = previewDocument.source.slice(0, range.start);
      return { ...item, range, line: before.split('\n').length, column: range.start - before.lastIndexOf('\n') };
    }) : items);
  }, [previewScriptKey, instanceKey, previewDocument, previewScripts]);

  const exportDocument = compiled && compiled.ok ? compiled.document : null;
  const exportCurrentState = exportOpen && exportDocument ? previewSession.currentState(exportDocument) : null;
  const exportCompileError = compiled && !compiled.ok
    ? (compiled.diagnostics[0]?.message ?? null)
    : null;
  const canFullscreenPreview = Boolean(editorView !== 'edit' && previewDocument && !previewFailed);
  const previewFullscreen = usePreviewFullscreen(canFullscreenPreview);
  const statusLabel = !sourceReady
    ? (exampleDraft.failed ? copy.content.failed : copy.content.loading)
    : compiling
    ? (compilation.mode === 'fallback' ? copy.status.compilingMainThread : copy.status.compiling)
    : compiled
      ? (!previewFailed
        ? copy.status.compiled(
          currentDiagnostics.length,
          compilation.cached ? null : compilation.duration,
          compilation.mode === 'fallback',
        )
        : copy.status.compileFailed)
      : copy.status.waiting;

  const previewSidebarMeta = editorView === 'preview' && editorToolbar;
  const statusDetail = [
    statusLabel,
    !compiling && !compilation.cached && compiled?.ok && currentDiagnostics.length > 0 ? `${compilation.duration} ms` : null,
    compilation.failure,
  ].filter(Boolean).join(' · ');
  const statusChip = (
    <span
      className={`status-chip ${previewSidebarMeta ? 'is-compact' : ''} ${compiling ? 'is-pending' : previewFailed ? 'is-error' : !compiled ? 'is-waiting' : ''}`}
      role="status"
      title={previewSidebarMeta ? statusDetail : compilation.failure ?? undefined}
    >
      {previewSidebarMeta ? <>
        <CompileStatusIcon size={20} state={compiling ? 'pending' : previewFailed ? 'error' : compiled ? 'success' : 'waiting'} />
        <span className="sr-only">{statusLabel}</span>
      </> : statusLabel}
    </span>
  );
  const exportButton = (
    <button type="button" className="icon-button" title={copy.authorTools.exportDocument}
      aria-label={copy.authorTools.exportDocument} onClick={openExportDialog} disabled={!sourceReady}>
      <DownloadIcon />
    </button>
  );
  const sidebarToggle = (expanded: boolean, extraClass = 'toolbar-sidebar-toggle') => (
    <button
      id="sidebar-toggle"
      type="button"
      className={`icon-button ${extraClass}`}
      aria-expanded={expanded}
      aria-controls="document-sidebar"
      title={copy.sidebar.region}
      aria-label={copy.sidebar.region}
      onClick={() => setSidebarOpen(open => !open)}
    >
      <PanelLeftIcon />
    </button>
  );
  const sidebarHeader = (
    <div className={`sidebar-head ${previewSidebarMeta ? 'has-preview-meta' : ''}`}>
      <span className="sidebar-head-name" title={activeDocument?.name ?? currentExample.title}>
        {activeDocument?.name ?? currentExample.title}
      </span>
      {previewSidebarMeta ? (
        <span className="sidebar-head-actions">
          {statusChip}
          {exportButton}
        </span>
      ) : null}
    </div>
  );

  const previewSlot = <div ref={attachPreview} />;
  const preview = <section
    className={`pane-preview${previewFullscreen.fallback ? ' is-preview-fullscreen' : ''}`}
    aria-label={copy.preview.region}
    ref={previewFullscreen.paneRef}
  >
    {editorView !== 'edit' ? (
      <PreviewOverlayControls showLabel={copy.preview.showActions} hideLabel={copy.preview.hideActions}>
        {editorView === 'preview' ? sidebarToggle(sidebarOpen, 'preview-overlay-button') : null}
        {canFullscreenPreview ? (
          <PreviewFullscreenToggle
            state={previewFullscreen}
            enterLabel={copy.preview.enterFullscreen}
            exitLabel={copy.preview.exitFullscreen}
          />
        ) : null}
      </PreviewOverlayControls>
    ) : null}
    <div className="preview-stage" aria-busy={compiling}>
      {previewFailed && compiled ? (
        <div className="preview-error" role="alert">
          <h3>{previewDocument ? copy.preview.staleTitle : copy.preview.disabledTitle}</h3>
          <p>{previewDocument ? copy.preview.staleBody : copy.preview.disabledBody}</p>
          <DiagnosticList diagnostics={compiled.diagnostics} focusDiagnostic={focusDiagnostic} />
        </div>
      ) : null}
      {previewShowsSource ? <PreviewSourceFallback source={source} /> : previewDocument ? (
        <LocalPreview key={`${componentMode}:${instanceKey}`} document={previewDocument}
          onPreviewCommit={journal.recordPreviewCommit}
          workerFallback={compilation.mode === 'fallback'}
          authorScriptPaused={previewFailed || previewDocument.source !== source}
          recoverRenderErrors={!strict}
          session={previewSession} stateId={componentMode === 'minimal' ? `${documentKey}:minimal` : documentKey}
          capabilityGrants={htmlOptions}
          colorScheme={dark ? 'dark' : 'light'}
          reactConfig={reactConfig} network={network} onDiagnostics={report} images={documentImages.assets}
          onSourceNavigate={editorView === 'split' && previewDocument.source === source ? revealSource : undefined}
          includeSourceLocations={editorView === 'split' || (sidebarOpen && sidebarTab === 'outline')} />
      ) : !previewFailed && (
        <div className="preview-loading" role="status"><p>{copy.preview.preparing}</p></div>
      )}
    </div>
  </section>;

  return (
    <LanguageProvider language={language}>
      {compilation.dispatch}
      <div className={`app-shell${simple ? ' is-simple' : editorView === 'edit' ? ' is-edit' : ''}`}>
        <header className="masthead">
          <div className="masthead-lead">
            <h1>Reactive MD</h1>
            {!editorToolbar ? sidebarToggle(sidebarOpen) : null}
            <nav className="view-switch" aria-label={copy.masthead.viewSwitcher}>
              <button
                type="button"
                aria-pressed={view === 'playground'}
                onClick={() => setView('playground')}
              >
                {copy.masthead.playground}
              </button>
              <button
                type="button"
                aria-pressed={view === 'streaming'}
                onClick={() => setView('streaming')}
              >
                {copy.streaming.nav}
              </button>
              <button
                type="button"
                aria-pressed={view === 'guide'}
                onClick={() => setView('guide')}
              >
                {copy.masthead.guide}
              </button>
            </nav>
            <div className="masthead-actions">
              <button
                type="button"
                className="language-toggle"
                data-testid="language-toggle"
                data-language={language}
                aria-label={copy.languageToggle.ariaLabel}
                title={copy.languageToggle.ariaLabel}
                lang={copy.languageToggle.labelLang}
                onClick={switchLanguage}
              >
                <span className={language === 'zh' ? 'is-active' : ''} lang="zh-CN">中文</span>
                <span className={language === 'en' ? 'is-active' : ''} lang="en">EN</span>
              </button>
              <div className="theme-toggle" role="group" data-theme-mode={themeMode} aria-label={copy.masthead.theme}>
                <button
                  type="button"
                  aria-pressed={themeMode === 'system'}
                  aria-label={copy.authorTools.systemTheme}
                  title={copy.authorTools.systemTheme}
                  onClick={() => selectTheme('system')}
                >
                  <SystemIcon />
                </button>
                <button
                  type="button"
                  aria-pressed={themeMode === 'light'}
                  aria-label={copy.authorTools.lightTheme}
                  title={copy.authorTools.lightTheme}
                  onClick={() => selectTheme('light')}
                >
                  <SunIcon />
                </button>
                <button
                  type="button"
                  aria-pressed={themeMode === 'dark'}
                  aria-label={copy.authorTools.darkTheme}
                  title={copy.authorTools.darkTheme}
                  onClick={() => selectTheme('dark')}
                >
                  <MoonIcon />
                </button>
              </div>
              <a
                className="github-link"
                href="https://github.com/yao1145/ReactiveMD"
                target="_blank"
                rel="noreferrer noopener"
                aria-label={copy.masthead.repository}
                title={copy.masthead.repository}
              >
                <GitHubIcon />
              </a>
              {!editorToolbar ? exportButton : null}
              {!editorToolbar ? statusChip : null}
              <div className="mobile-menu" ref={mobileMenuRef}>
                <button
                  type="button"
                  className="icon-button mobile-menu-toggle"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-menu-panel"
                  aria-label={copy.masthead.menu}
                  title={copy.masthead.menu}
                  onClick={() => setMobileMenuOpen(open => !open)}
                >
                  <MenuIcon />
                </button>
                {mobileMenuOpen ? (
                  <div id="mobile-menu-panel" className="mobile-menu-panel" role="menu" aria-label={copy.masthead.menu}>
                    <div className="mobile-menu-row">
                      <span className="mobile-menu-label">{copy.masthead.language}</span>
                      <button
                        type="button"
                        className="language-toggle"
                        data-language={language}
                        aria-label={copy.languageToggle.ariaLabel}
                        title={copy.languageToggle.ariaLabel}
                        lang={copy.languageToggle.labelLang}
                        onClick={() => { switchLanguage(); setMobileMenuOpen(false); }}
                      >
                        <span className={language === 'zh' ? 'is-active' : ''} lang="zh-CN">中文</span>
                        <span className={language === 'en' ? 'is-active' : ''} lang="en">EN</span>
                      </button>
                    </div>
                    <a
                      className="mobile-menu-item"
                      href="https://github.com/yao1145/ReactiveMD"
                      target="_blank"
                      rel="noreferrer noopener"
                      role="menuitem"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      <GitHubIcon />
                      <span>{copy.masthead.repository}</span>
                    </a>
                    <button type="button" role="menuitem" className="mobile-menu-item"
                      disabled={!sourceReady}
                      onClick={() => { openExportDialog(); setMobileMenuOpen(false); }}>
                      <DownloadIcon />
                      <span>{copy.authorTools.exportDocument}</span>
                    </button>
                    <button type="button" role="menuitem" className="mobile-menu-item" aria-pressed={view === 'playground'}
                      onClick={() => { setView('playground'); setMobileMenuOpen(false); }}>
                      {copy.masthead.playground}
                    </button>
                    <button type="button" role="menuitem" className="mobile-menu-item" aria-pressed={view === 'streaming'}
                      onClick={() => { setView('streaming'); setMobileMenuOpen(false); }}>
                      {copy.streaming.nav}
                    </button>
                    <button type="button" role="menuitem" className="mobile-menu-item" aria-pressed={view === 'guide'}
                      onClick={() => { setView('guide'); setMobileMenuOpen(false); }}>
                      {copy.masthead.guide}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        {view !== 'playground' ? (
          <ContentLoadBoundary
            key={view === 'guide' ? `guide:${language}` : view}
            fallback={<ViewLoading view={view} />}
          >
            {view === 'guide' ? <GuideView onBack={() => setView('playground')} /> : <StreamingSample strict={strict} colorScheme={dark ? 'dark' : 'light'} />}
          </ContentLoadBoundary>
        ) : (
        <main className="workbench">
          <WorkbenchMobileBar
            title={activeDocument?.name ?? currentExample.title}
            view={editorView}
            onViewChange={setEditorView}
            theme={dark ? 'dark' : 'light'}
          />
          <OutlineWorkspace document={previewDocument} source={source} documentKey={documentKey}
            mode={editorView} editor={editorHandle} editorMounted={editorMounted} onRevealSource={focusDiagnostic}
            sidebarOpen={sidebarOpen} onSidebarOpenChange={setSidebarOpen}
            sidebarHeader={sidebarHeader}
            sidebarTab={sidebarTab} onSidebarTabChange={selectSidebarTab}
            documentsPanel={<DocumentTree
              snapshot={libraryState}
              examples={exampleOptions}
              language={language}
              activeMode={libraryMode}
              activeExampleId={libraryMode === 'example' ? selectedExample : null}
              onCreateDocument={createDocument}
              onCreateFolder={createFolder}
              onSelectDocument={openDocument}
              onSelectExample={loadExample}
              onRename={renameNode}
              onTrash={trashNode}
              onRestore={restoreNode}
              onDelete={deleteNode}
              onEmptyTrash={emptyTrash}
              onMoveDocument={(id, folderId) => { library.moveDocument(id, folderId); }}
              onMoveFolder={(id, parentId) => { library.moveFolder(id, parentId); }}
              onRetry={() => library.retry()}
            />}
            devtoolsPanel={devtoolsActivated ? <ContentLoadBoundary><DeveloperTools
              language={language}
              visible={sidebarOpen && sidebarTab === 'devtools'}
              markdownBreaks={markdownBreaks}
              onMarkdownBreaksChange={setMarkdownBreaks}
              strict={strict}
              onStrictChange={setStrict}
              backend={backend}
              onBackendChange={changeBackend}
              componentMode={componentMode}
              onComponentModeChange={changeComponentMode}
              htmlOptions={htmlOptions}
              onHtmlOptionsChange={changeHtmlOptions}
              editorToolbar={editorToolbar}
              onEditorToolbarChange={setEditorToolbar}
              editorAuthoring={editorAuthoring}
              onEditorAuthoringChange={setEditorAuthoring}
              viewMode={editorView}
              onViewModeChange={setEditorView}
              onResetDefaults={resetDefaults}
              retainPreviewState={retainPreviewState}
              onRetainPreviewStateChange={(checked) => {
                previewSession.setRetention(checked);
                setRetainPreviewState(checked);
              }}
              onImport={importSource}
              onExport={openExportDialog}
              onDownloadMarkdown={exportSource}
              onRunAgain={resetInstance}
              onRestoreExample={restoreExample}
              onSaveCopy={copyExampleToDocuments}
              sourceReady={sourceReady}
              activeKind={libraryMode}
              activeName={activeDocument?.name ?? currentExample.title}
              documentCount={activeDocumentCount}
              folderCount={libraryState.folders.length}
              trashCount={trashItemCount}
              diagnosticsCount={currentDiagnostics.length}
              compileDuration={compilation.duration}
              roundTripMs={compilation.roundTripMs}
              cached={compilation.cached}
              previewDocument={previewDocument}
              compileMode={[compilation.mode, compilation.backend?.toUpperCase(),
                compilation.precompiled ? '.rmdc' : compilation.route, compilation.fallbackReason].filter(Boolean).join(' · ')}
              extensions={extensionExamples}
              scope={scope}
              currentDiagnostics={currentDiagnostics}
              journal={journal}
              source={source}
            /></ContentLoadBoundary> : null}>
            <section id="source-pane" className="pane pane-editor" aria-label={copy.editor.region}
              onClickCapture={captureImageInsert}
              onPasteCapture={event => {
                if (!(event.target instanceof HTMLTextAreaElement)
                  && !(event.target instanceof HTMLElement && event.target.closest('.cm-content'))) return;
                const files = Array.from(event.clipboardData.files);
                if (!files.length) return;
                event.preventDefault();
                void addImages(files);
              }}>
              {sourceReady ? (WorkbenchEditor ? <EditorAnalysisBridge
                channel={compilation.analysisChannel}
                cached={compilation.analysis}
                scope={compilation.analysisScope}
              >{analysis => <WorkbenchEditor
                compileOptions={compileOptions}
                ref={registerEditor}
                analysis={analysis}
                sourceRevision={sourceRevision}
                onTransaction={onEditorTransaction}
                id="source-editor"
                value={source}
                onChange={replaceSource}
                locale={language}
                theme={dark ? 'dark' : 'light'}
                height={WORKBENCH_HEIGHT}
                ariaLabel={copy.editor.sourceLabel}
                documentKey={editorDocumentKey}
                diagnostics={currentDiagnostics}
                document={compiled && compiled.ok ? compiled.document : null}
                onExport={openExportDialog}
                viewMode={editorView}
                onViewModeChange={setEditorView}
                preview={previewSlot}
                authoring={editorAuthoring}
                toolbar={editorToolbar}
                mobileBar
                toolbarLeading={editorView === 'preview' ? undefined : sidebarToggle(sidebarOpen)}
                toolbarStatus={editorView === 'preview' ? undefined : statusChip}
              />}</EditorAnalysisBridge> : <>
                {editorLoadFailed ? <ContentLoadError /> : null}
                <PreviewWorkbenchFrame source={source} theme={dark ? 'dark' : 'light'} preview={previewSlot}
                  loading={editorActivated && !editorLoadFailed} onViewChange={setEditorView} />
              </>) : <>
                {editorToolbar && !sidebarOpen ? sidebarToggle(false) : null}
                {exampleDraft.failed ? <ContentLoadError /> : <ContentLoading />}
              </>}
              {sourceReady ? createPortal(preview, previewHost) : null}

              {sourceReady ? <section className="diagnostics-panel" aria-label={copy.editor.diagnosticsRegion}>
                <div className="diagnostics-head">
                  <h3>{copy.editor.diagnosticsHeading}</h3>
                  <span>
                    {compiling
                      ? copy.editor.diagnosticsCompiling
                      : currentDiagnostics.length
                        ? copy.editor.diagnosticsCount(currentDiagnostics.length)
                        : copy.editor.diagnosticsNone}
                  </span>
                </div>
                <DiagnosticList
                  diagnostics={currentDiagnostics}
                  focusDiagnostic={focusDiagnostic}
                  emptyText={compiling ? copy.editor.diagnosticsEmptyCompiling : undefined}
                />
              </section> : null}
            </section>

          </OutlineWorkspace>
        </main>
        )}

        <input ref={imagePicker} type="file" accept="image/*" multiple hidden
          onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            if (files.length) void addImages(files);
            event.currentTarget.value = '';
          }} />

        {exportActivated && <ContentLoadBoundary>
          <ExportDialog
            imageAssets={documentImages.assets}
            imageBusy={imageBusy || !documentImages.ready}
            imageError={imageError}
            imageStorageError={documentImages.storageError}
            onImageFiles={addImages}
            onRemoveImage={removeImage}
            open={exportOpen && sourceReady}
            componentMode={componentMode}
            source={source}
            baseName={exportBaseName}
            document={exportDocument}
            currentState={exportCurrentState}
            pending={compiling}
            compileError={exportCompileError}
            compileOptions={compileOptions}
            dark={dark}
            onClose={closeExportDialog}
            onDownloadMarkdown={exportSource}
            scope={scope}
            onObservation={recordObservation}
          />
        </ContentLoadBoundary>}
      </div>
      <SplashIntro colorScheme={dark ? 'dark' : 'light'} />
    </LanguageProvider>
  );
}
