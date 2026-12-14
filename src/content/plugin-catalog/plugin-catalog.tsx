import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import packages from 'virtual:plugin-catalog/packages';
import { host } from '../../../extensions';
import { CloseIcon, CopyIcon, PuzzleIcon } from '../../ui/icons';
import type { Language } from '../../ui/i18n';
import { buildCatalog, matches, type CatalogFilter } from './catalog';
import './plugin-catalog.css';

interface Props {
  language: Language;
  onClose(): void;
  onOpen(id: string): void;
}

export default function PluginCatalog({ language, onClose, onOpen }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const zh = language === 'zh';
  const t = (en: string, cn: string) => zh ? cn : en;
  const labels = {
    all: t('All capabilities', '全部能力'), state: t('Saved state', '状态保存'),
    binding: t('Bindings', '数据绑定'), keyboard: t('Keyboard & touch', '键盘与触控'),
    theme: t('Theme & CSS', '主题与样式'), offline: t('Offline', '离线交互'),
    interactive: t('Interactive', '交互'), static: t('Static', '静态'), ssr: 'SSR',
  };
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [selection, setSelection] = useState('');
  const [status, setStatus] = useState('');
  const items = useMemo(() => buildCatalog(host.config, packages, language), [language]);
  const visible = items.filter(item => matches(item, filter));
  const item = visible.find(item => item.tag === selection) ?? visible[0];
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => { setStatus(''); }, [item?.tag, filter]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(t('Copied', '已复制'));
    } catch {
      setStatus(t('Clipboard unavailable. Select the code below to copy it.', '剪贴板不可用，请展开并手动复制下方代码。'));
    }
  }

  return createPortal(<dialog ref={dialog} className="plugin-catalog" aria-labelledby="plugin-catalog-heading"
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <header>
      <PuzzleIcon />
      <h2 id="plugin-catalog-heading">{t('Plugin library', '插件库')}</h2>
      <button type="button" className="icon-button" aria-label={t('Close plugin library', '关闭插件库')}
        onClick={onClose}><CloseIcon /></button>
    </header>
    <div className="plugin-catalog-body">
      <nav aria-label={t('Examples', '示例')}>
        <label htmlFor="plugin-filter">{t('Filter by capability', '按宿主能力筛选')}</label>
        <select id="plugin-filter" value={filter} onChange={event => setFilter(event.target.value as CatalogFilter)}>
          {(['all', 'state', 'binding', 'keyboard', 'theme', 'offline'] as const).map(key =>
            <option key={key} value={key}>{labels[key]}</option>)}
        </select>
        <div className="plugin-options">
          {visible.map(row => <button type="button" key={row.tag} data-plugin-choice={row.tag}
            aria-pressed={item === row} onClick={() => setSelection(row.tag)}>
            {row.title}
          </button>)}
        </div>
      </nav>
      {!item ? <p>{t('No matching examples.', '没有符合条件的示例。')}</p> :
        <article key={item.tag} data-plugin-detail={item.tag}>
          <div className="plugin-heading">
            <div>
              <h3>{item.title}</h3>
              <code>{item.pkg.name}@{item.pkg.version}</code>
            </div>
            <button className="button button-primary" type="button" data-plugin-open disabled={!!item.issues.length}
              onClick={() => onOpen(item.example)}>{t('Open example', '打开示例')}</button>
          </div>
          <p>{item.summary}</p>
          {item.hostNote && <p>{item.hostNote}</p>}
          {item.issues.map(issue => <p role="alert" key={issue}>{issue}</p>)}
          <dl>
            <dt>{t('Engine', '兼容引擎')}</dt><dd>reactive-md {item.range} · {item.pkg.license}</dd>
            <dt>{t('Entry', '接入入口')}</dt><dd><code>{item.entry}</code></dd>
            <dt>{t('Host', '宿主能力')}</dt><dd>React 19 · {item.needs.map(key => labels[key]).join(' · ')}
              {item.tag === 'sci-fi' ? ' · Vite' : ''}</dd>
            <dt>{t('Rendering', '渲染方式')}</dt>
            <dd>{item.modes.length ? item.modes.map(key => labels[key]).join(' · ') :
              t('Scoped CSS · light / dark', '作用域样式 · 亮色 / 暗色')}</dd>
          </dl>
          <pre className="plugin-source"><code>{item.source}</code></pre>
          <h4>{t('Install in a Vite + React project', '接入 Vite + React 项目')}</h4>
          <p>{t('Copy the listed archives from your matching Demo checkout into vendor/. These are local files, not registry installs.',
            '从同版 Demo 仓库的 vendor/ 目录复制下列包到项目的 vendor/ 目录。请使用本地文件，不要按包名从 npm 下载示例。')}</p>
          <pre data-plugin-install><code>{item.install}</code></pre>
          <div className="plugin-actions">
            <button className="button" type="button" onClick={() => copy(item.install)}><CopyIcon />
              {t('Copy install command', '复制安装命令')}</button>
            <button className="button" type="button" data-plugin-copy onClick={() => copy(item.code)}><CopyIcon />
              {t('Copy App.jsx', '复制接入代码')}</button>
            <span role="status">{status}</span>
          </div>
          <details>
            <summary>{t('App.jsx and verification', '接入代码与验收依据')}</summary>
            <pre data-plugin-code><code>{item.code}</code></pre>
            <p>{t('Rendering flags come from the manifest. Recheck this example in the Demo repository:',
              '渲染能力来自安装的声明。在 Demo 仓库可复测这个示例：')}</p>
            <pre><code>npm test -- tests/plugin-catalog.test.tsx{'\n'}node scripts/verify-plugin-discovery.mjs {item.tag}</code></pre>
          </details>
        </article>}
    </div>
  </dialog>, document.body);
}
