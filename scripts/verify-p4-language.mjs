/** Exercise the production Playground, its installed Editor and the actual
 * compile Worker. Delay one real response to make stale actions reproducible.
 * Run after npm run build. Only ephemeral browser contexts are modified. */
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { openWorkbench, viewModeButton } from './workbench-ui.mjs';
import { readEditorSource, selectEditorRange } from './editor-probe.mjs';

const output = process.env.RMD_LANGUAGE_OUTPUT ?? 'artifacts/p4-language';
await mkdir(output, { recursive: true });
const server = await preview({
  configFile: false, preview: { host: '127.0.0.1', port: 0, open: false }, build: { outDir: 'dist' },
});
const url = 'http://127.0.0.1:' + server.httpServer.address().port;
const results = [];

async function check(browser, browserName, width, compiler) {
  const page = await browser.newPage({ viewport: { width, height: 920 } });
  const errors = [];
  const name = [browserName, width, compiler].join('-');
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const submitted = { name, version: browser.version(), checks: [], errors };
  results.push(submitted);
  const step = label => { console.log(name, label); submitted.checks.push(label); };
  try {
    await page.addInitScript(() => {
      const native = window.Worker;
      const gate = { active: false, held: false, releases: 0, stale: 0, jumps: 0 };
      window.languageGate = gate;
      window.Worker = class extends native {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', event => {
            const frame = event.data;
            if (!gate.active || gate.held || !frame?.result?.diagnostics?.some(d => d.code === 'local.expression.expression-arity')) return;
            event.stopImmediatePropagation();
            gate.active = false;
            gate.held = true;
            gate.release = () => {
              gate.held = false;
              gate.releases++;
              this.dispatchEvent(new MessageEvent('message', { data: frame }));
            };
          });
        }
      };
    });
    await openWorkbench(page, url + '/?example=discount-functions&compiler=' + compiler);
    const doc = page.locator('.local-document').first();
    const editor = page.locator('#source-editor');
    await expect(doc).toContainText('Total: 170', { timeout: 15000 });
    const slider = page.getByRole('slider', {name:/Discount/}).first();
    for (let i = 0; i < 5; i++) await slider.press('ArrowRight');
    await expect(doc).toContainText('Total: 160');
    step('preview 170 → 160');
    await viewModeButton(page, width < 800 ? 'edit' : 'split').click();
    await expect(editor).toBeVisible();
    const locations = page.locator('[data-function-location]');
    await expect(locations).toHaveCount(2);
    const source = await readEditorSource(page);
    const first = source.indexOf('discount(price, rate)');
    const call = source.indexOf('discount(price, rate)', first + 1);
    const arg = call + 'discount(price, '.length;
    const selection = () => editor.evaluate(el=>window.rmdEditorProbe.selection(el));
    await locations.nth(1).click();
    await expect.poll(selection).toEqual({start:call,end:call+8});
    const caretVisible = () => editor.evaluate(el=>{
      const view=window.rmdEditorProbe.view(el);
      const caret=view.coordsAtPos(view.state.selection.main.head);
      const viewport=view.scrollDOM.getBoundingClientRect();
      return !!caret && caret.top>=Math.max(0,viewport.top)-1 && caret.bottom<=Math.min(innerHeight,viewport.bottom)+1;
    });
    await expect.poll(caretVisible).toBe(true);
    await selectEditorRange(page,arg+1);
    const hint = page.locator('.rmd-function-signature');
    await expect(hint.locator('strong')).toHaveText('rate: number');
    await expect(hint).toContainText('Host function');
    await expect(hint).toBeInViewport({ratio:0.99});
    const bounds = await hint.boundingBox();
    expect(bounds).toBeTruthy();
    expect(bounds.x).toBeGreaterThanOrEqual(-1);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: output + '/' + name + '-signature.png' });
    step('raw UTF-16 jump after emoji, active parameter and viewport');
    const missing = source.slice(0,arg-2) + source.slice(arg+4);
    await selectEditorRange(page,arg-2,arg+4);
    await page.keyboard.press('Backspace');
    const repair = page.locator('[data-authoring-fix="insert-argument"]');
    await expect(repair).toBeVisible();
    const diagnostic = page.locator('[data-authoring-diagnostic="local.expression.expression-arity"] .authoring-location');
    await diagnostic.click();
    await expect.poll(selection).toEqual({start:arg-2,end:arg-1});
    await expect.poll(caretVisible).toBe(true);
    await repair.click();
    await expect.poll(()=>readEditorSource(page)).toBe(source);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(()=>readEditorSource(page)).toBe(missing);
    await expect(repair).toBeVisible();
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect.poll(()=>readEditorSource(page)).toBe(source);
    await expect(repair).toHaveCount(0);
    step('diagnostic jump, one-step repair, undo/redo');
    await selectEditorRange(page,call,call+8);
    await page.keyboard.type('dis');
    await page.keyboard.press('ControlOrMeta+Space');
    await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('discount(price: number, rate: number): number');
    await page.keyboard.press('Tab');
    await expect.poll(()=>readEditorSource(page)).toBe(source);
    step('keyboard completion preserves existing arguments');

    if (width >= 800) {
      // Real edits; the Worker result is held only after compilation finishes.
      await page.evaluate(()=>{window.languageGate.active=true;});
      await selectEditorRange(page,arg-2,arg+4);
      await page.keyboard.press('Backspace');
      await page.waitForFunction(()=>window.languageGate.held);
      await page.keyboard.type(', rate');
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.type('a quick edit then undo');
      for (const _ of 'a quick edit then undo') await page.keyboard.press('Backspace');
      await expect.poll(()=>readEditorSource(page)).toBe(source);
      const before = await selection();
      await page.evaluate(() => {
        const gate = window.languageGate;
        const content = document.querySelector('#source-editor');
        const selection = () => window.rmdEditorProbe.selection(content);
        const anchor = selection().start;
        const observer = new MutationObserver(entries => {
          for (const entry of entries) for (const node of entry.addedNodes) {
            if (node.nodeType !== 1) continue;
            const selector = '[data-authoring-diagnostic],.cm-lint-marker-error,.cm-lintRange-error';
            if (node.matches(selector) || node.querySelector(selector)) gate.stale++;
          }
        });
        const jump = () => {if (content.isConnected && selection().start !== anchor) gate.jumps++;};
        document.addEventListener('selectionchange',jump);
        observer.observe(document.querySelector('#source-pane'),{childList:true,subtree:true});
        gate.stop = () => { observer.disconnect();document.removeEventListener('selectionchange',jump); };
        gate.release();
      });
      await expect(locations).toHaveCount(2);
      await expect(doc).toContainText('Total:');
      await expect.poll(selection).toEqual(before);
      submitted.rapidInput = await page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const {stop,stale,jumps,releases}=window.languageGate;
        stop();
        return {stale,jumps,releases};
      });
      expect(submitted.rapidInput).toEqual({stale:0,jumps:0,releases:1});
      step('delayed real Worker response during rapid ABA edits: no stale markers or jumps');

      await selectEditorRange(page,0);
      if (browserName === 'chromium') {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.imeSetComposition',{text:'输入',selectionStart:2,selectionEnd:2});
        await expect(page.locator('.editor-shell.is-composing')).toHaveCount(1);
        await cdp.send('Input.insertText',{text:'输入'});
        await cdp.detach();
        await expect.poll(()=>readEditorSource(page)).toBe('输入'+source);
        await selectEditorRange(page,0,2);
        await page.keyboard.press('Backspace');
        await expect.poll(()=>readEditorSource(page)).toBe(source);
        step('Chromium CDP composition and recovery');
      }
      await expect(locations).toHaveCount(2);
      const choose = async (group,id) => {
        const row = page.locator('.tree-row[data-tree-id="'+id+'"] .tree-label');
        if (!await row.count()) await page.locator('.tree-label[title="'+group+'"]').click();
        await row.click();
      };
      await choose('Scenarios','welcome');
      await expect(locations).toHaveCount(0);
      await expect.poll(()=>readEditorSource(page)).not.toBe(source);
      await expect(page.locator('.rmd-function-signature')).toHaveCount(0);
      await expect(page.locator('.local-document').first()).toBeVisible();
      await choose('Integrations','discount-functions');
      await expect(locations).toHaveCount(2);
      await expect.poll(()=>readEditorSource(page)).toBe(source);
      await expect.poll(selection).toEqual({start:0,end:0});
      step('live document switch and restoration');
    }
    expect(errors).toEqual([]);
    submitted.ok=true;
  } catch (error) {
    submitted.failure=error.message;
    await page.screenshot({path:output+'/'+name+'-failure.png'}).catch(()=>{});
    throw error;
  } finally {
    await page.close();
    await writeFile(output+'/browser.json',JSON.stringify(results,null,2));
  }
}

try {
  for (const name of (process.env.RMD_BROWSERS || 'chromium,firefox,webkit').split(',')) {
    const browser = await ({ chromium, firefox, webkit })[name].launch({headless:true,
      ...(name==='chromium' && process.env.PLAYWRIGHT_CHANNEL ? {channel:process.env.PLAYWRIGHT_CHANNEL} : {})});
    try {
      await check(browser,name,1440,'v3');
      if (name==='chromium') await check(browser,name,390,'v2');
    } finally { await browser.close(); }
  }
} finally { await server.close(); }
