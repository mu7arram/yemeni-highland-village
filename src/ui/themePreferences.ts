export const THEME_PREFERENCE_STORAGE_KEY =
  'yemeni-highland-village.theme-preference.v1';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system';

export const THEME_COLORS: Readonly<Record<ResolvedTheme, string>> = {
  light: '#FAF5EC',
  dark: '#1A201C',
};

const VALID_THEME_PREFERENCES: ReadonlySet<string> = new Set([
  'system',
  'light',
  'dark',
]);

function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && VALID_THEME_PREFERENCES.has(value);
}

function getDefaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Loads saved interface appearance preference safely from browser storage.
 * Falls back to `'system'` when storage is unavailable, empty, or malformed.
 */
export function loadThemePreference(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): ThemePreference {
  if (!storage) {
    return DEFAULT_THEME_PREFERENCE;
  }
  try {
    const raw = storage.getItem(THEME_PREFERENCE_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_THEME_PREFERENCE;
    }
    if (isThemePreference(raw)) {
      return raw;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      if (isThemePreference(record.preference)) {
        return record.preference;
      }
    }
    return DEFAULT_THEME_PREFERENCE;
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

/**
 * Persists interface appearance preference separately from village saves.
 * Returns `false` if storage is unavailable or refuses writes.
 */
export function saveThemePreference(
  preference: ThemePreference,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(
      THEME_PREFERENCE_STORAGE_KEY,
      JSON.stringify({ preference }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Resolves an appearance preference into an active `'light'` or `'dark'` theme. */
export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return preference;
}

type MatchMediaLike = (query: string) => {
  readonly matches: boolean;
  addEventListener?: (type: 'change', listener: (event: { readonly matches: boolean }) => void) => void;
  removeEventListener?: (type: 'change', listener: (event: { readonly matches: boolean }) => void) => void;
  addListener?: (listener: (event: { readonly matches: boolean }) => void) => void;
  removeListener?: (listener: (event: { readonly matches: boolean }) => void) => void;
};

function getDefaultMatchMedia(): MatchMediaLike | null {
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return null;
    }
    return (query: string) => window.matchMedia(query);
  } catch {
    return null;
  }
}

/** Detects whether the operating system currently prefers dark mode. */
export function detectSystemPrefersDark(
  matchMediaFn: MatchMediaLike | null = getDefaultMatchMedia(),
): boolean {
  if (!matchMediaFn) {
    return false;
  }
  try {
    return matchMediaFn('(prefers-color-scheme: dark)').matches === true;
  } catch {
    return false;
  }
}

/** Subscribes to `prefers-color-scheme: dark` updates and returns an unsubscribe function. */
export function subscribeToSystemThemeChange(
  onChange: (prefersDark: boolean) => void,
  matchMediaFn: MatchMediaLike | null = getDefaultMatchMedia(),
): () => void {
  if (!matchMediaFn) {
    return () => {};
  }
  try {
    const query = matchMediaFn('(prefers-color-scheme: dark)');
    const listener = (event: { readonly matches: boolean }) => {
      onChange(event.matches === true);
    };
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', listener);
      return () => {
        query.removeEventListener?.('change', listener);
      };
    }
    if (typeof query.addListener === 'function') {
      query.addListener(listener);
      return () => {
        query.removeListener?.(listener);
      };
    }
    return () => {};
  } catch {
    return () => {};
  }
}

interface DocumentThemeTarget {
  readonly documentElement: {
    readonly dataset: Record<string, string | undefined>;
    readonly style: {
      colorScheme: string;
    };
  };
  querySelector: (selector: string) => { setAttribute: (name: string, value: string) => void } | null;
}

/** Applies the resolved appearance to the root element and theme-color metadata. */
export function applyResolvedTheme(
  resolvedTheme: ResolvedTheme,
  doc: DocumentThemeTarget | null = typeof document !== 'undefined' ? document : null,
): void {
  if (!doc) {
    return;
  }
  doc.documentElement.dataset.theme = resolvedTheme;
  doc.documentElement.style.colorScheme = resolvedTheme;
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_COLORS[resolvedTheme]);
  }
}
