import type { Language } from '../ui/i18n';
import { SURVEY_EXAMPLE_ID } from '../network/survey-contract';
import * as installedExtensions from '../../extensions';

export interface PlaygroundExample {
  id: string;
  section: 'scenario' | 'feature' | 'reference' | 'debug';
  title: string;
  titleZh: string;
  loadSource(language: Language): Promise<string>;
}

export type LocalizedExample = Pick<PlaygroundExample, 'id' | 'section' | 'title'>;

type RawModule = () => Promise<{ default: string }>;

function rawSources(en: RawModule, zh: RawModule): PlaygroundExample['loadSource'] {
  return async language => (await (language === 'zh' ? zh : en)()).default;
}

export const EXAMPLES: readonly PlaygroundExample[] = [
  {
    id: 'classroom', section: 'scenario',
    title: 'Classroom', titleZh: '课堂教学',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/classroom.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/classroom-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'proposal', section: 'scenario',
    title: 'Proposal', titleZh: '方案展示',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/proposal.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/proposal-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'minimal-budget', section: 'scenario',
    title: 'Workshop budget', titleZh: '工作坊预算',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/minimal-budget.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/minimal-budget-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'survey', section: 'scenario',
    title: 'Survey', titleZh: '活动调研',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/survey.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/survey-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'blog', section: 'scenario',
    title: 'Blog', titleZh: '博客长文',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/blog.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/blog-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'repair-desks', section: 'scenario',
    title: 'Repair desks', titleZh: '维修工位',
    loadSource: rawSources(
      () => import('../../content/examples/local/scenarios/repair-desks.reactive.md?raw'),
      () => import('../../content/examples/local/scenarios/repair-desks-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'features', section: 'feature',
    title: 'Repair day', titleZh: '社区维修日',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/features.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/features.reactive.md?raw'),
    ),
  },
  {
    id: 'workshop-macros', section: 'reference',
    title: 'Workshop rooms', titleZh: '工作坊教室',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/workshop-macros.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/workshop-macros.reactive.md?raw'),
    ),
  },
  {
    id: 'sci-fi-theme', section: 'reference',
    title: 'Sci-fi theme', titleZh: '科幻主题',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/sci-fi-theme.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/sci-fi-theme.reactive.md?raw'),
    ),
  },
  {
    id: 'author-css', section: 'reference',
    title: 'Author CSS', titleZh: '作者 CSS',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/author-css.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/author-css.reactive.md?raw'),
    ),
  },
  {
    id: 'author-javascript', section: 'reference',
    title: 'Author JavaScript', titleZh: '作者 JavaScript',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/author-javascript.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/author-javascript.reactive.md?raw'),
    ),
  },
  {
    id: 'extended-html', section: 'reference',
    title: 'Extended HTML', titleZh: '扩展 HTML',
    loadSource: rawSources(
      () => import('../../content/examples/local/showcase/extended-html.reactive.md?raw'),
      () => import('../../content/examples/local/showcase/zh/extended-html.reactive.md?raw'),
    ),
  },
  {
    id: SURVEY_EXAMPLE_ID, section: 'reference',
    title: 'Bitcoin questionnaire', titleZh: '比特币问卷',
    loadSource: rawSources(
      () => import('../../content/examples/local/extensions/network-questionnaire.reactive.md?raw'),
      () => import('../../content/examples/local/extensions/network-questionnaire-zh.reactive.md?raw'),
    ),
  },
  {
    id: 'diagnostics', section: 'debug',
    title: 'Diagnostics', titleZh: '调试示例',
    loadSource: rawSources(
      () => import('../../content/examples/local/diagnostics.reactive.md?raw'),
      () => import('../../content/examples/local/zh/diagnostics.reactive.md?raw'),
    ),
  },
  ...installedExtensions.examples,
];

if (new Set(EXAMPLES.map(example => example.id)).size !== EXAMPLES.length) {
  throw new Error('Demo extensions conflict with a built-in example ID.');
}

export const DEFAULT_EXAMPLE_ID = 'classroom';
export const DEFAULT_EXAMPLE = EXAMPLES.find(example => example.id === DEFAULT_EXAMPLE_ID)!;

/** The feature group keeps the integrated component tour. */
export function isFeatureExample(example: Pick<PlaygroundExample, 'section'>): boolean {
  return example.section === 'feature';
}

/** Keep old bookmarks useful after games and the survey example moved. */
export function resolveExampleId(id: string | null | undefined): string | undefined {
  const resolved = id === 'tetris' || id === 'game-2048' ? 'games'
    : id === 'network-survey' || id === 'bitcoin' ? 'network-questionnaire'
      : id;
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
