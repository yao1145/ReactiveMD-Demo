import { codeHighlightAliases } from './vite.code-highlights.ts';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { reactiveMd } from 'reactive-md/vite';
import { precompiledExamples } from './vite.precompiled.ts';
import { exportAssets } from './vite.export-assets.ts';
import { playgroundFonts } from './vite.fonts.ts';
import { llms } from './vite.llms.ts';
import { pdfExport } from './vite.pdf-export.ts';
import { surveyApi } from './vite.survey.ts';

function earlyWorker(): Plugin {
  let base = '/';
  return {
    name: 'demo-early-worker',
    apply: 'build',
    configResolved(config) { base = config.base; },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const entry = Object.values(bundle ?? {}).find(asset =>
          asset.type === 'chunk' && asset.isEntry && asset.name === 'worker-boot');
        if (!entry) return;
        return [{ tag: 'script', attrs: { type: 'module', async: true, src: base + entry.fileName }, injectTo: 'head-prepend' }];
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  // Keep optional highlight grammars out of the compiler's initial bundle.
  worker: { format: 'es' },
  resolve: { alias: codeHighlightAliases },
  plugins: [react(), earlyWorker(), precompiledExamples(), reactiveMd({
    includeMinimal: true, fonts: playgroundFonts,
    // Keep acceptance-only SDK examples out of the production registry.
    ...(mode === 'v3-plugins' ? { pluginDir: 'scripts/fixtures/v3-plugins' } : {}),
  }), exportAssets(), pdfExport(), surveyApi(), llms()],
  // Vitest and the host bundle builder use their own Vite instances.
  cacheDir: 'node_modules/.vite-demo',
  // The export dialog imports the server renderer and the streaming view
  // imports the tokenizer on demand. Pre-bundle them so the first use in a dev
  // session cannot hit a stale optimized-dependency URL after Vite discovers
  // them late.
  optimizeDeps: { include: ['react-dom/server', 'gpt-tokenizer/encoding/r50k_base'] },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: {
    rolldownOptions: {
      input: { main: 'index.html', 'worker-boot': 'src/compilation/worker-boot.ts' },
    },
  },
}));
