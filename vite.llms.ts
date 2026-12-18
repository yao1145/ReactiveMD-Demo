import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { gamesSource } from './src/content/games-source.ts';

export const SITE_ORIGIN = 'https://yaozi.raricy.com';
const ENGINE_DOCS = 'https://raw.githubusercontent.com/yao1145/ReactiveMD/main/docs';
const DEMO_DOCS = 'https://raw.githubusercontent.com/yao1145/ReactiveMD-Demo/main/docs';

const TEXT_TYPE = 'text/plain; charset=utf-8';
const MARKDOWN_TYPE = 'text/markdown; charset=utf-8';

const INTRO = `Reactive MD is an open-source language, compiler and runtime that turns plain Markdown into small interactive applications. Authors write HTML-style tags, \`bind\` names and \`{{ expressions }}\` directly in the document to create inputs, live calculations, tables, charts, diagrams and quizzes; readers get a responsive document with no server, no account and no build step, and can export it as one HTML file that still works offline. The project is split into three repositories — ReactiveMD (compiler, runtime, SDK, React/SSR rendering and export), ReactiveMD-Editor (CodeMirror editor, toolbar and editor Worker) and ReactiveMD-Demo (this Playground site).

The live Playground at https://yaozi.raricy.com/ is the ReactiveMD-Demo site: a static, client-rendered single-page app with an editor, live preview, document library, HTML and PDF export, a bilingual user guide and example documents for scenarios, components and host integrations. Documents are compiled and rendered in the browser by a WebAssembly/JavaScript Worker, so the raw HTML contains only the application shell. The deployed site is static with no login or crawl restriction; read the static Markdown and documentation links below, or open an example with \`?example=<id>\` in a JavaScript-capable browser (\`?compiler=v2\` forces the JavaScript compiler).`;

const DOCS = `## Docs

- [Playground user guide (English)](${SITE_ORIGIN}/llms/guides/user-guide-en.md): controls, expressions, tables, charts, diagrams, layout and export, with runnable examples.
- [Playground 用户指南（中文）](${SITE_ORIGIN}/llms/guides/user-guide-zh.md): 与英文版对应的中文教程。
- [Beginner guide](${ENGINE_DOCS}/guides/local-guide-en.md): the engine introduction to documents, bindings and expressions ([中文](${ENGINE_DOCS}/guides/local-guide-ch.md)).
- [Interactive Markdown syntax reference](${ENGINE_DOCS}/reference/local-interaction-syntax-en.md): every tag, expression, binding and state file rule ([中文](${ENGINE_DOCS}/reference/local-interaction-syntax-ch.md)).
- [Compiler and runtime integration](${ENGINE_DOCS}/integration/compiler-en.md): how \`.reactive.md\` documents compile through the Wasm or JavaScript compiler and mount in a host.
- [Shareable export](${ENGINE_DOCS}/integration/shareable-export-en.md): script-free static snapshots and self-contained interactive HTML files.
- [Engine documentation index](${ENGINE_DOCS}/README.md): the full documentation map for the engine, editor and integrations.`;

const OPTIONAL_REPOS = `- [ReactiveMD engine repository](https://github.com/yao1145/ReactiveMD): compiler, runtime, SDK, React/SSR rendering and export.
- [ReactiveMD-Editor repository](https://github.com/yao1145/ReactiveMD-Editor): CodeMirror editor, toolbar and editor Worker.
- [ReactiveMD-Demo repository](https://github.com/yao1145/ReactiveMD-Demo): the Playground site, examples and build scripts.
- [Extension authoring](${DEMO_DOCS}/extension-authoring-en.md): add components, themes and host plugins to the Playground ([中文](${DEMO_DOCS}/extension-authoring-ch.md)).
- [Support matrix](${ENGINE_DOCS}/compatibility/support-matrix-en.md): which package versions and features combine in supported releases.`;

const OPTIONAL = `## Optional

- [Full text bundle](${SITE_ORIGIN}/llms-full.txt): the complete English user guide and every example source in one plain-text file.
${OPTIONAL_REPOS}`;

const OPTIONAL_WITHOUT_FULL = `## Optional

${OPTIONAL_REPOS}`;

const EXAMPLE_GROUPS = [
  { directory: 'scenarios', heading: 'Scenarios' },
  { directory: 'capabilities', heading: 'Capabilities' },
  { directory: 'integrations', heading: 'Integrations' },
  { directory: 'debug', heading: 'Debug' },
] as const;

