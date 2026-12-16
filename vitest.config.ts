import { codeHighlightAliases } from './vite.code-highlights.ts';
import { defineConfig } from 'vitest/config';
import { reactiveMd } from 'reactive-md/vite';
import { exportAssets } from './vite.export-assets.ts';
import { playgroundFonts } from './vite.fonts.ts';

export default defineConfig({
  resolve: { alias: codeHighlightAliases },
  plugins: [reactiveMd({ includeMinimal: true, fonts: playgroundFonts }), exportAssets()],
  test: { include: ['tests/**/*.test.{ts,tsx}'], css: true },
});
