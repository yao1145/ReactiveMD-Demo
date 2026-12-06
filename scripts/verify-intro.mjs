import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = process.env.DEMO_URL ? null : await createServer({ root, server: { host: '127.0.0.1', port: 0 } });
await server?.listen();
const baseURL = process.env.DEMO_URL ?? `http://127.0.0.1:${server.httpServer.address().port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'chromium';
const browser = await chromium.launch({ channel: channel === 'chromium' ? undefined : channel, headless: true });
await rm('artifacts/intro', { recursive: true, force: true });
await mkdir('artifacts/intro', { recursive: true });

const ORDER = ['boot', 'frame', 'type', 'react', 'reveal', 'out'];

/** Read the intro state and the playground underneath it. */
function readState(page) {
  return page.evaluate(() => {
    const intro = document.querySelector('.intro');
    const box = document.querySelector('.intro-page');
    const doc = box?.querySelector('.local-document');
    const fits = box && doc
      ? (() => {
        const page = box.getBoundingClientRect();
        const document = doc.getBoundingClientRect();
        return document.bottom <= page.bottom + 1 && document.right <= page.right + 1;
      })()
      : null;
    return {
      phase: intro?.getAttribute('data-phase') ?? null,
      visible: Boolean(intro),
      status: document.querySelector('.intro-status')?.textContent ?? null,
      tagline: document.querySelector('.intro-tagline')?.textContent ?? null,
      appReady: Boolean(document.querySelector('.workbench .local-document')),
      typed: document.querySelector('.intro-source')?.textContent?.length ?? 0,
      preview: box?.textContent ?? '',
      fits,
    };
  });
}

/** Follow one intro run, recording phases and capturing a screenshot of each new phase. */
async function watchIntro(page, label) {
  const phases = [];
  const states = [];
  const deadline = Date.now() + 20000;
  let started = false;
  let midTyping = false;
  let midReact = false;
  while (Date.now() < deadline) {
    const state = await readState(page);
    if (!state.visible) {
      if (started) break;
    } else {
      started = true;
      states.push(state);
      if (phases.at(-1) !== state.phase) {
        phases.push(state.phase);
        await page.screenshot({ path: `artifacts/intro/${label}-${phases.length}-${state.phase}.png` });
      } else if (state.phase === 'type' && state.typed > 120 && !midTyping) {
        midTyping = true;
        await page.screenshot({ path: `artifacts/intro/${label}-typing.png` });
      } else if (state.phase === 'react' && /[2-8] readers/.test(state.preview) && !midReact) {
        midReact = true;
        await page.screenshot({ path: `artifacts/intro/${label}-reacting.png` });
      }
    }
    await page.waitForTimeout(60);
  }
  return { phases, states };
}

/** Open the intro on a fresh page and follow it to the end. */
async function playIntro(label, { viewport, storage } = {}) {
  const page = await browser.newPage({ viewport: viewport ?? { width: 1440, height: 900 } });
  const errors = [];
  const workers = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('worker', worker => workers.push(Date.now()));
  // Count how often the preview document is torn down: a remount shows as a white flash.
  await page.addInitScript(() => {
    window.__remounts = 0;
    const watch = () => {
      const box = document.querySelector('.intro-page');
      if (!box) {
        requestAnimationFrame(watch);
        return;
      }
      new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.removedNodes) {
            if (node instanceof Element && node.classList.contains('local-document')) window.__remounts += 1;
          }
        }
      }).observe(box, { childList: true });
    };
    requestAnimationFrame(watch);
  });
  if (storage) {
    await page.addInitScript(entries => {
      for (const [key, value] of entries) localStorage.setItem(key, value);
    }, Object.entries(storage));
  }
  // Hold the entry module back so the static splash can be observed.
  if (!process.env.DEMO_URL) {
    await page.route('**/src/main.tsx', async route => {
      await new Promise(resolve => setTimeout(resolve, 700));
      await route.continue();
    });
  }
  await page.goto(`${baseURL}/?intro=1`, { waitUntil: 'commit' });

  // The static splash in index.html holds the wordmark until the app takes over.
  const boot = page.locator('#intro-boot');
  const bootSeen = await boot.waitFor({ state: 'visible', timeout: 2500 }).then(() => true, () => false);
  if (!process.env.DEMO_URL) expect(bootSeen).toBe(true);
  if (bootSeen) await page.screenshot({ path: `artifacts/intro/${label}-0-boot.png` });

  const started = Date.now();
  const { phases, states } = await watchIntro(page, label);
  return { page, errors, workers, phases, states, started, ended: Date.now() };
}

try {
  // A fresh visit plays the intro while the playground loads underneath it.
  for (const [label, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['mobile', { width: 390, height: 844 }],
    ['landscape', { width: 844, height: 390 }],
  ]) {
    const { page, errors, workers, phases, states, started, ended } = await playIntro(label, { viewport });

    expect(phases.filter(phase => ORDER.includes(phase))).toEqual(
      ORDER.filter(phase => phases.includes(phase)),
    );
    expect(phases).toContain('type');
    expect(phases).toContain('react');
    expect(phases).toContain('reveal');

    // The playground rendered its first document, and its compile worker booted, while the intro played.
    expect(states.filter(state => state.appReady).length).toBeGreaterThan(0);
    expect(workers.filter(time => time >= started && time <= ended).length).toBeGreaterThan(0);

    // The typed source grew, and the driven controls reached their final values.
    expect(Math.max(...states.map(state => state.typed))).toBeGreaterThan(150);
    const last = states.at(-1);
    expect(last.preview).toContain('9');
    expect(last.preview).toContain('这份文档在读者的设备上运行');
    expect(last.status).toContain('ready');

    // The document never outgrows its page, so its last line stays visible.
    const measured = states.filter(state => state.fits !== null);
    expect(measured.length).toBeGreaterThan(0);
    expect(measured.every(state => state.fits)).toBe(true);

    // The preview document stays mounted while new blocks arrive.
    expect(await page.evaluate(() => window.__remounts)).toBe(0);

    // The intro is gone and the playground is interactive.
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await expect(page.locator('#intro-boot')).toHaveCount(0);
    expect(errors).toEqual([]);

    // A second visit in the same session does not replay it.
    await page.goto(`${baseURL}/`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await page.close();
  }

  // The intro follows the saved theme and language.
  {
    const { page, errors, states } = await playIntro('dark-zh', {
      storage: { 'reactive-md:theme': 'dark', 'reactive-md:language': 'zh' },
    });
    expect(states.at(-1).tagline).toContain('在读者设备上运行');
    expect(states.at(-1).status).toContain('就绪');
    await expect(page.locator('.intro')).toHaveCount(0);
    expect(errors).toEqual([]);
    await page.close();
  }

  // Clicking outside the document skips the intro; playing with the document does not.
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${baseURL}/?intro=1`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.intro')).toBeVisible();
    await page.locator('.intro-page').click();
    await expect(page.locator('.intro')).toBeVisible();
    await page.locator('.intro-brand').click();
    await expect(page.locator('.intro')).toHaveCount(0, { timeout: 3000 });
    await page.close();
  }

  // The intro stays out of the way when it is turned off or motion is reduced.
  for (const [url, options] of [
    [`${baseURL}/?intro=0`, {}],
    [`${baseURL}/`, { reducedMotion: 'reduce' }],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await page.close();
  }

  console.log('intro verified');
} finally {
  await browser.close();
  await server?.close();
}
