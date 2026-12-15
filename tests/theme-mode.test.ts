import { afterEach, describe, expect, it } from 'vitest';
import { initialThemeMode, THEME_STORAGE_KEY } from '../src/documents/workspace-storage';

const globals = globalThis as unknown as { window?: unknown };
const originalWindow = globals.window;

function withStoredTheme(value: string | null) {
  globals.window = {
    localStorage: { getItem: (key: string) => (key === THEME_STORAGE_KEY ? value : null) },
  };
}

afterEach(() => {
  if (originalWindow === undefined) delete globals.window;
  else globals.window = originalWindow;
});

describe('initialThemeMode', () => {
  it('restores explicit choices and treats missing, system or unknown values as system', () => {
    withStoredTheme('dark');
    expect(initialThemeMode()).toBe('dark');
    withStoredTheme('light');
    expect(initialThemeMode()).toBe('light');
    withStoredTheme('system');
    expect(initialThemeMode()).toBe('system');
    withStoredTheme(null);
    expect(initialThemeMode()).toBe('system');
    withStoredTheme('sepia');
    expect(initialThemeMode()).toBe('system');
  });
});
