import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime, readLocalPrecompiled, serializeLocalPrecompiled } from 'reactive-md';
import {
  DEFAULT_EXAMPLE_ID, EXAMPLE_SECTIONS, EXAMPLES, exampleSource, localizedExample, localizedExamples,
} from '../src/content/examples';
import { host, examples as extensionExamples } from '../extensions';
import { DISCOUNT_FUNCTIONS_EXAMPLE, exampleDocumentFunctions, exampleExpressionOptions } from '../src/compilation/document-functions';
import { analyzeLocalSource, localSignatureAt } from 'reactive-md/authoring';

function loadExample(id: string, language: 'en' | 'zh') {
  const example = EXAMPLES.find((item) => item.id === id);
  if (!example) throw new Error(`Missing example ${id}`);
  return exampleSource(example, language);
}

function flatten<T extends { children?: T[] }>(nodes: T[]): T[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
}

/** Dataset storage appears in document.computations under internal @ names. */
function evaluableComputations(computations: Record<string, unknown> | undefined): string[] {
  return Object.keys(computations ?? {}).filter((name) => /^[A-Za-z_]\w*$/.test(name));
}

describe('playground local documents consumed through the public package', () => {
  it('discovers the built-in examples and registered plugin examples', () => {
    expect(new Set(EXAMPLES.map((example) => example.id)).size).toBe(EXAMPLES.length);
    for (const section of EXAMPLE_SECTIONS) {
      expect(EXAMPLES.some((example) => example.section === section), section).toBe(true);
    }
    const contributedIds = new Set(extensionExamples.map(example => example.id));
    expect(EXAMPLES.filter((example) => contributedIds.has(example.id)).map((example) => example.id))
      .toEqual(extensionExamples.map(example => example.id));
    expect(EXAMPLES.length).toBeGreaterThan(contributedIds.size);
    expect(EXAMPLES.find((example) => example.id === DEFAULT_EXAMPLE_ID)?.section).toBe('scenario');
  });

  for (const example of EXAMPLES) {
    it(`${example.id}: ${example.id === 'diagnostics' ? 'reports intentional errors' : 'compiles and starts'}`, async () => {
      const result = compileLocal(await exampleSource(example, 'en'), { config: host.config, documentExpressionsV2: exampleDocumentFunctions(example.id) });
      if (example.id === 'diagnostics') {
        expect(result.ok).toBe(false);
        expect(result.diagnostics.length).toBeGreaterThanOrEqual(8);
        expect(result.diagnostics.every((item) => item.line > 0 && item.column > 0)).toBe(true);
        return;
      }
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      const runtime = createLocalRuntime(result.document);
      const snapshot = runtime.snapshot();
      expect(snapshot.revision).toBe(0);
      expect(snapshot.state).toBeTypeOf('object');
      expect(runtime.validate()).toEqual([]);
      for (const name of evaluableComputations(result.document.computations)) expect(() => runtime.evaluate(name)).not.toThrow();
      runtime.dispose();
    });
  }

  it('runs the sci-fi theme example through its public bindings', async () => {
    const result = compileLocal(await loadExample('sci-fi-theme', 'en'), { config: host.config });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const runtime = createLocalRuntime(result.document);
    const nodes = flatten(result.document.nodes);
    const people = nodes.find((node) => node.attrs?.bind === 'people');
    const annual = nodes.find((node) => node.attrs?.bind === 'annual');
    expect(people?.name).toBe('slider');
    expect(annual?.name).toBe('toggle');
    expect(runtime.get(people!)).toBe(2);
    expect(runtime.get(annual!)).toBe(false);
    expect(runtime.set(people!, 5)).toEqual([]);
    expect(runtime.set(annual!, true)).toEqual([]);
    expect(runtime.evaluate('people * (annual ? 80 : 100)')).toBe(400);
    expect(runtime.evaluate('crewMonthly')).toBe(400);
    expect(runtime.evaluate('crewAnnual')).toBe(4800);
    expect(runtime.text('Monthly total: {{ crewMonthly }} USD.')).toBe('Monthly total: 400 USD.');
    runtime.dispose();
  });
});

