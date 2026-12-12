// Run after npm run build. Exercise the built entry, not the dev transform.
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({
  configFile: false, preview: { host: '127.0.0.1', port: 0 },
  build: { outDir: process.env.BUILD_ROOT || 'dist' },
});
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });

try {
  const scenes = ['zh', 'draft', 'no-worker', 'legacy', 'stale', 'language', 'damaged', 'blocked', 'documents', 'inputs'];
  for (const scene of scenes) {
    const page = await browser.newPage({ locale: 'en-US' });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    if (scene === 'damaged') {
      await page.route('**/*.rmdc', route => route.fulfill({
        status: 200, body: 'stale', contentType: 'application/octet-stream',
      }));
    }
    if (scene === 'blocked') await page.route('**/local-compile-worker-*.js', route => route.abort());
    await page.addInitScript(scene => {
      const key = 'reactive-md:local:source:en:welcome';
      if (scene === 'zh') localStorage.setItem('reactive-md:language', 'zh');
      if (scene === 'draft') localStorage.setItem(key, '# User draft');
      if (scene === 'legacy') localStorage.setItem('reactive-md:local:source:welcome', '# Legacy draft');
      if (scene === 'documents') localStorage.setItem('reactive-md:documents:mode', 'documents');
      window.hints = 0;
      window.metrics = [];
      if (scene === 'no-worker') window.Worker = undefined;
      else window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', event => {
            if (event.data?.metrics) window.metrics.push(event.data.metrics);
          });
        }
        postMessage(data, ...rest) {
          if (data?.prefetchExample) {
            window.hints++;
            // Simulate a different tab writing after the early decision.
            if (scene === 'stale') localStorage.setItem(key, '# Newer draft');
            if (scene === 'language') localStorage.setItem('reactive-md:language', 'zh');
          }
          return super.postMessage(data, ...rest);
        }
      };
    }, scene);
    const url = new URL(server.resolvedUrls.local[0]);
    url.searchParams.set('intro', '0');
    if (scene !== 'documents') url.searchParams.set('example', scene === 'inputs' ? 'inputs' : 'welcome');
    await page.goto(url.href);
    const root = page.locator('.preview-stage > .local-document');
    const expected = {
      zh: '欢迎', language: '欢迎', draft: 'User draft', legacy: 'Legacy draft',
      stale: 'Newer draft', inputs: 'Intake form',
    };
    await expect(root.locator('h1').first()).toContainText(expected[scene] ?? 'Welcome to', { timeout: 8000 });
    const { hints, metrics } = await page.evaluate(() => ({ hints: window.hints, metrics: window.metrics }));
    expect(hints).toBe(['draft', 'legacy', 'documents', 'no-worker'].includes(scene) ? 0 : 1);
    if (['zh', 'language', 'documents', 'inputs'].includes(scene)) expect(metrics[0]?.precompiledMs).toBeDefined();
    if (['draft', 'legacy', 'stale', 'damaged'].includes(scene)) {
      expect(metrics[0]?.precompiledMs).toBeUndefined();
      expect(metrics[0]?.compileMs).toBeDefined();
    }
    if (scene === 'inputs') {
      await root.getByRole('textbox', { name: 'Visitor name', exact: true }).fill('Pilot');
      await expect(root).toContainText('Pilot arrives');
    }
    expect(errors).toEqual([]);
    console.log('PASS', scene);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