const EXAMPLE_DESCRIPTIONS: Record<string, string> = {
  welcome: 'Overview of Reactive MD and a tour of what documents can contain.',
  classroom: 'Build a square wave from sine waves with live Fourier-series plots.',
  proposal: 'Costed proposal for a community reading corner with adjustable estimates.',
  survey: 'Workshop planning survey with a shareable summary.',
  inputs: 'Intake form built from text, textarea, date, toggle and checkbox controls.',
  actions: 'Session flow with counters, timers, checklists and panels that keep independent state.',
  data: 'Named datasets feeding prose, generated tables, charts and curves.',
  layout: 'Runbook layout with tabs, cards, steps, tooltips, anchors and jumps.',
  author: 'Document-scoped CSS, JavaScript and extended HTML capabilities.',
  'workshop-macros': 'Reusable macros for repeated control blocks and nested pickers.',
  'sci-fi-theme': 'Console-style planner rendered with the bundled sci-fi theme.',
  'network-questionnaire': 'Playground host extension: host-granted channels for a live BTC/USDT quote, answer submission and live tallies.',
  'discount-functions': 'Playground host extension: custom expression function computing a discounted total.',
  'discount-selector': 'Playground host extension: custom discount selector component for comparing quotes.',
  diagnostics: 'Intentionally invalid document demonstrating diagnostic messages.',
  games: 'Playground host extension: Tetris and 2048 games built from extension components.',
};

const EXAMPLE_NOTES: Partial<Record<string, string>> = {
  'network-questionnaire': 'Uses Playground host-granted channels for the live BTC/USDT quote, answer submission and live tallies.',
  'discount-functions': 'Uses the Playground host-provided discount(price, rate) function in strict mode.',
  'discount-selector': 'Uses the Playground extension component <discount-selector>.',
  games: 'Uses the Playground extension components <tetris> and <game-2048>.',
  diagnostics: 'Intentionally invalid document for testing diagnostic messages.',
};

export interface LlmsAsset {
  fileName: string;
  source: string;
  contentType: string;
}

interface ExampleEntry {
  id: string;
  groupIndex: number;
  order: number;
  title: string;
  en: string;
  zh: string;
}

function normalizeNewlines(source: string): string {
  return source.replace(/\r\n?/g, '\n');
}

async function readSource(file: string): Promise<string> {
  return normalizeNewlines(await readFile(file, 'utf8'));
}

async function discoverExamples(root: string): Promise<ExampleEntry[]> {
  const found: ExampleEntry[] = [];
  for (const [groupIndex, group] of EXAMPLE_GROUPS.entries()) {
    const groupRoot = join(root, 'content', 'examples', group.directory);
    const folders = await readdir(groupRoot, { withFileTypes: true });
    for (const folder of folders) {
      if (!folder.isDirectory()) continue;
      const dir = join(groupRoot, folder.name);
      const meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8')) as { order?: number; title?: string };
      if (!meta.title?.trim()) throw new Error(`Example “${folder.name}” must declare a title in meta.json.`);
      found.push({
        id: folder.name,
        groupIndex,
        order: meta.order ?? Number.MAX_SAFE_INTEGER,
        title: meta.title,
        en: await readSource(join(dir, 'en.reactive.md')),
        zh: await readSource(join(dir, 'zh.reactive.md')),
      });
    }
  }
  const integrations = EXAMPLE_GROUPS.findIndex(group => group.directory === 'integrations');
  found.push({
    id: 'games',
    groupIndex: integrations,
    order: Number.MAX_SAFE_INTEGER,
    title: 'Games',
    en: normalizeNewlines(gamesSource(false)),
    zh: normalizeNewlines(gamesSource(true)),
  });
  const seen = new Set<string>();
  for (const example of found) {
    if (seen.has(example.id)) throw new Error(`Duplicate example id “${example.id}”.`);
    seen.add(example.id);
    if (!EXAMPLE_DESCRIPTIONS[example.id]) throw new Error(`Describe example “${example.id}” in EXAMPLE_DESCRIPTIONS.`);
  }
  return found.sort((a, b) => (
    a.groupIndex - b.groupIndex
    || a.order - b.order
    || a.id.localeCompare(b.id)
  ));
}

