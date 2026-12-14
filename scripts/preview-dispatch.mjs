// Replay Chromium trace events offline. No new listener runs in the score path.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { round, summary, goals } from './preview-timing.mjs';
import { sha } from './preview-evidence.mjs';

const sameThread = (a, b) => a.pid === b.pid && a.tid === b.tid;
const messageId = e => e.args?.data?.traceId;
const displayId = e => e.pid + ':' + e.args?.id;
const between = (e, lo, hi) => e.ts >= lo && e.ts <= hi;
const elapsed = (start, end) => (end.ts - start.ts) / 1000;

// Match both directions via Chromium's *own* trace ids, not the app's request
// id. Correlate the main-thread request and listener with performance.now().
// Ambiguous matches deliberately stay unscored; never impute a missing stage.
export function dispatchRows(events, rows, goal) {
  const marks = new Map(), handled = new Map(), displays = new Map();
  const posts = [], paints = [], layouts = [], begins = [], ends = [];
  for (const e of events) {
    if (e.name.startsWith('rmd-key:')) marks.set(e.name, e);
    if (e.name === 'SchedulePostMessage' && e.ph === 'I' && messageId(e)) posts.push(e);
    if (e.name === 'HandlePostMessage' && e.ph === 'X' && messageId(e)) {
      const id = messageId(e);
      handled.set(id, handled.has(id) ? null : e);
    }
    if (e.name === 'AnimationFrame::Presentation' && e.args?.id) displays.set(displayId(e), e);
    if (e.name === 'Paint') paints.push(e);
    if (e.name === 'Layout') layouts.push(e);
    if (e.name === 'AnimationFrame' && e.ph === 'b') begins.push(e);
    if (e.name === 'AnimationFrame' && e.ph === 'e') ends.push(e);
  }
  paints.sort((a, b) => a.ts - b.ts);
  begins.sort((a, b) => a.ts - b.ts);
  ends.sort((a, b) => a.ts - b.ts);
  return rows.map(row => {
    const meta = { index: row.index, status: row.status, documentId: row.documentId,
      revision: row.revision, traceId: row.traceId, requestId: row.requestId };
    const key = marks.get('rmd-key:' + row.index);
    if (!key || row.calls !== 1 || !Number.isFinite(row.received)) return { ...meta, missing: 'request-or-listener' };
    const send = key.ts + 1000 * (row.sent - row.observed);
    const listener = key.ts + 1000 * (row.received - row.observed);
    // Instrumentation on different threads may overlap by a few µs.
    // Keep the signed duration and count overlaps instead of silently clipping.
    const matches = [];
    for (const posted of posts) {
      if (!sameThread(posted, key) || !between(posted, send - 250, listener + 250)) continue;
      const worker = handled.get(messageId(posted));
      if (!worker || sameThread(worker, key) || worker.ts < posted.ts - 250) continue;
      for (const reply of posts) {
        if (!sameThread(reply, worker) || !between(reply, worker.ts, worker.ts + worker.dur)) continue;
        const dispatch = handled.get(messageId(reply));
        if (!dispatch || !sameThread(dispatch, key) || dispatch.ts < reply.ts - 250) continue;
        if (listener < dispatch.ts - 250 || listener > dispatch.ts + dispatch.dur + 250) continue;
        matches.push({ posted, worker, reply, dispatch });
      }
    }
    if (matches.length !== 1) return { ...meta, missing: matches.length ? 'ambiguous' : 'trace-id' };
    const { posted, worker, reply, dispatch } = matches[0];
    const sinceInput = e => elapsed(key, e) + row.observed - row.start;
    const beforeLayouts = layouts.filter(e => sameThread(key, e) && between(e, key.ts, dispatch.ts));
    const previousPaint = paints.filter(e => sameThread(key, e) && between(e, key.ts, dispatch.ts));
    const frameLog = begins.filter(e => sameThread(key, e) && sinceInput(e) <= goal).flatMap(frame => {
      const end = ends.find(e => sameThread(key, e) && e.ts >= frame.ts);
      const display = displays.get(displayId(frame));
      // Distinguish closure on the main thread from compositor feedback.
      // A frame closed before dispatch may be displayed after the reply task.
      if (!end || !display || end.ts < key.ts || display.ts < end.ts) return [];
      // Chrome's animation 'e' can precede Paint. Close the interval at the
      // next begin (or display), not the end of the animation callbacks.
      const next = begins.find(e => sameThread(key, e) && e.ts > frame.ts);
      const limit = Math.min(next?.ts ?? Infinity, display.ts);
      const paint = paints.find(e => sameThread(key, e) && between(e, Math.max(key.ts, frame.ts), limit));
      if (!paint) return [];
      return [{ frame: frame.args.id, end: round(sinceInput(end)), paint: round(sinceInput(paint)),
        beforeDispatch: end.ts <= dispatch.ts && paint.ts <= dispatch.ts,
        presented: round(sinceInput(display)) }];
    });
    const earlierFrames = frameLog.filter(f => f.beforeDispatch);
    const withinBudget = frameLog.filter(f => f.presented <= goal);
    const layoutMs = items => round(items.reduce((sum, item) => sum + (item.dur ?? 0), 0) / 1000);
    const result = { ...meta, scheduleId: messageId(posted), replyId: messageId(reply),
      inputToPost: round(sinceInput(posted)), dispatchToWorker: round(elapsed(posted, worker)),
      workerToReply: round(elapsed(worker, reply)), compile: row.compile, analysis: row.analysisMs,
      replyToDispatch: round(elapsed(reply, dispatch)), inputToDispatch: round(sinceInput(dispatch)),
      dispatchToListener: round((listener - dispatch.ts) / 1000), rtt: round(row.rtt),
      earlierPaint: previousPaint.length > 0, replyBeforeFirstPaint: previousPaint.length > 0
        && reply.ts <= Math.min(...previousPaint.map(e => e.ts)), earlierFrames,
      latestClosedPresentation: earlierFrames.at(-1)?.presented,
      targetOpportunityClosed: withinBudget.some(f => f.beforeDispatch),
      allObservedTargetFramesClosed: withinBudget.length > 0 && withinBudget.every(f => f.beforeDispatch),
      layoutsBeforeDispatch: beforeLayouts.length, layoutMsBeforeDispatch: layoutMs(beforeLayouts) };
    if (row.trace?.presentation) {
      const after = layouts.filter(e => sameThread(key, e) && e.ts > dispatch.ts && e.ts <= row.trace.paint);
      result.interveningPaint = paints.some(e => sameThread(key, e) && e.ts >= row.trace.dom && e.ts < row.trace.paint);
      result.layoutsAfterDispatch = after.length;
      result.layoutMsAfterDispatch = layoutMs(after);
      // The scored row also has a browser-clock DOM timestamp. The CDP mark
      // and performance.now() may differ by two privacy-quantized samples;
      // retain both but use one clock for adjacent offline phase boundaries.
      result.listenerToDomByJs = round(row.fromWorker);
      result.listenerToDom = round((row.trace.dom - listener) / 1000);
      result.domToPaint = round(row.domToPaint);
      result.paintToPresent = round(row.paintToPresent);
      result.presented = round(row.presented);
    }
    return result;
  });
}

