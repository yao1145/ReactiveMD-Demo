import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const entry = 'reactive-md/react/code-highlights';
const engineManifest = createRequire(import.meta.url).resolve('reactive-md/package.json');
const { exports: engineExports } = JSON.parse(readFileSync(engineManifest, 'utf8'));

export const codeHighlightAliases: Record<string, string> = engineExports?.['./react/code-highlights']
  ? {}
  : { [entry]: fileURLToPath(new URL('./src/compilation/code-hints-unavailable.ts', import.meta.url)) };