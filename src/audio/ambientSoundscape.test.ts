import { describe, expect, it } from 'vitest';
import {
  AMBIENT_CALL_COOLDOWN_MS,
  AMBIENT_CALL_DELAY_MS_BY_PHASE,
  AMBIENT_CALL_WEIGHTS_BY_PHASE,
  ROOSTER_MORNING_COOLDOWN_MS,
  createSeamlessLoopSamples,
  getAmbientCallGainForPhase,
  getDawnRoosterDelayMs,
  getNextAmbientCallDelayMs,
  selectNextAmbientCall,
} from './ambientSoundscape';
import { AMBIENT_CALL_IDS, type AmbientCallId } from './villageAudioCatalog';

const ALL_CALLS: ReadonlySet<AmbientCallId> = new Set(AMBIENT_CALL_IDS);

describe('ambientSoundscape', () => {
  it('favors the rooster at morning, stays quieter at night, and varies spacing', () => {
    expect(AMBIENT_CALL_WEIGHTS_BY_PHASE.morning.rooster).toBeGreaterThan(
      AMBIENT_CALL_WEIGHTS_BY_PHASE.midday.rooster ?? 0,
    );
    expect(AMBIENT_CALL_WEIGHTS_BY_PHASE.night.rooster ?? 0).toBe(0);
    expect(getAmbientCallGainForPhase('night')).toBeLessThan(
      getAmbientCallGainForPhase('morning'),
    );

    expect(getNextAmbientCallDelayMs('morning', () => 0)).toBe(
      AMBIENT_CALL_DELAY_MS_BY_PHASE.morning[0],
    );
    expect(getNextAmbientCallDelayMs('night', () => 0)).toBeGreaterThanOrEqual(28_000);
    expect(getNextAmbientCallDelayMs('night', () => 0.999)).toBeLessThanOrEqual(50_000);

    const dawnDelay = getDawnRoosterDelayMs(() => 0.5);
    expect(dawnDelay).toBeGreaterThanOrEqual(2_400);
    expect(dawnDelay).toBeLessThanOrEqual(4_400);
  });

  it('avoids repeating recent calls, honors cooldowns, and skips missing audio files', () => {
    const lastPlayed = new Map<AmbientCallId, number>([
      ['rooster', 1_000],
      ['daytime-birds', 1_000],
    ]);

    // Morning rooster uses its shorter dawn cooldown, while birds use the standard cooldown.
    const availableSubset = new Set<AmbientCallId>(['rooster', 'daytime-birds']);
    expect(
      selectNextAmbientCall({
        phase: 'morning',
        nowMs: 1_000 + ROOSTER_MORNING_COOLDOWN_MS + 100,
        lastPlayedByCall: lastPlayed,
        recentCalls: ['daytime-birds'],
        availableCalls: availableSubset,
        random: () => 0.2,
      }),
    ).toBe('rooster');

    // No available loaded calls returns null (peaceful quiet, no crash).
    expect(
      selectNextAmbientCall({
        phase: 'morning',
        nowMs: 100_000,
        lastPlayedByCall: new Map(),
        recentCalls: [],
        availableCalls: new Set(),
      }),
    ).toBeNull();

    // Recent calls are excluded when other eligible candidates exist.
    const chosen = selectNextAmbientCall({
      phase: 'midday',
      nowMs: 200_000,
      lastPlayedByCall: new Map(),
      recentCalls: ['daytime-birds', 'dove', 'chickens'],
      availableCalls: ALL_CALLS,
      random: () => 0.1,
    });
    expect(chosen).not.toBeNull();
    expect(['daytime-birds', 'dove', 'chickens']).not.toContain(chosen);

    // Everything on cooldown returns null.
    const allRecent = new Map<AmbientCallId, number>(
      AMBIENT_CALL_IDS.map((id) => [id, 50_000]),
    );
    expect(
      selectNextAmbientCall({
        phase: 'midday',
        nowMs: 50_000 + AMBIENT_CALL_COOLDOWN_MS - 1_000,
        lastPlayedByCall: allRecent,
        recentCalls: [],
        availableCalls: ALL_CALLS,
      }),
    ).toBeNull();
  });

  it('builds seamless loop samples with edge trimming and smooth wrap continuity', () => {
    const sampleRate = 1000;
    const length = 4000; // 4 seconds
    const sine = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      sine[i] = Math.sin((2 * Math.PI * 3.5 * i) / sampleRate) * 0.5;
    }

    const [loop] = createSeamlessLoopSamples([sine], sampleRate, {
      edgeTrimSeconds: 0.04,
      crossfadeSeconds: 0.5,
    });

    expect(loop.length).toBeLessThan(length);
    const maxPeak = loop.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
    expect(maxPeak).toBeLessThanOrEqual(0.75);

    const seamStep = Math.abs(loop[loop.length - 1] - loop[0]);
    expect(seamStep).toBeLessThan(0.05);
  });
});
