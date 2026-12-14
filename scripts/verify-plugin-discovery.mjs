import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { revealPreviewControls } from './workbench-ui.mjs';

const all = ['discount-selector', 'sci-fi', 'game-2048', 'tetris', 'slider'];
const requested = process.argv.length > 2 ? process.argv.slice(2) : all;
assert.ok(requested.every(tag => all.includes(tag)));
const output = resolve('artifacts/p4-plugins');
mkdirSync(output, { recursive: true });
const uiOnly = process.env.RMD_PLUGIN_UI_ONLY === '1';
const report = { uiOnly, started: new Date().toISOString(), ui: [], consumers: [] };
const save = () => writeFileSync(join(output, 'discovery.json'), JSON.stringify(report, null, 2) + '\n');
const examples = new Map();
const server = root => preview({ root, configFile: false, logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0, open: false } });
const url = site => 'http://127.0.0.1:' + site.httpServer.address().port + '/';
const npmCli = process.env.npm_execpath || join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const npm = (cwd, args) => spawnSync(existsSync(npmCli) ? process.execPath : 'npm',
  [...(existsSync(npmCli) ? [npmCli] : []), ...args, '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline'],
  { cwd, encoding: 'utf8', windowsHide: true });

async function inspect(page, tag) {
  const doc = page.locator('.local-document').first();
  await expect(doc).toBeVisible();
  if (tag === 'discount-selector') {
    await expect(doc).toContainText('170');
    await doc.getByRole('button', { name: '20%', exact: true }).click();
    await expect(doc).toContainText('160');
    await doc.locator('[data-discount-previous]').click();
    await expect(doc).toContainText('170');
  } else if (tag === 'sci-fi') await expect(page.locator('[data-rmd-theme="sci-fi"]').first()).toBeVisible();
  else if (tag === 'slider') {
    const slider = doc.getByRole('slider').first();
    await expect(slider).toBeVisible();
    await slider.focus();
    const before = await slider.getAttribute('aria-valuenow');
    assert.ok(before !== null);
    await slider.press('ArrowRight');
    await expect(slider).not.toHaveAttribute('aria-valuenow', before);
  } else {
    const game = doc.locator('[data-' + tag + ']').first();
    const board = game.locator('[data-' + tag + '-board]');
    await expect(board).toBeVisible();
    const moves = tag === 'tetris' ? 'data-tetris-moves' : 'data-moves';
    await expect(game).toHaveAttribute(moves, /^\d+$/);
    const before = Number(await game.getAttribute(moves));
    await board.focus();
    // A single direction can be a legal no-op for the initial 2048 tiles.
    const keys = tag === 'tetris' ? ['Space'] : ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
    for (const key of keys) await board.press(key);
    await expect.poll(async () => Number(await game.getAttribute(moves))).toBeGreaterThan(before);
  }
}

async function inspectUI(browser, base, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const language = width === 390 ? 'zh' : 'en';
  await page.addInitScript(lang => localStorage.setItem('reactive-md:language', lang), language);
  // Do not change the user's system clipboard or rely on OS permissions.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copiedPluginCode = text; } },
    });
  });
  await page.goto(base + '?intro=0&example=welcome');
  await expect(page.locator('.local-document').first()).toBeVisible();
  const open = async () => {
    if (!await page.locator('#document-sidebar').isVisible()) {
      await revealPreviewControls(page);
      await page.locator('#sidebar-toggle').click();
    }
    await page.locator('.tree-plugins').click();
    await expect(page.locator('dialog.plugin-catalog')).toBeVisible();
  };
  await open();
  const dialog = page.locator('dialog.plugin-catalog');
  const filter = dialog.locator('#plugin-filter');
  await filter.selectOption('theme');
  await expect(dialog.locator('[data-plugin-choice]')).toHaveCount(1);
  await expect(dialog.locator('[data-plugin-detail]')).toHaveAttribute('data-plugin-detail', 'sci-fi');
  await filter.selectOption('keyboard');
  await expect(dialog.locator('[data-plugin-choice]')).toHaveCount(2);
  await filter.selectOption('all');
  await expect(dialog.locator('[data-plugin-choice]')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  for (const tag of requested) {
    await open();
    await dialog.locator('[data-plugin-choice="' + tag + '"]').click();
    const active = dialog.locator('[data-plugin-detail="' + tag + '"]');
    await expect(active).toBeVisible();
    await expect(active.locator('[role="alert"]')).toHaveCount(0);
    const install = await active.locator('[data-plugin-install]').textContent();
    const code = await active.locator('[data-plugin-code]').textContent();
    if (language === 'en') examples.set(tag, { code, install });
    await active.getByRole('button', { name: language === 'en' ? 'Copy install command' : '复制安装命令' }).click();
    assert.equal(await page.evaluate(() => window.copiedPluginCode), install);
    await active.locator('[data-plugin-copy]').click();
    assert.equal(await page.evaluate(() => window.copiedPluginCode), code);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1
      && el.querySelector('article').scrollWidth <= el.querySelector('article').clientWidth + 1));
    if (tag === 'discount-selector') {
      await dialog.locator('.plugin-catalog-body').evaluate(el => { el.scrollTop = 0; });
      await page.screenshot({ path: join(output, 'plugin-' + width + '.png') });
    }
    await active.locator('[data-plugin-open]').click();
    await expect(dialog).toHaveCount(0);
    await inspect(page, tag);
    report.ui.push({ tag, width, language, copied: true, opened: true });
  }
  assert.deepEqual(errors, []);
  save();
  await page.close();
}