export function dispatchStats(rows) {
  const joined = rows.filter(r => !r.missing);
  const metrics = ['inputToPost', 'dispatchToWorker', 'workerToReply', 'compile', 'analysis', 'replyToDispatch',
    'inputToDispatch', 'dispatchToListener', 'rtt', 'listenerToDom', 'domToPaint', 'paintToPresent', 'presented', 'latestClosedPresentation',
    'layoutsBeforeDispatch', 'layoutMsBeforeDispatch', 'layoutsAfterDispatch', 'layoutMsAfterDispatch'];
  return { keys: rows.length, matched: joined.length,
    overlaps: joined.filter(r => r.replyToDispatch < 0 || r.dispatchToWorker < 0).length,
    interveningPaint: joined.filter(r => r.interveningPaint).length,
    earlierPaint: joined.filter(r => r.earlierPaint).length,
    postedBeforeFirstPaint: joined.filter(r => r.replyBeforeFirstPaint).length,
    closedByDispatch: joined.filter(r => r.targetOpportunityClosed).length,
    allObservedTargetFramesClosed: joined.filter(r => r.allObservedTargetFramesClosed).length,
    metrics: Object.fromEntries(metrics.map(k => [k, summary(joined.map(r => r[k]))])) };
}

export function replayDispatch(file) {
  const raw = readFileSync(file), source = JSON.parse(raw);
  const cases = {};
  for (const [kind, sample] of Object.entries(source.results)) {
    const archive = readFileSync(join(dirname(file), sample.trace.file));
    if (sha(archive) !== sample.trace.sha256) throw Error('Trace digest mismatch: ' + sample.trace.file);
    const events = JSON.parse(gunzipSync(archive)).traceEvents;
    if (events.length !== sample.trace.events) throw Error('Trace event count mismatch: ' + sample.trace.file);
    const rows = dispatchRows(events, sample.rows, goals[kind]);
    cases[kind] = { stats: dispatchStats(rows), rows };
  }
  return { source: sha(raw), cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, output] = process.argv.slice(2);
  if (!file || !output || resolve(file).toLowerCase() === resolve(output).toLowerCase()) throw Error('Specify separate benchmark JSON and dispatch JSON paths');
  const report = replayDispatch(file);
  writeFileSync(output, JSON.stringify(report, null, 2));
  for (const [name, entry] of Object.entries(report.cases)) {
    const { keys, matched, earlierPaint, closedByDispatch, metrics } = entry.stats;
    console.log(name, matched + '/' + keys, 'earlierPaint', earlierPaint, 'targetFrameClosed', closedByDispatch,
      ...Object.entries(metrics).map(([key, m]) => key + '=' + m.p50 + '/' + m.p95));
  }
}
