import { lazy, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flattenOutline, type OutlineHeading } from '../documents/document-outline-model';
import { useCopy, useLanguage, type Language } from '../ui/i18n';
import { GuideDocument, prepareGuide } from './guide-examples';
import { loadGuideSource } from './guide-sources';
import './guide-code.css';

const GUIDE_REPOSITORY = 'https://github.com/yao1145/ReactiveMD/blob/main';

// Resolve guide links from their repository directory when rendered in the demo.
function rewriteGuideLinks(source: string): string {
  return source.replace(/\]\(([^\s)]+)\)/g, (match, target: string) => {
    if (/^[a-z][a-z\d+.-]*:/i.test(target) || target.startsWith('#')) return match;
    return `](${new URL(target, `${GUIDE_REPOSITORY}/docs/guides/`).href})`;
  });
}

function lazyGuide(language: Language) {
  return lazy(async () => {
    const source = rewriteGuideLinks((await loadGuideSource(language)).default);
    return { default: () => <GuideContent source={source} language={language} /> };
  });
}

const guides = { en: lazyGuide('en'), zh: lazyGuide('zh') };

function guideHeadingElements(paper: HTMLElement): HTMLElement[] {
  const article = paper.querySelector<HTMLElement>(':scope > .local-document');
  if (!article) return [];
  return Array.from(article.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'))
    .filter(element => element.closest('.local-document') === article);
}

function GuideOutline({ headings, active, collapsed, onToggle, onNavigate }: {
  headings: readonly OutlineHeading[];
  active: string | null;
  collapsed: ReadonlySet<string>;
  onToggle(key: string): void;
  onNavigate(heading: OutlineHeading): void;
}) {
  const copy = useCopy();

  function branch(items: readonly OutlineHeading[]): ReactNode {
    return <ul className="outline-list">{items.map(heading => {
      const expanded = !collapsed.has(heading.key);
      const title = heading.title || copy.outline.untitled;
      const hasActiveChild = flattenOutline(heading.children).some(item => item.key === active);
      return <li key={heading.key}>
        <div className={`outline-row${active === heading.key ? ' is-active' : ''}${hasActiveChild ? ' has-active-child' : ''}`}>
          {heading.children.length ? <button type="button" className="outline-disclosure" aria-expanded={expanded}
            aria-label={expanded ? copy.outline.collapse(title) : copy.outline.expand(title)}
            onClick={() => onToggle(heading.key)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={expanded ? 'm3 6 5 5 5-5' : 'm6 3 5 5-5 5'} /></svg>
          </button> : <span className="outline-leaf" aria-hidden="true" />}
          <button type="button" className="outline-link" title={title}
            aria-current={active === heading.key ? 'location' : undefined}
            onClick={() => onNavigate(heading)}>{title}</button>
        </div>
        {heading.children.length ? <div hidden={!expanded}>{branch(heading.children)}</div> : null}
      </li>;
    })}</ul>;
  }

  return <nav className="guide-outline" aria-label={copy.outline.heading}>
    <h3 className="guide-outline-title">{copy.outline.heading}</h3>
    <div className="outline-scroll guide-outline-scroll">
      {headings.length ? branch(headings) : <p className="outline-empty">{copy.outline.empty}</p>}
    </div>
  </nav>;
}

function GuideContent({ source, language }: { source: string; language: Language }) {
  const prepared = useMemo(() => prepareGuide(source), [source]);
  const headings = prepared.headings;
  const flat = useMemo(() => flattenOutline(headings), [headings]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [active, setActive] = useState<string | null>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCollapsed(new Set());
    setActive(null);
  }, [headings]);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!flat.length) { setActive(null); return; }
      const elements = guideHeadingElements(paper);
      if (!elements.length) return;
      const offset = Number.parseFloat(getComputedStyle(paper).getPropertyValue('--guide-sticky-offset')) || 0;
      let next = flat[0]?.key ?? null;
      for (let index = 0; index < flat.length; index += 1) {
        const element = elements[index];
        if (!element || !element.getClientRects().length) continue;
        if (element.getBoundingClientRect().top > offset + 32) break;
        next = flat[index].key;
      }
      setActive(next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(paper, { subtree: true, childList: true, characterData: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [flat]);

  function navigate(heading: OutlineHeading) {
    const paper = paperRef.current;
    if (!paper) return;
    const index = flat.findIndex(item => item.key === heading.key);
    const element = guideHeadingElements(paper)[index];
    if (!element) return;
    setActive(heading.key);
    element.tabIndex = -1;
    element.focus({ preventScroll: true });
    element.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  return <>
    <GuideOutline headings={headings} active={active} collapsed={collapsed}
      onToggle={key => setCollapsed(previous => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
      })}
      onNavigate={navigate} />
    <div className="guide-paper" ref={paperRef}>
      <GuideDocument source={source} language={language} prepared={prepared} />
    </div>
  </>;
}

interface GuideViewProps {
  onBack(): void;
}

export function GuideView({ onBack }: GuideViewProps) {
  const language = useLanguage();
  const copy = useCopy();
  const Document = guides[language];
  const viewRef = useRef<HTMLElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const view = viewRef.current;
    const toolbar = toolbarRef.current;
    if (!view || !toolbar) return;
    const update = () => view.style.setProperty('--guide-sticky-offset', `${toolbar.offsetHeight + 12}px`);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="guide-view" ref={viewRef}>
      <div className="guide-toolbar" ref={toolbarRef}>
        <div>
          <h2>{copy.guide.title}</h2>
        </div>
        <div className="guide-actions">
          <button type="button" className="button button-secondary" onClick={onBack}>
            {copy.guide.back}
          </button>
        </div>
      </div>
      <div className="guide-layout">
        <Document />
      </div>
    </main>
  );
}
