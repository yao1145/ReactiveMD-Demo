// Run against the production Playground: npm run build && node scripts/benchmark-preview.mjs.
// Set PREVIEW_DIST to an alternate production dist, PREVIEW_ROUNDS=40 for a longer run.
// PREVIEW_CADENCE_MS=125 adds continuous (not response-paced) input in the
// ordinary and complex cases. A missed UI state remains missing in the output.
// CodeMirror transactions only prepare fixtures and replace the selection. Every timed
// document change goes through Playwright's trusted keyboard path, including undo.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { resolve, sep, extname, dirname } from 'node:path';
import { chromium } from 'playwright';
import { installEditorProbe } from './editor-probe.mjs';

const dist = resolve(process.env.PREVIEW_DIST || 'dist');
const output = process.env.PREVIEW_REPORT || 'artifacts/preview-timing.json';
const rounds = Number(process.env.PREVIEW_ROUNDS || 24);
assert.ok(Number.isSafeInteger(rounds) && rounds >= 1);
const cadence = Number(process.env.PREVIEW_CADENCE_MS || 0);
assert.ok(Number.isSafeInteger(cadence) && cadence >= 0);
const viewport = { width: 1440, height: 920 };
const origin = 'http://127.0.0.1:41439';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript',
  '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
};
const sha = input => createHash('sha256').update(input).digest('hex');
const round = n => Math.round(n * 100) / 100;
function summary(rows) {
  const values = rows.filter(Number.isFinite).sort((a, b) => a - b);
  return { n: values.length, p50: values[Math.ceil(values.length * 0.50) - 1],
    p95: values[Math.ceil(values.length * 0.95) - 1], max: values.at(-1) };
}
function notebook(count) {
  return Array.from({ length: count }, (_, i) => [
    '## Experiment ' + i,
    'A **local** document combines observations, authored Markdown, and reusable interactive controls for analysis. '.repeat(4),
    '<panel title="Run ' + i + '">',
    '<slider bind="gain' + i + '" label="Gain" initial="2" min="0" max="100">',
    '<input bind="label' + i + '" label="Observation" initial="Signal">',
    '<toggle bind="show' + i + '" label="Show signal" initial="true">',
    '<select bind="mode' + i + '" label="Mode" initial="a">' + '\n<option value="a">Alpha</option>\n<option value="b">Beta</option>\n</select>',
    '<badge tone="success">Run complete</badge>',
    '<alert title="Note">\nCompare the observed and computed values.\n</alert>',
    '</panel>',
    '<table label="Results">\n| Item | Value |\n| --- | --- |\n| Signal | {{ gain' + i + ' * 5 }} |\n</table>',
    '<validation when="{{ gain' + i + ' < 0 }}" fields="gain' + i + '" message="Gain cannot be negative">',
    '<tabs label="Results">\n<tab label="Measured">Signal measures {{ gain' + i + ' }}.</tab>\n<tab label="Model">Prediction.</tab>\n</tabs>',
    '<chart title="Results">\n| Category | Value |\n| --- | ---: |\n| A | 1 |\n| B | 2 |\n</chart>',
    '<plot min="0" max="10" label="Line">\n$$ y = x $$\n</plot>',
    '<diagram label="Flow">\n<node id="a' + i + '" label="Alpha">A</node>\n<node id="b' + i + '" label="Beta">B</node>\n<edge from="a' + i + '" to="b' + i + '">\n</diagram>',
    '<data-table label="Samples" rows="{{ [1, 2, 3] }}" key="{{ item }}" max-rows="3">\n<column label="Value" value="{{ item }}">\n</data-table>',
    'A [cross reference][source] remains valid when defined after the whole document.',
  ].join('\n\n')).join('\n\n') + '\n\n[source]: https://example.com "Source"';
}
const title = '# Orbital outpost planner';
const marker = 'Visible sample q';
const semantic = 'Response {{ gain0 * 5 }}.';
const structure = 'First paragraph.\n\nSecond paragraph.';
const table = '| Record | Result |\n| --- | --- |\n' + Array.from({ length: 800 },
  (_, i) => '| Observation ' + i + ' | Result ' + i + ' |').join('\n');
