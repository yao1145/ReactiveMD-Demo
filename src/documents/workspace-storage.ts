import { DEFAULT_EXAMPLE_ID, resolveExampleId } from '../content/examples';
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, type Language } from '../ui/i18n';
import { LIBRARY_MODE_STORAGE_KEY, type LibraryMode } from './document-library';

const SOURCE_PREFIX = 'reactive-md:local:source:';
export const SELECTION_KEY = 'reactive-md:selection';
export const THEME_STORAGE_KEY = 'reactive-md:theme';
export function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function savedItem(key: string) {
  try { return browserStorage()?.getItem(key); } catch { return undefined; }
}

export function initialLanguage(): Language {
  return savedItem(LANGUAGE_STORAGE_KEY) === 'zh' ? 'zh' : DEFAULT_LANGUAGE;
}

/** An explicit choice wins; otherwise follow the browser's current preference. */
export function initialTheme(): 'light' | 'dark' {
  const saved = savedItem(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function initialExampleId() {
  const requested = new URLSearchParams(window.location.search).get('example');
  return resolveExampleId(requested) ?? resolveExampleId(savedItem(SELECTION_KEY)) ?? DEFAULT_EXAMPLE_ID;
}

// Language-specific drafts live beside the original English draft key so
// existing saved English sources keep loading.
function draftKey(language: Language, id: string) {
  return `${SOURCE_PREFIX}${language}:${id}`;
}

function legacyDraftKey(id: string) {
  return `${SOURCE_PREFIX}${id}`;
}

export function savedDraft(id: string, language: Language): string | null {
  const current = savedItem(draftKey(language, id));
  return current ?? (language === 'en' ? savedItem(legacyDraftKey(id)) ?? null : null);
}

export function clearSavedDraft(id: string, language: Language) {
  try {
    const storage = browserStorage();
    storage?.removeItem(draftKey(language, id));
    if (language === 'en') storage?.removeItem(legacyDraftKey(id));
  } catch { /* optional storage */ }
}

export function writeDraft(storage: Storage, language: Language, id: string, text: string) {
  storage.setItem(draftKey(language, id), text);
  // Mirror English drafts to the pre-localization key for older builds and
  // for users who already have a saved source.
  if (language === 'en') storage.setItem(legacyDraftKey(id), text);
  storage.setItem(SELECTION_KEY, id);
}

// Remember which destination was open so a reload returns to the same work.
export function writeLibraryMode(mode: LibraryMode) {
  try { browserStorage()?.setItem(LIBRARY_MODE_STORAGE_KEY, mode); } catch { /* optional storage */ }
}