describe('localized playground examples', () => {
  it('ships English and Chinese metadata and sources for every example', async () => {
    for (const example of EXAMPLES) {
      const [en, zh] = await Promise.all([exampleSource(example, 'en'), exampleSource(example, 'zh')]);
      expect(example.title.trim().length, example.id).toBeGreaterThan(0);
      expect(example.titleZh.trim().length, example.id).toBeGreaterThan(0);
      expect(zh, example.id).not.toBe(en);
      expect(example.titleZh, example.id).not.toBe(example.title);
      for (const source of [en, zh]) {
        expect(source.trim().length, example.id).toBeGreaterThan(0);
        expect(source, example.id).not.toContain('```reactive-md');
        expect(source, example.id).not.toContain(':::');
        expect(source, example.id).not.toContain('\r');
      }
    }
  });

  it('resolves English catalog metadata without loading source', () => {
    const localized = localizedExamples('en');
    expect(localized).toHaveLength(EXAMPLES.length);
    localized.forEach((example, index) => {
      const source = EXAMPLES[index];
      expect(example).toEqual({
        id: source.id,
        section: source.section,
        title: source.title,
      });
      expect(localizedExample(source, 'en')).toEqual(example);
    });
  });

  it('resolves Chinese catalog metadata from the same ids', () => {
    const localized = localizedExamples('zh');
    expect(localized).toHaveLength(EXAMPLES.length);
    localized.forEach((example, index) => {
      const source = EXAMPLES[index];
      expect(example).toEqual({
        id: source.id,
        section: source.section,
        title: source.titleZh,
      });
      expect(localizedExample(source, 'zh')).toEqual(example);
    });
  });

  for (const example of EXAMPLES) {
    it(`zh ${example.id}: ${example.id === 'diagnostics' ? 'reports intentional errors' : 'compiles and starts'}`, async () => {
      const result = compileLocal(await exampleSource(example, 'zh'), { config: host.config, documentExpressionsV2: exampleDocumentFunctions(example.id) });
      if (example.id === 'diagnostics') {
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.diagnostics.length).toBeGreaterThanOrEqual(9);
        expect(result.diagnostics.every((item) => item.line > 0 && item.column > 0)).toBe(true);
        // Compiler diagnostics stay English even for Chinese documents.
        const messages = result.diagnostics.map((item) => item.message).join('\n');
        expect(messages).toMatch(/undeclared parameter seat\b/);
        return;
      }
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      const runtime = createLocalRuntime(result.document);
      const snapshot = runtime.snapshot();
      expect(snapshot.revision).toBe(0);
      expect(snapshot.state).toBeTypeOf('object');
      expect(runtime.validate()).toEqual([]);
      for (const name of evaluableComputations(result.document.computations)) expect(() => runtime.evaluate(name)).not.toThrow();
      runtime.dispose();
    });
  }
});

describe.each(['en', 'zh'] as const)('%s author capability examples', language => {
  it('restores the built-in function example only with the preview v2 declaration', async () => {
    const source = await loadExample(DISCOUNT_FUNCTIONS_EXAMPLE, language);
    const declaration = exampleDocumentFunctions(DISCOUNT_FUNCTIONS_EXAMPLE)!;
    expect(exampleExpressionOptions(undefined)).toEqual({});
    const options = { config: host.config, ...exampleExpressionOptions(declaration) };
    expect(options.documentExpressionsV2).toBe(declaration);
    const result = compileLocal(source, options);
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.document.documentExpressions).toBeUndefined();
    expect(result.document.documentExpressionsV2?.key).toBe(declaration.key);
    const file = await serializeLocalPrecompiled(result, options);
    expect(await readLocalPrecompiled(file, source, options)).toEqual({ ok: true, result });
    expect(await readLocalPrecompiled(file, source, { config: host.config })).toEqual({ ok: false, reason: 'options' });
  });

  it('scopes signatures and live discount totals to the approved example in both backends', async () => {
    const source = await loadExample(DISCOUNT_FUNCTIONS_EXAMPLE, language);
    expect(exampleDocumentFunctions('welcome')).toBeUndefined();
    expect(exampleDocumentFunctions(undefined)).toBeUndefined();
    expect(compileLocal(source, { config: host.config }).ok).toBe(false);
    const options = { config: host.config, documentExpressionsV2: exampleDocumentFunctions(DISCOUNT_FUNCTIONS_EXAMPLE) };
    const analysis = analyzeLocalSource(source, options);
    expect(analysis.functions?.[0].calls).toHaveLength(2);
    expect(localSignatureAt(analysis, source.indexOf('rate)'))?.activeParameter).toBe(1);
    for (const backend of ['v2', 'v3'] as const) {
      const result = compileLocal(source, options, { backend });
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      const runtime = createLocalRuntime(result.document);
      try {
        expect(runtime.evaluate('total')).toBe(170);
        expect(runtime.setParameter('rate', 20)).toEqual([]);
        expect(runtime.evaluate('total')).toBe(160);
      } finally { runtime.dispose(); }
    }
  });

  async function compileExample(id: string, options?: Parameters<typeof compileLocal>[1]) {
    const result = compileLocal(await loadExample(id, language), { ...options, config: host.config });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    return result.document;
  }

  it('demonstrates document and component CSS with a bound slider', async () => {
    const document = await compileExample('author');
    expect(document.capabilities?.styles[0].text).toContain('h1');
    expect(Object.values(document.capabilities?.componentStyles ?? {})).toEqual([
      'max-width: 24rem; border-inline-start: 4px solid #0f766e; padding-inline-start: 1rem',
    ]);
    expect(document.bindings.copies.initial).toBe(2);
  });

  it('keeps JavaScript and extended HTML behind their own switches', async () => {
    expect((await compileExample('author')).capabilities?.scripts).toEqual([]);
    const scripted = await compileExample('author', { enableJavaScript: true });
    expect(scripted.capabilities?.scripts[0].text).toContain('rmd.handleAction');
    expect(scripted.capabilities?.actionTargets['stamp-card']).toBeDefined();
    expect(scripted.bindings.stamps.initial).toBe(1);

    expect(flatten((await compileExample('author')).nodes).some(node => node.type === 'extendedHtml')).toBe(false);
    const extended = await compileExample('author', { enableExtendedHtml: true });
    expect(flatten(extended.nodes).filter(node => node.type === 'extendedHtml')).toHaveLength(2);
    expect(extended.bindings.reminder.initial).toBe(false);
  });
});
