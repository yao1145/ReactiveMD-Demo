import { defineConfig } from 'vitest/config';
import { reactiveMd } from 'reactive-md/vite';
import { exportAssets } from './vite.export-assets.ts';
import { playgroundFonts } from './vite.fonts.ts';
import { pluginCatalog } from './vite.plugin-catalog.ts';

export default defineConfig({
  plugins: [pluginCatalog(), reactiveMd({ includeMinimal: true, fonts: playgroundFonts }), exportAssets()],
  test: { include: ['tests/**/*.test.{ts,tsx}'], css: true },
});
