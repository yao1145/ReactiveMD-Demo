// Inspect a single slow revision directly, not the difference of unrelated P95s.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { round, summary } from './preview-timing.mjs';

const [file, output] = process.argv.slice(2);
const input = JSON.parse(readFileSync(file, 'utf8'));
const result = { report: basename(file), build: input.build, browser: input.browser, results: {} };
for (const [name, record] of Object.entries(input.results)) {
  const rows = record.rows.filter(r => Number.isFinite(r.presented)).sort((a, b) => a.presented - b.presented);
  const slow = rows[Math.ceil(rows.length * 0.95) - 1];
  const segment = row => ({
    inputToSend: row.toWorker,
    toWorkerThread: row.toWorkerThread,
    workerTotal: row.workerTrace && row.workerTrace.sentAt - row.workerTrace.receivedAt,
    workerReturnQueue: row.fromWorkerThread,
    decodeAndAccept: row.decodeAndAccept,
    react: row.react,
    committedToDom: row.committedToDom,
    domToPaint: row.domToPaint,
    paintToPresentation: row.paintToPresent,
  });
  if (!slow) { result.results[name] = { coverage: record.coverage }; continue; }
  const durations = segment(slow);
  const ordered = Object.entries(durations).filter(([, v]) => Number.isFinite(v)).sort((a, b) => b[1] - a[1]);
  const joined = ordered.length === Object.keys(durations).length;
  const sum = ordered.reduce((total, [, value]) => total + value, 0);
  const segments = Object.fromEntries(Object.keys(durations).map(k => [k, summary(rows.map(r => segment(r)[k]))]));
  result.results[name] = {
    coverage: record.coverage, trace: record.trace, segments, slow,
    slowSegments: Object.fromEntries(ordered.map(([key, value]) => [key, round(value)])),
    sum: joined ? round(sum) : null, residualMs: joined ? round(slow.presented - sum) : null,
  };
  console.log(name, slow.index, slow.revision, round(slow.presented), result.results[name].slowSegments);
}
if (output) writeFileSync(output, JSON.stringify(result, null, 2));
