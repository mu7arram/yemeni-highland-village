import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SOUND_PREFERENCES,
  SOUND_PREFERENCES_STORAGE_KEY,
  clampSoundVolume,
  loadSoundPreferences,
  saveSoundPreferences,
} from './soundPreferences';

describe('soundPreferences', () => {
  it('defaults to enabled at modest volume, clamps values, and persists cleanly', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };

    expect(loadSoundPreferences(storage)).toEqual(DEFAULT_SOUND_PREFERENCES);
    expect(clampSoundVolume(-1)).toBe(0);
    expect(clampSoundVolume(2.5)).toBe(1);
    expect(clampSoundVolume(Number.NaN)).toBe(DEFAULT_SOUND_PREFERENCES.volume);

    expect(saveSoundPreferences({ enabled: false, volume: 0.6 }, storage)).toBe(true);
    expect(data.has(SOUND_PREFERENCES_STORAGE_KEY)).toBe(true);
    expect(loadSoundPreferences(storage)).toEqual({ enabled: false, volume: 0.6 });

    // Corrupted JSON falls back cleanly to defaults
    data.set(SOUND_PREFERENCES_STORAGE_KEY, '{not-json');
    expect(loadSoundPreferences(storage)).toEqual(DEFAULT_SOUND_PREFERENCES);
  });

  it('handles missing or throwing storage without throwing', () => {
    expect(loadSoundPreferences(null)).toEqual(DEFAULT_SOUND_PREFERENCES);
    expect(saveSoundPreferences({ enabled: false, volume: 0.2 }, null)).toBe(false);

    const throwingStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadSoundPreferences(throwingStorage)).toEqual(DEFAULT_SOUND_PREFERENCES);
    expect(saveSoundPreferences({ enabled: true, volume: 0.5 }, throwingStorage)).toBe(
      false,
    );
  });
});
