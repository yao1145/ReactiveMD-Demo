import assert from 'node:assert/strict';
import { test } from 'node:test';
import { presentation, deriveRows, summarize, summary } from './preview-timing.mjs';

function frame(input = 0, base = 0, id = 'a') {
  const event = (name, ts, props) => ({ name, ts: base + ts * 1000, pid: 1, tid: 2, args: { id }, ...props });
  return [
    event('rmd-key:' + input, 0), event('rmd-dom:' + input, 3), event('AnimationFrame', 5, { ph: 'b' }),
    event('rmd-raf:' + input, 6), event('Layout', 7, { dur: 500 }), event('Paint', 8),
    event('AnimationFrame', 9, { ph: 'e' }), event('AnimationFrame::Presentation', 19, { tid: 4 }),
  ];
}
const row = (index = 0) => ({ index, calls: 1, visible: true, start: 100, observed: 101, sent: 102, received: 103,
  rtt: 1, accepted: 103.1, committed: 103.8, dom: 104 });

test('joins real compositor id across threads, preserving each key origin and its own segments', () => {
  const rows = [row()];
  const events = frame();
  events.push({ ...events.at(-1), ts: 50000, pid: 20 }); // wrong process
  presentation(events.toReversed(), rows);
  deriveRows(rows);
  const result = rows[0];
  assert.equal(result.presented, 20);
  assert.equal(result.toPaint, 9);
  assert.equal(result.layouts, 1);
  assert.equal(result.layoutMs, 0.5);
  assert.equal(result.toWorker + result.rtt + result.decodeAndAccept + result.react + result.committedToDom
    + result.domToPaint + result.paintToPresent, result.presented);
});

test('does not invent presentation from paint, another frame, another process or a later vsync', () => {
  const events = frame();
  for (const other of [[], [{ ...events.at(-1), args: { id: 'b' } }], [{ ...events.at(-1), pid: 20 }],
    [{ ...events.at(-1), ts: 7500 }]]) {
    const rows = [row()];
    presentation([...events.slice(0, -1), ...other], rows);
    assert.equal(rows[0].toPaint, 9);
    assert.equal(rows[0].presented, undefined);
    assert.equal(summarize('ordinary', rows).acceptance.presented, null);
  }
  const rows = [row()];
  presentation([...events, { ...events[2], ts: 7500, args: { id: 'b' } }], rows);
  assert.equal(rows[0].status, 'missing-paint-frame');
});

test('counts supersession separately from a missing frame, including coalescing before send', () => {
  const rows = [{ index: 0, calls: 0, supersededBy: 2 }, row(1), row(2), row(3)];
  const events = frame(2);
  events.push({ ...events[0], name: 'rmd-key:1', ts: -1000 },
    { ...events[1], name: 'rmd-dom:1', ts: 1000 }, { ...events[3], name: 'rmd-raf:1' });
  presentation(events, rows);
  const { coverage, acceptance } = summarize('ordinary', rows);
  assert.deepEqual(coverage.statuses, {
    'merged-before-send': 1, 'merged-before-paint': 1, presented: 1, 'missing-mark': 1,
  });
  assert.equal(coverage.merged, 2);
  assert.equal(coverage.missing, 1);
  assert.equal(acceptance.presented, null);
});

test('combines original sample values, with the nearest-rank convention', () => {
  assert.deepEqual(summary([NaN, undefined]), { n: 0, p50: null, p95: null, max: null });
  assert.deepEqual(summary(Array.from({ length: 40 }, (_, i) => i + 1)), { n: 40, p50: 20, p95: 38, max: 40 });
});
