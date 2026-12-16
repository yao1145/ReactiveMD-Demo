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

const ORDER = ['boot', 'frame', 'type', 'react', 'reveal', 'hold', 'out', 'fade'];

/** Read the intro state and the playground underneath it. */
function recordIntro() {
  function readState() {
    const intro = document.querySelector('.intro');
    const box = document.querySelector('.intro-page');
    const doc = box?.querySelector('.local-document');
    const brandElement = document.querySelector('.intro-brand');
    const brand = brandElement?.getBoundingClientRect();
    const fits = box && doc
      ? (() => {
        const page = box.getBoundingClientRect();
        const document = doc.getBoundingClientRect();
        return document.bottom <= page.bottom + 1 && document.right <= page.right + 1;
      })()
      : null;
    const ringOn = selector => {
      const node = box?.querySelector(selector);
      if (!node) return false;
      // The ring is a stack of shadows; idle controls keep the same layers transparent.
      const shadow = getComputedStyle(node).boxShadow.replace(/rgba\(0, 0, 0, 0\)|transparent/g, '');
      return /rgba?\(|color\(|srgb/.test(shadow);
    };
    const wire = document.querySelector('.intro-wire')?.getBoundingClientRect();
    const pulse = document.querySelector('.intro-pulse')?.getBoundingClientRect();
    const pulseInside = wire && pulse && wire.height > 0
      ? pulse.top >= wire.top - 1 && pulse.bottom <= wire.bottom + 1
      : null;
    const introRect = intro?.getBoundingClientRect();
    const mark = document.querySelector('.intro-mark');
    const caretStyle = mark ? getComputedStyle(mark, '::after') : null;
    const root = document.documentElement;
    return {
      phase: intro?.getAttribute('data-phase') ?? null,
      visible: Boolean(intro),
      status: document.querySelector('.intro-status')?.textContent ?? null,
      tagline: document.querySelector('.intro-tagline')?.textContent ?? null,
      appReady: Boolean(document.querySelector('.workbench .local-document')),
      typed: document.querySelector('.intro-source')?.textContent?.length ?? 0,
      preview: box?.textContent ?? '',
      stage: box ? getComputedStyle(box).opacity : null,
      introOpacity: intro ? getComputedStyle(intro).opacity : null,
      brandOpacity: brandElement ? getComputedStyle(brandElement).opacity : null,
      brandCenter: brand ? [brand.left + brand.width / 2, brand.top + brand.height / 2] : null,
      introCenter: introRect ? [introRect.left + introRect.width / 2, introRect.top + introRect.height / 2] : null,
      introWidth: introRect ? introRect.width : null,
      caret: caretStyle && caretStyle.content !== 'none' && caretStyle.display !== 'none' ? caretStyle.content : null,
      pageLocked: root.dataset.intro === 'on' && getComputedStyle(root).overflowY === 'hidden',
      ring: {
        slider: ringOn('[data-rmd-component="slider"]'),
        toggle: ringOn('[data-rmd-component="toggle"]'),
      },
      pulseInside,
      fits,
    };
  }

  // Record in the browser so screenshot encoding cannot hide short phases.
  window.introFrames = [];
  function sample() {
    const state = readState();
    if (state.visible) window.introFrames.push(state);
    if (state.visible || !window.introFrames.length) requestAnimationFrame(sample);
  }
  sample();
}

/** Follow one intro run, recording phases and capturing a screenshot of each new phase. */
async function watchIntro(page, label, { screenshots = true } = {}) {
  const phases = [];
  await page.evaluate(recordIntro);
  const deadline = Date.now() + 20000;
  let started = false;
  let midTyping = false;
  let midReact = false;
  let midToggle = false;
  let midComplete = false;
  let midReveal = false;
  let revealAt = 0;
  const capture = path => (screenshots ? page.screenshot({ path }) : Promise.resolve());
  while (Date.now() < deadline) {
    const state = await page.evaluate(() => document.querySelector('.intro') && window.introFrames.at(-1));
    if (!state) {
      if (started) break;
    } else {
      started = true;
      if (phases.at(-1) !== state.phase) {
        phases.push(state.phase);
        if (state.phase === 'reveal') revealAt = Date.now();
        await capture(`artifacts/intro/${label}-${phases.length}-${state.phase}.png`);
      } else if (state.phase === 'type' && state.typed > 120 && !midTyping) {
        midTyping = true;
        await capture(`artifacts/intro/${label}-typing.png`);
      } else if (state.phase === 'react' && /[2-8]0%/.test(state.preview) && !midReact) {
        midReact = true;
        await capture(`artifacts/intro/${label}-reacting.png`);
      } else if (state.phase === 'react' && state.ring.toggle && !midToggle) {
        midToggle = true;
        await capture(`artifacts/intro/${label}-switching.png`);
      } else if (state.phase === 'react' && state.preview.includes('100%') && !midComplete) {
        midComplete = true;
        await capture(`artifacts/intro/${label}-complete.png`);
      } else if (state.phase === 'reveal' && revealAt && Date.now() - revealAt >= 300 && !midReveal) {
        midReveal = true;
        await capture(`artifacts/intro/${label}-handing-over.png`);
      }
    }
    await page.waitForTimeout(32);
  }
  const states = await page.evaluate(() => window.introFrames);
  const sequence = states.map(state => state.phase).filter((phase, index) => phase !== states[index - 1]?.phase);
  return { phases: sequence, states };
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
  const navigated = Date.now();

  // The static splash in index.html holds the wordmark until the app takes over.
  const boot = page.locator('#intro-boot');
  const bootSeen = await boot.waitFor({ state: 'visible', timeout: 2500 }).then(() => true, () => false);
  if (!process.env.DEMO_URL) expect(bootSeen).toBe(true);
  if (bootSeen) {
    await page.screenshot({ path: `artifacts/intro/${label}-0-boot.png` });
    // The wordmark stands alone without a caret.
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.intro-boot-mark'), '::after').content)).toBe('none');
  }

  const { phases, states } = await watchIntro(page, label);
  // The version the intro recorded for this visitor.
  const seen = await page.evaluate(() => localStorage.getItem('reactive-md:intro-seen'));
  return { page, errors, workers, phases, states, navigated, ended: Date.now(), seen };
}

try {
  // A fresh visit plays the intro while the playground loads underneath it.
  for (const [label, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['mobile', { width: 390, height: 844 }],
    ['landscape', { width: 844, height: 390 }],
  ]) {
    const { page, errors, workers, phases, states, navigated, ended } = await playIntro(label, { viewport });

    expect(phases.filter(phase => ORDER.includes(phase))).toEqual(
      ORDER.filter(phase => phases.includes(phase)),
    );
    expect(phases).toContain('type');
    expect(phases).toContain('react');
    expect(phases).toContain('reveal');
    expect(phases).toContain('hold');
    expect(phases).toContain('out');
    expect(phases).toContain('fade');

    // The playground rendered its first document, and its compile worker booted, while the intro played.
    // Production starts the worker from the early boot-splash entry before React mounts, so count
    // from navigation rather than from the first visible boot splash.
    expect(states.filter(state => state.appReady).length).toBeGreaterThan(0);
    expect(workers.filter(time => time >= navigated && time <= ended).length).toBeGreaterThan(0);

    // The typed source grew, and the reading progress ended on a full 100%.
    expect(Math.max(...states.map(state => state.typed))).toBeGreaterThan(100);
    const last = states.at(-1);
    expect(last.preview).toContain('100%');
    expect(last.preview).toContain('已读');
    expect(last.preview).toContain('10 / 10');
    expect(last.status).toContain('ready');

    // The document never outgrows its page, so its last line stays visible.
    const measured = states.filter(state => state.fits !== null);
    expect(measured.length).toBeGreaterThan(0);
    expect(measured.every(state => state.fits)).toBe(true);

    // The demo moves the controls without a pointer, so the driven control wears
    // a focus ring, and the ring is gone once the demo is over.
    const reacting = states.filter(state => state.phase === 'react');
    expect(reacting.some(state => state.ring.slider)).toBe(true);
    expect(reacting.some(state => state.ring.toggle)).toBe(true);
    const held = states.filter(state => state.phase === 'hold');
    expect(held.length).toBeGreaterThan(0);
    expect(held.every(state => !state.ring.slider && !state.ring.toggle)).toBe(true);

    // The document has left the stage before the brand returns to the centre,
    // and the brand stays there while it leaves, so the wordmark never crosses
    // the sheet or the playground.
    expect(held.every(state => state.stage === '0')).toBe(true);
    const leaving = states.filter(state => state.phase === 'out' || state.phase === 'fade');
    expect(leaving.length).toBeGreaterThan(0);
    for (const state of leaving) {
      expect(Math.abs(state.brandCenter[0] - state.introCenter[0])).toBeLessThanOrEqual(2);
      expect(Math.abs(state.brandCenter[1] - state.introCenter[1])).toBeLessThanOrEqual(12);
    }

    // The wordmark carries no caret, and the page stays locked and keeps its
    // width, so no scrollbar can appear and shift the overlay.
    expect(states.every(state => state.caret === null)).toBe(true);
    expect(states.every(state => state.pageLocked)).toBe(true);
    expect(new Set(states.map(state => state.introWidth)).size).toBe(1);

    // The text layer leaves while the backdrop still covers the workbench, and
    // the main interface only fades in afterwards.
    expect(states.filter(state => state.phase === 'out').every(state => state.introOpacity === '1')).toBe(true);
    expect(states.filter(state => state.phase === 'fade').every(state => Number(state.brandOpacity) <= 0.1)).toBe(true);

    // The divider pulse that carries the preview update stays on its wire, so
    // it never crosses the sheet's title bar. The stacked portrait layout hides
    // the wire, so there is nothing to check there.
    const stacked = viewport.width <= 760 && viewport.height >= viewport.width;
    const pulsed = states.filter(state => state.pulseInside !== null);
    if (!stacked) {
      expect(pulsed.length).toBeGreaterThan(0);
      expect(pulsed.every(state => state.pulseInside)).toBe(true);
    }

    // The preview document stays mounted while new blocks arrive.
    expect(await page.evaluate(() => window.__remounts)).toBe(0);

    // The intro is gone and the playground is interactive.
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await expect(page.locator('#intro-boot')).toHaveCount(0);
    // The intro released the page when it ended.
    expect(await page.evaluate(() => document.documentElement.dataset.intro)).toBe('off');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden');
    expect(errors).toEqual([]);

    // Returning visitors go straight from the static wordmark to the workbench.
    await page.goto(baseURL);
    await expect(page.locator('#intro-boot')).toHaveCount(0);
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await page.close();
  }

  // Replay only when the walkthrough revision changes.
  {
    const { page, seen } = await playIntro('version', {});
    await page.close();
    expect(seen).toBeTruthy();

    const current = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await current.addInitScript(value => localStorage.setItem('reactive-md:intro-seen', value), seen);
    await current.goto(`${baseURL}/`, { waitUntil: 'commit' });
    await expect(current.locator('.workbench .local-document')).toBeVisible();
    await expect(current.locator('.intro')).toHaveCount(0);
    await current.close();

    const stale = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await stale.addInitScript(() => localStorage.setItem('reactive-md:intro-seen', 'stale-version'));
    await stale.goto(`${baseURL}/`, { waitUntil: 'commit' });
    const full = await watchIntro(stale, 'stale-version', { screenshots: false });
    expect(full.phases).toContain('type');
    expect(full.phases).toContain('react');
    expect(full.phases).toContain('reveal');
    await stale.close();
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
    // No intro means the page is never locked.
    expect(await page.evaluate(() => document.documentElement.dataset.intro)).toBe('off');
    await page.close();
  }

  // A slow first load keeps the intro on its last beat until the playground has its document.
  if (!process.env.DEMO_URL) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route('**/content/examples/scenarios/welcome/en.reactive.md*', async route => {
      await new Promise(resolve => setTimeout(resolve, 8000));
      await route.continue();
    });
    await page.goto(`${baseURL}/?intro=1`, { waitUntil: 'commit' });
    const { phases, states } = await watchIntro(page, 'slow-source', { screenshots: false });
    // The react beat holds, still loading, while the playground waits for its source.
    expect(states.some(state => state.phase === 'react' && !state.appReady)).toBe(true);
    // The sheet only leaves once the playground can take over, so no loading state shows through.
    expect(phases.filter(phase => ORDER.includes(phase))).toEqual(
      ORDER.filter(phase => phases.includes(phase)),
    );
    const revealing = states.filter(state => ['reveal', 'hold', 'out', 'fade'].includes(state.phase));
    expect(revealing.length).toBeGreaterThan(0);
    expect(revealing.every(state => state.appReady)).toBe(true);
    await expect(page.locator('.intro')).toHaveCount(0);
    await expect(page.locator('.workbench .local-document')).toBeVisible();
    await page.close();
  }

  console.log('intro verified');
} finally {
  await browser.close();
  await server?.close();
}
