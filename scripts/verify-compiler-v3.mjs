import { readFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { openDeveloperCard, openWorkbench, replaceWorkbenchSource, viewModeButton } from './workbench-ui.mjs';
import { readEditorSource, selectEditorRange } from './editor-probe.mjs';

const server = process.env.DEMO_URL ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } });
const baseURL = process.env.DEMO_URL ?? server.resolvedUrls.local[0];
const errors = [];
const draftSource = readFileSync(new URL('../content/examples/capabilities/sci-fi-theme/en.reactive.md', import.meta.url), 'utf8')
  .replace(/\r\n?/g, '\n') + '\n\nUnsaved local revision.';
let browser;

async function workbench(example, backend, { width = 1440, blockWasm = false, corrupt = false, workerFailure, draft = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 920 } });
  page.on('pageerror', error => errors.push(error.message));
  if (blockWasm) {
    await page.route('**/local-compile-worker-v3-*.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': "script-src 'self'" } });
    });
  }
  if (corrupt) await page.route('**/*.rmdc', route => route.fulfill({ body: 'invalid artifact' }));
  if (workerFailure === 'script') {
    await page.route('**/local-compile-worker-v3-*.js', route => route.abort());
  }
  await page.addInitScript(({ draft, workerFailure, blockWasm }) => {
    if (workerFailure && blockWasm) window.WebAssembly = undefined;
    if (draft) localStorage.setItem('reactive-md:local:source:en:sci-fi-theme', draft);
    window.compiles = [];
    const times = window.renderTimes = {};
    const observer = new MutationObserver(() => {
      if (times.documentDom === undefined && document.querySelector('.preview-stage .local-document h1')) {
        times.documentDom = performance.now();
        requestAnimationFrame(() => { times.documentFrame = performance.now(); });
      }
      const slider = document.querySelector('.preview-stage .local-document [role="slider"]');
      if (slider) {
        times.controlDom ??= performance.now();
        if (slider.getAttribute('aria-valuenow') === '3') {
          times.firstInteraction = performance.now();
          observer.disconnect();
        }
      }
    });
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-valuenow'] });
    if (workerFailure === 'missing') {
      window.Worker = undefined;
      return;
    }
    window.Worker = class extends Worker {
      constructor(url, options) {
        super(url, options);
        if (!String(url).includes('local-compile-worker')) return;
        const sent = new Map();
        const pendingAnalysis = new Map();
        const post = this.postMessage.bind(this);
        this.postMessage = (message, ...args) => {
          if (typeof message.id === 'number') sent.set(message.id, performance.now());
          return post(message, ...args);
        };
        this.addEventListener('message', ({ data }) => {
          if (data.kind === 'author-analysis') {
            const preview = pendingAnalysis.get(data.id);
            if (preview && preview.revision === data.revision && preview.documentId === data.documentId) {
              preview.analysis = Boolean(data.analysis);
              pendingAnalysis.delete(data.id);
            }
            return;
          }
          if (!data.metrics) return;
          const compile = {
            revision: data.revision, documentId: data.documentId,
            backend: data.metrics.backend,
            route: data.metrics.route,
            fallback: data.metrics.fallbackReason,
            restored: data.metrics.precompiledMs !== undefined,
            analysis: Boolean(data.analysis),
            patch: Boolean(data.patch),
            time: performance.now(),
            roundTrip: performance.now() - sent.get(data.id),
            compileMs: data.metrics.compileMs, precompiledMs: data.metrics.precompiledMs,
          };
          window.compiles.push(compile);
          if (data.analysisPending) pendingAnalysis.set(data.id, compile);
        });
      }
    };
  }, { draft: draft ? draftSource : undefined, workerFailure, blockWasm });
  const url = new URL(baseURL);
  url.searchParams.set('example', example);
  if (backend === 'v2') url.searchParams.set('compiler', 'v2');
  else url.searchParams.delete('compiler');
  await openWorkbench(page, url.href);
  await expect(page.locator('.local-document')).toBeVisible();
  if (workerFailure) expect(await page.evaluate(() => window.compiles.length)).toBe(0);
  else await expect.poll(() => page.evaluate(() => window.compiles[0]?.backend)).toBe(blockWasm ? 'v2' : backend);
  if (draft) await expect(page.locator('.preview-stage')).toContainText('Unsaved local revision.');
  return page;
}

