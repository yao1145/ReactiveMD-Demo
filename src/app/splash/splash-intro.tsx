import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { compileLocal, type LocalCompileOptions, type LocalRuntime } from 'reactive-md';
import { LocalDocumentView } from 'reactive-md/react';
import { PreviewStateSession } from '../../compilation/preview-state';
import { prewarmCompileWorker } from '../../compilation/use-local-compilation';
import type { LocalCompiledDocument } from '../../compilation/use-local-compilation';
import { getDemoHost } from '../../settings/component-mode';
import { useLanguage, type Language } from '../../ui/i18n';
import './splash-intro.css';
import { INTRO_DOCUMENT } from './intro-document';
import { completedBlocks, driveValuesAt, ringParametersAt, typedAt } from './intro-timeline';
import { tokenizeIntroLine } from './intro-tokens';
import { useIntroTimeline } from './use-intro';

/** The static splash in index.html hands over to this overlay on mount. */
const INTRO_BOOT_ID = 'intro-boot';

const INTRO_FILE = 'welcome.reactive.md';

/** Below this the document stops shrinking and the page may clip it. */
const MIN_SCALE = 0.72;

// The renderer rejects a document compiled with a different host configuration.
const { config: hostConfig, reactConfig } = getDemoHost();
const COMPILE_OPTIONS: LocalCompileOptions = {
  enableCss: true,
  enableJavaScript: false,
  enableExtendedHtml: false,
  markdownBreaks: true,
  strict: true,
  config: hostConfig,
};

const COPY: Record<Language, { tagline: string; loading: string; ready: string; skip: string }> = {
  en: {
    tagline: 'Interactive Markdown that runs on the reader’s device',
    loading: 'Loading the playground',
    ready: 'Playground ready',
    skip: 'Click or press Esc to skip',
  },
  zh: {
    tagline: '在读者设备上运行的交互式 Markdown 文档',
    loading: '正在加载 Playground',
    ready: 'Playground 已就绪',
    skip: '点击或按 Esc 跳过',
  },
};

const ignoreDiagnostics = () => {};

/**
 * Opening intro: the wordmark docks above a sheet that splits into the source
 * and its live preview. The intro types a small document, moves its controls
 * so the preview reacts, and hands the sheet over to the playground, which
 * mounts and loads its resources underneath while the intro plays.
 */
