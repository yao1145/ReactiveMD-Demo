// Run against the production Playground: npm run build && node scripts/benchmark-preview.mjs.
// Set PREVIEW_DIST to an alternate production dist, PREVIEW_ROUNDS=40 for a longer run.
// PREVIEW_CADENCE_MS=125 adds continuous (not response-paced) input in the
// ordinary and complex cases. A missed UI state remains missing in the output.
// CodeMirror transactions only prepare fixtures and replace the selection. Every timed
// document change goes through Playwright's trusted keyboard path, including undo.
import assert from 'node:assert/strict';
import { deriveRows, presentation, summarize } from './preview-timing.mjs';
import { installProbe, installRenderProbe } from './preview-probe.mjs';
import { environment, heapSnapshots, machine, productionBuild, saveTrace, sha } from './preview-evidence.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { origin, servePreview } from './preview-host.mjs';
import { chromium } from 'playwright';
import { fixture, title, semantic, structure, marker } from './preview-fixtures.mjs';
import { installEditorProbe } from './editor-probe.mjs';

const dist = resolve(process.env.PREVIEW_DIST || 'dist');
const output = process.env.PREVIEW_REPORT || 'artifacts/preview-timing.json';
const rounds = Number(process.env.PREVIEW_ROUNDS || 24);
assert.ok(Number.isSafeInteger(rounds) && rounds >= 1);
const cadence = Number(process.env.PREVIEW_CADENCE_MS || 0);
assert.ok(Number.isSafeInteger(cadence) && cadence >= 0);
const viewport = { width: 1440, height: 920 };
const diagnostic = process.env.PREVIEW_DIAGNOSTICS === '1';
const warm = 4;
async function run(kind, browser) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', locale: 'en-US' });
  try {
    await servePreview(context, dist);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(installProbe, { diagnostic });
    if (diagnostic) await page.addInitScript(installRenderProbe);
    await page.goto(origin + '/?example=sci-fi-theme&intro=0');
    await installEditorProbe(page);
    await page.locator('.preview-stage .local-document h1').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('[data-editor-view-option="split"]:visible').first().click();
    await page.locator('#source-editor').waitFor({ state: 'visible' });
    await page.waitForFunction(() => window.measure.replies > 0 &&
      document.querySelector('.preview-stage')?.getAttribute('aria-busy') === 'false');
    const original = await page.evaluate(() => window.rmdEditorProbe.read(document.querySelector('#source-editor')));
    assert.ok(original.includes(title));
    const source = fixture(original, kind);
    await page.evaluate(src => {
      const editor = window.rmdEditorProbe.view(document.querySelector('#source-editor'));
      window.measure.replies = 0;
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: src } });
    }, source);
    const initial = kind === 'semantic' ? 'Response 10.' : kind === 'structure' ? 'First paragraph.' :
      kind === 'table' ? 'Observation 0' : marker;
    await page.waitForFunction(text => window.measure.replies && !window.measure.pending &&
      document.querySelector('.preview-stage')?.getAttribute('aria-busy') === 'false' &&
      document.querySelector('.local-document:not([data-rmd-progressive])')?.textContent.includes(text), initial,
    { timeout: 20000 }).catch(async error => { throw Error(error + ' ' + JSON.stringify(await page.evaluate(() =>
      [window.measure, document.querySelector('.preview-stage')?.innerText.slice(0, 280)]))); });
    const system = await environment(page);
    await page.waitForTimeout(400);
    const panel = page.locator('.preview-stage .local-document');
    const code = kind === 'semantic' ? semantic : kind === 'structure' ? structure :
      kind === 'table' ? 'Observation 0' : marker;
    const begin = source.indexOf(code);
    assert.ok(begin >= 0);
    let current = source;
    const tableMode = kind === 'table';
    const typing = kind === 'ordinary' || kind === 'complex';
    const select = async (from, to) => page.evaluate(({ from, to }) => {
      const el = document.querySelector('#source-editor');
      window.rmdEditorProbe.select(el, from, to);
      document.querySelector('.editor-preview').scrollTop = 0;
    }, { from, to });
    if (typing) await select(begin + code.length, begin + code.length);
    const prepare = async i => {
      let key, text, change;
      if (typing) {
        key = 'abcdefg'[i % 7];
        const pos = begin + marker.length + i;
        change = { from: pos, to: pos, insert: key };
        current = current.slice(0, pos) + key + current.slice(pos);
        text = current.slice(begin, pos + 1);
      } else if (kind === 'structure') {
        if (i % 2 === 0) {
          await select(begin, begin + code.length);
          key = 'x'; text = 'x';
          change = { from: begin, to: begin + code.length, insert: text };
          current = source.replace(code, text);
        } else {
          key = 'Control+z'; text = 'First paragraph.';
          change = { from: begin, to: begin + 1, insert: code };
          current = source;
        }
      } else {
        const pos = begin + (tableMode ? code.length - 1 : code.indexOf('5'));
        await select(pos, pos + 1);
        key = i % 2 === 0 ? '6' : tableMode ? '0' : '5';
        text = tableMode ? 'Observation ' + key : 'Response ' + Number(key) * 2 + '.';
        change = { from: pos, to: pos + 1, insert: key };
        current = current.slice(0, pos) + key + current.slice(pos + 1);
      }
      return { key, plan: { key: key.at(-1), text, table: tableMode, typing, change } };
    };
    const waitForPreview = async i => {
      try {
        await page.waitForFunction(index => window.measure.rows[index]?.afterRaf !== undefined, i, { timeout: 8000 });
      } catch (e) {
        throw Error(e + ' ' + JSON.stringify(await page.evaluate(() =>
          [window.measure.errors, window.measure.rows.at(-1), document.querySelector('.preview-stage')?.innerText.slice(0, 350),
            window.rmdEditorProbe.read(document.querySelector('#source-editor')).slice(0, 200)])));
      }
    };
    const step = async i => {
      const { key, plan } = await prepare(i);
      await page.evaluate(plan => { window.measure.plan = [plan]; }, plan);
      await page.keyboard.press(key);
      await waitForPreview(i);
    };
    for (let i = 0; i < warm; i++) await step(i);
    const cdp = await context.newCDPSession(page), events = [];
    const before = diagnostic ? await heapSnapshots(browser, page, cdp) : undefined;
    cdp.on('Tracing.dataCollected', ({ value }) => events.push(...value));
    await cdp.send('Tracing.start', { categories: '-*,devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' });
    const streaming = typing && cadence > 0;
    if (streaming) {
      const plan = [];
      for (let i = warm; i < warm + rounds; i++) plan.push((await prepare(i)).plan);
      await page.evaluate(plan => { window.measure.plan = plan; }, plan);
      // Submit trusted key events at a fixed external cadence. Waiting for each
      // key's acknowledgement would slow the driver whenever the main thread
      // stalls, hiding precisely the queueing and coalescing we want to see.
      const start = performance.now();
      const requests = [];
      for (const [i, { key }] of plan.entries()) {
        const wait = start + i * cadence - performance.now();
        if (wait > 0) await new Promise(done => setTimeout(done, wait));
        const code = 'Key' + key.toUpperCase();
        const windowsVirtualKeyCode = key.toUpperCase().charCodeAt(0);
        requests.push(cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code,
          windowsVirtualKeyCode, text: key, unmodifiedText: key }));
        requests.push(cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode }));
      }
      await Promise.all(requests);
      await waitForPreview(warm + rounds - 1);
    } else {
      for (let i = warm; i < warm + rounds; i++) await step(i);
    }
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => window.previewFinalMatches()), true, 'Final preview did not remain stable');
    const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end'); await done;
    const trace = saveTrace(events, output, kind);
    const after = diagnostic ? await heapSnapshots(browser, page, cdp) : undefined;
    const data = await page.evaluate(() => window.previewMeasurements());
    assert.deepStrictEqual(errors, []); assert.deepStrictEqual(data.errors, []);
    assert.equal(data.rows.length, rounds + warm);
    assert.equal(data.pending, 0);
    assert.equal(data.stale, 0);
    assert.equal(data.plan.length, 0);
    assert.equal(await page.evaluate(() => window.rmdEditorProbe.read(document.querySelector('#source-editor'))), current);
    const rows = data.rows.slice(warm);
    for (const row of rows) {
      if (!streaming || row === rows.at(-1)) {
        assert.equal(row.calls, 1, JSON.stringify(row));
        assert.ok(row.sourceMatches, 'Expected exact source for ' + kind + ' key ' + row.index);
        if (diagnostic) assert.ok(row.committed != null && row.accepted != null, 'Use VITE_PREVIEW_PROBE=1 build for diagnostics');
        assert.ok(row.visible, 'Expected visible ' + kind + ' preview ' + JSON.stringify(row));
      }
    }
    presentation(events, rows);
    deriveRows(rows);
    const report = summarize(kind, rows);
    const final = rows.at(-1);
    const view = await panel.evaluate(el => ({ text: el.textContent, headings: [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')]
      .map(h => [h.textContent, h.id]), controls: el.querySelectorAll('[role="slider"]').length }));
    assert.ok(view.headings.length && view.controls);
    console.log(kind, source.length, JSON.stringify({ coverage: report.coverage,
      presented: report.metrics.presented, rtt: report.metrics.rtt }));
    return { characters: source.length, source: sha(source), finalSource: sha(current), previewText: sha(view.text),
      headings: view.headings.length, headingTargets: sha(JSON.stringify(view.headings)), controls: view.controls,
      cadence: streaming ? cadence : null, system, trace, before, after, timeOrigin: data.timeOrigin,
      confirmedAfterMs: 120,
      workers: data.requests, stale: data.stale, lastKey: { index: final.index, status: final.status,
        toDom: final.fromKey, toPaint: final.toPaint, toStableFrame: final.presented ?? null },
      ...report, rows };
  } finally { await context.close(); }
}
const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
const build = productionBuild(dist, diagnostic);
const browser = await chromium.launch({ headless: true, channel: channel === 'chromium' ? undefined : channel });
try {
  const report = { version: 2, started: new Date().toISOString(), machine: machine(), build, warm,
    harness: sha(['benchmark-preview', 'preview-timing', 'preview-evidence', 'preview-probe', 'preview-fixtures', 'preview-host', 'editor-probe']
      .map(name => readFileSync(new URL('./' + name + '.mjs', import.meta.url), 'utf8').replaceAll('\r\n', '\n')).join('\n')),
    browser: browser.version(), channel, viewport, rounds, index: sha(readFileSync(resolve(dist, 'index.html'))), results: {} };
  mkdirSync(dirname(output), { recursive: true });
  const cases = process.env.PREVIEW_CASES || (cadence ? 'ordinary,complex' : 'ordinary,complex,semantic,structure,table');
  for (const kind of cases.split(',')) {
    assert.ok(['ordinary', 'complex', 'semantic', 'structure', 'table'].includes(kind));
    report.results[kind] = await run(kind, browser);
    report.finished = new Date().toISOString();
    writeFileSync(output, JSON.stringify(report, null, 2));
  }
} finally { await browser.close(); }
