import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_COLORS,
  THEME_PREFERENCE_STORAGE_KEY,
  applyResolvedTheme,
  detectSystemPrefersDark,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  subscribeToSystemThemeChange,
} from './themePreferences';
import { SOUND_PREFERENCES_STORAGE_KEY } from '../audio/soundPreferences';

describe('themePreferences', () => {
  it('defaults to system when storage is missing, empty, invalid, or throwing', () => {
    expect(DEFAULT_THEME_PREFERENCE).toBe('system');
    expect(loadThemePreference(null)).toBe('system');
    expect(loadThemePreference({ getItem: () => null })).toBe('system');
    expect(loadThemePreference({ getItem: () => '{bad json' })).toBe('system');
    expect(loadThemePreference({ getItem: () => JSON.stringify({ preference: 'sepia' }) })).toBe('system');
    expect(loadThemePreference({ getItem: () => 'unknown' })).toBe('system');
    expect(
      loadThemePreference({
        getItem: () => {
          throw new Error('storage blocked');
        },
      }),
    ).toBe('system');
  });

  it('persists and reloads explicit light, dark, and system preferences independently of sound and saves', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    expect(THEME_PREFERENCE_STORAGE_KEY).not.toBe(SOUND_PREFERENCES_STORAGE_KEY);
    expect(saveThemePreference('dark', storage)).toBe(true);
    expect(loadThemePreference(storage)).toBe('dark');

    expect(saveThemePreference('light', storage)).toBe(true);
    expect(loadThemePreference(storage)).toBe('light');

    expect(saveThemePreference('system', storage)).toBe(true);
    expect(loadThemePreference(storage)).toBe('system');

    store.set(THEME_PREFERENCE_STORAGE_KEY, 'dark');
    expect(loadThemePreference(storage)).toBe('dark');
  });

  it('returns false without throwing when storage refuses writes', () => {
    expect(saveThemePreference('dark', null)).toBe(false);
    expect(
      saveThemePreference('dark', {
        setItem: () => {
          throw new Error('quota exceeded');
        },
      }),
    ).toBe(false);
  });

  it('resolves system preference dynamically and keeps explicit light/dark overrides stable', () => {
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('detects and subscribes to prefers-color-scheme changes cleanly', () => {
    let listener: ((event: { readonly matches: boolean }) => void) | undefined;
    const removeEventListener = vi.fn();
    const matchMedia = (query: string) => {
      expect(query).toBe('(prefers-color-scheme: dark)');
      return {
        matches: true,
        addEventListener: (_type: 'change', cb: (event: { readonly matches: boolean }) => void) => {
          listener = cb;
        },
        removeEventListener,
      };
    };

    expect(detectSystemPrefersDark(matchMedia)).toBe(true);
    expect(detectSystemPrefersDark(null)).toBe(false);

    const onChange = vi.fn();
    const unsubscribe = subscribeToSystemThemeChange(onChange, matchMedia);
    expect(listener).toBeDefined();
    listener!({ matches: false });
    listener!({ matches: true });
    expect(onChange).toHaveBeenNthCalledWith(1, false);
    expect(onChange).toHaveBeenNthCalledWith(2, true);

    unsubscribe();
    expect(removeEventListener).toHaveBeenCalledTimes(1);
  });

  it('applies data-theme, colorScheme, and theme-color meta cleanly', () => {
    const setAttribute = vi.fn();
    const doc = {
      documentElement: {
        dataset: {} as Record<string, string | undefined>,
        style: { colorScheme: '' },
      },
      querySelector: (selector: string) =>
        selector === 'meta[name="theme-color"]' ? { setAttribute } : null,
    };

    applyResolvedTheme('dark', doc);
    expect(doc.documentElement.dataset.theme).toBe('dark');
    expect(doc.documentElement.style.colorScheme).toBe('dark');
    expect(setAttribute).toHaveBeenLastCalledWith('content', THEME_COLORS.dark);

    applyResolvedTheme('light', doc);
    expect(doc.documentElement.dataset.theme).toBe('light');
    expect(doc.documentElement.style.colorScheme).toBe('light');
    expect(setAttribute).toHaveBeenLastCalledWith('content', THEME_COLORS.light);
  });
});
