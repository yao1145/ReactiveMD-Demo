// Emulation is useful regression coverage, not evidence from a phone or OS IME.
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { installEditorProbe, readEditorSource, selectEditorRange } from './editor-probe.mjs';
import { servePreview, origin } from './preview-host.mjs';
import { productionBuild, sha } from './preview-evidence.mjs';

const dist = resolve(process.env.PREVIEW_DIST || 'dist');
const output = process.env.PREVIEW_REPORT || 'artifacts/preview-mobile-emulation.json';
const portrait = { width: 390, height: 844 };
const browser = await chromium.launch({ headless: true });
const report = { evidence: 'Chromium desktop CDP emulation: not hardware, Safari, OS input or a physical keyboard',
  build: productionBuild(dist, false), browser: browser.version(), cpuRate: 4, viewport: portrait, dpr: 2, errors: [], steps: [] };
mkdirSync(dirname(output), { recursive: true });
try {
  const context = await browser.newContext({
    viewport: portrait, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US', serviceWorkers: 'block',
  });
  await servePreview(context, dist);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => report.errors.push(error.message));
  await page.addInitScript(() => {
    window.mobileCheck = { states: [], touches: [], composition: [], workers: [] };
    for (const event of ['visibilitychange', 'freeze', 'resume']) document.addEventListener(event, () => {
      window.mobileCheck.states.push([event, document.visibilityState]);
    });
    for (const name of ['touchstart', 'touchmove', 'touchend']) {
      document.addEventListener(name, e => window.mobileCheck.touches.push([name, e.isTrusted]), { capture: true, passive: true });
    }
    for (const name of ['compositionstart', 'compositionupdate', 'compositionend']) {
      document.addEventListener(name, e => window.mobileCheck.composition.push([name, e.data, e.isTrusted]), true);
    }
    window.Worker = class extends Worker {
      constructor(url, ...args) {
        super(url, ...args);
        this.addEventListener('message', ({ data }) => {
          if (data?.metrics?.backend) window.mobileCheck.workers.push({
            backend: data.metrics.backend, route: data.metrics.route, revision: data.revision,
          });
        });
      }
    };
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: report.cpuRate });
  await page.goto(origin + '/?example=sci-fi-theme&intro=0');
  await installEditorProbe(page);
  const panel = page.locator('.preview-stage .local-document');
  await panel.locator('h1').waitFor();
  const view = async name => {
    const button = page.locator('.mobile-view-switch').getByRole('button', { name, exact: true });
    await button.waitFor({ state: 'visible' });
    const box = await button.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    assert.ok(await button.evaluate((button, [x, y]) => button.contains(document.elementFromPoint(x, y)), [x, y]));
    // A zero-duration synthesized tap just after a drag can have no click.
    // Use a press/release across multiple frames and require the real control to respond.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(value => document.querySelector('.mobile-view-switch [aria-pressed="true"]')?.textContent === value, name);
  };
  await view('Edit');
  await page.locator('#source-editor').waitFor({ state: 'visible' });
  const original = [
    '# Orbit', 'Start sample 🚀', '<slider bind="gain" label="Gain" initial="2" min="0" max="10">',
    'Current {{ gain * 2 }}.',
  ].join('\n\n');
  await page.evaluate(text => {
    const editor = window.rmdEditorProbe.view(document.querySelector('#source-editor'));
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } });
  }, original);
  const settled = text => page.waitForFunction(needle => {
    const doc = document.querySelector('.preview-stage[aria-busy="false"] .local-document');
    return !!doc && doc.textContent.includes(needle);
  }, text);
  await settled('Current 4.');
  const start = original.indexOf('sample');
  await selectEditorRange(page, start, start + 6);
  const selection = () => page.evaluate(() => window.rmdEditorProbe.selection(document.querySelector('#source-editor')));
  const before = await selection();
  assert.deepEqual(before, { start, end: start + 6 });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#source-editor').waitFor({ state: 'visible' });
  assert.deepEqual(await selection(), before);
  await page.setViewportSize({ width: 390, height: 440 });
  await page.locator('#source-editor').waitFor({ state: 'visible' });
  assert.deepEqual(await selection(), before);
  report.steps.push('preserve selection through landscape and reduced portrait viewport');
  await selectEditorRange(page, start, start + 6);
  for (const text of ['zhong', 'zhongwen']) await cdp.send('Input.imeSetComposition', {
    text, selectionStart: text.length, selectionEnd: text.length,
  });
  await cdp.send('Input.insertText', { text: '中文' });
  await page.waitForFunction(() => !window.rmdEditorProbe.view(document.querySelector('#source-editor')).composing);
  await page.keyboard.press('x');
  const final = original.replace('sample', '中文x');
  await settled('中文x');
  assert.equal(await readEditorSource(page), final);
  report.steps.push('CDP composition, trusted keyboard input, exact UTF-16 source');
  await page.setViewportSize(portrait);
  await view('Preview');
  await panel.waitFor({ state: 'visible' });
  const slider = panel.getByRole('slider').first();
  await slider.scrollIntoViewIfNeeded();
  const number = async () => Number(await slider.getAttribute('aria-valuenow'));
  assert.equal(await number(), 2);
  const box = await slider.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0);
  const touch = (type, dx) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 }],
  });
  await touch('touchStart', 0);
  for (let i = 1; i <= 6; ++i) await touch('touchMove', i * 10);
  await touch('touchEnd', 0);
  await page.waitForFunction(() => +document.querySelector('.local-document [role="slider"]').getAttribute('aria-valuenow') > 2);
  const changed = await number();
  report.slider = { before: 2, after: changed };
  await settled('Current ' + changed * 2 + '.');
  report.steps.push('trusted touch drag updates dependent value');
  // Playwright emulates document focus by default; let Chromium hide this
  // tab before a lifecycle freeze. The second tab belongs to our test only.
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  const other = await context.newPage();
  await other.bringToFront();
  report.beforeFreeze = await page.evaluate(() => [document.visibilityState, window.mobileCheck.states]);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await page.bringToFront();
  await other.close();
  report.afterFreeze = await page.evaluate(() => [document.visibilityState, window.mobileCheck.states]);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  report.lifecycleObserved = ['freeze','resume'].every(event => report.afterFreeze[1].some(([name]) => event === name));
  assert.equal(await number(), changed);
  await view('Edit');
  await page.locator('#source-editor').waitFor({ state: 'visible' });
  assert.equal(await readEditorSource(page), final);
  report.steps.push(report.lifecycleObserved ? 'CDP freeze/resume retains controls and source'
    : 'state retained after tab switch; Chromium did not expose both lifecycle events');
  report.input = await page.evaluate(() => window.mobileCheck);
  assert.ok(report.input.workers.some(x => x.backend === 'v3'));
  assert.ok(report.input.touches.some(([type, trusted]) => type === 'touchmove' && trusted));
  assert.ok(report.input.composition.some(([type, text]) => type === 'compositionend' && text === '中文'));
  assert.deepEqual(report.errors, []);
  report.source = sha(final);
  report.passed = true;
  console.log(report.steps);
} catch (error) {
  report.passed = false;
  report.failure = error.message;
  console.error(error);
  process.exitCode = 1;
} finally {
  writeFileSync(output, JSON.stringify(report, null, 2));
  await browser.close();
}
