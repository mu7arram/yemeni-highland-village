import { useCallback, useEffect, useState } from 'react';
import {
  applyResolvedTheme,
  detectSystemPrefersDark,
  loadThemePreference,
  resolveTheme,
  saveThemePreference,
  subscribeToSystemThemeChange,
  type ResolvedTheme,
  type ThemePreference,
} from './themePreferences';

export interface ThemePreferenceState {
  readonly preference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly setPreference: (next: ThemePreference) => void;
}

/** Manages the persistent interface appearance preference independently of village saves. */
export function useThemePreference(): ThemePreferenceState {
  const [preference, setPreferenceState] = useState<ThemePreference>(() =>
    loadThemePreference(),
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    detectSystemPrefersDark(),
  );

  useEffect(() => {
    return subscribeToSystemThemeChange((prefersDark) => {
      setSystemPrefersDark(prefersDark);
    });
  }, []);

  const resolvedTheme = resolveTheme(preference, systemPrefersDark);

  useEffect(() => {
    applyResolvedTheme(resolvedTheme);
  }, [resolvedTheme]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    saveThemePreference(next);
  }, []);

  return {
    preference,
    resolvedTheme,
    setPreference,
  };
}
