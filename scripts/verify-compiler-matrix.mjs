import assert from 'node:assert/strict';
import { glob, readFile, readdir } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

// Compare the actual production workers with identical input and the exact
// serializable component configuration emitted by the Playground.
const docs = [];
for await (const file of glob('content/examples/*/*/{zh,en}.reactive.md')) {
  docs.push({ id: 'example:' + basename(dirname(file)) + ':' + basename(file).slice(0, 2),
    source: (await readFile(file, 'utf8')).replace(/\r\n?/g, '\n') });
}
assert.ok(docs.length > 0 && new Set(docs.map(doc => doc.id)).size === docs.length);
const files = await readdir('dist/assets');
const workers = [/^local-compile-worker-(?!v3-).*\.js$/, /^local-compile-worker-v3-.*\.js$/].map(pattern => {
  const selected = files.filter(name => pattern.test(name));
  assert.equal(selected.length, 1, 'Expected a production compiler worker: ' + pattern);
  return '/assets/' + selected[0];
});
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = new URL(server.resolvedUrls.local[0]).origin;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url, ...args) { super(url, ...args); this.compile = String(url).includes('local-compile-worker-v3-'); }
      postMessage(data, ...args) {
        if (this.compile && data.options && typeof data.source === 'string') window.workbenchOptions = structuredClone(data.options);
        return super.postMessage(data, ...args);
      }
    };
  });
  await page.goto(origin + '/?example=sci-fi-theme&intro=0');
  await page.waitForFunction(() => window.workbenchOptions?.config && document.querySelector('.preview-stage .local-document'));
  const results = await page.evaluate(async ({ docs, workers }) => {
    const [js, wasm] = workers.map(path => new Worker(path, { type: 'module' }));
    const options = window.workbenchOptions;
    const run = (worker, doc, id) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout: ' + doc.id)), 10000);
      worker.onmessage = ({ data }) => {
        if (data?.kind === 'rmd-demo:code-hints') return;
        clearTimeout(timer);
        if (!data.ok || !data.result || data.id !== id) return reject(new Error('Invalid full response for ' + doc.id));
        resolve({ result: data.result, analysis: data.analysis, backend: data.incremental?.backend,
          route: data.incremental?.route, metric: data.metrics?.route,
          fallbackCodeUnits: data.metrics?.fallbackCodeUnits, hit: data.metrics?.precompiledMs !== undefined });
      };
      worker.onerror = error => reject(new Error(error.message));
      worker.postMessage({ id, documentId: doc.id, revision: 1, protocol: 'patch-v1',
        source: doc.source, options, includeAuthorAnalysis: true });
    });
    const rows = [];
    try {
      for (const [index, doc] of docs.entries()) {
        // A distinct, non-manifest ID forces compilation without altering the source.
        const fresh = { ...doc, id: 'unpublished:' + doc.id };
        const [reference, candidate] = await Promise.all([run(js, fresh, index + 1), run(wasm, fresh, index + 1)]);
        const restored = await run(wasm, doc, docs.length + index + 1);
        rows.push({ id: doc.id, reference, candidate, restored });
      }
    } finally { js.terminate(); wasm.terminate(); }
    return rows;
  }, { docs, workers });
  const counts = { total: 0, 'rust-blocks': 0, 'rust-hybrid': 0, 'rust-index': 0, js: 0, restored: 0, diagnostics: 0 };
  const sources = new Map(docs.map(doc => [doc.id, doc.source]));
  for (const { id, reference, candidate, restored } of results) {
    assert.ok(!reference.hit && !candidate.hit, id);
    assert.equal(reference.backend, 'v2', id);
    assert.equal(candidate.backend, 'v3', id);
    assert.deepEqual(candidate.result, reference.result, 'IR: ' + id);
    assert.deepEqual(candidate.analysis, reference.analysis, 'Analysis: ' + id);
    assert.deepEqual(restored.result, reference.result, 'Restored IR: ' + id);
    assert.deepEqual(restored.analysis, reference.analysis, 'Restored analysis: ' + id);
    assert.equal(restored.hit, reference.result.ok, 'Precompiled coverage: ' + id);
    assert.equal(restored.route, restored.metric, id);
    assert.equal(restored.route, restored.hit ? 'precompiled' : candidate.route, id);
    assert.ok(['rust-blocks', 'rust-hybrid', 'rust-index', 'js'].includes(candidate.route), id);
    if (candidate.route === 'rust-hybrid' && candidate.fallbackCodeUnits !== undefined) {
      assert.ok(candidate.fallbackCodeUnits > 0 && candidate.fallbackCodeUnits < sources.get(id).length,
        'Hybrid syntax must retain part of the document: ' + id);
    }
    counts.total++;
    counts[candidate.route]++;
    counts[restored.hit ? 'restored' : 'diagnostics']++;
  }
  console.log('PASS real Demo production Worker parity, author analysis and trusted .rmdc:', counts);
} finally {
  await browser?.close();
  await server.close();
}
