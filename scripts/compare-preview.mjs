// node scripts/compare-preview.mjs <baseline-dist> <candidate-dist> <new-output-dir>
// PREVIEW_FIRST=candidate reverses launch order without swapping build labels.
// --balance <AB-dir> <BA-dir> <new-output-dir> replays both runs and pools
// individual rows. Keep the input reports and traces next to the new folder.
// A run is a clean browser process, one build and one cadence. Re-analysis uses
// only the stored samples and trace files: node scripts/compare-preview.mjs --replay <dir>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { deriveRows, goals, presentation, summarize } from './preview-timing.mjs';
import { sha } from './preview-evidence.mjs';

const script = fileURLToPath(new URL('./benchmark-preview.mjs', import.meta.url));
const [first, second, output, combined] = process.argv.slice(2);
const replay = first === '--replay';
const balance = first === '--balance';
assert.ok(first && second && (replay || output) && (!balance || combined),
  'Expected <baseline> <candidate> <out>, --replay <dir>, or --balance <AB> <BA> <out>');
const dir = resolve(replay ? second : balance ? combined : output);
const spec = join(dir, 'runs.json');
const sequence = ['baseline', 'candidate'];
const modes = { steady: 0, continuous: 125 };
if (balance) {
  assert.ok(!existsSync(dir), 'Use a new directory to preserve prior evidence.');
  const inputs = [resolve(second), resolve(output)];
  const runs = inputs.map(path => JSON.parse(readFileSync(join(path, 'runs.json'))));
  const { pairs, rounds } = runs[0];
  const plans = runs.flatMap((run, i) => {
    assert.equal(run.pairs, pairs);
    assert.equal(run.rounds, rounds);
    assert.equal(run.plans.length, pairs * sequence.length * Object.keys(modes).length);
    return run.plans.map(({ file, round, ...plan }, j) => {
      assert.equal(plan.variant, sequence[(j + i) % 2], 'Expected AB then BA');
      const name = plan.variant + '-' + round + '-' + plan.mode + '.json';
      assert.equal(file, name);
      const path = relative(dir, join(inputs[i], name));
      return { ...plan, round: round + pairs * i, file: path };
    });
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(spec, JSON.stringify({ plans, pairs: pairs * 2, rounds }, null, 2));
} else if (!replay) {
  const start = process.env.PREVIEW_FIRST || 'baseline';
  assert.ok(sequence.includes(start));
  const order = start === 'candidate' ? sequence.toReversed() : sequence;
  const pairs = Number(process.env.PREVIEW_PAIRS || 3);
  const rounds = Number(process.env.PREVIEW_ROUNDS || 40);
  assert.ok(Number.isSafeInteger(pairs) && pairs >= 3);
  assert.ok(Number.isSafeInteger(rounds) && rounds >= 1);
  assert.ok(!existsSync(dir), 'Use a new directory to preserve prior evidence.');
  mkdirSync(dir, { recursive: true });
  const plans = [];
  for (let round = 1; round <= pairs; round++) {
    for (const [mode, cadence] of Object.entries(modes)) {
      for (const variant of order) {
        plans.push({ round, mode, variant, cadence, file: variant + '-' + round + '-' + mode + '.json' });
      }
    }
  }
  writeFileSync(spec, JSON.stringify({ plans, pairs, rounds }, null, 2));
  for (const plan of plans) {
    const base = plan.variant === 'baseline';
    const root = base ? 'PREVIEW_BASE_' : 'PREVIEW_CANDIDATE_';
    console.log(plan.file);
    execFileSync(process.execPath, [script], { stdio: 'inherit', env: {
      ...process.env, PREVIEW_DIST: resolve(base ? first : second),
      PREVIEW_DEMO_COMMIT: process.env[root + 'COMMIT'] ?? '',
      PREVIEW_PACKAGE_ROOT: process.env[root + 'PACKAGE_ROOT'] ?? '',
      PREVIEW_REPORT: join(dir, plan.file), PREVIEW_ROUNDS: String(rounds),
      PREVIEW_CADENCE_MS: String(plan.cadence), PREVIEW_CASES: '', PREVIEW_DIAGNOSTICS: '0',
    } });
  }
}

const { plans, pairs, rounds } = JSON.parse(readFileSync(spec));
assert.equal(plans.length, pairs * sequence.length * Object.keys(modes).length);
assert.ok(pairs >= 3);
const samples = {}, builds = {}, fixtures = {}, environment = {}, reports = [], names = new Set();
for (const plan of plans) {
  const { variant, file, mode, cadence } = plan;
  assert.ok(sequence.includes(variant) && plan.round > 0 && plan.round <= pairs && cadence === modes[mode]);
  const identity = [variant, mode, plan.round].join(':');
  assert.ok(!names.has(identity)); names.add(identity);
  const bytes = readFileSync(join(dir, file));
  const report = JSON.parse(bytes);
  const { browser, channel, viewport, machine, harness, build, warm } = report;
  assert.equal(report.rounds, rounds);
  assert.equal(build.diagnostic, false);
  assert.ok(build.lock && build.packages['reactive-md']?.integrity && build.packages['reactive-md-editor']?.integrity);
  builds[variant] ??= build;
  assert.deepStrictEqual(builds[variant], build, 'Build changed during the comparison');
  const shared = { browser, channel, viewport, machine, harness, warm };
  environment.shared ??= shared;
  assert.deepStrictEqual(shared, environment.shared, 'Different browser, host, warm-up or harness');
  const groups = mode === 'continuous' ? ['ordinary', 'complex'] : Object.keys(goals);
  assert.deepStrictEqual(Object.keys(report.results).sort(), [...groups].sort());
  const stats = {};
  for (const kind of groups) {
    const result = report.results[kind];
    const { system, rows, source, characters, finalSource, previewText, headingTargets, controls, trace } = result;
    assert.equal(result.cadence ?? 0, cadence);
    assert.equal(result.stale, 0);
    assert.equal(rows.length, rounds);
    assert.ok(rows.at(-1).sourceMatches && rows.at(-1).visible);
    if (!cadence) assert.ok(rows.every(row => row.sourceMatches && row.visible && row.calls === 1));
    const fixture = { source, characters, finalSource, previewText, headingTargets, controls,
      dpr: system.dpr, viewport: system.viewport, fonts: system.fonts, language: system.language };
    fixtures[kind] ??= fixture;
    assert.deepStrictEqual(fixture, fixtures[kind], 'Different fixture, font or output: ' + file + ' ' + kind);
    const log = readFileSync(join(dirname(join(dir, file)), trace.file));
    assert.equal(sha(log), trace.sha256);
    const events = JSON.parse(gunzipSync(log)).traceEvents;
    assert.equal(events.length, trace.events);
    const derived = ['status', 'frame', 'toPaint', 'presented', 'domToPaint', 'paintToPresent', 'layouts',
      'layoutMs', 'styles', 'queue', 'interval', 'toWorker', 'fromKey', 'fromWorker', 'rtt'];
    const decoded = rows.map(row => {
      const copy = { ...row };
      delete copy.trace;
      for (const field of derived) delete copy[field];
      if (copy.sent != null && copy.received != null) copy.rtt = copy.received - copy.sent;
      return copy;
    });
    presentation(events, decoded);
    deriveRows(decoded);
    for (const [i, row] of rows.entries()) {
      for (const field of derived) assert.equal(row[field], decoded[i][field], field);
      assert.equal(JSON.stringify(row.trace), JSON.stringify(decoded[i].trace), 'Trace provenance');
    }
    // Missing trace events and merged keys remain explicit coverage states.
    // Never silently lose a scored latency by filtering a non-finite value.
    for (const row of decoded) {
      if (row.calls > 0) {
        for (const k of ['toWorker', 'rtt']) assert.ok(Number.isFinite(row[k]), file + ': ' + k);
      }
      if (row.status === 'presented') {
        for (const k of ['fromWorker', 'fromKey', 'toPaint', 'presented']) {
          assert.ok(Number.isFinite(row[k]), file + ': ' + k);
        }
      }
    }
    const calculated = summarize(kind, decoded);
    for (const field of ['metrics', 'coverage', 'acceptance']) assert.deepStrictEqual(result[field], calculated[field]);
    stats[kind] = { ...calculated, estimatedHz: system.estimatedHz, lastKey: result.lastKey };
    const groups = ((samples[mode] ??= {})[kind] ??= {});
    (groups[variant] ??= []).push(...decoded);
  }
  reports.push({ ...plan, sha256: sha(bytes), started: report.started, finished: report.finished, stats });
}
const pooled = {};
for (const [mode, groups] of Object.entries(samples)) {
  pooled[mode] = {};
  for (const [kind, variants] of Object.entries(groups)) {
    const group = pooled[mode][kind] = {};
    for (const variant of sequence) {
      assert.equal(variants[variant].length, pairs * rounds);
      // Pool individual rows. A percentile of percentiles would be misleading.
      group[variant] = summarize(kind, variants[variant]);
    }
    const p95 = v => group[v].metrics.presented.p95;
    const baseline = reports.filter(r => r.variant === 'baseline' && r.mode === mode)
      .map(r => r.stats[kind].metrics.presented.p95);
    if (baseline.every(Number.isFinite) && sequence.every(v => Number.isFinite(p95(v)))) {
      group.reductionMs = +(p95('baseline') - p95('candidate')).toFixed(2);
      group.baselineSpreadMs = +(Math.max(...baseline) - Math.min(...baseline)).toFixed(2);
    }
    console.log(mode, kind, ...sequence.map(v => JSON.stringify(group[v].metrics.presented)));
  }
}
writeFileSync(join(dir, 'comparison.json'), JSON.stringify({ builds, environment, fixtures, reports, pooled }, null, 2));