export function SplashIntro({ colorScheme }: { colorScheme: 'light' | 'dark' }) {
  const language = useLanguage();
  const copy = COPY[language];
  const { source, blockEnds, blockLines, drives } = INTRO_DOCUMENT;
  const { mode, phase, progress, ready, skip } = useIntroTimeline();
  const session = useMemo(() => new PreviewStateSession(), []);
  const lease = useRef<ReturnType<PreviewStateSession['open']> | null>(null);
  const [instance, setInstance] = useState<{
    document: LocalCompiledDocument;
    runtime: LocalRuntime;
  } | null>(null);
  const sourceScroll = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  // The playground loads its first document underneath the intro; starting the
  // compile worker now lets its modules download in the same window.
  useEffect(() => {
    if (phase !== 'done') prewarmCompileWorker();
  }, [phase]);

  useLayoutEffect(() => {
    document.getElementById(INTRO_BOOT_ID)?.remove();
  }, []);

  useEffect(() => () => {
    lease.current?.release();
    lease.current = null;
  }, []);

  const typed = phase === 'type'
    ? typedAt(progress, blockEnds, source.length)
    : phase === 'boot' || phase === 'frame' ? 0 : source.length;
  const completed = completedBlocks(typed, blockEnds);
  // Only whole blocks reach the preview, so an unclosed fragment never flashes
  // there, and the short intro never shows the document at all.
  const previewSource = mode === 'short' || completed === 0 ? '' : source.slice(0, blockEnds[completed - 1]);

  const previewDocument = useMemo(() => {
    if (!previewSource) return null;
    const result = compileLocal(previewSource, COMPILE_OPTIONS);
    return result.ok ? result.document : null;
  }, [previewSource]);

  useLayoutEffect(() => {
    if (!previewDocument) return;
    const current = lease.current;
    if (current?.update(previewDocument)) {
      setInstance({ document: previewDocument, runtime: current.runtime });
      return;
    }
    current?.release();
    const next = session.open(previewDocument);
    lease.current = next;
    setInstance({ document: previewDocument, runtime: next.runtime });
  }, [previewDocument, session]);

  // The preview keeps the last committed document on screen while the runtime
  // takes the next block, so the document is never unmounted between blocks.

  // The engine's author-script sandbox has no timers, so the host writes the
  // control values that the intro animates.
  const reactProgress = phase === 'react'
    ? progress
    : phase === 'reveal' || phase === 'hold' || phase === 'out' || phase === 'fade' ? 1 : -1;
  const driveValues = useMemo(
    () => (reactProgress < 0 ? null : driveValuesAt(drives, reactProgress)),
    [reactProgress, drives],
  );

  useEffect(() => {
    if (!driveValues || !instance) return;
    for (const { parameter, value } of driveValues) {
      if (instance.runtime.getParameter(parameter) !== value) instance.runtime.setParameter(parameter, value);
    }
  }, [driveValues, instance]);

  // Shrink the document until the whole of it fits the page, so a short
  // viewport never clips its last line.
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const fit = () => {
      const doc = page.querySelector<HTMLElement>('.local-document');
      if (!doc) return;
      page.style.removeProperty('--intro-scale');
      const style = getComputedStyle(page);
      const max = Number.parseFloat(style.getPropertyValue('--intro-scale')) || 1;
      const available = page.clientHeight
        - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      let next = max;
      for (let attempt = 0; attempt < 6 && next > MIN_SCALE; attempt += 1) {
        page.style.setProperty('--intro-scale', next.toFixed(3));
        const height = doc.offsetHeight * next;
        if (height <= available) break;
        next = Math.max(MIN_SCALE, next * (available / height));
      }
      page.style.setProperty('--intro-scale', next.toFixed(3));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(page);
    return () => observer.disconnect();
  }, [instance]);

  // Keep the caret in view once the typed source outgrows the pane.
  useEffect(() => {
    const node = sourceScroll.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [typed]);

  if (phase === 'done') return null;

  const activeDrive = phase === 'react'
    ? drives.find(drive => progress >= drive.start && progress <= drive.end) ?? null
    : null;
  const activeBlock = phase === 'type'
    ? Math.min(completed, blockEnds.length - 1)
    : activeDrive?.block ?? -1;
  const activeLines = activeBlock >= 0 ? blockLines[activeBlock] : null;
  const lines = source.slice(0, typed).split('\n');
  // The demo moves the controls without a pointer, so the driven control wears
  // a focus ring that carries the eye from the source to the preview.
  const ring = phase === 'react' ? ringParametersAt(drives, progress).join(' ') : '';
  // The last drive fills the loading bar, so the card can read as ready.
  const lastDrive = drives.at(-1);
  const complete = reactProgress >= 0 && lastDrive !== undefined && reactProgress >= lastDrive.end;

  return (
    <div
      className="intro"
      data-phase={phase}
      role="presentation"
      onClick={event => {
        // Playing with the document itself must not dismiss the intro.
        if (event.target instanceof Element && event.target.closest('.intro-page')) return;
        skip();
      }}
    >
      <div className="intro-brand">
        <span className="intro-mark">Reactive MD</span>
        <span className="intro-tagline">{copy.tagline}</span>
      </div>

      <div className="intro-sheet">
        <div className="intro-bar">
          <span className="intro-file">{INTRO_FILE}</span>
          <span className="intro-status">
            <span className={`intro-dot${instance ? ' is-live' : ''}`} />
            {ready ? copy.ready : copy.loading}
          </span>
          <span className="intro-load" aria-hidden="true">
            <span className="intro-load-fill" style={{ transform: `scaleX(${ready ? 1 : 0})` }} />
          </span>
        </div>

        <div className="intro-split">
          <div className="intro-source" aria-hidden="true">
            <div className="intro-source-scroll" ref={sourceScroll}>
              {lines.map((line, index) => (
                <div
                  className={`intro-line${activeLines && index >= activeLines.from && index <= activeLines.to ? ' is-active' : ''}`}
                  key={index}
                >
                  {tokenizeIntroLine(line).map((token, tokenIndex) => (
                    <span
                      className={`intro-token-${token.kind}${token.strong ? ' is-strong' : ''}`}
                      key={tokenIndex}
                    >
                      {token.text}
                    </span>
                  ))}
                  {index === lines.length - 1 ? <span className="intro-caret" /> : null}
                </div>
              ))}
            </div>
          </div>

          <span className="intro-wire" aria-hidden="true">
            <span className="intro-pulse" key={`${completed}:${activeDrive?.parameter ?? ''}`} />
          </span>

          <div className="intro-preview">
            <div
              className="intro-page"
              ref={pageRef}
              data-drive={ring || undefined}
              data-complete={complete || undefined}
            >
              {instance ? (
                <LocalDocumentView
                  document={instance.document}
                  runtime={instance.runtime}
                  reactConfig={reactConfig}
                  colorScheme={colorScheme}
                  stableComponentKeys
                  locale={language}
                  onDiagnostics={ignoreDiagnostics}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="intro-foot">{copy.skip}</div>
    </div>
  );
}
