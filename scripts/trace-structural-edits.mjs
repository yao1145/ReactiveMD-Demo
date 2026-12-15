// Replay a paired browser trace. Aggregate nested events by interval union,
// not by summing event durations. Production builds expose no React profiler.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { summary } from './preview-timing.mjs';
import { sha } from './preview-evidence.mjs';
import { evaluateStructuralGate } from './preview-structural-gate.mjs';

const args = process.argv.slice(2);
const enforce = args.at(-1) === '--gate';
if (enforce) args.pop();
const [dir, kind = 'structure', mode = 'steady', output] = args;
assert.ok(dir && args.length <= 4, 'Expected <comparison-dir> [case] [mode] [new-report.json] [--gate]');
const structural = kind === 'structure' && mode === 'steady';
assert.ok(!enforce || structural, '--gate requires a steady structure comparison');
const runs = [];
const source = JSON.parse(readFileSync(resolve(dir, 'comparison.json')));
const groups = source.pooled[mode][kind];
const pairs = new Map();
const arms = ['baseline', 'candidate'];
const skipped = { baseline: {}, candidate: {} };

function union(events, start, end) {
  let last = start, total = 0;
  for (const e of events) {
    const from = Math.max(last, e.ts), to = Math.min(end, e.ts + e.dur);
    if (from < to) { total += to - from; last = to; }
  }
  return total / 1000;
}

function measure(row, timeline, receipts) {
  const { key, dom, paint } = row.trace;
  const mark = timeline.find(e => e.name === 'rmd-key:' + row.index && e.ts === key);
  assert.ok(mark);
  const isMain = e => e.pid === mark.pid && e.tid === mark.tid;
  const posts = timeline.filter(e => e.name === 'SchedulePostMessage' && e.args?.data?.traceId
    && key <= e.ts && e.ts < paint);
  // Multiple SchedulePostMessage markers can share a timestamp. The CDP
  // traceId, not nearest event order, connects a send to its receive task.
  const request = posts.find(e => isMain(e) && receipts.get(e.args.data.traceId)
    && !isMain(receipts.get(e.args.data.traceId)));
  assert.ok(request, 'worker request: ' + row.index);
  const worker = receipts.get(request.args.data.traceId);
  const onWorker = e => e.pid === worker.pid && e.tid === worker.tid;
  const replies = posts.filter(e => onWorker(e) && e.ts >= worker.ts && e.ts < worker.ts + worker.dur
    && receipts.has(e.args.data.traceId) && isMain(receipts.get(e.args.data.traceId)));
  assert.ok(replies.length > 0, 'preview response: ' + row.index);
  const sent = replies[0];
  const received = receipts.get(sent.args.data.traceId);
  // A HandlePostMessage task begins before deserialization. Align the
  // listener timestamp to the input mark, then require it to be *inside*
  // the matching receive task (allowing a sub-ms clock granularity).
  const callback = key + (row.received - row.observed) * 1000;
  const sendClock = key + (row.sent - row.observed) * 1000;
  assert.ok(Math.abs(request.ts - sendClock) < 1000, 'request clock mismatch: ' + row.index);
  assert.ok(received.ts - 1000 <= callback && callback <= received.ts + received.dur + 1000,
    'callback did not run in the matching receive task: ' + row.index);
  const during = timeline.filter(e => e.dur > 0 && e.ts < paint && e.ts + e.dur > key);
  const main = during.filter(isMain);
  const gc = e => e.name === 'MajorGC' || e.name === 'MinorGC';
  const layouts = main.filter(e => e.name === 'Layout');
  const styles = main.filter(e => e.name === 'UpdateLayoutTree');
  const functions = main.filter(e => e.name === 'FunctionCall');
  const fromKey = layouts.filter(e => e.ts >= key);
  const dirty = fromKey.map(e => e.args?.beginData?.dirtyObjects ?? 0);
  const sizes = fromKey.map(e => e.args?.beginData?.totalObjects ?? 0);
  const metrics = {
    largestLayout: Math.max(0,...dirty),
    dirtyCount: dirty.reduce((a,b) => a+b,0),
    peakObjects: Math.max(0,...sizes),
    functionCount: functions.filter(e => e.ts >= key).length,
    callbackToDOMCount: functions.filter(e => e.ts >= received.ts && e.ts < dom).length,
    keyToSend: row.toWorker, workerRTT: row.rtt, workerCompile: row.compile,
    authorAnalysis: row.analysisMs, patchEncoding: row.patchEncodeMs,
    workerToPreviewPost: (sent.ts - worker.ts) / 1000,
    workerGcBeforePost: union(during.filter(e => onWorker(e) && gc(e)), worker.ts, sent.ts),
    postToTask: (received.ts - sent.ts) / 1000,
    postToCallback: (callback - sent.ts) / 1000,
    replyToDOM: row.fromWorker, keyToDOM: row.fromKey,
    callbackToDOMFunctions: union(functions, callback, dom),
    callbackToDOMLayout: union(layouts, callback, dom),
    callbackToDOMStyle: union(styles, callback, dom),
    domToPaint: row.domToPaint, domToPaintLayout: union(layouts, dom, paint),
    domToPaintStyle: union(styles, dom, paint), domToPaintFunctions: union(functions, dom, paint),
    keyToPaint: row.toPaint, paintToPresent: row.paintToPresent, presented: row.presented,
    layouts: row.layouts, layoutMs: row.layoutMs, styles: row.styles, styleMs: union(styles, key, paint),
    gcMain: union(main.filter(gc), key, paint),
  };
  for (const [name, value] of Object.entries(metrics)) assert.ok(Number.isFinite(value), name + ': ' + row.index);
  return metrics;
}

