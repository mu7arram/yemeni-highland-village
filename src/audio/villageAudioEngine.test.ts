import { describe, expect, it, vi } from 'vitest';
import {
  ALL_VILLAGE_AUDIO_IDS,
  type VillageAudioId,
} from './villageAudioCatalog';
import {
  COMBINED_WORK_SOUND_COOLDOWN_MS,
  CONSTRUCTION_WORK_COOLDOWN_MS,
  FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S,
  REPEATING_WORK_SOUND_COOLDOWN_MS,
  SOUND_EVENT_COOLDOWN_MS,
  createVillageAudioEngine,
} from './villageAudioEngine';

interface StartedSource {
  readonly bufferId: VillageAudioId | 'unknown';
  readonly startTime: number;
  readonly loop: boolean;
  readonly stopped: () => boolean;
}

function createFakeBuffer(id: VillageAudioId, duration = 2): AudioBuffer {
  const sampleRate = 1000;
  const length = Math.max(64, Math.floor(duration * sampleRate));
  const data = new Float32Array(length);
  return {
    duration,
    length,
    numberOfChannels: 1,
    sampleRate,
    __id: id,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}

function getBufferId(buffer: AudioBuffer | null): VillageAudioId | 'unknown' {
  if (!buffer) return 'unknown';
  const tagged = buffer as unknown as { __id?: VillageAudioId };
  return tagged.__id ?? 'unknown';
}

function createMockAudioContext() {
  const gainOps: Array<{ method: string; args: unknown[] }> = [];
  const startedSources: StartedSource[] = [];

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

  const activeEndHandlers: Array<() => void> = [];

  const ctx = {
    state: 'suspended' as AudioContextState,
    currentTime: 0,
    sampleRate: 48_000,
    destination: makeNode(),
    createGain: () => ({ ...makeNode(), gain: makeParam() }),
    createStereoPanner: () => ({ ...makeNode(), pan: makeParam() }),
    createBuffer: (ch: number, len: number, sr: number) => {
      const channels = Array.from({ length: ch }, () => new Float32Array(len));
      return {
        duration: len / sr,
        length: len,
        numberOfChannels: ch,
        sampleRate: sr,
        getChannelData: (idx: number) => channels[idx],
      };
    },
    createBufferSource: () => {
      let stopped = false;
      const source = {
        ...makeNode(),
        buffer: null as AudioBuffer | null,
        loop: false,
        onended: null as (() => void) | null,
        start: (t = 0) => {
          startedSources.push({
            bufferId: getBufferId(source.buffer),
            startTime: t,
            loop: source.loop,
            stopped: () => stopped,
          });
          if (!source.loop && typeof source.onended === 'function') {
            activeEndHandlers.push(source.onended);
          }
        },
        stop: () => {
          stopped = true;
        },
      };
      return source;
    },
    decodeAudioData: vi.fn(async () => createFakeBuffer('water-gathered', 1)),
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
    startedSources,
    finishOneShots: () => {
      while (activeEndHandlers.length > 0) {
        activeEndHandlers.shift()?.();
      }
    },
  };
}

function createFakeTimers() {
  let nextId = 1;
  const tasks = new Map<number, { callback: () => void; atMs: number }>();
  let now = 10_000;

  return {
    nowMs: () => now,
    advanceBy: (ms: number) => {
      const target = now + ms;
      while (true) {
        let earliestId: number | null = null;
        let earliestAt = Infinity;
        for (const [id, task] of tasks.entries()) {
          if (task.atMs <= target && task.atMs < earliestAt) {
            earliestAt = task.atMs;
            earliestId = id;
          }
        }
        if (earliestId === null) break;
        const task = tasks.get(earliestId)!;
        tasks.delete(earliestId);
        now = task.atMs;
        task.callback();
      }
      now = target;
    },
    setTimeoutFn: (callback: () => void, ms: number) => {
      const id = nextId++;
      tasks.set(id, { callback, atMs: now + Math.max(0, ms) });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeoutFn: (handle: ReturnType<typeof setTimeout>) => {
      tasks.delete(handle as unknown as number);
    },
    pendingCount: () => tasks.size,
  };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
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
      engine.setConstructionActive(true);
      engine.handleSessionReset();
      engine.playEvents(['water-collected', 'dawn-good', 'family-arrival']);
      engine.setPaused(true);
      engine.setPreferences({ enabled: false, volume: 0.1 });
      engine.destroy();
    }).not.toThrow();
  });

  it('loads assets gracefully, skips failed files without throwing, and starts loops', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: async (id) => {
        if (id === 'water-gathered') {
          throw new Error('blocked by test');
        }
        if (id === 'mountain-wind') {
          return null;
        }
        return createFakeBuffer(id, 1.5);
      },
      nowMs: timers.nowMs,
      random: () => 0.25,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    // Failed wind loop did not crash; crickets loop started cleanly.
    expect(mock.startedSources.some((s) => s.loop)).toBe(true);

    // Failed water-gathered cue skips silently while stone-gathered still plays.
    expect(() => {
      engine.playEvents(['water-collected']);
      engine.playEvents(['stone-collected']);
    }).not.toThrow();
    expect(mock.startedSources.some((s) => s.bufferId === 'stone-gathered')).toBe(true);
    expect(mock.startedSources.some((s) => s.bufferId === 'water-gathered')).toBe(false);

    engine.destroy();
    expect(mock.raw.close).toHaveBeenCalledTimes(1);
    expect(timers.pendingCount()).toBe(0);
  });

  it('enforces 8s per-event and 2.2s combined repeating-work cooldowns and staggers dawn + family arrival', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: async (id) => createFakeBuffer(id, 1),
      nowMs: timers.nowMs,
      random: () => 0.5,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    // Water plays immediately; stone 500ms later is held back by combined 2.2s spacing.
    engine.playEvents(['water-collected']);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'water-gathered'),
    ).toHaveLength(1);

    timers.advanceBy(500);
    engine.playEvents(['stone-collected']);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'stone-gathered'),
    ).toHaveLength(0);

    // After combined spacing (2.2s total), stone can play; water still blocked until 8s.
    timers.advanceBy(COMBINED_WORK_SOUND_COOLDOWN_MS);
    engine.playEvents(['water-collected', 'stone-collected']);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'water-gathered'),
    ).toHaveLength(1);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'stone-gathered'),
    ).toHaveLength(1);

    // While 2 work voices are still playing, a 3rd repeating work cue is suppressed.
    timers.advanceBy(REPEATING_WORK_SOUND_COOLDOWN_MS);
    engine.playEvents(['water-collected']);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'water-gathered'),
    ).toHaveLength(1);

    // Once active voices finish, water plays again after its 8s cooldown.
    mock.finishOneShots();
    engine.playEvents(['water-collected']);
    expect(
      mock.startedSources.filter((s) => s.bufferId === 'water-gathered'),
    ).toHaveLength(2);

    // Milestone cues (dawn-good + family-arrival) stagger cleanly without waiting 8s.
    timers.advanceBy(SOUND_EVENT_COOLDOWN_MS + 50);
    engine.playEvents(['dawn-good', 'family-arrival']);
    const dawn = mock.startedSources.find((s) => s.bufferId === 'good-dawn');
    const family = mock.startedSources.find((s) => s.bufferId === 'family-arrival');
    expect(dawn).toBeDefined();
    expect(family).toBeDefined();
    expect(family!.startTime - dawn!.startTime).toBeCloseTo(
      FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S,
      3,
    );

    engine.destroy();
  });

  it('plays construction-work only while active, stops cleanly, and avoids burst on save load', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'midday',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: async (id) => createFakeBuffer(id, 0.8),
      nowMs: timers.nowMs,
      random: () => 0,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    const countWork = () =>
      mock.startedSources.filter((s) => s.bufferId === 'building-work').length;

    // Save load with active construction does not fire an immediate sound.
    engine.setConstructionActive(true, { immediate: false });
    expect(countWork()).toBe(0);

    // After the quiet interval, one restrained work tap plays.
    timers.advanceBy(CONSTRUCTION_WORK_COOLDOWN_MS);
    expect(countWork()).toBe(1);

    // Stopping construction halts any further work sounds.
    engine.setConstructionActive(false);
    timers.advanceBy(CONSTRUCTION_WORK_COOLDOWN_MS * 3);
    expect(countWork()).toBe(1);

    engine.destroy();
  });

  it('mutes immediately, pauses cleanly in a hidden tab without event bursts, and handles late loads after destroy', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    let resolveLate: ((value: AudioBuffer | null) => void) | null = null;
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: (id) => {
        if (id === 'rooster') {
          return new Promise<AudioBuffer | null>((resolve) => {
            resolveLate = resolve;
          });
        }
        return Promise.resolve(createFakeBuffer(id, 1));
      },
      nowMs: timers.nowMs,
      random: () => 0.1,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    expect(ALL_VILLAGE_AUDIO_IDS).toHaveLength(19);
    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    // Hidden tab pauses immediately and ignores events with no queued burst on resume.
    const beforePause = mock.startedSources.length;
    engine.setPaused(true);
    expect(mock.raw.suspend).toHaveBeenCalledTimes(1);
    engine.playEvents(['dawn-good', 'family-arrival', 'water-collected']);
    expect(mock.startedSources.length).toBe(beforePause);

    engine.setPaused(false);
    expect(mock.raw.resume).toHaveBeenCalled();
    expect(mock.startedSources.length).toBe(beforePause);

    // Immediate mute sets gain to 0 and suspends context.
    engine.setPreferences({ enabled: false, volume: 0.35 });
    expect(
      mock.gainOps.some((op) => op.method === 'setValueAtTime' && op.args[0] === 0),
    ).toBe(true);
    expect(timers.pendingCount()).toBe(0);

    // Destroying before a late buffer resolves causes no crash or playback.
    engine.destroy();
    expect(() => {
      resolveLate?.(createFakeBuffer('rooster', 2));
    }).not.toThrow();
    await flushMicrotasks();
    expect(mock.raw.close).toHaveBeenCalledTimes(1);
  });

  it('cancels a scheduled family-arrival cue on save load while preserving loops, day phase, and new events', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: async (id) => createFakeBuffer(id, 1.5),
      nowMs: timers.nowMs,
      random: () => 0.25,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    const loopSources = mock.startedSources.filter((s) => s.loop);
    expect(loopSources.length).toBeGreaterThan(0);

    // Schedule dawn + family-arrival (family-arrival starts 0.85s later).
    engine.playEvents(['dawn-good', 'family-arrival']);
    const familyCue = mock.startedSources.find((s) => s.bufferId === 'family-arrival');
    expect(familyCue).toBeDefined();
    expect(familyCue!.startTime).toBeCloseTo(FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S, 3);
    expect(familyCue!.stopped()).toBe(false);

    // Load a save before the scheduled family-arrival cue begins.
    engine.handleSessionReset();
    expect(familyCue!.stopped()).toBe(true);
    expect(loopSources.every((s) => !s.stopped())).toBe(true);

    // Day-phase transitions and new events continue working cleanly.
    const gainOpsBeforePhase = mock.gainOps.length;
    engine.setDayPhase('night');
    expect(mock.gainOps.length).toBeGreaterThan(gainOpsBeforePhase);

    timers.advanceBy(SOUND_EVENT_COOLDOWN_MS + 50);
    engine.playEvents(['stone-collected']);
    expect(
      mock.startedSources.some((s) => s.bufferId === 'stone-gathered' && !s.stopped()),
    ).toBe(true);

    engine.destroy();
  });

  it('cancels a scheduled family-arrival cue when hiding the tab and preserves loops, day phase, and new events on return', async () => {
    const mock = createMockAudioContext();
    const timers = createFakeTimers();
    const engine = createVillageAudioEngine({
      initialPreferences: { enabled: true, volume: 0.35 },
      initialDayPhase: 'morning',
      createAudioContext: () => mock.ctx,
      loadAudioBuffer: async (id) => createFakeBuffer(id, 1.5),
      nowMs: timers.nowMs,
      random: () => 0.25,
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });

    engine.unlock();
    mock.raw.state = 'running';
    await flushMicrotasks();

    const loopSources = mock.startedSources.filter((s) => s.loop);
    expect(loopSources.length).toBeGreaterThan(0);

    // Schedule dawn + family-arrival (family-arrival starts 0.85s later).
    engine.playEvents(['dawn-good', 'family-arrival']);
    const familyCue = mock.startedSources.find((s) => s.bufferId === 'family-arrival');
    expect(familyCue).toBeDefined();
    expect(familyCue!.startTime).toBeCloseTo(FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S, 3);
    expect(familyCue!.stopped()).toBe(false);

    // Hide the tab before the cue starts, then return.
    engine.setPaused(true);
    expect(familyCue!.stopped()).toBe(true);
    expect(loopSources.every((s) => !s.stopped())).toBe(true);

    engine.setPaused(false);
    mock.raw.state = 'running';
    expect(loopSources.every((s) => !s.stopped())).toBe(true);

    // Day-phase transitions and new events continue working cleanly after return.
    const gainOpsBeforePhase = mock.gainOps.length;
    engine.setDayPhase('evening');
    expect(mock.gainOps.length).toBeGreaterThan(gainOpsBeforePhase);

    timers.advanceBy(SOUND_EVENT_COOLDOWN_MS + 50);
    engine.playEvents(['harvest']);
    expect(
      mock.startedSources.some((s) => s.bufferId === 'harvest' && !s.stopped()),
    ).toBe(true);

    engine.destroy();
  });
});
