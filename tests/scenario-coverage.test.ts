import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime, type LocalNode } from 'reactive-md';
import { EXAMPLES, exampleSource, resolveExampleId } from '../src/content/examples';
import { host } from '../extensions';

const names = 'input textarea number slider toggle checkbox date select choices radio-group option counter timer checklist progress panel card grid tabs tab accordion disclosure if else alert badge tooltip table chart plot timeline diagram node edge jump anchor text section multi-select range-slider coordinate quiz steps step validation data-table column'.split(' ');
function componentNames(nodes: LocalNode[]): string[] {
  return nodes.flatMap(node => [ ...(node.type === 'component' && node.name ? [node.name] : []), ...componentNames(node.children ?? []) ]);
}

describe('capability documents', () => {
  it('spreads the old component tour across focused capability documents', () => {
    expect(EXAMPLES.filter(example => example.section === 'capability').length).toBeGreaterThan(5);
    expect(EXAMPLES.some(example => example.id === 'features')).toBe(false);
    expect(EXAMPLES.some(example => ['explore','gallery'].includes(example.id))).toBe(false);
  });

  it('drops retired tours and redirects merged examples', () => {
    expect(resolveExampleId('explore')).toBeUndefined();
    expect(resolveExampleId('gallery')).toBeUndefined();
    expect(resolveExampleId('statistics')).toBeUndefined();
    expect(resolveExampleId('features')).toBeUndefined();
    expect(resolveExampleId('tetris')).toBe('games');
    expect(resolveExampleId('game-2048')).toBe('games');
    expect(resolveExampleId('minimal-budget')).toBe('proposal');
    expect(resolveExampleId('repair-desks')).toBe('workshop-macros');
    expect(resolveExampleId('blog')).toBe('welcome');
    expect(resolveExampleId('feedback')).toBe('actions');
    expect(resolveExampleId('visuals')).toBe('layout');
    expect(resolveExampleId('author-css')).toBe('author');
    expect(resolveExampleId('author-javascript')).toBe('author');
    expect(resolveExampleId('extended-html')).toBe('author');
    expect(resolveExampleId('missing')).toBeUndefined();
  });

  it('reads the named dataset through lookup, row and column selectors', async () => {
    const example = EXAMPLES.find(item => item.id === 'data');
    if (!example) throw new Error('Missing data example');
    expect(example.section).toBe('capability');
    for (const language of ['en', 'zh'] as const) {
      const result = compileLocal(await exampleSource(example, language));
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      const runtime = createLocalRuntime(result.document);
      const lead = language === 'zh' ? '负责人' : 'Lead';
      try {
        expect(runtime.text(`{{ lookup(stations, 'bikes', '${lead}') }}`)).toBe('Sam');
        expect(runtime.text(`{{ join(row(stations, 'bikes'), ' · ') }}`)).toContain(language === 'zh' ? '自行车' : 'Bicycles');
        expect(runtime.text(`{{ len(column(stations, '${lead}')) }}`)).toBe('3');
      } finally { runtime.dispose(); }
    }
  });

  for (const language of ['en','zh'] as const) {
    it(`${language}: all ${names.length} component names work across capability documents`, async () => {
      const found = new Set<string>();
      for (const example of EXAMPLES.filter(example => example.section === 'capability')) {
        // Optional capabilities are compiled enabled so their author tags stay quiet.
        const result = compileLocal(await exampleSource(example, language), {
          config: host.config, enableJavaScript: true, enableExtendedHtml: true,
        });
        expect(result.ok, example.id + JSON.stringify(result.diagnostics)).toBe(true);
        expect(result.diagnostics, example.id).toEqual([]);
        if (result.ok) componentNames(result.document.nodes).forEach(name => found.add(name));
      }
      expect([...found].sort()).toEqual([...names].sort());
    });
  }
});
