import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateStructuralGate } from './preview-structural-gate.mjs';

function samples() {
  return Array.from({ length: 6 }, (_, i) => ['baseline', 'candidate'].map((variant, j) => {
    const start = 10000 + i * 10000 + 3000 * (i < 3 ? j : 1 - j);
    const rows = Array.from({ length: 31 }, (_, index) => ({
      index, key: index % 2 ? 'z' : 'x', status: 'presented', calls: 1,
      sourceMatches: true, visible: true, rtt: 24, presented: 120 - j * 10,
    }));
    return { round: i + 1, variant, started: new Date(start).toISOString(),
      finished: new Date(start + 2000).toISOString(), rows };
  })).flat();
}

test('ordered samples retain raw nearest-rank timings and both launch directions', () => {
  const g = evaluateStructuralGate(samples());
  assert.equal(g.pass, true);
  assert.equal(g.metrics.AB.pairs, 3);
  assert.equal(g.metrics.BA.keysPerArm, 93);
  assert.equal(g.metrics.pooled.displayP95, 110);
});

test('a repeated slowdown below the absolute target still blocks approval', () => {
  const runs = samples();
  for (const r of runs) if (r.variant === 'candidate') for (const row of r.rows) row.presented = 127;
  const g = evaluateStructuralGate(runs);
  assert.equal(g.pass, false);
  assert.equal(g.slowerPairs, 6);
  assert.ok(g.failures.includes('Slower P95 in both launch orders'));
  assert.ok(g.failures.includes('Slower P95 in every paired process'));
});

test('one missing key, worker overshoot or unbalanced order blocks approval', () => {
  const runs = samples();
  runs[0].rows[17].status = 'missing-paint-frame';
  assert.equal(evaluateStructuralGate(runs).pass, false);
  const slow = samples();
  for (const row of slow[1].rows) row.rtt = 51;
  assert.equal(evaluateStructuralGate(slow).pass, false);
  assert.equal(evaluateStructuralGate(samples().slice(0, 10)).pass, false);
});

test('reject malformed or overlapping capture, rather than filtering it', () => {
  for (const corrupt of [
    runs => { runs[0].rows[0].presented = NaN; },
    runs => { runs[0].rows[1].index = 0; },
    runs => { runs[5].rows[2].key = 'z'; },
    runs => { runs[2].finished = runs[3].finished; },
  ]) {
    const runs = samples(); corrupt(runs);
    assert.throws(() => evaluateStructuralGate(runs));
  }
});
