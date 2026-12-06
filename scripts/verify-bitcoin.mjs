import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = process.env.DEMO_URL ? null : await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
await server?.listen();
const baseURL = process.env.DEMO_URL ?? `http://127.0.0.1:${server.httpServer.address().port}`;
const url = new URL('/', baseURL);
url.searchParams.set('example', 'network-questionnaire');
url.searchParams.set('intro', '0');

const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'chromium';
const browser = await chromium.launch({ channel: channel === 'chromium' ? undefined : channel, headless: true });
const artifactDirectory = fileURLToPath(new URL('../artifacts/bitcoin/', import.meta.url));
const screenshotPath = fileURLToPath(new URL('../artifacts/bitcoin/bitcoin-example.png', import.meta.url));
await mkdir(artifactDirectory, { recursive: true });

/** Only the Demo host channel is mocked; the real exchange is never contacted. */
const tickerPattern = /wss:\/\/data-stream\.binance\.vision\/ws\/btcusdt@ticker/;

function tickerPayload() {
  return JSON.stringify({
    e: '24hrTicker',
    E: Date.now(),
    s: 'BTCUSDT',
    c: '97000.12',
    P: '2.34',
    h: '98250.50',
    l: '94100.25',
    q: '1195000000',
    o: '95000.00',
  });
}

let page;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, locale: 'en-US' });
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  let sockets = 0;
  await page.routeWebSocket(tickerPattern, socket => {
    sockets += 1;
    setTimeout(() => {
      try {
        socket.send(tickerPayload());
      } catch {
        // The page may have closed before the tick was delivered.
      }
    }, 100);
  });

  await page.goto(url.href);
  await expect(
    page.locator('.local-document'),
    'The Playground did not render the Bitcoin questionnaire document.',
  ).toBeVisible({ timeout: 60_000 });

  const card = page.locator('.rmd-bitcoin').first();
  await expect(
    card,
    'No .rmd-bitcoin card appeared; check that the Bitcoin questionnaire uses the plugin and discovery is current.',
  ).toBeVisible({ timeout: 60_000 });
  await expect(card).toHaveAttribute('data-rmd-component', 'bitcoin');
  await card.scrollIntoViewIfNeeded();

  await expect.poll(() => sockets, {
    timeout: 30_000,
    message: 'The page never opened the Binance ticker WebSocket; the bitcoin host network grant is missing.',
  }).toBeGreaterThan(0);

  await expect(
    card,
    'The bitcoin card never reached data-status="open" with the mocked socket.',
  ).toHaveAttribute('data-status', 'open', { timeout: 30_000 });
  console.log('PASS the mocked Binance socket drives the card to data-status="open"');

  await expect(card.locator('[data-rmd-part="status"]')).toHaveText('Live', { timeout: 15_000 });
  console.log('PASS the card reports the Live status');

  await expect(card.locator('[data-rmd-part="price"]')).toContainText('97,000.12', { timeout: 15_000 });
  console.log('PASS the mocked price is formatted for en-US');

  await expect(card.locator('[data-rmd-part="change"]')).toContainText('+2.34%', { timeout: 15_000 });
  console.log('PASS the 24h change is displayed');

  const stats = card.locator('[data-rmd-part="stats"] dd');
  await expect(stats.nth(0)).toHaveText('98,250.50', { timeout: 15_000 });
  await expect(stats.nth(1)).toHaveText('94,100.25', { timeout: 15_000 });
  console.log('PASS the 24h high and low are displayed');

  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log('PASS screenshot written to artifacts/bitcoin/bitcoin-example.png');

  expect(errors, `Unexpected page or console errors:\n${errors.join('\n')}`).toEqual([]);
  console.log('PASS no page or console errors');
  console.log('PASS Bitcoin questionnaire renders a mocked Binance ticker');
} catch (error) {
  process.exitCode = 1;
  console.error('FAIL Bitcoin questionnaire browser check');
  if (page) {
    await page.screenshot({ path: fileURLToPath(new URL('../artifacts/bitcoin/bitcoin-failure.png', import.meta.url)), fullPage: true }).catch(() => {});
  }
  console.error(error);
} finally {
  await browser.close();
  await server?.close();
}
