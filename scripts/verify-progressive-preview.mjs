// Run against a production build: npm run build && node scripts/verify-progressive-preview.mjs
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clickWorkbenchAction } from './workbench-ui.mjs';

const server = process.env.DEMO_URL ? null : await preview({
  configFile: false, preview: { host: '127.0.0.1', port: 0 }, build: { outDir: 'dist' },
});
const url = process.env.DEMO_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
const source = [
  '# Budget {{ total }}',
  '<computed name="total" value="{{ first + last }}">',
  '<slider bind="first" label="First" initial="3" min="0" max="10">',
  '[Jump to end](#end)',
  ...Array.from({ length: 180 }, (_, i) => [
    '## Topic ' + i, 'Value {{ first }} appears here.',
    '<slider bind="row' + i + '" label="Row ' + i + '" initial="2" min="0" max="8">',
    '**Note:** {{ row' + i + ' + last }}',
  ].join('\n\n')),
  '## End', '<panel title="Late control">\n<slider bind="last" label="Last" initial="4" min="0" max="10">\n</panel>',
].join('\n\n');
const errors = [];
const watch = page => page.on('pageerror', e => errors.push(e.message));

try {
  for (const scenario of ['normal', 'early-input', 'print', 'blocked', 'no-worker']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 850 }, locale: 'en-US' });
    watch(page);
    if (scenario === 'blocked') await page.route('**/local-compile-worker-*.js', r => r.abort());
    await page.addInitScript(({ scenario, source }) => {
      if (scenario === 'no-worker') window.Worker = undefined;
      localStorage.setItem('reactive-md:local:source:en:welcome', source);
      new MutationObserver((_, observer) => {
        const root = document.querySelector('.preview-stage > .local-document');
        if (!root?.querySelector('[role=slider]')) return;
        observer.disconnect();
        window.firstControl = root.querySelector('[role="slider"]');
        window.initialTitle = root.querySelector('h1')?.textContent;
        window.initialCount = root.querySelectorAll('[role="slider"]').length;
        if (scenario === 'early-input') {
          // Dispatch before the deferred roots can mount. Check the value again
          // after the transition, not only that the input node survived.
          window.firstControl.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true,
          }));
        }
        if (scenario === 'print') {
          window.dispatchEvent(new Event('beforeprint'));
          window.printCount = root.querySelectorAll('[role="slider"]').length;
        }
      }).observe(document, { childList: true, subtree: true });
    }, { source, scenario });
    await page.goto(new URL('/?intro=0&example=welcome', url).href);
    const article = page.locator('.preview-stage > .local-document');
    await expect(article.locator('[role="slider"]')).toHaveCount(182, { timeout: 12000 });
    await expect(article.locator('[data-rmd-deferred]')).toHaveCount(0);
    const info = await article.evaluate(root => ({
      kept: window.firstControl === root.querySelector('[role="slider"]'), title: window.initialTitle,
      initial: window.initialCount, print: window.printCount,
    }));
    expect(info.kept).toBe(true);
    expect(info.title.trim()).toBe('Budget 7');
    expect(info.initial).toBeGreaterThan(1);
    if (scenario === 'normal' || scenario === 'early-input' || scenario === 'print') expect(info.initial).toBeLessThan(182);
    else expect(info.initial).toBe(182);
    if (scenario === 'print') expect(info.print).toBe(182);
    if (scenario !== 'early-input') {
      await article.getByRole('slider', { name: 'First', exact: true }).press('ArrowRight');
    }
    await expect(article.locator('h1')).toHaveText('Budget 8');
    const last = article.getByRole('slider', { name: 'Last', exact: true });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await last.press('ArrowRight');
    await expect(article.locator('h1')).toHaveText('Budget 9');
    if (scenario === 'normal') {
      await clickWorkbenchAction(page, /^Export/);
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const download = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'Export HTML', exact: true }).click();
      const file = resolve('artifacts/progressive-export.html');
      await mkdir('artifacts', { recursive: true });
      await (await download).saveAs(file);
      for (const javaScriptEnabled of [false, true]) {
        const exported = await browser.newPage({ javaScriptEnabled, offline: true });
        watch(exported);
        const remote = [];
        exported.on('request', req => { if (/^https?:/.test(req.url())) remote.push(req.url()); });
        await exported.goto(pathToFileURL(file).href);
        await expect(exported.getByRole('heading', { name: 'End', exact: true })).toBeAttached();
        if (javaScriptEnabled) {
          await exported.getByRole('slider', { name: 'First', exact: true }).press('ArrowRight');
          await expect(exported.locator('.local-document h1')).toHaveText('Budget 8');
        }
        expect(remote).toEqual([]);
        await exported.close();
      }
    }
    await page.close();
    console.log('PASS', scenario, info);
  }
  expect(errors).toEqual([]);
} finally {
  await browser.close();
  await server?.close();
}
