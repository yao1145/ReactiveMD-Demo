import { clickWorkbenchAction } from './workbench-ui.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const baseURL = process.env.DEMO_URL ?? 'http://127.0.0.1:5173';
function exampleURL(id) {
  const url = new URL(baseURL);
  url.searchParams.set('example', id);
  url.searchParams.set('intro', '0');
  return url.href;
}
const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'msedge';
const artifacts = path.resolve('artifacts');
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }), headless: true });
const checks = [];
const errors = [];

const check = async (name, action) => {
  await action();
  checks.push(name);
  console.log(`PASS ${name}`);
};

try {
  const context = await browser.newContext({ viewport: { width: 1200, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(exampleURL('sci-fi-theme'));
  await page.getByRole('slider', { name: 'People', exact: true }).waitFor();
  const slider = page.getByRole('slider', { name: 'People', exact: true });
  await slider.focus();
  for (let index = 0; index < 4; index += 1) await slider.press('ArrowRight');
  await clickWorkbenchAction(page, 'Show source');
  await clickWorkbenchAction(page, /^Export/);
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();

  await check('dialog reports the changed parameter and enables the current baseline', async () => {
    await expect(dialog).toContainText('1 of 2 public parameters differ');
    const current = dialog.getByRole('radio', { name: /Current preview state/ });
    await expect(current).toBeEnabled();
    await current.check();
    await expect(current).toBeChecked();
  });

  const stateDownloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save current state', exact: true }).click();
  const stateDownload = await stateDownloadPromise;
  const statePath = path.join(artifacts, 'demo-export.state.json');
  await stateDownload.saveAs(statePath);

  await check('downloaded state file stores only the selected public values', async () => {
    const state = JSON.parse(await readFile(statePath, 'utf8'));
    expect(state.format).toBe('reactive-md-state/v1');
    expect(state.parameters).toEqual({ annual: false, people: 6 });
    expect(Object.keys(state.parameters).some((name) => name.startsWith('@'))).toBe(false);
  });

  const htmlDownloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export HTML', exact: true }).click();
  const htmlDownload = await htmlDownloadPromise;
  const htmlPath = path.join(artifacts, 'demo-export.html');
  await htmlDownload.saveAs(htmlPath);
  await expect(dialog).toBeHidden();

  await check('downloaded HTML is a self-contained current-state document', async () => {
    const html = await readFile(htmlPath, 'utf8');
    expect(html).toContain('application/reactive-md+json');
    expect(html).toContain('data-reactive-md-auto');
    expect(html).not.toContain('<link rel="stylesheet"');
    const exported = await browser.newPage({ offline: true });
    const exportedErrors = [];
    const network = [];
    exported.on('pageerror', (error) => exportedErrors.push(error.message));
    exported.on('request', (request) => {
      if (/^https?:/i.test(request.url())) network.push(request.url());
    });
    await exported.goto(pathToFileURL(htmlPath).href);
    await expect(exported.locator('[data-reactive-md-compile="precompiled"]')).toHaveCount(1);
    const exportedSlider = exported.getByRole('slider', { name: 'People', exact: true });
    await expect(exportedSlider).toBeVisible();
    await expect(exportedSlider).toHaveCSS('--rmd-slider-thumb-width', '14px');
    await expect.poll(() => exportedSlider.evaluate(node => parseFloat(getComputedStyle(node).width))).toBeCloseTo(14, 1);
    await expect(exportedSlider).toHaveCSS('border-radius', '0px');
    await expect(exported.locator('.local-slider .md-slider-value')).toHaveText('6');
    await expect(exported.locator('.local-document')).toContainText('Current headcount: 6');
    await exportedSlider.press('ArrowRight');
    await expect(exported.locator('.local-document')).toContainText('Current headcount: 7');
    await expect(exported.locator('.local-document')).toContainText('Monthly total: 700 USD. Annual total: 8400 USD.');
    expect(exportedErrors).toEqual([]);
    expect(network).toEqual([]);
    await exported.close();
  });

  await check('static output can be downloaded without a runtime', async () => {
    await clickWorkbenchAction(page, /^Export/);
    const reopened = page.getByRole('dialog');
    await reopened.waitFor();
    await reopened.getByRole('radio', { name: /^Static HTML/ }).check();
    await reopened.getByRole('radio', { name: /Current preview state/ }).check();
    const downloadPromise = page.waitForEvent('download');
    await reopened.getByRole('button', { name: 'Export HTML', exact: true }).click();
    const download = await downloadPromise;
    const staticPath = path.join(artifacts, 'demo-export-static.html');
    await download.saveAs(staticPath);
    const html = await readFile(staticPath, 'utf8');
    expect(html).not.toMatch(/<script\b/);
    expect(html).not.toContain('application/reactive-md+json');
    const staticPage = await browser.newPage({ offline: true, javaScriptEnabled: false });
    await staticPage.goto(pathToFileURL(staticPath).href);
    await expect(staticPage.locator('.local-static')).toHaveCount(1);
    await expect(staticPage.locator('.local-document')).toContainText('Current headcount: 6');
    await staticPage.close();
  });

  await check('macro state restores before offline hydration and resets to author defaults', async () => {
    await page.goto(exampleURL('workshop-macros'));
    const east = page.getByRole('region', { name: 'East room', exact: true });
    const west = page.getByRole('region', { name: 'West room', exact: true });
    await east.getByLabel('Reserved seats').fill('7');
    await east.getByLabel('Reserved seats').press('Tab');
    await expect(east).toContainText('Reserved 7 seats.');
    await expect(west).toContainText('Reserved 1 seats.');
    await page.getByLabel('Evening sessions').click();
    await expect(page.locator('.local-document')).toContainText('West room selected Book repair.');
    await clickWorkbenchAction(page, 'Show source');
    await clickWorkbenchAction(page, /^Export/);
    const macroDialog = page.getByRole('dialog');
    await macroDialog.getByRole('radio', { name: /^Interactive HTML/ }).check();
    await macroDialog.getByRole('radio', { name: /Current preview state/ }).check();
    const downloadPromise = page.waitForEvent('download');
    await macroDialog.getByRole('button', { name: 'Export HTML', exact: true }).click();
    const macroPath = path.join(artifacts, 'demo-export-macros.html');
    await (await downloadPromise).saveAs(macroPath);
    const url = pathToFileURL(macroPath).href;
    const staticContext = await browser.newContext({ javaScriptEnabled: false, offline: true });
    try {
      const first = await staticContext.newPage();
      await first.goto(url);
      await expect(first.getByRole('region', { name: 'East room', exact: true })).toContainText('Reserved 7 seats.');
    } finally {
      await staticContext.close();
    }
    const restored = await browser.newPage({ offline: true });
    const offlineErrors = [];
    const network = [];
    restored.on('pageerror', error => offlineErrors.push(error.message));
    restored.on('console', message => {
      if (message.type() === 'error') offlineErrors.push(message.text());
    });
    restored.on('request', request => {
      if (/^https?:/i.test(request.url())) network.push(request.url());
    });
    await restored.goto(url);
    await expect(restored.locator('[data-reactive-md-compile="precompiled"]')).toHaveCount(1);
    const restoredEast = restored.getByRole('region', { name: 'East room', exact: true });
    await expect(restoredEast.getByLabel('Reserved seats')).toHaveValue('7');
    await restored.getByRole('button', { name: 'Reset East room', exact: true }).click();
    await expect(restoredEast.getByLabel('Reserved seats')).toHaveValue('1');
    await expect(restored.locator('.local-document')).toContainText('West room selected Book repair.');
    expect(offlineErrors).toEqual([]);
    expect(network).toEqual([]);
    await restored.close();

    await clickWorkbenchAction(page, /^Export/);
    const output = page.getByRole('dialog');
    await output.getByRole('radio', { name: /^Static HTML/ }).check();
    await expect(output.getByText('Static HTML uses the author initial values for private macro controls.', { exact: false })).toBeVisible();
    await output.getByRole('radio', { name: /Current preview state/ }).check();
    const staticDownload = page.waitForEvent('download');
    await output.getByRole('button', { name: 'Export HTML', exact: true }).click();
    const staticPath = path.join(artifacts, 'demo-export-macros-static.html');
    await (await staticDownload).saveAs(staticPath);
    const snapshot = await context.newPage();
    await snapshot.goto(pathToFileURL(staticPath).href);
    await expect(snapshot.getByRole('region', { name: 'East room', exact: true })).toContainText('Reserved 1 seats.');
    await expect(snapshot.locator('.local-document')).toContainText('West room selected Book repair.');
    await snapshot.close();
  });

  await check('static HTML offers recovery when mixed range values are invalid', async () => {
    const rangePage = await context.newPage();
    const rangeSource = [
      '<!-- reactive-md: local-draft-4 + macros -->',
      '# Mixed range', '',
      '<use macro="band" bind-low="lowerBound">', '',
      '<macro name="band" outputs="low">',
      '<range-slider label="Band" bind-start="low" bind-end="upperBound" min="0" max="10" initial-start="1" initial-end="3">',
      '</macro>',
    ].join('\n');
    await rangePage.addInitScript(source => localStorage.setItem('reactive-md:local:source:en:classroom', source), rangeSource);
    await rangePage.goto(exampleURL('classroom'));
    const start = rangePage.getByRole('slider', { name: 'Band Start', exact: true });
    const end = rangePage.getByRole('slider', { name: 'Band End', exact: true });
    for (let index = 0; index < 6; index += 1) await end.press('ArrowRight');
    for (let index = 0; index < 6; index += 1) await start.press('ArrowRight');
    await expect(start).toHaveAttribute('aria-valuenow', '7');
    await expect(end).toHaveAttribute('aria-valuenow', '9');
    await clickWorkbenchAction(rangePage, 'Show source');
    await clickWorkbenchAction(rangePage, /^Export/);
    const output = rangePage.getByRole('dialog');
    await output.getByRole('radio', { name: /^Static HTML/ }).check();
    await output.getByRole('radio', { name: /Current preview state/ }).check();
    const download = output.getByRole('button', { name: 'Export HTML', exact: true });
    await download.click();
    await expect(output.getByRole('alert')).toContainText('Choose Author initial values for Static HTML or Interactive HTML to keep the current preview state.');
    await output.getByRole('radio', { name: 'Author initial values', exact: true }).check();
    const saved = rangePage.waitForEvent('download');
    await download.click();
    await saved;
    await expect(output).toBeHidden();
    await clickWorkbenchAction(rangePage, /^Export/);
    await output.getByRole('radio', { name: /Current preview state/ }).check();
    const interactive = rangePage.waitForEvent('download');
    await download.click();
    const interactivePath = path.join(artifacts, 'demo-export-range.html');
    await (await interactive).saveAs(interactivePath);
    await rangePage.goto(pathToFileURL(interactivePath).href);
    await expect(rangePage.locator('[data-reactive-md-compile="precompiled"]')).toHaveCount(1);
    await expect(start).toHaveAttribute('aria-valuenow', '7');
    await expect(end).toHaveAttribute('aria-valuenow', '9');
    await rangePage.close();
  });

  await writeFile(path.join(artifacts, 'demo-export-results.json'), JSON.stringify({
    baseURL, checks, errors,
  }, null, 2));
  expect(errors).toEqual([]);
  await context.close();
} finally {
  await browser.close();
  for (const name of ['demo-export.state.json', 'demo-export.html', 'demo-export-static.html', 'demo-export-macros.html', 'demo-export-macros-static.html', 'demo-export-range.html']) {
    await rm(path.join(artifacts, name), { force: true });
  }
}
