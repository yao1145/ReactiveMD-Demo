import { createHash } from 'node:crypto';
import { glob, readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { loadLocalDirectoryHost } from 'reactive-md/vite';
import { DEFAULT_HTML_OPTIONS } from './src/settings/html-options.ts';
import { exampleDocumentFunctions, exampleExpressionOptions } from './src/compilation/document-functions.ts';
import { playgroundFonts } from './vite.fonts.ts';

/** Build only the checked-in examples. Drafts and library documents stay local. */
export function precompiledExamples(): Plugin {
  const assets = new Map<string, string>();
  return {
    name: 'demo-precompiled-examples',
    apply: 'build',
    async config(config) {
      const root = config.root ?? process.cwd();
      const { compileLocal, serializeLocalPrecompiled, localSourceDigest } = await import('reactive-md');
      const { host } = await loadLocalDirectoryHost(root, { fonts: playgroundFonts });
      const options = { ...DEFAULT_HTML_OPTIONS, strict: true, markdownBreaks: true, config: host.config };
      const manifest: Record<string, { url: string; source: string; integrity: string }> = {};
      for await (const file of glob('content/examples/*/*/{zh,en}.reactive.md', { cwd: root })) {
        const source = (await readFile(resolve(root, file), 'utf8')).replace(/\r\n?/g, '\n');
        const documentExpressions = exampleDocumentFunctions(basename(dirname(file)));
        const exampleOptions = { ...options, ...exampleExpressionOptions(documentExpressions) };
        const result = compileLocal(source, exampleOptions);
        if (!result.ok) continue; // Intentional diagnostics examples use the normal Worker.
        const data = await serializeLocalPrecompiled(result, exampleOptions);
        const hash = createHash('sha256').update(data).digest();
        const url = 'assets/examples/' + hash.toString('hex').slice(0, 20) + '.rmdc';
        const id = 'example:' + basename(dirname(file)) + ':' + basename(file).slice(0, 2);
        manifest[id] = { url, source: localSourceDigest(source), integrity: 'sha256-' + hash.toString('base64') };
        assets.set(url, data);
      }
      return { define: { __RMD_PRECOMPILED__: JSON.stringify(manifest) } };
    },
    generateBundle() {
      for (const [fileName, source] of assets) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
