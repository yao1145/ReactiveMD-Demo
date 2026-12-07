import type { Language } from '../ui/i18n';
import { SURVEY_EXAMPLE_ID } from '../network/survey-contract';
import * as installedExtensions from '../../extensions';

export type ExampleSection = 'scenario' | 'capability' | 'integration' | 'debug';

export interface PlaygroundExample {
  id: string;
  section: ExampleSection;
  title: string;
  titleZh: string;
  loadSource(language: Language): Promise<string>;
}

export type LocalizedExample = Pick<PlaygroundExample, 'id' | 'section' | 'title'>;

/** Sidebar group order. Sections mirror the directories under content/examples. */
export const EXAMPLE_SECTIONS: readonly ExampleSection[] = [
  'scenario', 'capability', 'integration', 'debug',
];

const SECTION_BY_DIRECTORY: Record<string, ExampleSection> = {
  scenarios: 'scenario',
  capabilities: 'capability',
  integrations: 'integration',
  debug: 'debug',
};

interface ExampleMeta {
  order?: number;
  title?: string;
  titleZh?: string;
}

const META_PATH = /^\.\.\/\.\.\/content\/examples\/([^/]+)\/([^/]+)\/meta\.json$/;
const SOURCE_PATH = /^\.\.\/\.\.\/content\/examples\/([^/]+)\/([^/]+)\/(en|zh)\.reactive\.md$/;

const metaModules = import.meta.glob<ExampleMeta>('../../content/examples/*/*/meta.json', {
  eager: true,
  import: 'default',
});
const sourceModules = import.meta.glob<string>('../../content/examples/*/*/*.reactive.md', {
  query: '?raw',
  import: 'default',
});

type SourceModule = () => Promise<string>;

function discoverBuiltinExamples(): PlaygroundExample[] {
  // Keyed by "<group>/<id>/<language>" because glob patterns use paths, not folders.
  const sources = new Map<string, SourceModule>();
  for (const [path, load] of Object.entries(sourceModules)) {
    const match = path.match(SOURCE_PATH);
    if (match) sources.set(`${match[1]}/${match[2]}/${match[3]}`, load);
  }

  const discovered: { example: PlaygroundExample; order: number }[] = [];
  for (const [path, meta] of Object.entries(metaModules)) {
    const match = path.match(META_PATH);
    if (!match) continue;
    const [, directory, id] = match;
    const section = SECTION_BY_DIRECTORY[directory];
    if (!section) throw new Error(`Unknown example directory “${directory}” (${path}).`);
    const en = sources.get(`${directory}/${id}/en`);
    const zh = sources.get(`${directory}/${id}/zh`);
    if (!en || !zh) {
      throw new Error(`Example “${id}” needs en.reactive.md and zh.reactive.md beside its meta.json.`);
    }
    if (!meta.title?.trim() || !meta.titleZh?.trim()) {
      throw new Error(`Example “${id}” must declare title and titleZh in meta.json.`);
    }
    discovered.push({
      order: meta.order ?? Number.MAX_SAFE_INTEGER,
      example: {
        id, section,
        title: meta.title,
        titleZh: meta.titleZh,
        loadSource: async language => (await (language === 'zh' ? zh : en)()),
      },
    });
  }

  const sectionRank = new Map(EXAMPLE_SECTIONS.map((section, index) => [section, index]));
  return discovered
    .sort((a, b) => (
      sectionRank.get(a.example.section)! - sectionRank.get(b.example.section)!
      || a.order - b.order
      || a.example.id.localeCompare(b.example.id)
    ))
    .map(item => item.example);
}

export const EXAMPLES: readonly PlaygroundExample[] = [
  ...discoverBuiltinExamples(),
  ...installedExtensions.examples,
];

if (new Set(EXAMPLES.map(example => example.id)).size !== EXAMPLES.length) {
  throw new Error('Demo extensions conflict with a built-in example ID.');
}
if (!EXAMPLES.some(example => example.id === SURVEY_EXAMPLE_ID)) {
  throw new Error(`The survey contract expects an example with id “${SURVEY_EXAMPLE_ID}”.`);
}

export const DEFAULT_EXAMPLE_ID = 'welcome';
export const DEFAULT_EXAMPLE = EXAMPLES.find(example => example.id === DEFAULT_EXAMPLE_ID)!;

const EXAMPLE_ALIASES: Record<string, string> = {
  'minimal-budget': 'proposal',
  'repair-desks': 'workshop-macros',
  blog: 'welcome',
  feedback: 'actions',
  visuals: 'layout',
  'author-css': 'author',
  'author-javascript': 'author',
  'extended-html': 'author',
};

/** Keep old bookmarks useful after examples move or merge. */
export function resolveExampleId(id: string | null | undefined): string | undefined {
  const moved = id === 'tetris' || id === 'game-2048' ? 'games'
    : id === 'network-survey' || id === 'bitcoin' ? 'network-questionnaire'
      : id;
  const resolved = moved ? EXAMPLE_ALIASES[moved] ?? moved : moved;
  return EXAMPLES.find(example => example.id === resolved)?.id;
}

export function localizedExample(example: PlaygroundExample, language: Language): LocalizedExample {
  return { id: example.id, section: example.section, title: language === 'zh' ? example.titleZh : example.title };
}

export function localizedExamples(language: Language): LocalizedExample[] {
  return EXAMPLES.map(example => localizedExample(example, language));
}

export async function exampleSource(example: PlaygroundExample, language: Language): Promise<string> {
  const source = await example.loadSource(language);
  // CodeMirror stores LF. Use the same offsets in the editor and compiled document.
  return source.replace(/\r\n?/g, '\n');
}