function fixture(original, kind) {
  const insert = kind === 'semantic' ? semantic : kind === 'structure' ? structure :
    kind === 'table' ? table : marker;
  return original.replace(title, title + '\n\n' + insert) +
    (kind === 'ordinary' || kind === 'table' ? '' : '\n\n' + notebook(28));
}
function installProbe() {
  const data = window.measure = { active: null, rows: [], pending: 0, errors: [], replies: 0 };
  window.Worker = class extends Worker {
    constructor(url, ...args) {
      super(url, ...args);
      if (!String(url).includes('local-compile-worker')) return;
      const sends = new Map();
      const post = this.postMessage.bind(this);
      this.postMessage = (msg, ...args) => {
        if (typeof msg.id === 'number' && (typeof msg.source === 'string' || msg.edit)) {
          sends.set(msg.id, { sent: performance.now(), row: data.active });
          data.pending++;
        }
        return post(msg, ...args);
      };
      this.addEventListener('message', ({ data: reply }) => {
        const received = performance.now();
        const { sent, row } = sends.get(reply?.id) ?? {};
        if (sent === undefined) return;
        data.pending--;
        data.replies++;
        sends.delete(reply.id);
        if (!reply.ok || (!reply.patch && !reply.result?.ok) || reply.metrics?.backend !== 'v3' || reply.metrics.fallbackReason) {
          data.errors.push({ id: reply.id, metrics: reply.metrics, ok: reply.ok, result: reply.result?.ok });
        }
        if (!row) return;
        row.calls++;
        Object.assign(row, { sent, received, rtt: received - sent, compile: reply.metrics?.compileMs,
          route: reply.metrics?.route, wire: reply.patch ? 'patch' : 'full',
          shifted: reply.patch?.document.nodes?.filter(n => n.subtree)?.length,
          records: reply.patch?.document.nodes?.length, revision: reply.revision });
      });
      this.addEventListener('error', e => data.errors.push(e.message));
    }
  };
  document.addEventListener('keydown', e => {
    if (!e.isTrusted || e.key === 'Control' || e.key === 'Shift' || !data.plan?.length) return;
    const plan = data.plan.shift();
    if (!e.target?.closest('.cm-editor') || plan.key !== e.key.toLowerCase()) {
      data.errors.push('Unexpected keyboard event: ' + e.key); return;
    }
    const row = data.active = { index: data.rows.length, start: e.timeStamp, key: e.key, calls: 0 };
    row.observed = performance.mark('rmd-key:' + row.index).startTime;
    data.rows.push(row);
    const stage = document.querySelector('.preview-stage');
    const observer = new MutationObserver(() => {
      if (!row.received || stage.getAttribute('aria-busy') !== 'false') return;
      const view = stage.querySelector('.local-document');
      if (!view) return;
      const target = plan.table ? view.querySelector('tbody td') :
        [...view.children].slice(0, 8).find(node => node.textContent === plan.text);
      if (!target || target.textContent !== plan.text) return;
      observer.disconnect();
      row.dom = performance.mark('rmd-dom:' + row.index).startTime;
      row.fromKey = row.dom - row.start;
      row.toWorker = row.sent - row.start;
      row.fromWorker = row.dom - row.received;
      requestAnimationFrame(() => {
        row.raf = performance.mark('rmd-raf:' + row.index).startTime;
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
          row.afterRaf = performance.now() - row.start;
          const rect = target.getBoundingClientRect();
          const clip = document.querySelector('.editor-preview').getBoundingClientRect();
          row.visible = rect.width > 0 && rect.height > 0 && rect.bottom > Math.max(0, clip.top)
            && rect.top < Math.min(innerHeight, clip.bottom) && target.textContent === plan.text;
          channel.port1.close(); channel.port2.close();
        };
        channel.port2.postMessage(null);
      });
    });
    observer.observe(stage, { subtree: true, attributes: true, characterData: true, childList: true });
  }, true);
}

// Chromium's AnimationFrame::Presentation links to the actual render via args.id.
// Require a matching visible preview, rAF inside that render and Paint after the
// DOM commit. If frame data is absent keep a missing sample, never substitute rAF.
function presentation(events, rows) {
  const ordered = events.sort((a, b) => a.ts - b.ts);
  const presented = new Map(ordered.filter(e => e.name === 'AnimationFrame::Presentation' && e.args.id)
    .map(e => [e.pid + ':' + e.args.id, e]));
  const marks = new Map(ordered.filter(e => e.name.startsWith('rmd-')).map(e => [e.name, e]));
  for (const row of rows) {
    const key = marks.get('rmd-key:' + row.index);
    const dom = marks.get('rmd-dom:' + row.index);
    const raf = marks.get('rmd-raf:' + row.index);
    if (!key || !dom || !raf) continue;
    const timeline = ordered.filter(e => e.pid === key.pid && e.tid === key.tid);
    const frame = timeline.findLast(e => e.name === 'AnimationFrame' && e.ph === 'b' && e.ts <= raf.ts);
    const end = timeline.find(e => e.name === 'AnimationFrame' && e.ph === 'e' && e.ts >= raf.ts);
    const painted = timeline.find(e => e.name === 'Paint' && e.ts >= raf.ts);
    const display = presented.get(key.pid + ':' + frame?.args.id);
    const time = display?.ts;
    if (!frame || !end || !painted || !time || painted.ts > time || time < end.ts || !row.visible) continue;
    // Coalesced keyboard streams may commit multiple DOM revisions in one
    // frame. A superseded state is not a separately presented preview.
    if (rows.some(other => other.index > row.index && other.dom !== undefined &&
      marks.get('rmd-dom:' + other.index)?.ts <= painted.ts)) continue;
    const nextFrame = timeline.find(e => e.name === 'AnimationFrame' && e.ph === 'b' && e.ts > raf.ts);
    // Long frames span vsyncs. Their begin/presentation sequence numbers can
    // differ; the trace's animation-frame id, not a vsync counter, joins them.
    if (nextFrame && nextFrame.ts < painted.ts) continue;
    row.frame = frame.args.id;
    row.trace = { key: key.ts, dom: dom.ts, raf: raf.ts, paint: painted.ts, presentation: time,
      started: frame.args.animation_frame_timing_info?.begin_frame_id?.sequence_number,
      displayed: display.args.begin_frame_id?.sequence_number };
    row.toPaint = (painted.ts - key.ts) / 1000 + row.observed - row.start;
    row.presented = (time - key.ts) / 1000 + row.observed - row.start;
  }
}