function exampleLinks(example: ExampleEntry): string {
  return `- [${example.title}](${SITE_ORIGIN}/?example=${example.id}) ([source](${SITE_ORIGIN}/llms/examples/${example.id}-en.reactive.md), [中文](${SITE_ORIGIN}/llms/examples/${example.id}-zh.reactive.md)): ${EXAMPLE_DESCRIPTIONS[example.id]}`;
}

function renderExamples(examples: ExampleEntry[]): string {
  const sections = EXAMPLE_GROUPS.map((group, groupIndex) => {
    const items = examples.filter(example => example.groupIndex === groupIndex);
    return `### ${group.heading}\n\n${items.map(exampleLinks).join('\n')}`;
  });
  return `## Examples

Each example opens in the Playground with \`?example=<id>\` in a JavaScript-capable browser. The \`source\` links are static copies of the English \`.reactive.md\` document; \`中文\` links to the Chinese source. Entries marked as Playground host extensions rely on functions, components or channels supplied by this host.

${sections.join('\n\n')}`;
}

function renderLlmsTxt(examples: ExampleEntry[]): string {
  return `# Reactive MD

> Interactive Markdown documents that run on the reader's device.

${INTRO}

${DOCS}

${renderExamples(examples)}

${OPTIONAL}
`;
}

function renderFullText(guide: string, examples: ExampleEntry[]): string {
  const blocks = examples.map(example => {
    const note = EXAMPLE_NOTES[example.id];
    const heading = example.id === 'diagnostics'
      ? `${example.title} (intentionally invalid)`
      : example.title;
    return [
      `## ${heading}`,
      '',
      `Playground: ${SITE_ORIGIN}/?example=${example.id}`,
      `Source: ${SITE_ORIGIN}/llms/examples/${example.id}-en.reactive.md`,
      ...(note ? [`Note: ${note}`] : []),
      '',
      example.en.trim(),
    ].join('\n');
  });
  return `# Reactive MD — full text

> Interactive Markdown documents that run on the reader's device.

${INTRO}

${DOCS}

${OPTIONAL_WITHOUT_FULL}

---

# Playground user guide (English)

Source: ${SITE_ORIGIN}/llms/guides/user-guide-en.md

${guide.trim()}

---

# Examples (English)

${blocks.join('\n\n')}
`;
}

const ROBOTS = `User-agent: *
Allow: /

# LLM-readable content index: ${SITE_ORIGIN}/llms.txt
`;

export async function buildLlmsAssets(root: string): Promise<LlmsAsset[]> {
  const guideEn = await readSource(join(root, 'content', 'guides', 'user-guide', 'en.md'));
  const guideZh = await readSource(join(root, 'content', 'guides', 'user-guide', 'zh.md'));
  const examples = await discoverExamples(root);
  const assets: LlmsAsset[] = [
    { fileName: 'llms.txt', source: renderLlmsTxt(examples), contentType: TEXT_TYPE },
    { fileName: 'llms-full.txt', source: renderFullText(guideEn, examples), contentType: TEXT_TYPE },
    { fileName: 'robots.txt', source: ROBOTS, contentType: TEXT_TYPE },
    { fileName: 'llms/guides/user-guide-en.md', source: guideEn, contentType: MARKDOWN_TYPE },
    { fileName: 'llms/guides/user-guide-zh.md', source: guideZh, contentType: MARKDOWN_TYPE },
  ];
  for (const example of examples) {
    assets.push(
      { fileName: `llms/examples/${example.id}-en.reactive.md`, source: example.en, contentType: MARKDOWN_TYPE },
      { fileName: `llms/examples/${example.id}-zh.reactive.md`, source: example.zh, contentType: MARKDOWN_TYPE },
    );
  }
  return assets;
}

export function llms(): Plugin {
  let root = process.cwd();
  return {
    name: 'reactive-md-demo-llms',
    configResolved(config) {
      root = config.root;
    },
    async generateBundle() {
      for (const asset of await buildLlmsAssets(root)) {
        this.emitFile({ type: 'asset', fileName: asset.fileName, source: asset.source });
      }
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') return next();
        const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
        const tracked = pathname === '/llms.txt' || pathname === '/llms-full.txt'
          || pathname === '/robots.txt' || pathname.startsWith('/llms/');
        if (!tracked) return next();
        try {
          const asset = (await buildLlmsAssets(root)).find(item => '/' + item.fileName === pathname);
          if (!asset) return next();
          response.setHeader('Content-Type', asset.contentType);
          response.setHeader('Cache-Control', 'no-store');
          response.end(request.method === 'HEAD' ? undefined : asset.source);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
