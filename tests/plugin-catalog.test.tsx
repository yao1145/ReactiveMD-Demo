import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime } from 'reactive-md';
import { LocalDocumentView } from 'reactive-md/react';
import { localComponentDigest } from 'reactive-md/sdk';
import { discountSelector } from 'reactive-md-discount-selector';
import { game2048 } from 'reactive-md-game-2048-package';
import { tetris } from 'reactive-md-tetris-package';
import { sciFiTheme } from 'reactive-md-sci-fi-theme';
import packages from 'virtual:plugin-catalog/packages';
import { host } from '../extensions';
import { EXAMPLES, exampleSource } from '../src/content/examples';
import { buildCatalog, matches, packageIssues } from '../src/content/plugin-catalog/catalog';

describe('locked plugin catalog', () => {
  it('uses the manifest paired with the installed React entry', () => {
    const selector = host.config.registry.find(item => item.name === discountSelector.name)!;
    expect(localComponentDigest(selector)).toBe(localComponentDigest(discountSelector));
    for (const manifest of [game2048, tetris]) {
      const active = host.config.registry.find(item => item.name === manifest.name)!;
      // The Demo wraps each game with a local save-progress feature. Do not
      // advertise that host-only prop to consumers of the packaged component.
      expect(active.props['save-progress']).toBeDefined();
      expect(manifest.props['save-progress']).toBeUndefined();
      expect(active.props).toMatchObject(manifest.props);
      expect(active.capabilities).toEqual(manifest.capabilities);
      const entry = buildCatalog(host.config, packages, 'en').find(item => item.tag === manifest.name)!;
      expect(entry.hostNote).toContain('browser saves');
      expect(entry.source).toBe(manifest.authoring?.insertText);
    }
    expect(host.config.themes.find(theme => theme.name === sciFiTheme.name)).toMatchObject({
      id: sciFiTheme.id, version: sciFiTheme.version,
    });
  });

  for (const language of ['en', 'zh'] as const) {
    const items = buildCatalog(host.config, packages, language);
    it('filters host and declared render capabilities in ' + language, () => {
      expect(items.filter(item => matches(item, 'state')).map(item => item.tag)).toEqual(['discount-selector']);
      expect(items.filter(item => matches(item, 'keyboard')).map(item => item.tag)).toEqual(['game-2048', 'tetris']);
      expect(items.filter(item => matches(item, 'theme')).map(item => item.tag)).toEqual(['sci-fi']);
      expect(items.filter(item => matches(item, 'offline'))).toHaveLength(4);
      expect(items.filter(item => matches(item, 'binding'))).toHaveLength(2);
    });
    for (const item of items) {
      it(language + ': ' + item.tag + ' installs by archive, compiles, renders and links a working example', async () => {
        expect(item.issues).toEqual([]);
        expect(item.pkg.license).toBe('MIT');
        expect(item.install).toContain('./vendor/' + item.pkg.archive);
        expect(item.code).toContain(item.entry);
        const example = EXAMPLES.find(example => example.id === item.example)!;
        const source = await exampleSource(example, language);
        expect(source).toContain(item.tag === 'sci-fi' ? '<theme name="sci-fi">' : '<' + item.tag);
        const result = compileLocal(item.source, { config: host.config, strict: true });
        if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
        const runtime = createLocalRuntime(result.document);
        try {
          const markup = renderToStaticMarkup(<LocalDocumentView document={result.document}
            runtime={runtime} reactConfig={host.reactConfig} mode="static" />);
          if (item.tag === 'discount-selector') expect(markup).toContain('170');
          else if (item.tag === 'sci-fi') expect(markup).toContain('sci-fi');
          else if (item.tag === 'slider') expect(markup).toContain('10');
          else expect(markup).toContain('data-' + item.tag + '-static');
        } finally { runtime.dispose(); }
      });
    }
  }

  it('pinpoints missing peers, incompatible versions and corrupt archives', () => {
    const candidate = packages['reactive-md-discount-selector'];
    const missing = { ...packages };
    delete missing.react;
    expect(packageIssues(candidate, missing, 'en')).toEqual(['Missing dependency: react@^19.0.0']);
    const older = { ...packages, 'reactive-md': { ...packages['reactive-md'], installed: '0.8.0' } };
    expect(packageIssues(candidate, older, 'zh')[0]).toContain('0.8.0 不符合 ' + candidate.peers['reactive-md']);
    const damaged = { ...packages, [candidate.name]: { ...candidate, issue: 'integrity' as const } };
    expect(packageIssues(candidate, damaged, 'en')[0]).toContain(candidate.archive);
  });
});
