import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { openWorkbench, replaceWorkbenchSource, viewModeButton } from './workbench-ui.mjs';

const mode = 'v3-plugins';
const outDir = 'artifacts/v3-plugins';
await build({ mode, logLevel: 'error', build: {
  outDir, rolldownOptions: { input: { editor: 'scripts/fixtures/editor-v3.html' } },
} });
const server = await preview({ mode, build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
const base = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.workers = [];
    window.Worker = class extends Worker {
      constructor(url, options) {
        super(url, options);
        const stats = this.stats = { url: String(url), stopped: false, reports: [], requests: 0 };
        window.workers.push(stats);
        this.addEventListener('message', ({ data }) => {
          if (stats.url.includes('local-compile-worker')) {
            // The preview owns the compile metrics; its optional second
            // analysis frame is not an independent compile.
            if (typeof data?.id !== 'number' || data.kind === 'author-analysis') return;
            stats.reports.push({ id: data.id, backend: data.metrics?.backend });
            return;
          }
          if (!data.analysis) return;
          stats.reports.push({ backend: data.incremental?.backend,
            source: data.result?.document?.source, diagnostics: (data.result?.diagnostics ?? data.analysis.diagnostics).length });
        });
      }
      postMessage(message, ...args) {
        if (this.stats.url.includes('local-compile-worker') && typeof message.id === 'number') {
          this.stats.lastRequest = message.id;
          this.stats.requests++;
        }
        return super.postMessage(message, ...args);
      }
      terminate() { this.stats.stopped = true; return super.terminate(); }
    };
  });
  await page.goto(new URL('scripts/fixtures/editor-v3.html', base).href);
  const active = () => page.evaluate(() => window.workers.filter(w => !w.stopped && w.url.includes('analysis-')));
  await expect.poll(async () => (await active())[0]?.reports.at(-1)?.backend).toBe('v3');
  await page.evaluate(() => {
    const editor = window.fixture.editor;
    editor.focus({ start: 2, end: 10 });
    editor.insertText('中文');
    editor.insertText('🚀');
    for (const letter of '123456') editor.insertText(letter);
  });
  const value = await page.evaluate(() => window.fixture.editor.getSource());
  expect(value).toContain('中文🚀123456');
  expect(await page.evaluate(() => window.fixture.editor.getSelection())).toEqual({ start: 12, end: 12 });
  await page.evaluate(() => window.fixture.switchDocument('b', '<sli'));
  await expect.poll(() => page.evaluate(() => window.fixture.editor.getSource())).toBe('<sli');
  await page.evaluate(() => window.fixture.editor.focus({ start: 4, end: 4 }));
  await page.keyboard.press('Control+Space');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText(/slider/i);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.fixture.switchDocument('c', 'Broken {{ missing }}'));
  await expect.poll(async () => (await active())[0]?.reports.at(-1)?.diagnostics).toBeGreaterThan(0);
  await page.evaluate(() => {
    window.fixture.switchDocument('d', 'Repaired {{ 1 + 2 }}');
    window.fixture.setBackend('v2');
  });
  await expect.poll(async () => (await active())[0]?.reports.at(-1)).toMatchObject({
    backend: 'v2', diagnostics: 0, source: 'Repaired {{ 1 + 2 }}',
  });
  await page.evaluate(() => window.fixture.dispose());
  await expect.poll(active).toHaveLength(0);
  console.log('PASS packed editor private V3 Worker: cursor, rapid input, completions, diagnostics, switch and cleanup');

  const url = new URL(base);
  url.searchParams.delete('compiler');
  url.searchParams.set('example', 'sci-fi-theme');
  await openWorkbench(page, url.href);
  await viewModeButton(page, 'split').click();
  const source = [
    '# SDK fixture', '', '<note title="Live Markdown">', '', '**Score** {{ score }}', '',
    '<rating bind="score" label="Rate this" max="5" initial="3">', '</note>', '',
    '<chart kind="bar" title="Bench places" y-label="Places">',
    '| Station | Places |', '| --- | ---: |', '| Bikes | 2 |', '| Electronics | {{ score }} |', '</chart>',
  ].join('\n');
  await replaceWorkbenchSource(page, source);
  const stage = page.locator('.preview-stage');
  await expect(stage.locator('[data-test-note] strong')).toHaveText('Score');
  const button = stage.getByRole('button', { name: 'Rate this', exact: true });
  await expect(button).toHaveText('3');
  const mark = stage.locator('[data-chart-mark][aria-label*="Electronics"]');
  await expect(mark).toHaveAttribute('aria-label', /Electronics: 3/);
  const count = () => page.evaluate(() => window.workers.reduce((n, w) => n + w.requests, 0));
  await expect.poll(() => page.evaluate(() => {
    const worker = window.workers.findLast(w => !w.stopped && w.url.includes('local-compile-worker'));
    return worker?.reports.findLast(report => report.id === worker.lastRequest)?.backend;
  })).toBe('v3');
  const before = await count();
  expect(before).toBeGreaterThan(0);
  await button.click();
  await button.click();
  await expect(stage.locator('[data-test-note] p')).toContainText('Score 5');
  await expect(mark).toHaveAttribute('aria-label', /Electronics: 5/);
  expect(await count()).toBe(before);
  await replaceWorkbenchSource(page, source.replace('Rate this', 'Updated rating'));
  await expect(stage.getByRole('button', { name: 'Updated rating' })).toHaveText('5');
  await replaceWorkbenchSource(page, source.replace('max="5"', 'max="4"'));
  await expect(button).toHaveText('3');
  await expect(mark).toHaveAttribute('aria-label', /Electronics: 3/);
  await replaceWorkbenchSource(page, source.replaceAll('score', 'stars'));
  await expect(button).toHaveText('3');
  await button.click();
  await expect(mark).toHaveAttribute('aria-label', /Electronics: 4/);
  expect(errors).toEqual([]);
  console.log('PASS real Demo V3 Worker: SDK rating, nested Markdown, chart, runtime-only updates and constraints');
} finally {
  await browser?.close();
  await server.close();
}