for (const rep of source.reports.filter(r => r.mode === mode)) {
  const file = resolve(dir, rep.file);
  const raw = readFileSync(file);
  assert.equal(sha(raw), rep.sha256);
  const result = JSON.parse(raw);
  const { trace, rows } = result.results[kind];
  assert.equal(rows.length, result.rounds);
  assert.equal(result.started, rep.started);
  assert.equal(result.finished, rep.finished);
  runs.push({ ...rep, rows });
  const compressed = readFileSync(join(dirname(file), trace.file));
  assert.equal(sha(compressed), trace.sha256);
  const events = JSON.parse(gunzipSync(compressed)).traceEvents.sort((a, b) => a.ts - b.ts);
  const receipts = new Map(events.filter(e => e.name === 'HandlePostMessage' && e.args?.data?.traceId)
    .map(e => [e.args.data.traceId, e]));
  for (const row of rows) {
    if (row.status !== 'presented') {
      const skip = skipped[rep.variant];
      skip[row.status] = (skip[row.status] ?? 0) + 1;
      continue;
    }
    const key = rep.round + ':' + row.index;
    const pair = pairs.get(key) ?? { round: rep.round, index: row.index, key: row.key };
    assert.equal(pair.key, row.key);
    assert.ok(!pair[rep.variant], 'duplicate key: ' + key);
    pair[rep.variant] = measure(row, events, receipts);
    pairs.set(key, pair);
  }
}
const rows = Array.from(pairs.values());
for (const arm of arms) assert.equal(rows.filter(row => row[arm]).length, groups[arm].coverage.presented);
const comparable = rows.filter(row => row.baseline && row.candidate);
assert.ok(comparable.length);
const report = { kind, mode, skipped, paired: comparable.length, stages: {}, rows };
for (const name of Object.keys(comparable[0].baseline)) {
  const baseline = summary(comparable.map(r => r.baseline[name]));
  const candidate = summary(comparable.map(r => r.candidate[name]));
  const saving = summary(comparable.map(r => r.baseline[name] - r.candidate[name]));
  report.stages[name] = { baseline, candidate, saving };
  console.log(name, baseline.p50, candidate.p50, saving.p50);
}
if (structural) {
  report.gate = evaluateStructuralGate(runs);
  console.log('Structural acceptance:', report.gate.pass ? 'PASS' : 'HOLD', ...report.gate.failures);
  if (enforce && !report.gate.pass) process.exitCode = 1;
}
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
