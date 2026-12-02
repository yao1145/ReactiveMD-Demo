import { openWorkbench, clickWorkbenchAction, expectEditorSource, switchWorkbenchLanguage, restoreWorkbenchExample } from './workbench-ui.mjs';
import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const channel = process.env.PLAYWRIGHT_CHANNEL ?? 'msedge';
const browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }), headless: true });
const baseURL = process.env.DEMO_URL ?? 'http://127.0.0.1:5173';
await mkdir('artifacts/editor-views', { recursive: true });
try {
  for (const width of [1440, 760, 761, 390, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openWorkbench(page,baseURL);
    const bar = page.locator('.editor-status-bar');
    const mobileSwitch = page.locator('.mobile-view-switch');
    const compact = width <= 760;
    // Split follows the editor frame, not the viewport: the demo frame is
    // narrower than the page, so measure it instead of guessing from `width`.
    const splitAvailable = await page.locator('.editor-frame').evaluate((element) => element.clientWidth > 760);
    await expect(page.locator('.reactive-md-editor .editor-frame > .editor-status-bar')).toHaveCount(1);
    const source = page.locator('#source-editor');
    const preview = page.locator('.pane-preview');
    await expect(preview.locator('.pane-head')).toHaveCount(0);
    if (compact) {
      // The mobile document bar owns the switch; the editor footer with its
      // character count is not rendered on narrow screens.
      await expect(bar).toBeHidden();
      await expect(page.locator('.editor-status-count')).toBeHidden();
      await expect(mobileSwitch).toBeVisible();
      await expect(mobileSwitch.getByRole('button')).toHaveCount(2);
    } else {
      await expect(bar).toBeVisible();
      await expect(bar).toHaveAttribute('aria-label', 'Editor view');
      await expect(bar.getByRole('button')).toHaveCount(splitAvailable ? 3 : 2);
    }
    const switchBar = compact ? mobileSwitch : bar;
    const mode = (name) => switchBar.getByRole('button', { name, exact: true });
    await expect(mode('Preview')).toHaveAttribute('aria-pressed', 'true');
    await expect(source).toHaveCount(0);
    const article = preview.locator('.local-document');
    const initialArticle = await article.elementHandle();
    const initialSlider = preview.locator('[data-rmd-part="thumb"]').first();
    const beforeTrial = await initialSlider.getAttribute('aria-valuenow');
    await initialSlider.press('ArrowRight');
    await expect(initialSlider).not.toHaveAttribute('aria-valuenow', beforeTrial);
    const initialValue = await initialSlider.getAttribute('aria-valuenow');
    await mode('Edit').click();
    await expect(source).toBeVisible();
    await expect(preview).toBeHidden();
    await mode('Preview').click();
    await expect(article).toBeVisible();
    expect(await article.evaluate((current, initial) => current === initial, initialArticle)).toBe(true);
    await expect(initialSlider).toHaveAttribute('aria-valuenow', initialValue);
    await initialArticle.dispose();
    await mode('Edit').click();
    await source.press('ControlOrMeta+A');
    await source.pressSequentially('中文😀');
    if (!compact) await expect(page.locator('.editor-status-count')).toHaveText('3 characters');
    await source.press('Control+End');
    await source.press('Tab');
    await mode(splitAvailable ? 'Split' : 'Preview').click();
    await expect(preview).toBeVisible();
    if (width === 1440) {
      const a = await page.locator('.editor-shell').boundingBox();
      const b = await preview.boundingBox();
      expect(b.x).toBeGreaterThan(a.x + a.width - 1);
    }
    await mode('Preview').click();
    await expect(source).toBeHidden();
    await expect(preview).toBeVisible();
    await mode('Edit').click();
    await expectEditorSource(source,'  中文😀');
    await source.focus();
    await source.press('Control+z');
    await expectEditorSource(source,'中文😀');
    await source.press('Escape');
    await source.press('Tab');
    await expect(page.locator('.editor-toolbar [tabindex="0"]')).toBeFocused();
    await expectEditorSource(source,'中文😀');
    await mode(splitAvailable ? 'Split' : 'Preview').focus();
    await page.keyboard.press('Enter');
    await expect(mode(splitAvailable ? 'Split' : 'Preview')).toHaveAttribute('aria-pressed', 'true');
    await expect(preview).toBeVisible();
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await page.getByRole('button', { name: 'Dark theme', exact: true }).click();
      await switchBar.scrollIntoViewIfNeeded();
      const box = await switchBar.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      for (const button of await switchBar.getByRole('button').all()) {
        const target = await button.boundingBox();
        expect(target.height).toBeGreaterThanOrEqual(compact ? 31 : 43.5);
        expect(target.width).toBeGreaterThanOrEqual(compact ? 44 : 43.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await switchBar.screenshot({ path: `artifacts/editor-views/bar-${width}-${theme}.png` });
    }
    // The rendered preview stays mounted across modes, retaining trial inputs.
    // Sliders ship as `div[role=slider]` thumbs, so drive them by keyboard
    // rather than through a native range input.
    await restoreWorkbenchExample(page);
    // Below 1100px the sidebar is a drawer with a backdrop and covers the
    // editor chrome; above it the sidebar is a permanent column. Dismiss the
    // drawer whenever it is open, whichever breakpoint opened it.
    {
      const backdrop = page.locator('.sidebar-backdrop');
      if (await backdrop.isVisible()) {
        // The drawer covers the backdrop's centre on phones, so dismiss with a
        // point outside the sidebar instead of the element centre.
        const sidebar = await page.locator('#document-sidebar').boundingBox();
        const point = sidebar
          ? { x: sidebar.x + sidebar.width + 8, y: Math.min(120, 900 / 2) }
          : { x: width / 2, y: 120 };
        await page.mouse.click(Math.min(point.x, width - 4), point.y);
        await expect(page.locator('#document-sidebar')).toBeHidden();
      }
    }
    const slider = preview.locator('[data-rmd-part="thumb"]').first();
    await slider.focus();
    await slider.press('ArrowRight');
    const retained = await slider.getAttribute('aria-valuenow');
    await mode('Edit').click();
    await mode('Preview').click();
    await expect(preview.locator('[data-rmd-part="thumb"]').first()).toHaveAttribute('aria-valuenow', retained);
    await switchWorkbenchLanguage(page);
    await expect(mode('编辑')).toBeVisible();
    if (splitAvailable) await expect(mode('并排')).toBeVisible();
    else await expect(mode('并排')).toHaveCount(0);
    await expect(mode('预览')).toBeVisible();
    await mode(splitAvailable ? '并排' : '预览').click();
    await switchBar.screenshot({ path: `artifacts/editor-views/bar-${width}-zh-dark.png` });
    await page.locator('.editor-frame').screenshot({ path: `artifacts/editor-views/frame-${width}-zh-dark.png` });
    expect(errors).toEqual([]);
    await page.close();
    console.log(`PASS ${width}px view modes, count, retained state, keyboard, themes and bounds`);
  }
} finally {
  await browser.close();
}
