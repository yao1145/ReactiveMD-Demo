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
const restoreHistory = process.env.PREVIEW_BFCACHE === '1';
const browser = await chromium.launch({
  headless: true,
  ...(restoreHistory ? { ignoreDefaultArgs: ['--disable-back-forward-cache'] } : {}),
  ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
});
const report = { restoreHistory, evidence: 'Chromium desktop CDP emulation: not hardware, Safari, OS input or a physical keyboard',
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
    window.mobileCheck.instance = crypto.randomUUID();
    for (const name of ['pageshow', 'pagehide']) {
      window.addEventListener(name, e => window.mobileCheck.states.push([name, e.persisted]));
    }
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
    // Headless Chromium can deliver touchstart/end after a drag without
    // synthesizing a click. Preserve that as a separate missed activation,
    // not an app success. Never retry if a click actually reached the app.
    for (let attempt = 1; attempt <= 2; ++attempt) {
      await button.evaluate(el => {
        const events = window.mobileCheck.activation = [];
        const note = event => events.push({ type: event.type, trusted: event.isTrusted });
        for (const event of ['touchstart', 'touchend', 'click']) el.addEventListener(event, note, { once: true });
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.waitForTimeout(80);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const switched = await page.waitForFunction(value =>
        document.querySelector('.mobile-view-switch [aria-pressed="true"]')?.textContent === value, name,
      { timeout: 2200 }).then(() => true, error => {
        if (error.name !== 'TimeoutError') throw error;
        return false;
      });
      const events = await page.evaluate(() => window.mobileCheck.activation);
      (report.taps ??= []).push({ name, attempt, switched, events });
      if (switched) return;
      assert.ok(!events.some(event => event.type === 'click'), 'Click reached the app but failed to switch views');
      assert.ok(events.some(event => event.type === 'touchend' && event.trusted), 'Touch did not reach the control');
    }
    throw Error('No activation after two trusted taps');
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
  if (restoreHistory) {
    // BFCache uses a real browser freeze on a fully local navigation. A reload
    // or a new document with similar content must not pass as a restored tab.
    report.previous = await page.evaluate(() => window.mobileCheck.instance);
    await page.route(origin + '/__test__', route => route.fulfill({
      contentType: 'text/html', body: '<html lang="en"><body>History restoration probe</body></html>',
    }));
    await page.goto(origin + '/__test__');
    await page.goBack({ waitUntil: 'commit' });
    report.restored = await page.evaluate(() => [window.mobileCheck.instance, window.mobileCheck.states]);
    assert.equal(report.previous, report.restored[0], 'Different document instance; BFCache was not used');
    const states = report.restored[1];
    const hidden = states.findIndex(([event, persisted]) => event === 'pagehide' && persisted);
    const freeze = states.findIndex(([event]) => event === 'freeze');
    const resume = states.findIndex(([event]) => event === 'resume');
    const shown = states.findIndex(([event, persisted]) => event === 'pageshow' && persisted);
    report.lifecycleObserved = hidden >= 0 && hidden < freeze && freeze < resume && resume < shown;
    assert.ok(report.lifecycleObserved, 'Expected persisted pagehide, freeze/resume and persisted pageshow');
  } else {
    // Playwright emulates document focus by default; let Chromium hide this
    // tab before a lifecycle freeze. The second tab belongs to our test only.
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    const other = await context.newPage();
    await other.bringToFront();
    // Visibility changes are queued, not synchronous with bringToFront.
    await page.waitForFunction(() => document.visibilityState === 'hidden', undefined,
      { polling: 40, timeout: 1500 }).catch(error => { if (error.name !== 'TimeoutError') throw error; });
    report.beforeFreeze = await page.evaluate(() => [document.visibilityState, window.mobileCheck.states]);
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
    await cdp.send('Page.setWebLifecycleState', { state: 'active' });
    await page.bringToFront();
    await other.close();
    report.afterFreeze = await page.evaluate(() => [document.visibilityState, window.mobileCheck.states]);
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    report.lifecycleObserved = ['freeze','resume'].every(event => report.afterFreeze[1].some(([name]) => event === name));
  }
  assert.equal(await number(), changed);
  await view('Edit');
  await page.locator('#source-editor').waitFor({ state: 'visible' });
  assert.equal(await readEditorSource(page), final);
  report.steps.push(report.lifecycleObserved ? 'browser freeze/resume retains controls and source'
    : 'state retained after tab switch; Chromium did not expose both lifecycle events');
  if (restoreHistory) {
    const count = await page.evaluate(() => window.mobileCheck.workers.length);
    await page.locator('#source-editor').press('Control+End');
    await page.keyboard.press('a');
    await settled('Current ' + changed * 2 + '.a');
    assert.equal(await readEditorSource(page), final + 'a');
    assert.ok(await page.evaluate(() => window.mobileCheck.workers.length) > count);
    report.steps.push('fresh Worker result and updated dependency after history restore');
  }
  report.input = await page.evaluate(() => window.mobileCheck);
  assert.ok(report.input.workers.some(x => x.backend === 'v3'));
  assert.ok(report.input.touches.some(([type, trusted]) => type === 'touchmove' && trusted));
  assert.ok(report.input.composition.some(([type, text]) => type === 'compositionend' && text === '中文'));
  assert.deepEqual(report.errors, []);
  report.source = sha(restoreHistory ? final + 'a' : final);
  report.missedActivations = report.taps.filter(tap => !tap.switched).length;
  report.passed = report.missedActivations === 0;
  if (!report.passed) process.exitCode = 1;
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
