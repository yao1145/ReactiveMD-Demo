import { insertLocalComponent } from 'reactive-md/authoring';
import { localVersionSatisfies, type LocalComponentCapabilities, type LocalConfig } from 'reactive-md/sdk';
import { discountSelector } from 'reactive-md-discount-selector';
import { game2048 } from 'reactive-md-game-2048-package';
import { tetris } from 'reactive-md-tetris-package';
import type { InstalledPackage } from '../../../vite.plugin-catalog';
import type { Language } from '../../ui/i18n';

type Packages = Readonly<Record<string, InstalledPackage>>;
type RenderMode = keyof LocalComponentCapabilities;
export type CatalogFilter = 'all' | 'binding' | 'state' | 'theme' | 'keyboard' | 'offline';
const renderModes: RenderMode[] = ['interactive', 'static', 'ssr', 'offline'];
const manifests = [discountSelector, game2048, tetris];

// Only associations that cannot be derived from the installed SDK are curated:
// which example to open, its host facilities, and the public registration entry.
const recipes = [
  { tag: 'discount-selector', package: 'reactive-md-discount-selector', example: 'discount-selector',
    needs: ['binding', 'state'], symbol: 'discountPreset', registration: "presets: ['default', discountPreset]" },
  { tag: 'sci-fi', package: 'reactive-md-sci-fi-theme', example: 'sci-fi-theme',
    needs: ['theme'], symbol: 'sciFiTheme', registration: 'themes: [sciFiTheme]' },
  { tag: 'game-2048', package: 'reactive-md-game-2048-package', example: 'games',
    needs: ['keyboard'], symbol: 'game2048Package', registration: 'packages: [game2048Package]' },
  { tag: 'tetris', package: 'reactive-md-tetris-package', example: 'games',
    needs: ['keyboard'], symbol: 'tetrisPackage', registration: 'packages: [tetrisPackage]' },
  { tag: 'slider', package: 'reactive-md', example: 'actions', needs: ['binding'], symbol: '', registration: '' },
] as const;

export interface CatalogItem {
  tag: string;
  title: string;
  summary: string;
  hostNote?: string;
  example: string;
  pkg: InstalledPackage;
  entry: string;
  range: string;
  modes: RenderMode[];
  needs: readonly CatalogFilter[];
  issues: string[];
  install: string;
  code: string;
  source: string;
}

export function matches(item: CatalogItem, filter: CatalogFilter): boolean {
  return filter === 'all' || (filter === 'offline' ? item.modes.includes('offline') : item.needs.includes(filter));
}

export function packageIssues(pkg: InstalledPackage, installed: Packages, language: Language): string[] {
  const zh = language === 'zh';
  const issues: string[] = [];
  const peers = { ...pkg.peers, [pkg.name]: pkg.version };
  for (const [name, range] of Object.entries(peers)) {
    const dep = installed[name];
    if (!dep?.installed || dep.issue === 'missing') {
      issues.push((zh ? '缺少依赖：' : 'Missing dependency: ') + name + '@' + range);
    } else if (!localVersionSatisfies(dep.installed, range)) {
      issues.push(name + '@' + dep.installed + (zh ? ' 不符合 ' : ' does not satisfy ') + range);
    } else if (dep.issue === 'integrity') {
      issues.push((zh ? '包摘要不匹配：' : 'Archive integrity mismatch: ') + dep.archive);
    } else if (dep.issue === 'archive') {
      issues.push((zh ? '缺少本地包：' : 'Missing local archive: ') + dep.archive);
    }
  }
  return issues;
}

function use(name: string, pkg: InstalledPackage) {
  return pkg.archive ? './vendor/' + pkg.archive : name + '@' + pkg.version;
}

export function buildCatalog(config: LocalConfig, installed: Packages, language: Language): CatalogItem[] {
  const zh = language === 'zh';
  const engine = installed['reactive-md'];
  const result: CatalogItem[] = [];
  for (const recipe of recipes) {
    const { tag, needs, symbol, registration, example } = recipe;
    const pkg = installed[recipe.package];
    if (!pkg) continue; // A custom Demo build can omit a curated extension.
    const theme = tag === 'sci-fi' ? config.themes.find(item => item.name === tag) : undefined;
    const active = config.registry.find(item => item.name === tag);
    const definition = manifests.find(item => item.name === tag) ?? active;
    const issues = packageIssues(pkg, installed, language);
    if (!theme && !active) issues.push((zh ? '当前宿主未注册：' : 'Not registered in this host: ') + tag);
    const hostNote = active?.props['save-progress'] && !definition?.props['save-progress']
      ? (zh ? 'Demo 另加了浏览器存档；独立包只保留当前局进度。'
        : 'The Demo adds browser saves. The standalone package keeps progress for this session only.')
      : undefined;
    const title = definition?.authoring?.title?.[language] ?? (theme ? (zh ? '科幻主题' : 'Sci-fi theme') : tag);
    const summary = definition?.authoring?.description?.[language]
      ?? (theme ? (zh ? '使用主题的明暗配色、字体和组件样式。' : 'Apply the theme’s palette, typography and controls.') : '');
    const entry = pkg.name + (theme ? '' : '/react');
    let source = theme ? '<theme name="' + theme.name + '">\n\n# Orbital outpost' : '';
    if (active && definition) {
      source = definition.authoring?.insertText && definition !== active ? definition.authoring.insertText
        : insertLocalComponent(config, definition.name, '', { start: 0, end: 0 }, language).value;
      if (tag === 'discount-selector') {
        source = '<number bind="price" label="Price" initial="200">\n\n' + source
          + '\n\n<computed name="total" value="{{ price * (1 - rate / 100) }}">\n\nTotal: {{ total }}';
      }
    }
    const imported = tag === 'discount-selector' ? symbol : '{ ' + symbol + ' }';
    const code = [
      "import React from 'react';",
      "import { createReactHost, LocalReactiveDocument } from 'reactive-md/react';",
      ...(symbol ? ["import " + imported + " from '" + entry + "';"] : []),
      "import 'reactive-md/styles.css';", '',
      'const host = createReactHost(' + (registration ? '{ ' + registration + ' }' : '') + ');',
      'const source = ' + JSON.stringify(source) + ';', '',
      'export default function App() {',
      '  return <>',
      '    <style>{host.css}</style>',
      '    <LocalReactiveDocument source={source} reactConfig={host.reactConfig} stableComponentKeys />',
      '  </>;',
      '}',
    ].join('\n');
    const deps = ['react', 'react-dom', 'reactive-md', ...(pkg === engine ? [] : [pkg.name])];
    const install = 'npm install --strict-peer-deps ' + deps.map(name => installed[name] ? use(name, installed[name])
      : name + '@' + pkg.peers[name]).join(' ');
    result.push({ tag, needs, title, summary, hostNote, example, pkg, entry,
      range: pkg === engine ? engine.version : pkg.peers['reactive-md'],
      modes: definition ? renderModes.filter(mode => definition.capabilities[mode]) : [],
      source, issues, code, install });
  }
  return result;
}
