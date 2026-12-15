// Run after npm run build. Positions and fixtures are set through the public
// editor probe; all measured insertions, replacements and undos are trusted keys.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { dirname, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { origin, servePreview } from './preview-host.mjs';
import { installEditorProbe, readEditorSource, selectEditorRange } from './editor-probe.mjs';
import { productionBuild, sha } from './preview-evidence.mjs';

const dist = resolve(process.env.PREVIEW_DIST || 'dist');
const output = process.env.PREVIEW_REPORT || 'artifacts/preview-interactions.json';
const report = { build: productionBuild(dist, false), measured: 'desktop browser automation; no native OS IME or phone',
  tests: [], failures: [] };
const source = [
  '# Field notes', 'Alpha Bravo', 'Charlie Delta',
  '| Name | Gain |\n| --- | --- |\n| State | 1 |',
  '<slider bind="gain" label="Gain" initial="2" min="0" max="10">',
  'Result {{ gain * 3 }}.',
].join('\n\n');
const start = source.indexOf('Alpha'), end = start + 'Alpha Bravo'.length;
const positions = { start, middle: start + 3, end, boundary: end + 1 };
const keys = { x: 'x', Space: ' ', Enter: '\n', '|': '|' };
const engines = { chromium, firefox, webkit };
mkdirSync(dirname(output), { recursive: true });
function save() { writeFileSync(output, JSON.stringify(report, null, 2)); }

