import { describe, expect, it } from 'vitest';
import { compileLatex, compileLocal, createLocalRuntime, type LocalValue } from 'reactive-md';
import { DEFAULT_EXAMPLE_ID, EXAMPLES, exampleSource, resolveExampleId } from '../src/content/examples';

describe('scenario catalog', () => {
  it('opens with a classroom lesson and groups examples by purpose', () => {
    expect(DEFAULT_EXAMPLE_ID).toBe('classroom');
    expect(EXAMPLES.find(item => item.section === 'scenario')?.id).toBe('classroom');
    expect(EXAMPLES.find(item => item.id === 'inputs')?.section).toBe('capability');
    expect(EXAMPLES.find(item => item.id === 'network-questionnaire')?.section).toBe('integration');
    expect(EXAMPLES.find(item => item.id === 'diagnostics')?.section).toBe('debug');
    expect(resolveExampleId('features')).toBeUndefined();
    expect(resolveExampleId('tetris')).toBe('games');
    expect(resolveExampleId('game-2048')).toBe('games');
    expect(resolveExampleId('network-survey')).toBe('network-questionnaire');
    expect(resolveExampleId('bitcoin')).toBe('network-questionnaire');
    expect(EXAMPLES.some(item => item.id === 'network-survey')).toBe(false);
    expect(EXAMPLES.some(item => item.id === 'bitcoin')).toBe(false);
  });
});

describe.each(['en', 'zh'] as const)('%s everyday documents', language => {
  async function start(id: string) {
    const example = EXAMPLES.find(item => item.id === id)!;
    const source = await exampleSource(example, language);
    const result = compileLocal(source);
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.diagnostics).toEqual([]);
    const runtime = createLocalRuntime(result.document);
    return { source, runtime, set(name: string, value: LocalValue) { expect(runtime.setParameter(name, value)).toEqual([]); } };
  }

  it('uses odd Fourier coefficients and makes every partial sum zero at the jump', async () => {
    const { source, runtime, set } = await start('classroom');
    try {
      set('terms', 1);
      set('probe', 1);
      expect(runtime.evaluate('approx')).toBeCloseTo(4 / Math.PI * Math.sin(1));
      set('terms', 3);
      expect(runtime.evaluate('approx')).toBeCloseTo(4 / Math.PI * (Math.sin(1) + Math.sin(3)/3 + Math.sin(5)/5));
      const formulas = [...source.match(/<plot[\s\S]*?<\/plot>/)![0].matchAll(/\$\$([\s\S]*?)\$\$/g)].map(match => compileLatex(match[1]));
      expect(formulas[0].evaluate(-1, {})).toBe(-1);
      expect(formulas[0].evaluate(0, {})).toBe(0);
      expect(formulas[0].evaluate(1, {})).toBe(1);
      expect(formulas[1].evaluate(1, runtime.snapshot().state as Record<string, number>)).toBeCloseTo(runtime.evaluate('approx') as number);
      set('n', 2);
      expect(runtime.evaluate('coefficient')).toBe(0);
      set('n', 3);
      expect(runtime.evaluate('coefficient')).toBeCloseTo(4 / (3 * Math.PI));
      set('probe', 0); set('terms', 8);
      expect(runtime.evaluate('approx')).toBe(0);
    } finally { runtime.dispose(); }
  });

  it('keeps procurement, contingency and budget decisions on the same estimate', async () => {
    const { runtime, set } = await start('proposal');
    try {
      expect(runtime.evaluate('total')).toBeCloseTo(4356);
      expect(runtime.evaluate('budget - total')).toBeCloseTo(644);
      set('reuse', true);
      expect(runtime.evaluate('total')).toBeCloseTo(4092);
      set('budget', 4000);
      expect(runtime.evaluate('total > budget')).toBe(true);
      set('books', 70);
      expect(runtime.evaluate('total <= budget')).toBe(true);
    } finally { runtime.dispose(); }
  });

  it('builds an individual survey response from preferences and handles a blank nickname', async () => {
    const { runtime, set } = await start('survey');
    try {
      set('name', '  River  ');
      set('topics', ['photos', 'writing']);
      set('pace', 'independent');
      expect(runtime.evaluate('displayName')).toBe('River');
      expect(runtime.evaluate('len(topics)')).toBe(2);
      expect(runtime.evaluate('sessionMinutes')).toBe(120);
      set('name', '  ');
      expect(runtime.evaluate('displayName')).toBe(language === 'zh' ? '这位同学' : 'This participant');
    } finally { runtime.dispose(); }
  });

  it('keeps the literary reading choice and personal note as independent inputs', async () => {
    const { runtime, set } = await start('blog');
    try {
      expect(runtime.evaluate('detail')).toBe('steps');
      set('detail', 'dust');
      set('note', '  A small gesture stayed with me.  ');
      expect(runtime.evaluate('detail')).toBe('dust');
      expect(runtime.evaluate('trim(note)')).toBe('A small gesture stayed with me.');
    } finally { runtime.dispose(); }
  });
});