async function run(kind, browser) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', locale: 'en-US' });
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const file = resolve(dist, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(dist + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) return route.abort();
      await route.fulfill({ contentType: mime[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(installProbe);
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
    await page.evaluate(() => document.fonts.ready.then(() => true));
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
      let key, text;
      if (typing) {
        key = 'abcdefg'[i % 7];
        const pos = begin + marker.length + i;
        current = current.slice(0, pos) + key + current.slice(pos);
        text = current.slice(begin, pos + 1);
      } else if (kind === 'structure') {
        if (i % 2 === 0) {
          await select(begin, begin + code.length);
          key = 'x'; text = 'x';
          current = source.replace(code, text);
        } else {
          key = 'Control+z'; text = 'First paragraph.';
          current = source;
        }
      } else {
        const pos = begin + (tableMode ? code.length - 1 : code.indexOf('5'));
        await select(pos, pos + 1);
        key = i % 2 === 0 ? '6' : tableMode ? '0' : '5';
        text = tableMode ? 'Observation ' + key : 'Response ' + Number(key) * 2 + '.';
        current = current.slice(0, pos) + key + current.slice(pos + 1);
      }
      return { key, plan: { key: key.at(-1), text, table: tableMode } };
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
    const warm = 4;
    for (let i = 0; i < warm; i++) await step(i);
    const cdp = await context.newCDPSession(page), events = [];
    cdp.on('Tracing.dataCollected', ({ value }) => {
      for (const e of value) {
        if (e.name.startsWith('rmd-') || e.name === 'Paint' ||
          e.name === 'AnimationFrame' || e.name === 'AnimationFrame::Presentation') events.push(e);
      }
    });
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
    const done = new Promise(r => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end'); await done;
    const data = await page.evaluate(() => window.measure);
    assert.deepStrictEqual(errors, []); assert.deepStrictEqual(data.errors, []);
    assert.equal(data.rows.length, rounds + warm);
    assert.equal(data.pending, 0);
    assert.equal(await page.evaluate(() => window.rmdEditorProbe.read(document.querySelector('#source-editor'))), current);
    const rows = data.rows.slice(warm);
    for (const row of rows) {
      if (!streaming || row === rows.at(-1)) {
        assert.equal(row.calls, 1, JSON.stringify(row));
        assert.ok(row.visible, 'Expected visible ' + kind + ' preview ' + JSON.stringify(row));
      }
    }
    presentation(events, rows);
    for (const row of rows) row.queue = row.observed - row.start;
    const keys = ['fromKey', 'toWorker', 'rtt', 'compile', 'fromWorker', 'toPaint', 'presented', 'afterRaf', 'queue'];
    const metrics = Object.fromEntries(keys.map(k => [k, summary(rows.map(r => round(r[k])))]));
    const coverage = {
      keys: rows.length, dispatched: rows.filter(r => r.calls > 0).length,
      visible: rows.filter(r => r.visible).length, presented: metrics.presented.n,
      interval: summary(rows.slice(1).map((r, i) => round(r.start - rows[i].start))),
    };
    const view = await panel.evaluate(el => ({ text: el.textContent, headings: [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')]
      .map(h => [h.textContent, h.id]), controls: el.querySelectorAll('[role="slider"]').length }));
    assert.ok(view.headings.length && view.controls);
    console.log(kind, source.length, JSON.stringify({ coverage, metrics }));
    return { characters: source.length, source: sha(source), finalSource: sha(current), previewText: sha(view.text),
      headings: view.headings.length, headingTargets: sha(JSON.stringify(view.headings)), controls: view.controls,
      cadence: streaming ? cadence : null, coverage, metrics, rows };
  } finally { await context.close(); }
}
const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
const browser = await chromium.launch({ headless: true, channel: channel === 'chromium' ? undefined : channel });
try {
  const report = { browser: browser.version(), channel, viewport, rounds, index: sha(readFileSync(resolve(dist, 'index.html'))), results: {} };
  mkdirSync(dirname(output), { recursive: true });
  const cases = process.env.PREVIEW_CASES || (cadence ? 'ordinary,complex' : 'ordinary,complex,semantic,structure,table');
  for (const kind of cases.split(',')) {
    assert.ok(['ordinary', 'complex', 'semantic', 'structure', 'table'].includes(kind));
    report.results[kind] = await run(kind, browser);
    writeFileSync(output, JSON.stringify(report, null, 2));
  }
} finally { await browser.close(); }
