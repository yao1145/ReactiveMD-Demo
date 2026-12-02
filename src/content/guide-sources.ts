import type { Language } from '../ui/i18n';

/** Repository-relative paths for direct file access in tests. */
export const GUIDE_PATHS: Record<Language, string> = {
  en: 'content/guides/user-guide/en.md',
  zh: 'content/guides/user-guide/zh.md',
};

export function loadGuideSource(language: Language): Promise<{ default: string }> {
  return language === 'zh'
    ? import('../../content/guides/user-guide/zh.md?raw')
    : import('../../content/guides/user-guide/en.md?raw');
}
