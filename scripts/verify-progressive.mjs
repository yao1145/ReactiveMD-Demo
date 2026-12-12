import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clickWorkbenchAction } from './workbench-ui.mjs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const output = process.argv[2] ?? 'dist';
const baseline = process.argv.includes('--baseline');
const server = await preview({
  configFile: false, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 },
});
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?intro=0&example=welcome';
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined, headless: true });
const long = [
  '# Budget {{ total }}',
  '<computed name="total" value="{{ first + last }}">',
  '<slider bind="first" label="First" initial="3" min="0" max="10">',
  '[Jump to end](#end)',
  ...Array.from({ length: 180 }, (_, i) => [
    '## Topic ' + i, 'Value {{ first }} appears here.',
    '<slider bind="row' + i + '" label="Row ' + i + '" initial="2" min="0" max="8">',
    '**Note:** {{ row' + i + ' + last }}',
  ].join('\n\n')),
  '## End',
  '<panel title="Late control">\n<slider bind="last" label="Last" initial="4" min="0" max="10">\n</panel>',
].join('\n\n');

async function run(test, width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: 850 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if (test === 'corrupt') await context.route('**/*.rmdc', route => route.fulfill({ body: 'damaged' }));
  await page.addInitScript(({ draft, test }) => {
    if (draft) localStorage.setItem('reactive-md:local:source:en:welcome', draft);
    const record = window.probe = {};
    const Native = window.Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({ data }) => {
          if (!data?.result?.document || record.start !== undefined) return;
          record.start = performance.now();
          record.metrics = data.metrics;
        });
      }
    };
    if (test === 'no-worker') {
      window.Worker = undefined;
      record.start = performance.now();
    }
    new MutationObserver((_, observer) => {
      const article = document.querySelector('.preview-stage > .local-document');
      if (!article || !article.textContent.includes('Budget')) return;
      if (!record.first) {
        record.first = performance.now() - record.start;
        record.pending = article.hasAttribute('data-rmd-progressive');
        record.h1 = article.querySelector('h1')?.textContent;
        record.late = article.textContent.includes('Late control');
        record.initialCount = article.children.length;
        const control = article.querySelector('[role=slider],input[type=range]');
        record.control = control;
        record.interactive = !!control;
        requestAnimationFrame(() => { record.frame = performance.now() - record.start; });
        if (test === 'jump') article.querySelector('[data-rmd-deferred="608"]')?.scrollIntoView({block:'center'});
        if (test === 'anchor') article.querySelector('a[href^="#"]')?.click();
        if (test === 'print' || test === 'outline' || test === 'anchor') {
          if (test === 'print') window.dispatchEvent(new Event('beforeprint'));
          else if (test === 'outline') article.dispatchEvent(new Event('rmd:reveal'));
          record.flushed = article.textContent.includes('Topic 179') && !article.querySelector('[data-rmd-deferred]');
        }
      }
      if (test === 'jump' && article.hasAttribute('data-rmd-progressive') && article.textContent.includes('Topic 152')) {
        record.prioritized = true;
      }
      if (!article.hasAttribute('data-rmd-progressive')) {
        record.end = performance.now() - record.start;
        record.kept = record.control === article.querySelector('[role=slider],input[type=range]');
        delete record.control;
        observer.disconnect();
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-rmd-progressive'] });
  }, { draft: ['valid','corrupt'].includes(test) ? null : long, test });
  await page.goto(url);
  const article = page.locator('.preview-stage > .local-document');
  await expect(article).toBeVisible({timeout:15000});
  if (test === 'valid' || test === 'corrupt') {
    await expect(article).toContainText('Welcome to');
    const metrics = await page.evaluate(() => window.probe.metrics);
    console.log(test, metrics);
    expect(metrics?.precompiledMs !== undefined).toBe(test === 'valid');
  } else {
    const first = page.getByRole('slider', { name: 'First', exact: true });
    if (test === 'jump') await page.waitForFunction(() => window.probe.end, undefined, { timeout: 10000 });
    await first.focus({timeout:8000});
    await first.press('ArrowRight');
    await expect(article).toContainText('Budget 8');
    await page.waitForFunction(() => window.probe.end && window.probe.frame, undefined, { timeout: 10000 });
    const record = await page.evaluate(() => window.probe);
    console.log(test, width, JSON.stringify(record));
    expect(record.pending).toBe(!baseline);
    expect(record.kept).toBe(true);
    expect(record.late).toBe(true);
    expect(record.interactive).toBe(true);
    if (test === 'jump') expect(record.prioritized).toBe(true);
    expect(record.h1).toContain('Budget 7');
    expect(record.metrics?.precompiledMs).toBeUndefined();
    if (test === 'print' || test === 'outline' || test === 'anchor') expect(record.flushed).toBe(true);
    await expect(article).toContainText('Topic 179');
    await expect(page.getByRole('slider', { name: 'Last', exact: true })).toHaveCount(1);
    await expect(article.locator('[data-rmd-deferred]')).toHaveCount(0);
    expect(await article.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(3);
  }
  if (test === 'export') {
    await clickWorkbenchAction(page, 'Show source');
    await clickWorkbenchAction(page, /^Export/);
    const download = page.waitForEvent('download');
    await page.getByRole('dialog').getByRole('button', {name: 'Export HTML', exact: true}).click();
    await mkdir('artifacts', { recursive: true });
    const file = resolve('artifacts/progressive-export.html');
    await (await download).saveAs(file);
    for (const javaScriptEnabled of [false, true]) {
      const offline = await browser.newPage({ javaScriptEnabled });
      offline.on('pageerror', error => errors.push(error.message));
      offline.on('request', request => {
        if (/^https?:/.test(request.url())) errors.push(request.url());
      });
      await offline.goto(pathToFileURL(file).href);
      const document = offline.locator('.local-document');
      await expect(document).toContainText('Topic 179');
      await expect(document.locator('[data-rmd-deferred]')).toHaveCount(0);
      if (javaScriptEnabled) {
        const slider = offline.getByRole('slider', {name: 'Last', exact: true});
        await expect(slider).toBeVisible();
        const heading = document.locator('h1').first();
        const original = await heading.textContent();
        await slider.press('ArrowRight');
        await expect(heading).not.toHaveText(original);
      }
      await offline.close();
    }
    console.log('PASS full offline export, static and interactive');
  }
  expect(errors).toEqual([]);
  await context.close();
}

try {
  if (!baseline) {
    await run('valid');
    await run('corrupt');
    await run('print');
    await run('outline');
    await run('anchor');
    await run('jump');
    await run('no-worker');
    if (process.env.CHECK_EXPORT === '1') await run('export');
  }
  for (const width of [1440, 390]) for (let i = 0; i < Number(process.env.ROUNDS ?? 1); i++) await run('mount', width);
} finally {
  await browser.close();
  await server.close();
}
