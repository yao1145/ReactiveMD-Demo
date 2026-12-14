// Pure trace analysis. Times in the CDP log are monotonic microseconds;
// browser events in the rows are milliseconds relative to performance.timeOrigin.
export const goals = Object.freeze({ ordinary: 32, complex: 50, semantic: 100, structure: 150, table: 60 });
export const round = n => Math.round(n * 100) / 100;
export function summary(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const quantile = q => sorted.length ? round(sorted[Math.ceil(sorted.length * q) - 1]) : null;
  return { n: sorted.length, p50: quantile(0.5), p95: quantile(0.95), max: quantile(1) };
}

export function presentation(events, rows) {
  const byTime = [...events].sort((a, b) => a.ts - b.ts);
  const presentations = new Map(), marks = new Map(), threads = new Map();
  for (const e of byTime) {
    if (e.name.startsWith('rmd-')) marks.set(e.name, e);
    if (e.name === 'AnimationFrame::Presentation' && e.args?.id) {
      presentations.set(e.pid + ':' + e.args.id, e);
    }
    if (!['AnimationFrame', 'Paint', 'Layout', 'UpdateLayoutTree'].includes(e.name)) continue;
    const id = e.pid + ':' + e.tid;
    if (!threads.has(id)) threads.set(id, []);
    threads.get(id).push(e);
  }
  for (const row of rows) {
    const key = marks.get('rmd-key:' + row.index);
    const dom = marks.get('rmd-dom:' + row.index);
    const raf = marks.get('rmd-raf:' + row.index);
    const missing = reason => { row.status = reason; };
    if (!row.calls) { missing(row.supersededBy != null ? 'merged-before-send' : 'missing-request'); continue; }
    if (row.dom == null) { missing(row.supersededBy != null ? 'merged-before-dom' : 'missing-dom'); continue; }
    if (!key || !dom || !raf) { missing('missing-mark'); continue; }
    const timeline = threads.get(key.pid + ':' + key.tid) ?? [];
    const frame = timeline.findLast(e => e.name === 'AnimationFrame' && e.ph === 'b' && e.ts <= raf.ts);
    const end = timeline.find(e => e.name === 'AnimationFrame' && e.ph === 'e' && e.ts >= raf.ts);
    const paint = timeline.find(e => e.name === 'Paint' && e.ts >= raf.ts);
    const next = timeline.find(e => e.name === 'AnimationFrame' && e.ph === 'b' && e.ts > raf.ts);
    if (!frame || !paint || !end || (next && next.ts < paint.ts)) { missing('missing-paint-frame'); continue; }
    // A newer correct DOM in this frame supersedes the old one. This is distinct
    // from losing a trace event, even if both revisions had an rAF callback.
    const later = rows.find(other => other.index > row.index && marks.get('rmd-dom:' + other.index)?.ts <= paint.ts);
    if (later) { row.supersededBy = later.index; missing('merged-before-paint'); continue; }
    if (!row.visible) { missing('missing-visibility'); continue; }
    const elapsed = ts => (ts - key.ts) / 1000 + row.observed - row.start;
    row.toPaint = elapsed(paint.ts);
    row.domToPaint = (paint.ts - dom.ts) / 1000;
    row.frame = frame.args.id;
    row.trace = { key: key.ts, dom: dom.ts, raf: raf.ts, paint: paint.ts,
      started: frame.args.animation_frame_timing_info?.begin_frame_id?.sequence_number };
    const layouts = timeline.filter(e => e.ts >= key.ts && e.ts <= paint.ts && e.name === 'Layout');
    row.layouts = layouts.length;
    row.layoutMs = layouts.reduce((sum, e) => sum + (e.dur ?? 0), 0) / 1000;
    row.styles = timeline.filter(e => e.ts >= key.ts && e.ts <= paint.ts && e.name === 'UpdateLayoutTree').length;
    // Match Chromium's actual compositor event by animation-frame id. Long
    // frames can span vsyncs; never substitute rAF, Paint or a fixed interval.
    const display = presentations.get(key.pid + ':' + row.frame);
    if (!display || display.ts < paint.ts || display.ts < end.ts) { missing('missing-presentation'); continue; }
    row.trace.presentation = display.ts;
    row.trace.displayed = display.args.begin_frame_id?.sequence_number;
    row.presented = elapsed(display.ts);
    row.paintToPresent = (display.ts - paint.ts) / 1000;
    row.status = 'presented';
  }
}

export function deriveRows(rows) {
  for (const [i, row] of rows.entries()) {
    row.queue = row.observed - row.start;
    if (i > 0) row.interval = row.start - rows[i - 1].start;
    if (row.sent != null) row.toWorker = row.sent - row.start;
    if (row.dom != null) {
      row.fromKey = row.dom - row.start;
      if (row.received != null) row.fromWorker = row.dom - row.received;
    }
    if (row.accepted != null && row.received != null) row.decodeAndAccept = row.accepted - row.received;
    if (row.accepted != null && row.committed != null) row.react = row.committed - row.accepted;
    if (row.dom != null && row.committed != null) row.committedToDom = row.dom - row.committed;
    if (row.workerTrace) {
      row.toWorkerThread = row.workerTrace.receivedAt - row.sentEpoch;
      row.fromWorkerThread = row.receivedEpoch - row.workerTrace.sentAt;
    }
  }
}

export function summarize(kind, rows) {
  const fields = ['queue', 'toWorker', 'toWorkerThread', 'compile', 'analysisMs', 'patchEncodeMs', 'fromWorkerThread',
    'rtt', 'decodeAndAccept', 'react', 'committedToDom', 'fromWorker', 'fromKey', 'domToPaint', 'toPaint',
    'paintToPresent', 'presented', 'afterRaf', 'layouts', 'layoutMs', 'styles', 'patchJsonBytes', 'analysisJsonBytes',
    'newRoots', 'reusedRootsChanged', 'unchangedRootRenders', 'rootMounts'];
  const metrics = Object.fromEntries(fields.map(k => [k, summary(rows.map(r => r[k]))]));
  const statuses = {}, routes = {};
  for (const row of rows) {
    statuses[row.status] = (statuses[row.status] ?? 0) + 1;
    if (row.calls) {
      const route = [row.backend, row.route, row.fallbackReason].filter(Boolean).join('/') || 'unknown';
      routes[route] = (routes[route] ?? 0) + 1;
    }
  }
  const merged = rows.filter(row => row.status?.startsWith('merged-')).length;
  const coverage = {
    keys: rows.length, dispatched: rows.filter(r => r.calls > 0).length,
    visible: rows.filter(r => r.visible).length, presented: metrics.presented.n, merged,
    missing: rows.length - metrics.presented.n - merged,
    interval: summary(rows.map(row => row.interval)), statuses, routes,
  };
  const displayGoal = goals[kind], workerGoal = kind === 'ordinary' ? 20 : 50;
  const acceptance = {
    displayGoal, workerGoal,
    // Partial results are useful for diagnosis, never proof of acceptance.
    presented: coverage.missing || !metrics.presented.n ? null : metrics.presented.p95 <= displayGoal,
    worker: !metrics.rtt.n || metrics.rtt.n !== coverage.dispatched ? null : metrics.rtt.p95 <= workerGoal,
  };
  return { coverage, metrics, acceptance };
}
