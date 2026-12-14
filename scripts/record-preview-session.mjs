// Explicitly launched offline harness. No app build imports or enables it.
// node scripts/record-preview-session.mjs --interactive artifacts/my-session.json
// node scripts/record-preview-session.mjs --self-test artifacts/session-smoke.json
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { chromium } from 'playwright';
import { servePreview, origin } from './preview-host.mjs';
import { heapSnapshots, productionBuild } from './preview-evidence.mjs';

const [mode, file] = process.argv.slice(2);
assert.ok(['--interactive', '--self-test'].includes(mode) && file, 'Specify --interactive or --self-test and a new report path.');
assert.ok(!existsSync(file), 'Choose a new output path.');
const smoke = mode === '--self-test';
const duration = smoke ? 1000 : 2 * 60 * 60 * 1000;
const interval = smoke ? 500 : 60_000;
const dist = resolve(process.env.PREVIEW_DIST || 'dist');
const build = productionBuild(dist, false);
const { sha256, commit, packages } = build;
const browser = await chromium.launch({ headless: smoke, channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });
const report = {
  mode: smoke ? 'automated-smoke' : 'interactive', browser: browser.version(), sha256, commit,
  versions: Object.fromEntries(Object.entries(packages).map(([name, item]) => [name, item.version])),
  heap: 'Runtime.getHeapUsage without forced GC; byte values may fluctuate.',
  durationComplete: false, samples: [], activeMinutes: 0,
};

function counters(localOrigin) {
  if (location.origin !== localOrigin || window !== window.top) return;
  // Keep no key names, document ids, source, edit ranges or message payloads.
  const counts = window.previewCounts = { inputs: 0, compositions: 0, visibilityChanges: 0, errors: 0,
    workers: 0, terminated: 0, requests: 0, replies: 0, failed: 0, peakOutstanding: 0 };
  document.addEventListener('input', e => {
    if (e.isTrusted && e.target?.closest?.('.cm-editor')) counts.inputs++;
  }, true);
  document.addEventListener('compositionend', () => counts.compositions++, true);
  document.addEventListener('visibilitychange', () => counts.visibilityChanges++);
  window.addEventListener('error', () => counts.errors++);
  window.addEventListener('unhandledrejection', () => counts.errors++);
  window.Worker = class extends Worker {
    constructor(url, ...args) {
      super(url, ...args);
      counts.workers++;
      const outstanding = new Set();
      const post = this.postMessage.bind(this);
      this.postMessage = (message, ...args) => {
        if (typeof message?.id === 'number') {
          outstanding.add(message.id);
          counts.peakOutstanding = Math.max(counts.peakOutstanding, outstanding.size);
          counts.requests++;
        }
        return post(message, ...args);
      };
      this.addEventListener('message', ({ data }) => {
        if (!outstanding.delete(data?.id)) return;
        counts.replies++;
        if (data?.ok === false) counts.failed++;
      });
      this.addEventListener('error', () => counts.errors++);
    }
    terminate() { counts.terminated++; return super.terminate(); }
  };
}

mkdirSync(dirname(file), { recursive: true });
const save = () => writeFileSync(file, JSON.stringify(report, null, 2));
try {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 920 } });
  await servePreview(context, dist);
  const page = await context.newPage();
  await page.addInitScript(counters, origin);
  await page.goto(origin + '/?example=sci-fi-theme&intro=0');
  await page.locator('.preview-stage .local-document h1').waitFor();
  await page.locator('[data-editor-view-option="split"]:visible').first().click();
  await page.locator('#source-editor').waitFor();
  const cdp = await context.newCDPSession(page);
  const start = performance.now();
  report.started = new Date().toISOString();
  let previous = 0;
  while (!page.isClosed() && browser.isConnected()) {
    try {
      const counts = await page.evaluate(() => window.previewCounts);
      if (!counts) break;
      const snapshot = await heapSnapshots(browser, page, cdp);
      // The only persisted worker fields are numeric heap values and totals.
      const elapsedMs = Math.round(performance.now() - start);
      if (!smoke && counts.inputs > previous) report.activeMinutes++;
      previous = counts.inputs;
      report.samples.push({ elapsedMs, counts, main: snapshot.pageHeap, workers: snapshot.workers.map(w => w.heap) });
      report.durationComplete = !smoke && elapsedMs >= duration;
      save();
      if (elapsedMs >= duration) break;
      if (smoke && report.samples.length === 1) {
        await page.locator('#source-editor').press('Control+End');
        await page.keyboard.press('x');
      }
      await new Promise(done => {
        const close = () => { clearTimeout(timer); page.off('close', close); done(); };
        const timer = setTimeout(close, Math.min(interval, duration - elapsedMs));
        page.once('close', close);
      });
    } catch (error) {
      if (page.isClosed() || !browser.isConnected()) break;
      throw error;
    }
  }
  if (smoke) {
    const final = report.samples.at(-1);
    assert.ok(final?.counts.inputs && final.counts.replies && final.main?.usedSize);
    assert.equal(report.durationComplete, false);
  }
  console.log(report.mode, report.samples.length, 'snapshots,', report.activeMinutes, 'active minute intervals');
} finally {
  report.ended = new Date().toISOString();
  save();
  await browser.close();
}