// Time the editor transaction up to the DOM commit. Waiting for the next frame
// between inputs lets the browser paint without adding a polling interval.
async function editHeading(page, backend) {
  await viewModeButton(page, 'split').click();
  const editor = page.locator('#source-editor');
  await expect(editor).toBeVisible();
  await expect(page.locator('.preview-stage')).toHaveAttribute('aria-busy', 'false');
  const { times, frames } = await editor.evaluate(async element => {
    const view = window.rmdEditorProbe.view(element);
    const article = document.querySelector('.preview-stage .local-document');
    const heading = view.state.doc.toString().indexOf('Orbital outpost planner');
    if (heading < 0) throw new Error('Missing heading in the source');
    const times = [], frames = [];
    for (let i = 0; i <= 20; i++) {
      const label = 'Orbit' + i + '🚀';
      await new Promise(resolve => requestAnimationFrame(resolve));
      const start = performance.now();
      await new Promise((resolve, reject) => {
        const observer = new MutationObserver(() => {
          if (!article.textContent.includes(label)) return;
          observer.disconnect();
          clearTimeout(timeout);
          times.push(performance.now() - start);
          resolve();
        });
        const timeout = setTimeout(() => {
          observer.disconnect();
          reject(new Error('Missing preview commit for ' + label));
        }, 5000);
        observer.observe(article, { subtree: true, childList: true, characterData: true });
        view.dispatch({ changes: { from: heading, to: view.state.doc.lineAt(heading).to, insert: label } });
      });
      await new Promise(resolve => requestAnimationFrame(resolve));
      frames.push(performance.now() - start);
    }
    return { times, frames };
  });
  const messages = await page.evaluate(() => window.compiles);
  expect(messages[0].restored).toBe(true);
  expect(messages.some(message => message.patch && message.analysis)).toBe(true);
  expect(messages.at(-1)).toMatchObject({ backend, restored: false });
  const [first, ...samples] = times;
  return { first, samples, firstFrame: frames[0], frames: frames.slice(1) };
}

async function benchmark(rounds) {
  const groups = {};
  for (let i = 0; i < rounds; i++) {
    for (const backend of i % 2 ? ['v3', 'v2'] : ['v2', 'v3']) {
      for (const draft of i % 2 ? [true, false] : [false, true]) {
        const page = await workbench('sci-fi-theme', backend, { draft });
        const first = await page.evaluate(() => window.compiles[0]);
        expect(first.restored).toBe(!draft);
        const slider = page.getByRole('slider', { name: 'People', exact: true });
        await slider.press('ArrowRight');
        await expect(slider).toHaveAttribute('aria-valuenow', '3');
        const timings = await page.evaluate(() => {
          const resource = performance.getEntriesByType('resource').find(item => item.name.includes('local-compile-worker'));
          const fcp = performance.getEntriesByName('first-contentful-paint')[0];
          return { ...window.renderTimes, workerResource: resource?.duration, shellFcp: fcp?.startTime };
        });
        const name = backend + (draft ? '-source' : '-precompiled');
        const group = groups[name] ??= {};
        const add = (key, value) => { if (Number.isFinite(value)) (group[key] ??= []).push(value); };
        for (const [key, value] of Object.entries(timings)) add(key, value);
        add('workerRoundTrip', first.roundTrip);
        add('compile', first.compileMs);
        add('readArtifact', first.precompiledMs);
        add('navigationToResult', first.time);
        if (!draft) {
          const edits = await editHeading(page, backend);
          add('firstEditDom', edits.first);
          add('firstEditFrame', edits.firstFrame);
          for (const value of edits.samples) add('steadyEditDom', value);
          for (const value of edits.frames) add('steadyEditFrame', value);
        }
        await page.close();
      }
    }
  }
  for (const [name, entries] of Object.entries(groups)) {
    const summary = {};
    for (const [field, values] of Object.entries(entries)) {
      const sorted = values.toSorted((a, b) => a - b);
      summary[field] = [0.5, 0.95].map(q => +sorted[Math.ceil(sorted.length * q) - 1].toFixed(2));
    }
    console.log(JSON.stringify({ name, rounds, summary, ...(process.env.RMD_V3_RAW && { samples: entries }) }));
  }
}

