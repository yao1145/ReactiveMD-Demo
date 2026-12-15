import { expect } from '@playwright/test';
import { restoreWorkbenchExample, switchWorkbenchLanguage } from './workbench-ui.mjs';

function pathOf(url) {
  return (typeof url === 'string' ? new URL(url) : url).pathname;
}

function devFile(path) {
  return url => pathOf(url).endsWith(`/${path}`);
}

function builtAsset(name) {
  const base = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exclude = name === 'local-compile-worker' ? '(?!v3-)' : '';
  const pattern = new RegExp(`/assets/${base}-${exclude}[^/]+\\.js$`);
  return url => pattern.test(pathOf(url));
}

// Development serves source modules by path; the production build emits hashed
// chunks whose filenames drop the source directory.
function devOrBuilt(path, name) {
  const dev = devFile(path);
  const built = builtAsset(name);
  return url => dev(url) || built(url);
}

const GUIDE_EN = devOrBuilt('content/guides/user-guide/en.md', 'en');
const GUIDE_ZH = devOrBuilt('content/guides/user-guide/zh.md', 'zh');
const STREAMING_SAMPLE = devOrBuilt('src/streaming/streaming-sample.tsx', 'streaming-sample');
const WORKBENCH_EDITOR = devOrBuilt('src/app/workbench-editor.ts', 'workbench-editor');
const DEVELOPER_TOOLS = devOrBuilt('src/developer/developer-tools.tsx', 'developer-tools');
const GAMES_SOURCE = devOrBuilt('src/content/games-source.ts', 'games-source');

function isExampleSource(url) {
  const path = pathOf(url);
  return /\/content\/examples\/[^/]+\/[^/]+\/(?:en|zh)\.reactive\.md$/.test(path)
    || /\/assets\/(?:en|zh)\.reactive-[^/]+\.js$/.test(path);
}

// Production example chunks keep only the language and a hash in their names,
// so identify each chunk by text unique to its source file.
const EXAMPLE_MARKERS = [
  ['welcome:en', 'Welcome to <text size='],
  ['welcome:zh', '欢迎来到 <text size='],
  ['proposal:en', 'A reading corner for the community room'],
  ['proposal:zh', '把社区活动室的一角留给阅读'],
  ['survey:en', 'What shall we learn this weekend?'],
  ['survey:zh', '这个周末，一起学点什么？'],
  ['classroom:en', 'Building a square wave from sine waves'],
  ['classroom:zh', '用正弦波拼出一个方波'],
];

function classifyExample(body) {
  return EXAMPLE_MARKERS.find(([, marker]) => body.includes(marker))?.[0] ?? null;
}

function createExampleTracker(page) {
  const loaded = new Set();
  const urls = new Map();
  const unknown = [];
  const holds = new Map();
  const hold = key => {
    const entry = {
      seen: false,
      release: Promise.withResolvers(),
      done: Promise.withResolvers(),
    };
    holds.set(key, entry);
    return entry;
  };
  page.route(isExampleSource, async route => {
    const response = await route.fetch();
    const body = await response.text();
    const key = classifyExample(body);
    if (key) {
      loaded.add(key);
      urls.set(key, route.request().url());
    } else {
      unknown.push(route.request().url());
    }
    const held = key ? holds.get(key) : undefined;
    if (held) {
      held.seen = true;
      await held.release.promise;
      holds.delete(key);
    }
    await route.fulfill({ response, body });
    held?.done.resolve();
  });
  return { loaded, urls, unknown, hold };
}

