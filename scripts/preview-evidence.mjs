import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { summary } from './preview-timing.mjs';

export const sha = input => createHash('sha256').update(input).digest('hex');
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
export function productionBuild(dist, diagnostic) {
  const dir = resolve(process.env.PREVIEW_PACKAGE_ROOT || dirname(dist));
  const files = readdirSync(dist, { recursive: true }).filter(file => statSync(resolve(dist, file)).isFile())
    .map(file => file.replaceAll('\\', '/')).sort();
  const probes = [];
  const contents = files.map(file => {
    const bytes = readFileSync(resolve(dist, file));
    if (file.endsWith('.js') && (bytes.includes('__rmdPreviewProbe') || bytes.includes('__rmdP4Trace'))) probes.push(file);
    return [file, sha(bytes)];
  });
  if (!diagnostic) assert.deepEqual(probes, [], 'A probe-enabled build cannot be scored.');
  const metadata = resolve(dir, 'preview-build.json');
  const overlay = existsSync(metadata) ? readJson(metadata) : undefined;
  let commit = process.env.PREVIEW_DEMO_COMMIT || overlay?.demo;
  if (!commit) {
    try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim(); }
    catch { throw Error('Set PREVIEW_DEMO_COMMIT for a build outside the repository'); }
  }
  const lockFile = resolve(dir, 'package-lock.json');
  const result = { commit, overlay, probes, fileCount: files.length, sha256: sha(JSON.stringify(contents)),
    packages: {}, diagnostic, lock: existsSync(lockFile) ? sha(readFileSync(lockFile)) : null };
  if (!result.lock) return result; // Archived dist without an installation: not eligible for a paired proof.
  const lock = readJson(lockFile);
  for (const name of ['reactive-md', 'reactive-md-editor']) {
    const { version, resolved, integrity } = lock.packages['node_modules/' + name];
    const entry = { version, integrity, resolved };
    if (resolved.startsWith('file:')) {
      const tgz = readFileSync(resolve(dir, resolved.slice(5)));
      entry.sha256 = sha(tgz);
      assert.equal('sha512-' + createHash('sha512').update(tgz).digest('base64'), integrity, name + ' lock SRI');
    }
    const installed = resolve(dir, 'node_modules', name, 'package.json');
    if (existsSync(installed)) {
      entry.installed = readJson(installed).version;
      assert.equal(entry.installed, version, name + ' installed version');
    }
    result.packages[name] = entry;
  }
  return result;
}
export function machine() {
  const cpu = cpus();
  return { os: platform(), release: release(), node: process.version,
    cpu: cpu[0].model, threads: cpu.length, memoryBytes: totalmem() };
}

export async function environment(page) {
  const info = await page.evaluate(async () => {
    await document.fonts.ready;
    const style = selector => {
      const s = getComputedStyle(document.querySelector(selector));
      return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight];
    };
    const stamps = [];
    for (let i = 0; i <= 20; i++) stamps.push(await new Promise(resolve => requestAnimationFrame(resolve)));
    return { language: navigator.language, userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemory: navigator.deviceMemory, dpr: devicePixelRatio, viewport: [innerWidth, innerHeight],
      screen: [screen.width, screen.height], fonts: { preview: style('.local-document'), editor: style('.cm-content'),
        loaded: Array.from(document.fonts).filter(f => f.status === 'loaded').map(f => f.family + ':' + f.weight).sort() },
      intervals: stamps.slice(1).map((v, i) => v - stamps[i]) };
  });
  info.rafInterval = summary(info.intervals);
  // Headless scheduling cadence, not evidence of a physical display refresh.
  info.estimatedHz = Math.round(1000 / info.rafInterval.p50);
  return info;
}

export function saveTrace(events, output, kind) {
  const file = output.replace(/\.json$/i, '') + '.' + kind + '.trace.json.gz';
  const compressed = gzipSync(JSON.stringify({ traceEvents: events }), { level: 3 });
  writeFileSync(file, compressed);
  return { file: basename(file), bytes: compressed.length, events: events.length, sha256: sha(compressed) };
}

// Target.getTargets is scoped to the fresh Playwright browser used here.
// No GC or heap snapshot is taken in a timed loop. Unsupported targets stay null.
export async function heapSnapshots(browser, page, cdp) {
  const current = await cdp.send('Target.getTargetInfo');
  const session = await browser.newBrowserCDPSession();
  const pageHeap = await cdp.send('Runtime.getHeapUsage').catch(() => null);
  const workers = [];
  try {
    const { targetInfos } = await session.send('Target.getTargets');
    for (const target of targetInfos) {
      if (target.type !== 'worker' || target.browserContextId !== current.targetInfo.browserContextId ||
          !target.url.startsWith(new URL(page.url()).origin + '/')) continue;
      const item = { file: basename(target.url), heap: null };
      workers.push(item);
      const attach = await session.send('Target.attachToTarget', { targetId: target.targetId, flatten: false }).catch(() => null);
      if (!attach) continue;
      const { sessionId } = attach;
      try {
        item.heap = await new Promise(resolve => {
          const done = result => {
            clearTimeout(timer);
            session.off('Target.receivedMessageFromTarget', receive);
            resolve(result);
          };
          const receive = event => {
            if (event.sessionId !== sessionId) return;
            const msg = JSON.parse(event.message);
            if (msg.id === 1) done(msg.result ?? null);
          };
          const timer = setTimeout(() => done(null), 1000);
          session.on('Target.receivedMessageFromTarget', receive);
          session.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'Runtime.getHeapUsage' }) })
            .catch(() => done(null));
        });
      } finally { await session.send('Target.detachFromTarget', { sessionId }).catch(() => {}); }
    }
    return { at: new Date().toISOString(), pageHeap, workers };
  } finally { await session.detach(); }
}