try {
  browser = await chromium.launch({ headless: true });
  for (const backend of ['v2', 'v3']) {
    const page = await workbench('sci-fi-theme', backend);
    const slider = page.getByRole('slider', { name: 'People', exact: true });
    await slider.press('ArrowRight');
    await editHeading(page, backend);
    await expect(slider).toHaveAttribute('aria-valuenow', '3');
    if (backend === 'v2') {
      expect(page.workers().some(worker => worker.url().includes('local-compile-worker-v3'))).toBe(false);
    } else {
      let source = await readEditorSource(page);
      const card = await openDeveloperCard(page, 'Compiler');
      for (const next of ['v2', 'v3']) {
        await card.getByRole('button', { name: next.toUpperCase(), exact: true }).click();
        await expect.poll(() => page.evaluate(() => window.compiles.at(-1).backend)).toBe(next);
        expect(new URL(page.url()).searchParams.get('compiler')).toBe(next === 'v2' ? 'v2' : null);
        expect(await readEditorSource(page)).toBe(source);
        await expect(slider).toHaveAttribute('aria-valuenow', '3');
        const marker = 'Checked with ' + next.toUpperCase();
        source = source.replace(/Orbit20🚀|Checked with V2/, marker);
        await replaceWorkbenchSource(page, source);
        await expect(page.locator('.preview-stage h1').first()).toHaveText(marker);
        await expect(slider).toHaveAttribute('aria-valuenow', '3');
        expect(await page.evaluate(() => window.compiles.at(-1).backend)).toBe(next);
      }
      await replaceWorkbenchSource(page, '# Minimal\n\nline one\nline two');
      await card.getByRole('button', { name: 'Minimal', exact: true }).click();
      const preview = page.locator('.preview-stage');
      await expect(preview).toContainText('Minimal');
      await expect(preview.locator('p br')).toHaveCount(1);
      await card.getByRole('switch', { name: /Markdown line breaks/ }).click();
      await expect(preview.locator('p br')).toHaveCount(0);
      await expect(await openDeveloperCard(page, 'Runtime')).toContainText('V3');
    }
    await page.close();
  }

  for (const [workerFailure, backend, blockWasm] of [
    ['missing', 'v3', false], ['script', 'v3', false], ['missing', 'v3', true], ['missing', 'v2', false],
  ]) {
    const page = await workbench('sci-fi-theme', backend, { workerFailure, blockWasm });
    await viewModeButton(page, 'split').click();
    await replaceWorkbenchSource(page, '# No Worker\n\n<slider bind="n" label="Fallback" initial="2">\n\nValue: {{ n }}');
    const slider = page.getByRole('slider', { name: 'Fallback', exact: true });
    await slider.press('ArrowRight');
    await expect(page.locator('.preview-stage')).toContainText('Value: 3');
    const runtime = await openDeveloperCard(page, 'Runtime');
    await expect(runtime).toContainText(blockWasm ? 'V2' : backend.toUpperCase());
    if (blockWasm) await expect(runtime).toContainText('wasm-load');
    await page.close();
  }
  const games = await workbench('games', 'v3');
  await viewModeButton(games, 'split').click();
  const board = games.locator('[data-tetris]');
  await games.locator('[data-tetris-drop]').click();
  await expect(board).toHaveAttribute('data-tetris-moves', /[1-9]/);
  const original = await board.elementHandle();
  const source = await readEditorSource(games);
  const position = source.indexOf('Games') + 'Games'.length;
  await selectEditorRange(games, position);
  const cdp = await games.context().newCDPSession(games);
  await cdp.send('Input.imeSetComposition', { text: 'you', selectionStart: 3, selectionEnd: 3 });
  await cdp.send('Input.insertText', { text: '游戏' });
  await games.keyboard.insertText('🎮');
  await games.keyboard.type('12345');
  await expect(games.locator('.preview-stage')).toContainText('Games游戏🎮12345');
  await expect(games.locator('#source-editor')).toBeFocused();
  await games.keyboard.press('Control+z');
  await expect(games.locator('.preview-stage')).not.toContainText('Games游戏🎮12345');
  await games.keyboard.press('Control+Shift+z');
  await expect(games.locator('.preview-stage')).toContainText('Games游戏🎮12345');
  expect(await board.evaluate((element, before) => element === before, original)).toBe(true);
  await expect(board).toHaveAttribute('data-tetris-moves', /[1-9]/);
  await games.close();

  for (const blockWasm of [false, true]) {
    const page = await workbench('sci-fi-theme', 'v3', { width: 390, corrupt: true, blockWasm });
    const first = await page.evaluate(() => window.compiles[0]);
    expect(first.restored).toBe(false);
    expect(first.route).toBe(blockWasm ? 'js' : 'rust-blocks');
    if (blockWasm) expect(first.fallback).toBe('wasm-load');
    await expect(page.getByRole('slider', { name: 'People', exact: true })).toBeVisible();
    await page.close();
  }
  const rounds = Number(process.env.RMD_V3_BROWSER_ROUNDS ?? 0);
  expect(Number.isSafeInteger(rounds) && rounds >= 0).toBe(true);
  if (rounds) await benchmark(rounds);
  expect(errors).toEqual([]);
  console.log('PASS static Worker selection, precompiled source, edits, game identity, minimal mode and CSP fallback');
} finally {
  await browser?.close();
  await server?.close();
}