export async function verifyOnDemandContent(browser, baseURL) {
  const entry = new URL(baseURL);
  entry.searchParams.set('intro', '0');
  const workerName = entry.searchParams.get('compiler') === 'v2' ? 'local-compile-worker' : 'local-compile-worker-v3';
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const requests = [];
  const compileWorkers = [];
  await page.addInitScript(() => {
    window.exampleCompiles = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message?.documentId?.startsWith('example:')) window.exampleCompiles.push(message.documentId);
      return post.call(this, message, ...args);
    };
  });
  const tracker = createExampleTracker(page);
  const compileRequests = () => page.evaluate(() => window.exampleCompiles);
  const errors = [];
  page.on('request', request => requests.push(request.url()));
  const isCompileWorker = devOrBuilt('src/compilation/' + workerName + '.ts', workerName);
  page.on('worker', worker => {
    if (isCompileWorker(worker.url())) compileWorkers.push(worker);
  });
  page.on('pageerror', error => errors.push(error.message));
  const requested = matcher => requests.some(matcher);
  const nav = page.locator('.view-switch');
  const preview = page.locator('.preview-stage > .local-document');

  try {
    const welcomeHold = tracker.hold('welcome:en');
    try {
      await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
      await expect.poll(() => welcomeHold.seen, {
        message: 'The first example source is requested on demand',
        timeout: 15_000,
      }).toBe(true);
      await expect.poll(() => compileWorkers.length, {
        message: 'The compile Worker starts while the first example is loading',
        timeout: 10_000,
      }).toBe(1);
    } finally {
      welcomeHold.release.resolve();
      if (welcomeHold.seen) await welcomeHold.done.promise;
    }
    await expect(preview.getByRole('heading', { name: 'Welcome to Reactive MD!' })).toBeVisible();
    expect(tracker.loaded.has('welcome:en')).toBe(true);
    expect(tracker.urls.has('welcome:en')).toBe(true);
    await expect(page.locator('#source-editor, .developer-tools')).toHaveCount(0);
    expect([...tracker.loaded]).toEqual(['welcome:en']);
    expect(tracker.unknown).toEqual([]);
    for (const [name, matcher] of [
      ['games source', GAMES_SOURCE],
      ['guide en', GUIDE_EN],
      ['guide zh', GUIDE_ZH],
      ['streaming sample', STREAMING_SAMPLE],
      ['workbench editor', WORKBENCH_EDITOR],
      ['developer tools', DEVELOPER_TOOLS],
    ]) {
      expect(requested(matcher), name).toBe(false);
    }

    // Hold one source request past another selection. Its response must never
    // replace or persist the active example's draft.
    const proposalHold = tracker.hold('proposal:en');
    try {
      await page.getByText('Scenarios', { exact: true }).click();
      await page.locator('[data-tree-id="proposal"]').click();
      await expect.poll(() => proposalHold.seen, {
        message: 'The proposal source request starts before another selection',
        timeout: 10_000,
      }).toBe(true);
      await page.locator('[data-tree-id="survey"]').click();
      await expect(preview).toContainText('What shall we learn this weekend?');
      proposalHold.release.resolve();
      await proposalHold.done.promise;
      await expect.poll(() => page.evaluate(() => localStorage.getItem('reactive-md:local:source:en:survey')))
        .toContain('What shall we learn this weekend?');
      expect(await page.evaluate(() => localStorage.getItem('reactive-md:local:source:en:proposal'))).toBeNull();
      await expect(preview).toContainText('What shall we learn this weekend?');
      expect(compileWorkers).toHaveLength(1);
    } finally {
      proposalHold.release.resolve();
    }

    // Both results are already available. Changing documents must still
    // switch the preview and its interactive state even without a Worker job.
    const beforeSwitch = await compileRequests();
    expect(beforeSwitch).toContain('example:survey:en');
    await page.locator('[data-tree-id="welcome"]').click();
    await expect(preview.getByRole('heading', { name: 'Welcome to Reactive MD!' })).toBeVisible();
    await page.locator('[data-tree-id="survey"]').click();
    await expect(preview).toContainText('What shall we learn this weekend?');
    expect(await compileRequests()).toEqual(beforeSwitch);

    // Entering a view plays the loading animation for exactly as long as its
    // resources take to arrive.
    const loading = page.locator('.view-loading');
    const { promise: guideGate, resolve: releaseGuide } = Promise.withResolvers();
    await page.route(GUIDE_EN, async route => {
      await guideGate;
      await route.continue();
    }, { times: 1 });
    await nav.getByRole('button', { name: 'User Guide' }).click();
    await expect(loading).toBeVisible();
    await expect(loading).toContainText('Loading the user guide…');
    releaseGuide();
    await expect(page.getByRole('heading', { name: 'Reactive MD beginner guide' })).toBeVisible();
    await expect(loading).toHaveCount(0);
    await nav.getByRole('button', { name: 'Playground' }).click();
    await expect(preview).toContainText('What shall we learn this weekend?');
    expect(compileWorkers).toHaveLength(1);
    expect(await compileRequests()).toEqual(beforeSwitch);
    await nav.getByRole('button', { name: 'User Guide' }).click();
    await expect(page.getByRole('heading', { name: 'Reactive MD beginner guide' })).toBeVisible();
    expect(requested(GUIDE_EN)).toBe(true);
    expect(requested(GUIDE_ZH)).toBe(false);
    await switchWorkbenchLanguage(page);
    await expect(page.getByRole('heading', { name: 'Reactive MD 新用户指南' })).toBeVisible();
    expect(requested(GUIDE_ZH)).toBe(true);
    expect(tracker.loaded.has('survey:zh')).toBe(false);

    const { promise: streamingGate, resolve: releaseStreaming } = Promise.withResolvers();
    await page.route(STREAMING_SAMPLE, async route => {
      await streamingGate;
      await route.continue();
    }, { times: 1 });
    await nav.getByRole('button', { name: '流式', exact: true }).click();
    await expect(loading).toBeVisible();
    await expect(loading).toContainText('正在加载流式示例…');
    releaseStreaming();
    await page.getByTestId('streaming-start').click();
    await expect(page.getByTestId('streaming-preview').locator('.local-document')).toBeVisible();
    await expect(loading).toHaveCount(0);
    expect(requested(STREAMING_SAMPLE)).toBe(true);
    await nav.getByRole('button', { name: 'Playground' }).click();
    await expect(preview).toContainText('这个周末，一起学点什么？');
    expect(tracker.loaded.has('survey:zh')).toBe(true);
    expect((await compileRequests()).at(-1)).toBe('example:survey:zh');
    expect(tracker.unknown).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }

  const saved = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const savedTracker = createExampleTracker(saved);
    await saved.addInitScript(() => {
      localStorage.setItem('reactive-md:local:source:welcome', '# Saved draft');
    });
    await saved.goto(entry.href);
    await expect(saved.getByRole('heading', { name: 'Saved draft' })).toBeVisible();
    expect(savedTracker.loaded.size).toBe(0);
    expect(savedTracker.unknown).toEqual([]);
    const welcomeHold = savedTracker.hold('welcome:en');
    try {
      await restoreWorkbenchExample(saved);
      await expect.poll(() => welcomeHold.seen, {
        message: 'Restoring the example requests its source',
        timeout: 15_000,
      }).toBe(true);
      const drafts = await saved.evaluate(() => [
        localStorage.getItem('reactive-md:local:source:welcome'),
        localStorage.getItem('reactive-md:local:source:en:welcome'),
      ]);
      expect(drafts).toEqual([null, null]);
    } finally {
      welcomeHold.release.resolve();
    }
    await welcomeHold.done.promise;
    await expect(saved.getByRole('heading', { name: 'Welcome to Reactive MD!' })).toBeVisible();
    expect(savedTracker.loaded.has('welcome:en')).toBe(true);
    expect(savedTracker.unknown).toEqual([]);
  } finally {
    await saved.close();
  }
}
