import { useMemo, type ReactNode } from 'react';
import type { EditorViewMode } from 'reactive-md-editor';
import { FileIcon, PencilIcon, SplitViewIcon, PreviewViewIcon } from '../ui/icons';
import { useCopy, useLanguage } from '../ui/i18n';

export const WORKBENCH_HEIGHT = 'max(720px, 90dvh)';

export function WorkbenchMobileBar({ title, theme, view, onViewChange }: {
  title: string;
  theme: 'light' | 'dark';
  view: EditorViewMode;
  onViewChange(mode: EditorViewMode): void;
}) {
  const { editor } = useCopy();
  return <div className="mobile-doc-bar" data-mobile-doc-bar="" data-editor-theme={theme}>
    <div className="mobile-doc-title"><FileIcon /><span>{title}</span></div>
    <div className="mobile-view-switch" role="group" aria-label={editor.viewSwitch}>
      <button type="button" data-mobile-view-option="edit" aria-pressed={view !== 'preview'} onClick={() => onViewChange('edit')}>{editor.editView}</button>
      <button type="button" data-mobile-view-option="preview" aria-pressed={view === 'preview'} onClick={() => onViewChange('preview')}>{editor.previewView}</button>
    </div>
  </div>;
}

/** Render the preview and its view controls before the source editor is needed. */
export function PreviewWorkbenchFrame({ source, theme, preview, loading, onViewChange }: {
  source: string;
  theme: 'light' | 'dark';
  preview: ReactNode;
  loading: boolean;
  onViewChange(mode: EditorViewMode): void;
}) {
  const copy = useCopy();
  const language = useLanguage();
  const count = useMemo(() => {
    // Count code points without iterating every BMP character at import.
    const pairs = /[\uD800-\uDBFF][\uDC00-\uDFFF]/g;
    let length = source.length;
    while (pairs.test(source)) length--;
    return length;
  }, [source]);
  return <div className="reactive-md-editor rmd-cm6" data-mobile-bar="" data-editor-theme={theme}
    lang={language === 'zh' ? 'zh-CN' : 'en'} role="group" aria-label={copy.editor.region}>
    <div className="editor-frame" data-editor-view="preview" style={{ height: WORKBENCH_HEIGHT }} aria-busy={loading || undefined}>
      <div className="editor-workspace" data-view="preview">
        <div id="source-editor-source" hidden />
        <div id="source-editor-preview" className="editor-preview" role="region" aria-label={copy.preview.region}>{preview}</div>
      </div>
      <div className="editor-status-bar" role="group" aria-label={copy.editor.viewSwitch}>
        <span className="editor-status-count">{copy.editor.characterCount(count)}</span>
        <span className="editor-status-hint">{loading ? copy.content.loading : ''}</span>
        <div className="editor-view-modes">
          <button type="button" data-editor-view-option="edit" aria-pressed={false} aria-controls="source-editor-source"
            onClick={() => onViewChange('edit')}><PencilIcon /><span>{copy.editor.editView}</span></button>
          <button type="button" data-editor-view-option="split" aria-pressed={false} aria-controls="source-editor-source source-editor-preview"
            onClick={() => onViewChange('split')}><SplitViewIcon /><span>{copy.editor.splitView}</span></button>
          <button type="button" data-editor-view-option="preview" aria-pressed={true} aria-controls="source-editor-preview"
            onClick={() => onViewChange('preview')}><PreviewViewIcon /><span>{copy.editor.previewView}</span></button>
        </div>
      </div>
    </div>
  </div>;
}
