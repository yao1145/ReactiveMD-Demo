// Performance acceptance is opt-in. A pooled P95 can hide a regression in
// every paired process. Check both launch orders on the original key samples.
import assert from 'node:assert/strict';
import { goals, summary } from './preview-timing.mjs';

export function evaluateStructuralGate(runs) {
  const minPairsPerOrder = 3, minKeys = 31, workerGoal = 50, displayGoal = goals.structure;
  const failures = [];
  const rounds = new Map();
  const byOrder = { AB: [], BA: [] };
  const sampleSize = runs[0]?.rows.length;
  for (const run of runs) {
    assert.ok(run.variant === 'baseline' || run.variant === 'candidate');
    assert.ok(Number.isSafeInteger(run.round) && run.round > 0);
    const pair = rounds.get(run.round) ?? {};
    assert.ok(!pair[run.variant], 'Duplicate arm in round ' + run.round);
    pair[run.variant] = run;
    rounds.set(run.round, pair);
    assert.equal(run.rows.length, sampleSize, 'Different number of keys');
    const indices = new Set();
    for (const row of run.rows) {
      assert.ok(Number.isSafeInteger(row.index) && !indices.has(row.index), 'Duplicate or invalid key');
      indices.add(row.index);
      if (row.status === 'presented') {
        assert.ok([row.rtt, row.presented].every(x => Number.isFinite(x) && x >= 0), 'Invalid latency');
      }
    }
  }
  if (!sampleSize || sampleSize < minKeys) failures.push('Insufficient keys per run');
  const comparisons = [];
  const percentile = (rows, field) => summary(rows.filter(r => r.status === 'presented').map(r => r[field])).p95;
  for (const [round, pair] of rounds) {
    const { baseline: a, candidate: b } = pair;
    assert.ok(a && b, 'Incomplete process pair');
    for (const r of [a, b]) assert.ok(Date.parse(r.started) < Date.parse(r.finished), 'Invalid timestamps');
    const order = Date.parse(a.finished) <= Date.parse(b.started) ? 'AB'
      : Date.parse(b.finished) <= Date.parse(a.started) ? 'BA' : null;
    assert.ok(order, 'Overlapping processes');
    assert.deepEqual(a.rows.map(r => [r.index, r.key]), b.rows.map(r => [r.index, r.key]), 'Different keys');
    if (![...a.rows, ...b.rows].every(row => row.status === 'presented' && row.calls === 1 &&
        row.sourceMatches && row.visible)) failures.push('Incomplete attribution or incorrect input: round ' + round);
    byOrder[order].push(pair);
    comparisons.push({ round, order, baseline: percentile(a.rows, 'presented'), candidate: percentile(b.rows, 'presented') });
  }
  const metrics = {};
  for (const [order, subset] of Object.entries({ ...byOrder, pooled: [...rounds.values()] })) {
    const baseline = subset.flatMap(pair => pair.baseline.rows);
    const candidate = subset.flatMap(pair => pair.candidate.rows);
    const displayP95 = percentile(candidate, 'presented'), workerP95 = percentile(candidate, 'rtt');
    metrics[order] = { pairs: subset.length, keysPerArm: candidate.length, baselineP95: percentile(baseline, 'presented'),
      displayP95, workerP95 };
    if (subset.length < minPairsPerOrder) failures.push(order + ': insufficient process pairs');
    if (displayP95 === null || displayP95 > displayGoal) failures.push(order + ': CDP presentation P95');
    if (workerP95 === null || workerP95 > workerGoal) failures.push(order + ': Worker RTT P95');
  }
  if (byOrder.AB.length !== byOrder.BA.length) failures.push('Unbalanced launch orders');
  if ([metrics.AB, metrics.BA].every(m => m.displayP95 !== null && m.baselineP95 !== null &&
    m.displayP95 > m.baselineP95)) failures.push('Slower P95 in both launch orders');
  const slowerPairs = comparisons.filter(c => c.baseline !== null && c.candidate !== null && c.candidate > c.baseline).length;
  if (slowerPairs && slowerPairs === comparisons.length) failures.push('Slower P95 in every paired process');
  return { pass: !failures.length, failures, limits: { minPairsPerOrder, minKeys, workerGoal, displayGoal },
    metrics, comparisons, slowerPairs };
}
