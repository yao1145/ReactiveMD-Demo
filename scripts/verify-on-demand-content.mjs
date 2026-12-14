import { expect } from '@playwright/test';
import { restoreWorkbenchExample, switchWorkbenchLanguage } from './workbench-ui.mjs';

function contentAsset(path) {
  return url => new URL(url).pathname.endsWith(`/${path}`);
}

const WELCOME_EN = 'content/examples/scenarios/welcome/en.reactive.md';
const PROPOSAL_EN = 'content/examples/scenarios/proposal/en.reactive.md';
const SURVEY_EN = 'content/examples/scenarios/survey/en.reactive.md';
const WELCOME_ZH = 'content/examples/scenarios/welcome/zh.reactive.md';
const CLASSROOM_EN = 'content/examples/scenarios/classroom/en.reactive.md';
const SURVEY_ZH = 'content/examples/scenarios/survey/zh.reactive.md';
const GUIDE_EN = 'content/guides/user-guide/en.md';
const GUIDE_ZH = 'content/guides/user-guide/zh.md';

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
  const compileRequests = () => page.evaluate(() => window.exampleCompiles);
  const errors = [];
  page.on('request', request => requests.push(request.url()));
  page.on('worker', worker => {
    if (contentAsset('src/compilation/' + workerName + '.ts')(worker.url())) compileWorkers.push(worker);
  });
  page.on('pageerror', error => errors.push(error.message));
  const requested = name => requests.some(contentAsset(name));
  const nav = page.locator('.view-switch');
  const preview = page.locator('.preview-stage > .local-document');

  try {
    const welcome = contentAsset(WELCOME_EN);
    const { promise: waitForSource, resolve: releaseSource } = Promise.withResolvers();
    let heldSource;
    await page.route(welcome, route => {
      heldSource = waitForSource.then(() => route.continue());
      return heldSource;
    }, { times: 1 });
    try {
      const sourceRequested = page.waitForRequest(request => welcome(request.url()));
      await page.goto(entry.href, { waitUntil: 'domcontentloaded' });
      await sourceRequested;
      await expect.poll(() => compileWorkers.length, {
        message: 'The compile Worker starts while the first example is loading',
        timeout: 10_000,
      }).toBe(1);
    } finally {
      releaseSource();
      await heldSource;
    }
    await expect(preview.getByRole('heading', { name: 'Welcome to Reactive MD!' })).toBeVisible();
    expect(requested(WELCOME_EN)).toBe(true);
    await expect(page.locator('#source-editor, .developer-tools')).toHaveCount(0);
    for (const name of [PROPOSAL_EN, SURVEY_EN, WELCOME_ZH, CLASSROOM_EN, 'src/content/games-source.ts', GUIDE_EN, GUIDE_ZH, 'src/streaming/streaming-sample.tsx', 'src/app/workbench-editor.ts', 'src/developer/developer-tools.tsx']) {
      expect(requested(name), name).toBe(false);
    }

    // Hold one source request past another selection. Its response must never
    // replace or persist the active example's draft.
    const proposal = contentAsset(PROPOSAL_EN);
    const { promise: release, resolve: releaseProposal } = Promise.withResolvers();
    await page.route(proposal, async route => {
      await release;
      await route.continue();
    });
    try {
      await page.getByText('Scenarios', { exact: true }).click();
      const requestedProposal = page.waitForRequest(request => proposal(request.url()));
      await page.locator('[data-tree-id="proposal"]').click();
      await requestedProposal;
      await page.locator('[data-tree-id="survey"]').click();
      await expect(preview).toContainText('What shall we learn this weekend?');
      const response = page.waitForResponse(response => proposal(response.url()));
      releaseProposal();
      await (await response).finished();
      await expect.poll(() => page.evaluate(() => localStorage.getItem('reactive-md:local:source:en:survey')))
        .toContain('What shall we learn this weekend?');
      expect(await page.evaluate(() => localStorage.getItem('reactive-md:local:source:en:proposal'))).toBeNull();
      await expect(preview).toContainText('What shall we learn this weekend?');
      expect(compileWorkers).toHaveLength(1);
    } finally {
      releaseProposal();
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
    const guideSource = contentAsset(GUIDE_EN);
    const { promise: guideGate, resolve: releaseGuide } = Promise.withResolvers();
    await page.route(guideSource, async route => {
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
    expect(requested(SURVEY_ZH)).toBe(false);

    const streamingChunk = contentAsset('src/streaming/streaming-sample.tsx');
    const { promise: streamingGate, resolve: releaseStreaming } = Promise.withResolvers();
    await page.route(streamingChunk, async route => {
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
    expect(requested('src/streaming/streaming-sample.tsx')).toBe(true);
    await nav.getByRole('button', { name: 'Playground' }).click();
    await expect(preview).toContainText('这个周末，一起学点什么？');
    expect(requested(SURVEY_ZH)).toBe(true);
    expect((await compileRequests()).at(-1)).toBe('example:survey:zh');
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }

  const saved = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const savedRequests = [];
    saved.on('request', request => savedRequests.push(request.url()));
    await saved.addInitScript(() => {
      localStorage.setItem('reactive-md:local:source:welcome', '# Saved draft');
    });
    await saved.goto(entry.href);
    await expect(saved.getByRole('heading', { name: 'Saved draft' })).toBeVisible();
    expect(savedRequests.some(contentAsset(WELCOME_EN))).toBe(false);
    const welcome = contentAsset(WELCOME_EN);
    const { promise: release, resolve: releaseWelcome } = Promise.withResolvers();
    await saved.route(welcome, async route => {
      await release;
      await route.continue();
    });
    try {
      const requestedWelcome = saved.waitForRequest(request => welcome(request.url()));
      await restoreWorkbenchExample(saved);
      await requestedWelcome;
      const drafts = await saved.evaluate(() => [
        localStorage.getItem('reactive-md:local:source:welcome'),
        localStorage.getItem('reactive-md:local:source:en:welcome'),
      ]);
      expect(drafts).toEqual([null, null]);
    } finally {
      releaseWelcome();
    }
    await expect(saved.getByRole('heading', { name: 'Welcome to Reactive MD!' })).toBeVisible();
    expect(savedRequests.some(contentAsset(WELCOME_EN))).toBe(true);
  } finally {
    await saved.close();
  }
}
