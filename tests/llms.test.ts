import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlmsAssets, SITE_ORIGIN } from '../vite.llms';
import { EXAMPLES, exampleSource } from '../src/content/examples';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const assetsPromise = buildLlmsAssets(root);

function markdownLinks(source: string): string[] {
  return [...source.matchAll(/\]\(([^)\s]+)\)/g)].map(match => match[1]);
}

describe('LLM-readable site index', () => {
  it('publishes the index, full text, robots.txt and static sources', async () => {
    const assets = await assetsPromise;
    const byPath = new Map(assets.map(asset => ['/' + asset.fileName, asset]));
    expect(new Set(assets.map(asset => asset.fileName)).size).toBe(assets.length);
    for (const fileName of ['llms.txt', 'llms-full.txt', 'robots.txt', 'llms/guides/user-guide-en.md', 'llms/guides/user-guide-zh.md']) {
      expect(byPath.has('/' + fileName), fileName).toBe(true);
    }
    for (const [assetPath, sourcePath] of [
      ['/llms/guides/user-guide-en.md', 'content/guides/user-guide/en.md'],
      ['/llms/guides/user-guide-zh.md', 'content/guides/user-guide/zh.md'],
    ]) {
      const source = (await readFile(resolve(root, sourcePath), 'utf8')).replace(/\r\n?/g, '\n');
      expect(byPath.get(assetPath)?.source).toBe(source);
    }
    for (const example of EXAMPLES) {
      for (const language of ['en', 'zh'] as const) {
        const asset = byPath.get(`/llms/examples/${example.id}-${language}.reactive.md`);
        expect(asset?.source, `${example.id}:${language}`).toBe(await exampleSource(example, language));
      }
    }
    for (const asset of assets) {
      expect(asset.contentType).toBe(asset.fileName.endsWith('.md')
        ? 'text/markdown; charset=utf-8'
        : 'text/plain; charset=utf-8');
    }
  });

  it('llms.txt introduces Reactive MD and the Playground and indexes every example', async () => {
    const byPath = new Map((await assetsPromise).map(asset => ['/' + asset.fileName, asset]));
    const llms = byPath.get('/llms.txt')!.source;
    expect(llms).toMatch(/^# Reactive MD\n\n> Interactive Markdown documents that run on the reader's device\.\n/);
    expect(llms).toContain('client-rendered single-page app');
    expect(llms).toContain('?example=<id>');
    expect(llms).toContain('crawl restriction');
    expect(llms).toContain(`${SITE_ORIGIN}/llms/guides/user-guide-en.md`);
    expect(llms).toContain(`${SITE_ORIGIN}/llms/guides/user-guide-zh.md`);
    const ids = [...llms.matchAll(new RegExp(`${SITE_ORIGIN}/\\?example=([a-z0-9-]+)`, 'g'))].map(match => match[1]);
    expect(ids).toHaveLength(EXAMPLES.length);
    expect(new Set(ids)).toEqual(new Set(EXAMPLES.map(example => example.id)));
    for (const example of EXAMPLES) {
      expect(llms).toContain(`${SITE_ORIGIN}/llms/examples/${example.id}-en.reactive.md`);
      expect(llms).toContain(`${SITE_ORIGIN}/llms/examples/${example.id}-zh.reactive.md`);
    }
    expect(llms).toContain('https://raw.githubusercontent.com/yao1145/ReactiveMD/main/docs/');
    expect(llms).toContain('https://raw.githubusercontent.com/yao1145/ReactiveMD-Demo/main/docs/');
    expect(llms).not.toContain('https://github.com/yao1145/ReactiveMD/blob/');
    expect(llms).not.toContain('https://github.com/yao1145/ReactiveMD-Demo/blob/');
  });

  it('links only to published static copies and bundles the English sources', async () => {
    const byPath = new Map((await assetsPromise).map(asset => ['/' + asset.fileName, asset]));
    const llms = byPath.get('/llms.txt')!.source;
    const full = byPath.get('/llms-full.txt')!.source;
    const localLinks = [...markdownLinks(llms), ...markdownLinks(full)]
      .filter(url => url.startsWith(`${SITE_ORIGIN}/llms`) || url.startsWith(`${SITE_ORIGIN}/?example=`))
      .map(url => url.slice(SITE_ORIGIN.length));
    expect(localLinks.length).toBeGreaterThan(0);
    for (const path of localLinks) {
      if (path.startsWith('/?')) continue;
      expect(byPath.has(path), path).toBe(true);
    }
    expect(full).toContain('## Docs');
    expect(full).toContain('## Optional');
    expect(full).not.toContain(`${SITE_ORIGIN}/llms-full.txt`);
    expect(full).toContain('## Diagnostics (intentionally invalid)');
    expect(full).toContain('Note: Uses Playground host-granted channels');
    expect(full).toContain('Note: Uses the Playground host-provided discount(price, rate) function');
    expect(full).toContain('Note: Uses the Playground extension component <discount-selector>.');
    expect(full).toContain('Note: Uses the Playground extension components <tetris> and <game-2048>.');
    expect(full).toContain(byPath.get('/llms/guides/user-guide-en.md')!.source.trim());
    for (const example of EXAMPLES) {
      expect(full).toContain((await exampleSource(example, 'en')).trim());
    }
    const robots = byPath.get('/robots.txt')!.source;
    expect(robots).toContain('Allow: /');
    expect(robots).toContain(`${SITE_ORIGIN}/llms.txt`);
  });
});