async function exercise(browser, name, fallback) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 }, serviceWorkers: 'block', locale: 'en-US' });
  const record = { name, version: browser.version(), fallback, source: sha(source), cases: [], errors: [] };
  report.tests.push(record);
  try {
    await servePreview(context, dist);
    const page = await context.newPage();
    page.on('pageerror', e => record.errors.push(e.message));
    await page.addInitScript(disabled => {
      const test = window.previewCheck = { count: 0, analysisFrames: 0, backends: {}, keys: 0, compositions: [], workers: [] };
      document.addEventListener('keydown', e => { if (e.isTrusted) test.keys++; }, true);
      for (const type of ['compositionstart', 'compositionupdate', 'compositionend']) {
        document.addEventListener(type, e => test.compositions.push([type, e.data, e.isTrusted]), true);
      }
      if (disabled) {
        window.Worker = undefined;
        window.WebAssembly = undefined;
        return;
      }
      window.Worker = class extends Worker {
        constructor(url, ...args) {
          super(url, ...args);
          const file = new URL(url, location.href).pathname.split('/').at(-1);
          test.workers.push(file);
          if (!file.includes('local-compile-worker')) return;
          this.addEventListener('message', ({ data }) => {
            if (typeof data?.id !== 'number') return;
            // A split authoring reply carries the same id, but no compile
            // metrics. It must neither satisfy ready() nor erase the backend.
            if (data.kind === 'author-analysis') {
              test.analysisFrames++;
              return;
            }
            const backend = data.metrics?.backend;
            test.count++;
            test.backends[backend] = (test.backends[backend] ?? 0) + 1;
            test.last = { id: data.id, revision: data.revision, documentId: data.documentId, backend };
          });
        }
      };
    }, fallback);
    await page.goto(origin + '/?example=sci-fi-theme&intro=0');
    await installEditorProbe(page);
    await page.locator('.preview-stage .local-document h1').waitFor();
    await page.locator('[data-editor-view-option="split"]:visible').first().click();
    await page.locator('#source-editor').waitFor();
    const read = () => readEditorSource(page);
    const select = (from, to = from) => selectEditorRange(page, from, to);
    const replies = () => page.evaluate(() => window.previewCheck.count);
    const ready = async (text, old, failure = false) => {
      await page.waitForFunction(({ text, old, failure, fallback }) => {
        const check = window.previewCheck;
        const stage = document.querySelector('.preview-stage');
        if (!stage || stage.getAttribute('aria-busy') !== 'false' || (!fallback && check.count <= old)) return false;
        const error = !!stage.querySelector('.preview-error');
        if (failure !== error) return false;
        const preview = stage.querySelector('.local-document');
        if (!failure && !preview?.textContent.includes(text)) return false;
        return true;
      }, { text, old, failure, fallback }, { timeout: 8000 });
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
    };
    const before = await replies();
    await page.evaluate(src => {
      const editor = window.rmdEditorProbe.view(document.querySelector('#source-editor'));
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: src } });
    }, source);
    await ready('Result 6.', before);
    await page.evaluate(() => {
      const stage = document.querySelector('.preview-stage');
      const check = window.previewCheck;
      check.dom = [];
      let key;
      document.addEventListener('keydown', event => {
        if (!event.isTrusted || ['Control', 'Shift', 'Meta'].includes(event.key)) return;
        key = { key: event.key, start: event.timeStamp, pending: false };
      }, true);
      new MutationObserver(records => {
        if (!key) return;
        if (stage.getAttribute('aria-busy') === 'true') { key.pending = true; return; }
        if (!key.pending && !records.some(r => r.oldValue === 'true')) return;
        check.dom.push({ key: key.key, ms: performance.now() - key.start, revision: check.last?.revision });
        key = undefined;
      }).observe(stage, { attributes: true, attributeFilter: ['aria-busy'], attributeOldValue: true });
    });
    const snapshot = () => page.evaluate(() => {
      const view = document.querySelector('.preview-stage .local-document');
      return { text: view.textContent, locations: Array.from(view.querySelectorAll('[data-rmd-source-start]'),
        el => [el.dataset.rmdSourceType, el.dataset.rmdSourceStart, el.dataset.rmdSourceEnd]) };
    });
    const original = await snapshot();
    const edit = async (label, from, to, key, insert, validText, error = false) => {
      await select(from, to);
      let old = await replies();
      await page.keyboard.press(key);
      const expected = source.slice(0, from) + insert + source.slice(to);
      await ready(validText, old, error);
      assert.equal(await read(), expected, label + ': source');
      const edited = await snapshot();
      if (!error) {
        assert.ok(edited.text.includes(validText), label + ': preview');
        if (label === 'cell-replacement') assert.equal(await page.locator('.local-document tbody td').first().textContent(), 'v');
        if (label === 'table-divider') assert.equal(await page.locator('.local-document tbody td').first().textContent(), 'St');
        if (label === 'cross-block') {
          assert.equal(await page.locator('.local-document p').first().textContent(), 'k');
          assert.ok(!edited.text.includes('Charlie Delta'));
        }
        assert.ok(edited.locations.length > 0, label + ': missing source map');
        for (const [, start, end] of edited.locations) assert.ok(+start >= 0 && +start <= +end && +end <= expected.length);
      }
      old = await replies();
      await page.keyboard.press('Control+z');
      await ready('Result 6.', old);
      assert.equal(await read(), source, label + ': undo source');
      assert.deepEqual(await snapshot(), original, label + ': undo view and ranges');
      record.cases.push({ label, key, expectedSource: sha(expected), preview: sha(edited.text), error, undo: true });
    };
    for (const [position, from] of Object.entries(positions)) {
      for (const [key, insert] of Object.entries(keys)) {
        const text = (source.slice(start, from) + insert + source.slice(from, end)).replaceAll('\n', '').trim();
        await edit(position + '-' + key, from, from, key, insert, text);
      }
    }
    const firstCell = source.indexOf('State');
    await edit('cell-replacement', firstCell, firstCell + 5, 'v', 'v', 'v');
    await edit('table-divider', firstCell + 2, firstCell + 2, '|', '|', 'St');
    await edit('cross-block', start, source.indexOf('Delta') + 5, 'k', 'k', 'k');
    const number = source.indexOf('* 3') + 2;
    await edit('expression-value', number, number + 1, '7', '7', 'Result 14.');
    await edit('temporary-error', number, number + 1, '+', '+', '', true);
    if (name === 'chromium' && !fallback) {
      const cdp = await context.newCDPSession(page);
      await select(start, start + 5);
      const old = await replies();
      for (const text of ['zhong', 'zhongwen']) await cdp.send('Input.imeSetComposition', {
        text, selectionStart: text.length, selectionEnd: text.length,
      });
      await cdp.send('Input.insertText', { text: '中文' });
      await ready('中文 Bravo', old);
      assert.equal(await read(), source.replace('Alpha', '中文'));
      const composition = await page.evaluate(() => window.previewCheck.compositions);
      record.composition = composition;
      for (const event of ['compositionstart', 'compositionupdate']) {
        assert.ok(composition.some(([type, , trusted]) => type === event && trusted), 'Missing ' + event + JSON.stringify(composition));
      }
      // Chromium can report the CDP commit's compositionend as untrusted.
      // Retain that flag, and verify both the commit and a subsequent real key.
      assert.ok(composition.some(([type, text]) => type === 'compositionend' && text === '中文'));
      await page.waitForFunction(() => !window.rmdEditorProbe.view(document.querySelector('#source-editor')).composing);
      const previous = await replies();
      await page.keyboard.press('x');
      await ready('中文x Bravo', previous);
      assert.equal(await read(), source.replace('Alpha', '中文x'));
      record.cases.push({ label: 'cdp-chinese-composition', composition, nativeIME: false, nextKey: 'x' });
      await cdp.detach();
    }
    record.input = await page.evaluate(() => window.previewCheck);
    record.paint = null;
    record.presented = null;
    record.timing = 'Trusted key to settled preview; no per-key compositor trace in this correctness suite.';
    assert.ok(record.input.keys >= 42);
    if (fallback) {
      assert.equal(record.input.count, 0);
      assert.equal(record.input.analysisFrames, 0);
    } else {
      assert.equal(record.input.last?.backend, 'v3');
      assert.deepEqual(record.input.backends, { v3: record.input.count });
    }
    assert.deepEqual(record.errors, []);
    console.log(name, fallback ? 'no Worker / no Wasm' : 'V3 Worker', record.cases.length, 'passed');
  } finally { await context.close(); save(); }
}

for (const name of (process.env.PREVIEW_ENGINES || 'chromium,firefox,webkit').split(',')) {
  const browser = await engines[name].launch({ headless: true,
    ...(name === 'chromium' && process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
  try {
    for (const fallback of [false, true]) {
      try { await exercise(browser, name, fallback); }
      catch (error) {
        report.failures.push({ name, fallback, error: error.stack });
        console.error(name, fallback, error);
        save();
      }
    }
  } finally { await browser.close(); }
}
assert.deepEqual(report.failures, []);
