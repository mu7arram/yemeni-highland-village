import { describe, expect, it, vi } from 'vitest';
import {
  REPEATING_WORK_SOUND_COOLDOWN_MS,
  SOUND_EVENT_COOLDOWN_MS,
  createVillageAudioEngine,
  createWindNoiseBufferData,
} from './villageAudioEngine';

function createMockAudioContext() {
  const gainOps: Array<{ method: string; args: unknown[] }> = [];
  const startedOscillators: number[] = [];

  const makeParam = () => ({
    setValueAtTime: (val: number, t: number) => {
      gainOps.push({ method: 'setValueAtTime', args: [val, t] });
    },
    setTargetAtTime: (val: number, t: number, tc: number) => {
      gainOps.push({ method: 'setTargetAtTime', args: [val, t, tc] });
    },
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    cancelScheduledValues: () => {},
  });

  const makeNode = () => ({
    connect: () => {},
    disconnect: () => {},
  });

  const ctx = {
    state: 'suspended' as AudioContextState,
    currentTime: 0,
    sampleRate: 8000,
    destination: makeNode(),
    createGain: () => ({ ...makeNode(), gain: makeParam() }),
    createBiquadFilter: () => ({
      ...makeNode(),
      type: 'bandpass',
      frequency: makeParam(),
      Q: makeParam(),
    }),
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => ({
      ...makeNode(),
      buffer: null,
      loop: false,
      start: () => {},
      stop: () => {},
    }),
    createOscillator: () => ({
      ...makeNode(),
      type: 'sine',
      frequency: makeParam(),
      start: (t: number) => {
        startedOscillators.push(t);
      },
      stop: () => {},
    }),
    resume: vi.fn(async () => {
      ctx.state = 'running';
    }),
    suspend: vi.fn(async () => {
      ctx.state = 'suspended';
    }),
    close: vi.fn(async () => {
      ctx.state = 'closed';
    }),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    raw: ctx,
    gainOps,
    startedOscillators,
  };
}

describe('villageAudioEngine', () => {
  it('operates cleanly as a no-op when Web Audio is unavailable', () => {
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.4 },
      initialDayPhase: 'morning',
      createAudioContext: () => null,
    });

    expect(() => {
      engine.unlock();
      engine.setDayPhase('night');
      engine.playEvents(['water-collected', 'dawn-good']);
      engine.setPaused(true);
      engine.setPreferences({ enabled: false, volume: 0.1 });
      engine.destroy();
    }).not.toThrow();
  });

  it('unlocks on gesture, respects cooldown, mutes immediately, pauses when hidden, and cleans up', () => {
    let clock = 1000;
    const mock = createMockAudioContext();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'midday',
      createAudioContext: () => mock.ctx,
      nowMs: () => clock,
    });

    engine.unlock();
    expect(mock.raw.resume).toHaveBeenCalledTimes(1);
    mock.raw.state = 'running';

    // Plays first cue immediately and enforces 8s cooldown on repeating work cues
    engine.playEvents(['water-collected']);
    const afterFirst = mock.startedOscillators.length;
    expect(afterFirst).toBeGreaterThan(0);

    clock += 2000;
    engine.playEvents(['water-collected']);
    expect(mock.startedOscillators.length).toBe(afterFirst);

    clock += REPEATING_WORK_SOUND_COOLDOWN_MS;
    engine.playEvents(['water-collected']);
    expect(mock.startedOscillators.length).toBeGreaterThan(afterFirst);

    // Muting sets gain to 0 immediately and suspends
    engine.setPreferences({ enabled: false, volume: 0.35 });
    expect(
      mock.gainOps.some((op) => op.method === 'setValueAtTime' && op.args[0] === 0),
    ).toBe(true);
    expect(mock.raw.suspend).toHaveBeenCalled();

    // Pause/resume when tab hidden/visible
    engine.setPreferences({ enabled: true, volume: 0.5 });
    mock.raw.state = 'running';
    engine.setPaused(true);
    expect(mock.raw.suspend).toHaveBeenCalledTimes(2);
    engine.setPaused(false);
    expect(mock.raw.resume).toHaveBeenCalled();

    engine.destroy();
    expect(mock.raw.close).toHaveBeenCalledTimes(1);
  });

  it('generates broadband wind noise with a smooth loop join', () => {
    let seed = 0x12345678;
    const seededRandom = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    const samples = createWindNoiseBufferData(4096, seededRandom);
    expect(samples.length).toBe(4096);

    // Verify smooth seam between last and first sample relative to typical step size
    let maxAdjacentStep = 0;
    for (let i = 1; i < samples.length; i += 1) {
      const diff = Math.abs(samples[i] - samples[i - 1]);
      if (diff > maxAdjacentStep) maxAdjacentStep = diff;
    }
    const seamDiff = Math.abs(samples[samples.length - 1] - samples[0]);
    expect(seamDiff).toBeLessThanOrEqual(maxAdjacentStep * 1.5);

    // Verify energy is broadband across narrow Hann-windowed DFT bins (no narrow-band whine)
    const windowSize = 512;
    let totalEnergy = 0;
    let maxBinEnergy = 0;
    for (let k = 1; k < windowSize / 2; k += 1) {
      let re = 0;
      let im = 0;
      for (let n = 0; n < windowSize; n += 1) {
        const hann = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (windowSize - 1)));
        const angle = (2 * Math.PI * k * n) / windowSize;
        const sample = samples[n] * hann;
        re += sample * Math.cos(angle);
        im -= sample * Math.sin(angle);
      }
      const power = re * re + im * im;
      totalEnergy += power;
      if (power > maxBinEnergy) maxBinEnergy = power;
    }
    expect(totalEnergy).toBeGreaterThan(0);
    expect(maxBinEnergy / totalEnergy).toBeLessThan(0.2);
  });

  it('limits water, stone, and harvest sounds to once every 8s without holding back site, house, or dawn sounds', () => {
    let clock = 10_000;
    const mock = createMockAudioContext();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      nowMs: () => clock,
    });
    engine.unlock();
    mock.raw.state = 'running';

    // Each repeating work sound plays immediately, is suppressed at +2s and +7.9s, then plays at +8s
    for (const event of ['water-collected', 'stone-collected', 'harvest'] as const) {
      const before = mock.startedOscillators.length;
      engine.playEvents([event]);
      const afterFirst = mock.startedOscillators.length;
      expect(afterFirst).toBeGreaterThan(before);

      clock += 2000;
      engine.playEvents([event]);
      expect(mock.startedOscillators.length).toBe(afterFirst);

      clock += REPEATING_WORK_SOUND_COOLDOWN_MS - 2100;
      engine.playEvents([event]);
      expect(mock.startedOscillators.length).toBe(afterFirst);

      clock += 200;
      engine.playEvents([event]);
      expect(mock.startedOscillators.length).toBeGreaterThan(afterFirst);

      clock += REPEATING_WORK_SOUND_COOLDOWN_MS + 100;
    }

    // Non-repeating cues (site-placed, house-finished, dawn-good, dawn-short) are not held back by 8s
    for (const event of [
      'site-placed',
      'house-finished',
      'dawn-good',
      'dawn-short',
    ] as const) {
      const before = mock.startedOscillators.length;
      engine.playEvents([event]);
      const afterFirst = mock.startedOscillators.length;
      expect(afterFirst).toBeGreaterThan(before);

      clock += SOUND_EVENT_COOLDOWN_MS + 20;
      engine.playEvents([event]);
      expect(mock.startedOscillators.length).toBeGreaterThan(afterFirst);
    }

    engine.destroy();
  });
});