async function verifyConsumer(browser, tag, { code, install }) {
  // Files and commands come from the local, reviewed UI. Only known pinned
  // dependency arguments and an exact vendor filename can reach npm.
  const root = mkdtempSync(join(tmpdir(), 'rmd-discovery-'));
  const args = install.split(' ');
  assert.equal(args.shift(), 'npm');
  assert.equal(args.shift(), 'install');
  assert.equal(args.shift(), '--strict-peer-deps');
  const libraries = args.filter(arg => arg.startsWith('./vendor/'));
  assert.ok(args.every(arg => /^(react|react-dom)@\d+\.\d+\.\d+$/.test(arg)
    || /^\.\/vendor\/reactive-md[-a-z0-9.]+-[a-f0-9]{12}\.tgz$/.test(arg)));
  const check = { tag, archives: {}, status: 'started' };
  report.consumers.push(check);
  const local = join(root, 'vendor');
  mkdirSync(local);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'catalog-' + tag, version: '1.0.0', private: true, type: 'module' }));
  for (const file of libraries) {
    copyFileSync(file, join(root, file));
    check.archives[file] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  if (tag === 'discount-selector') {
    const missing = spawnSync(process.execPath, ['--input-type=module', '-e', "import 'reactive-md-discount-selector/react';"],
      { cwd: root, encoding: 'utf8', windowsHide: true });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /ERR_MODULE_NOT_FOUND.*reactive-md-discount-selector/);
    check.missing = 'ERR_MODULE_NOT_FOUND';
    const previous = readdirSync('vendor').find(file => /^reactive-md-0\.10\.[0-9]+-/.test(file));
    if (previous) {
      copyFileSync(join('vendor', previous), join(local, previous));
      const old = npm(root, ['install', '--strict-peer-deps', '--package-lock-only', '--offline',
        ...args.map(arg => /^\.\/vendor\/reactive-md-\d/.test(arg) ? './vendor/' + previous : arg)]);
      assert.notEqual(old.status, 0);
      assert.match(old.stderr, /ERESOLVE/);
      assert.match(old.stderr, /reactive-md-discount-selector/);
      check.incompatible = previous;
    }
  }
  const result = npm(root, ['install', '--strict-peer-deps', ...args]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(npm(root, ['ls', '--all']).status, 0);
  const lock = readFileSync(join(root, 'package-lock.json'));
  check.lockSha256 = createHash('sha256').update(lock).digest('hex');
  const { packages } = JSON.parse(lock);
  check.installed = Object.fromEntries(Object.entries(packages)
    .filter(([key]) => /^node_modules\/(?:react(?:-dom)?|reactive-md(?:-[a-z0-9-]+)?)$/.test(key))
    .map(([key, pkg]) => [key.slice('node_modules/'.length), pkg.version]));
  for (const file of libraries) {
    const row = Object.values(packages).find(pkg => pkg.resolved === 'file:' + file.slice(2));
    assert.equal(row?.integrity, 'sha512-' + createHash('sha512').update(readFileSync(join(root, file))).digest('base64'));
  }
  writeFileSync(join(root, 'index.html'), '<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/main.jsx"></script>');
  writeFileSync(join(root, 'App.jsx'), code);
  writeFileSync(join(root, 'main.jsx'), "import React from 'react'; import { createRoot } from 'react-dom/client';"
    + "import App from './App.jsx'; createRoot(document.getElementById('root')).render(<App/>);");
  await build({ root, configFile: false, publicDir: false, logLevel: 'error' });
  const site = await server(root);
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url(site));
    await inspect(page, tag);
    assert.deepEqual(errors, []);
    await page.close();
    check.status = 'passed';
    save();
  } finally { await site.close(); }
  // Only the private mkdtemp directory allocated for this one consumer.
  if (dirname(root) === resolve(tmpdir()) && root.startsWith(join(tmpdir(), 'rmd-discovery-'))) {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

const browser = await chromium.launch({ headless: true });
report.browser = browser.version();
try {
  assert.equal(readdirSync('dist', { recursive: true }).some(item => item.endsWith('.tgz')), false);
  const site = await server(process.cwd());
  try {
    for (const width of [1440, 390]) await inspectUI(browser, url(site), width);
  } finally { await site.close(); }
  if (!uiOnly) for (const [tag, example] of examples) await verifyConsumer(browser, tag, example);
  report.status = 'passed';
  console.log('PASS', report.ui.length, 'UI checks,', report.consumers.length, 'clean installs');
} catch (error) {
  report.status = 'failed';
  report.error = String(error.message).slice(0, 800);
  throw error;
} finally {
  await browser.close();
  report.finished = new Date().toISOString();
  save();
}
