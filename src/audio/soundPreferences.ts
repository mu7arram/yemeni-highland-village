export const SOUND_PREFERENCES_STORAGE_KEY =
  'yemeni-highland-village.sound-preferences.v1';

export interface SoundPreferences {
  readonly enabled: boolean;
  readonly volume: number;
}

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  enabled: true,
  volume: 0.35,
};

/** Clamps a volume value into `[0, 1]`, falling back to default when non-finite. */
export function clampSoundVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_SOUND_PREFERENCES.volume;
  }
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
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

/** Loads saved sound preferences safely, returning defaults when unavailable or malformed. */
export function loadSoundPreferences(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): SoundPreferences {
  if (!storage) {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
  try {
    const raw = storage.getItem(SOUND_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SOUND_PREFERENCES };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_SOUND_PREFERENCES };
    }
    const record = parsed as Record<string, unknown>;
    const enabled =
      typeof record.enabled === 'boolean'
        ? record.enabled
        : DEFAULT_SOUND_PREFERENCES.enabled;
    const volume =
      typeof record.volume === 'number'
        ? clampSoundVolume(record.volume)
        : DEFAULT_SOUND_PREFERENCES.volume;
    return { enabled, volume };
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

/** Persists sound preferences separately from the village save, ignoring storage errors. */
export function saveSoundPreferences(
  prefs: SoundPreferences,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(
      SOUND_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        enabled: prefs.enabled,
        volume: clampSoundVolume(prefs.volume),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
