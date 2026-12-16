import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

// Opening the developer panel already loads the public Editor API. Importing
// a file there should not require a second module fetch or an empty shell.
const server = process.env.DEMO_URL ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } });
const baseURL = process.env.DEMO_URL ?? server.resolvedUrls.local[0];
const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'msedge';
let hasHighlights = false;
try {
  import.meta.resolve('reactive-md/react/code-highlights');
  hasHighlights = true;
} catch (error) {
  if (error.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') throw error;
}
let browser;
try {
  browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }), headless: true });
  for (const blockGrammars of (hasHighlights ? [false, true] : [true])) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    let denied = 0;
    if (blockGrammars) {
      await context.route('**/assets/reactive-md-code-highlights-*.js', route => {
        denied++;
        return route.abort('failed');
      });
    }
    await verifyImport(await context.newPage(), blockGrammars);
    if (blockGrammars && hasHighlights) expect(denied).toBeGreaterThan(0);
    await context.close();
  }
  console.log('PASS direct and repeated imports, exact escaped text, ' + (hasHighlights ? 'transferred and fallback highlighting' : 'synchronous highlighting'));
} finally {
  await browser?.close();
  await server?.close();
}

async function verifyImport(page, blockGrammars) {
  const errors = [];
  const redundant = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.hintParts = [];
    const post = Worker.prototype.postMessage;
    const observed = new WeakSet();
    Worker.prototype.postMessage = function(message, ...rest) {
      if (!observed.has(this)) {
        observed.add(this);
        // The Demo consumes hint packets before the ordinary compiler listener.
        this.addEventListener('message', event => {
          if (event.data?.kind === 'rmd-demo:code-hints') window.hintParts.push(event.data.part);
        }, { capture: true });
      }
      if (message?.source?.startsWith?.('# First file')) {
        window.sentBeforeEditor ??= !document.querySelector('.cm-content');
      }
      return post.call(this, message, ...rest);
    };
  });
  await page.goto(new URL('/?intro=0', baseURL).href);
  await page.locator('.preview-stage .local-document h1').first().waitFor();
  await page.getByRole('tab', { name: /^(Developer tools|开发者工具)$/ }).click();
  const input = page.locator('input[type=file][accept*=".reactive.md"]');
  await input.waitFor({ state: 'attached' });
  page.on('request', request => {
    if (/\/workbench-editor-[^/]+\.js/.test(request.url())) redundant.push(request.url());
  });
  const article = page.locator('.preview-stage article.local-document');
  for (const heading of ['First file', 'Second file']) {
    const code = '~~~py\nprint("<tag>' + heading + '")\n~~~';
    const text = '# ' + heading + '\n\n' + Array.from({ length: 215 }, () => code).join('\n\n');
    await input.setInputFiles({ name: 'sample.reactive.md', mimeType: 'text/plain', buffer: Buffer.from(text) });
    await expect(article.locator('h1')).toHaveText(heading);
    await expect(article.locator('.md-code-block')).toHaveCount(215);
    await expect(article.locator('.md-code-block').last().locator('code')).toContainText('print("<tag>' + heading + '")');
    await expect(article.locator('.md-code-block .hljs-string')).toHaveCount(215);
    await expect(article.locator('tag')).toHaveCount(0);
    await expect(page.locator('.cm-content .cm-line').first()).toContainText(heading);
    await expect(page.locator('.editor-frame')).toHaveAttribute('data-editor-view', 'split');
  }
  expect(errors).toEqual([]);
  expect(redundant).toEqual([]);
  expect(await page.evaluate(() => window.sentBeforeEditor)).toBe(true);
  if (blockGrammars) {
    expect(await page.evaluate(() => window.hintParts)).toHaveLength(0);
  } else {
    await expect.poll(() => page.evaluate(() => window.hintParts.includes(1))).toBe(true);
  }
}
