import type { DayPhase } from '../sim/dayCycle';
import {
  AMBIENT_MIN_QUIET_GAP_MS,
  AMBIENT_RECENT_EXCLUSION_COUNT,
  createSeamlessLoopSamples,
  getAmbientCallGainForPhase,
  getDawnRoosterDelayMs,
  getNextAmbientCallDelayMs,
  selectNextAmbientCall,
} from './ambientSoundscape';
import { clampSoundVolume, type SoundPreferences } from './soundPreferences';
import {
  ALL_VILLAGE_AUDIO_IDS,
  AMBIENT_CALL_IDS,
  AMBIENT_LOOP_IDS,
  VILLAGE_AUDIO_ASSETS,
  getVillageAudioAssetUrl,
  type AmbientCallId,
  type AmbientLoopId,
  type VillageAudioId,
} from './villageAudioCatalog';
import {
  getAmbientSoundMix,
  getCueSoundForEvent,
  type VillageSoundEvent,
} from './villageSoundEvents';

/** Minimum time between identical non-repeating cue events. */
export const SOUND_EVENT_COOLDOWN_MS = 180;

/** Minimum time between repeating gathering/harvest cues so ongoing jobs stay gentle. */
export const REPEATING_WORK_SOUND_COOLDOWN_MS = 8_000;

/** Minimum spacing across combined repeating work cues (including construction taps). */
export const COMBINED_WORK_SOUND_COOLDOWN_MS = 2_200;

/** Minimum interval between active construction-work sounds. */
export const CONSTRUCTION_WORK_COOLDOWN_MS = 3_800;

/** Random extra spacing added after `CONSTRUCTION_WORK_COOLDOWN_MS` so taps feel natural. */
export const CONSTRUCTION_WORK_JITTER_MS = 1_400;

/** Quiet guard after a milestone cue before an ambient animal/bird call starts. */
export const MILESTONE_AMBIENT_QUIET_MS = 2_500;

/** Stagger between paired non-dawn events. */
export const SOUND_EVENT_STAGGER_S = 0.18;

/** Stagger between a dawn outcome cue and a family arrival cue in the same step. */
export const FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S = 0.85;

/** Maximum concurrent repeating work cue voices so a busy village stays calm. */
export const MAX_CONCURRENT_WORK_VOICES = 2;

const REPEATING_WORK_SOUND_EVENTS: ReadonlySet<VillageSoundEvent> = new Set([
  'water-collected',
  'stone-collected',
  'harvest',
]);

const MILESTONE_SOUND_EVENTS: ReadonlySet<VillageSoundEvent> = new Set([
  'dawn-good',
  'dawn-short',
  'family-arrival',
  'house-finished',
]);

export interface VillageAudioEngine {
  unlock(): void;
  setPreferences(prefs: SoundPreferences): void;
  setDayPhase(phase: DayPhase): void;
  setPaused(paused: boolean): void;
  setConstructionActive(
    active: boolean,
    options?: { readonly immediate?: boolean },
  ): void;
  handleSessionReset(): void;
  playEvents(events: readonly VillageSoundEvent[]): void;
  destroy(): void;
}

export type AudioContextConstructor = new () => AudioContext;

export type AudioBufferLoader = (
  id: VillageAudioId,
  url: string,
  ctx: AudioContext,
) => Promise<AudioBuffer | null>;

type TimerHandle = ReturnType<typeof setTimeout>;

export interface CreateVillageAudioEngineOptions {
  readonly initialPreferences: SoundPreferences;
  readonly initialDayPhase: DayPhase;
  readonly createAudioContext?: () => AudioContext | null;
  readonly loadAudioBuffer?: AudioBufferLoader;
  readonly nowMs?: () => number;
  readonly random?: () => number;
  readonly setTimeoutFn?: (callback: () => void, ms: number) => TimerHandle;
  readonly clearTimeoutFn?: (handle: TimerHandle) => void;
}

function defaultCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as Window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  const Ctor = window.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== 'function') {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

async function defaultLoadAudioBuffer(
  _id: VillageAudioId,
  url: string,
  ctx: AudioContext,
): Promise<AudioBuffer | null> {
  if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
    return null;
  }
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    const arrayBuffer = await response.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  }
}

function buildSeamlessLoopBuffer(
  ctx: AudioContext,
  decoded: AudioBuffer,
): AudioBuffer {
  if (
    typeof decoded.getChannelData !== 'function' ||
    typeof ctx.createBuffer !== 'function' ||
    decoded.numberOfChannels <= 0 ||
    decoded.length < 16
  ) {
    return decoded;
  }
  try {
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      channels.push(decoded.getChannelData(ch));
    }
    const seamless = createSeamlessLoopSamples(channels, decoded.sampleRate);
    if (seamless.length === 0 || seamless[0].length < 8) {
      return decoded;
    }
    const target = ctx.createBuffer(
      seamless.length,
      seamless[0].length,
      decoded.sampleRate,
    );
    for (let ch = 0; ch < seamless.length; ch += 1) {
      const dest = target.getChannelData(ch);
      dest.set(seamless[ch]);
    }
    return target;
  } catch {
    return decoded;
  }
}

function safeStopSource(source: AudioBufferSourceNode): void {
  try {
    source.onended = null;
    source.stop();
  } catch {
    // Ignore stop errors for already-ended or unstarted nodes.
  }
  try {
    source.disconnect();
  } catch {
    // Ignore disconnect errors.
  }
}

function safeClampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(0.999999, Math.max(0, value));
}

/**
 * Plays and mixes the approved village soundscape (exported `.m4a` ambience,
 * animal/bird calls, and event cues) using the browser Web Audio API.
 * Gracefully skips missing or failed files without affecting gameplay or saves.
 */
export function createVillageAudioEngine(
  options: CreateVillageAudioEngineOptions,
): VillageAudioEngine {
  const createCtx = options.createAudioContext ?? defaultCreateAudioContext;
  const loadBuffer = options.loadAudioBuffer ?? defaultLoadAudioBuffer;
  const nowMs = options.nowMs ?? (() => Date.now());
  const random = options.random ?? Math.random;
  const scheduleTimeout =
    options.setTimeoutFn ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const cancelTimeout =
    options.clearTimeoutFn ?? ((handle: TimerHandle) => clearTimeout(handle));

  let prefs: SoundPreferences = {
    enabled: options.initialPreferences.enabled,
    volume: clampSoundVolume(options.initialPreferences.volume),
  };
  let phase: DayPhase = options.initialDayPhase;
  let paused = false;
  let destroyed = false;
  let constructionActive = false;

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let cricketGain: GainNode | null = null;
  let ambientCallGain: GainNode | null = null;
  let cueGain: GainNode | null = null;

  let loadingStarted = false;
  const buffers = new Map<VillageAudioId, AudioBuffer>();
  const failedIds = new Set<VillageAudioId>();
  const loopSources = new Map<AmbientLoopId, AudioBufferSourceNode>();
  const activeOneShotSources = new Set<AudioBufferSourceNode>();

  let activeAmbientCallSource: AudioBufferSourceNode | null = null;
  let activeAmbientCallUntilMs = -Infinity;
  const lastPlayedAmbientByCall = new Map<AmbientCallId, number>();
  const recentAmbientCalls: AmbientCallId[] = [];

  const lastPlayedEventMs = new Map<VillageSoundEvent, number>();
  let lastCombinedWorkSoundMs = -Infinity;
  let lastMilestoneCueMs = -Infinity;
  let activeMilestoneCueCount = 0;
  let activeWorkCueCount = 0;

  let ambientTimer: TimerHandle | null = null;
  let dawnRoosterTimer: TimerHandle | null = null;
  let constructionTimer: TimerHandle | null = null;

  const clearTimer = (handle: TimerHandle | null): null => {
    if (handle !== null) {
      cancelTimeout(handle);
    }
    return null;
  };

  const clearDynamicTimers = (): void => {
    ambientTimer = clearTimer(ambientTimer);
    dawnRoosterTimer = clearTimer(dawnRoosterTimer);
    constructionTimer = clearTimer(constructionTimer);
  };

  const stopOneShotSources = (): void => {
    for (const source of Array.from(activeOneShotSources)) {
      safeStopSource(source);
    }
    activeOneShotSources.clear();
    activeAmbientCallSource = null;
    activeAmbientCallUntilMs = -Infinity;
    activeMilestoneCueCount = 0;
    activeWorkCueCount = 0;
  };

  const targetMasterVolume = (): number =>
    prefs.enabled && !paused ? prefs.volume : 0;

  const applyMasterGain = (immediate: boolean): void => {
    if (!ctx || !masterGain) return;
    const target = targetMasterVolume();
    const t = ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(t);
      if (immediate) {
        masterGain.gain.setValueAtTime(target, t);
      } else {
        masterGain.gain.setTargetAtTime(target, t, 0.06);
      }
    } catch {
      // Ignore audio scheduling errors in restricted browser environments.
    }
  };

  const applyAmbientMix = (immediate: boolean): void => {
    if (!ctx || !windGain || !cricketGain) return;
    const mix = getAmbientSoundMix(phase);
    const t = ctx.currentTime;
    const targetWind = mix.windGain * VILLAGE_AUDIO_ASSETS['mountain-wind'].gain;
    const targetCricket =
      mix.cricketGain * VILLAGE_AUDIO_ASSETS['night-crickets'].gain;
    try {
      if (immediate) {
        windGain.gain.setValueAtTime(targetWind, t);
        cricketGain.gain.setValueAtTime(targetCricket, t);
      } else {
        windGain.gain.setTargetAtTime(targetWind, t, 1.2);
        cricketGain.gain.setTargetAtTime(targetCricket, t, 1.2);
      }
    } catch {
      // Ignore audio scheduling errors.
    }
  };

  const startLoopIfReady = (id: AmbientLoopId): void => {
    if (destroyed || !ctx || loopSources.has(id)) return;
    const buffer = buffers.get(id);
    if (!buffer) return;
    const bus = id === 'mountain-wind' ? windGain : cricketGain;
    if (!bus) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(bus);
      source.start();
      loopSources.set(id, source);
    } catch {
      // Ignore individual loop startup failures.
    }
  };

  const getAvailableAmbientCalls = (): Set<AmbientCallId> => {
    const available = new Set<AmbientCallId>();
    for (const id of AMBIENT_CALL_IDS) {
      if (buffers.has(id) && !failedIds.has(id)) {
        available.add(id);
      }
    }
    return available;
  };

  const playAmbientCall = (id: AmbientCallId, gainScale = 1): boolean => {
    if (destroyed || !prefs.enabled || paused || !ctx || !ambientCallGain) return false;
    if (ctx.state !== 'running') return false;
    const buffer = buffers.get(id);
    if (!buffer) return false;

    const currentMs = nowMs();
    if (
      activeAmbientCallSource !== null &&
      currentMs < activeAmbientCallUntilMs + AMBIENT_MIN_QUIET_GAP_MS
    ) {
      return false;
    }

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      const distanceVariation = 0.85 + safeClampUnit(random()) * 0.25;
      const level =
        VILLAGE_AUDIO_ASSETS[id].gain *
        getAmbientCallGainForPhase(phase) *
        distanceVariation *
        gainScale;
      gainNode.gain.setValueAtTime(level, ctx.currentTime);

      source.connect(gainNode);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime((safeClampUnit(random()) * 2 - 1) * 0.32, ctx.currentTime);
        gainNode.connect(panner);
        panner.connect(ambientCallGain);
      } else {
        gainNode.connect(ambientCallGain);
      }

      const durationMs =
        typeof buffer.duration === 'number' && Number.isFinite(buffer.duration)
          ? buffer.duration * 1000
          : 4_000;
      activeAmbientCallSource = source;
      activeAmbientCallUntilMs = currentMs + durationMs;
      activeOneShotSources.add(source);

      source.onended = () => {
        activeOneShotSources.delete(source);
        if (activeAmbientCallSource === source) {
          activeAmbientCallSource = null;
        }
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // Ignore cleanup errors.
        }
      };

      lastPlayedAmbientByCall.set(id, currentMs);
      recentAmbientCalls.push(id);
      if (recentAmbientCalls.length > AMBIENT_RECENT_EXCLUSION_COUNT) {
        recentAmbientCalls.splice(
          0,
          recentAmbientCalls.length - AMBIENT_RECENT_EXCLUSION_COUNT,
        );
      }

      source.start(ctx.currentTime);
      return true;
    } catch {
      return false;
    }
  };

  const scheduleNextAmbientOpportunity = (explicitDelayMs?: number): void => {
    ambientTimer = clearTimer(ambientTimer);
    if (destroyed || !prefs.enabled || paused || !ctx) return;
    const delayMs = explicitDelayMs ?? getNextAmbientCallDelayMs(phase, random);
    ambientTimer = scheduleTimeout(() => {
      ambientTimer = null;
      if (destroyed || !prefs.enabled || paused || !ctx || ctx.state !== 'running') {
        return;
      }
      const currentMs = nowMs();
      const milestoneQuiet = currentMs - lastMilestoneCueMs >= MILESTONE_AMBIENT_QUIET_MS;
      const callQuiet =
        currentMs >= activeAmbientCallUntilMs + AMBIENT_MIN_QUIET_GAP_MS;

      if (!milestoneQuiet || !callQuiet) {
        const retryMs = Math.round(3_000 + safeClampUnit(random()) * 3_000);
        scheduleNextAmbientOpportunity(retryMs);
        return;
      }

      const available = getAvailableAmbientCalls();
      const chosen = selectNextAmbientCall({
        phase,
        nowMs: currentMs,
        lastPlayedByCall: lastPlayedAmbientByCall,
        recentCalls: recentAmbientCalls,
        availableCalls: available,
        random,
      });
      if (chosen !== null) {
        playAmbientCall(chosen);
      }
      scheduleNextAmbientOpportunity();
    }, delayMs);
  };

  const scheduleDawnRooster = (): void => {
    dawnRoosterTimer = clearTimer(dawnRoosterTimer);
    if (destroyed || !prefs.enabled || paused || !ctx) return;
    dawnRoosterTimer = scheduleTimeout(() => {
      dawnRoosterTimer = null;
      if (
        destroyed ||
        !prefs.enabled ||
        paused ||
        !ctx ||
        ctx.state !== 'running' ||
        phase !== 'morning'
      ) {
        return;
      }
      if (!buffers.has('rooster')) return;
      const currentMs = nowMs();
      const lastRooster = lastPlayedAmbientByCall.get('rooster') ?? -Infinity;
      if (currentMs - lastRooster < 18_000) return;
      playAmbientCall('rooster', 0.95);
    }, getDawnRoosterDelayMs(random));
  };

  const playCueBuffer = (
    id: VillageAudioId,
    startTime: number,
    gainScale: number,
    kind: 'milestone' | 'work' | 'neutral',
  ): boolean => {
    if (destroyed || !ctx || !cueGain) return false;
    const buffer = buffers.get(id);
    if (!buffer) return false;

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(
        VILLAGE_AUDIO_ASSETS[id].gain * gainScale,
        startTime,
      );
      source.connect(gainNode);
      gainNode.connect(cueGain);

      activeOneShotSources.add(source);
      if (kind === 'milestone') {
        activeMilestoneCueCount += 1;
      } else if (kind === 'work') {
        activeWorkCueCount += 1;
      }

      source.onended = () => {
        activeOneShotSources.delete(source);
        if (kind === 'milestone') {
          activeMilestoneCueCount = Math.max(0, activeMilestoneCueCount - 1);
        } else if (kind === 'work') {
          activeWorkCueCount = Math.max(0, activeWorkCueCount - 1);
        }
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // Ignore cleanup errors.
        }
      };

      source.start(startTime);
      return true;
    } catch {
      return false;
    }
  };

  const getNextConstructionDelayMs = (): number =>
    Math.round(
      CONSTRUCTION_WORK_COOLDOWN_MS +
        safeClampUnit(random()) * CONSTRUCTION_WORK_JITTER_MS,
    );

  const tryPlayConstructionWork = (): boolean => {
    if (
      destroyed ||
      !prefs.enabled ||
      paused ||
      !constructionActive ||
      !ctx ||
      ctx.state !== 'running'
    ) {
      return false;
    }
    const currentMs = nowMs();
    if (currentMs - lastCombinedWorkSoundMs < COMBINED_WORK_SOUND_COOLDOWN_MS) {
      return false;
    }
    if (activeMilestoneCueCount > 0 || activeWorkCueCount >= MAX_CONCURRENT_WORK_VOICES) {
      return false;
    }
    if (playCueBuffer('building-work', ctx.currentTime, 1, 'work')) {
      lastCombinedWorkSoundMs = currentMs;
      return true;
    }
    return false;
  };

  const scheduleConstructionTick = (delayMs?: number): void => {
    constructionTimer = clearTimer(constructionTimer);
    if (destroyed || !prefs.enabled || paused || !constructionActive || !ctx) {
      return;
    }
    constructionTimer = scheduleTimeout(() => {
      constructionTimer = null;
      if (destroyed || !prefs.enabled || paused || !constructionActive) {
        return;
      }
      tryPlayConstructionWork();
      scheduleConstructionTick();
    }, delayMs ?? getNextConstructionDelayMs());
  };

  const startAssetLoading = (): void => {
    if (loadingStarted || destroyed || !ctx) return;
    loadingStarted = true;
    const activeCtx = ctx;

    const loadOne = (id: VillageAudioId): void => {
      const url = getVillageAudioAssetUrl(id);
      Promise.resolve()
        .then(() => loadBuffer(id, url, activeCtx))
        .then((decoded) => {
          if (destroyed || ctx !== activeCtx) return;
          if (!decoded) {
            failedIds.add(id);
            return;
          }
          const isLoop = AMBIENT_LOOP_IDS.includes(id as AmbientLoopId);
          const ready = isLoop ? buildSeamlessLoopBuffer(activeCtx, decoded) : decoded;
          buffers.set(id, ready);
          if (isLoop) {
            startLoopIfReady(id as AmbientLoopId);
          }
        })
        .catch(() => {
          if (!destroyed) {
            failedIds.add(id);
          }
        });
    };

    // Start ambient loops first, then calls and event cues.
    for (const id of ALL_VILLAGE_AUDIO_IDS) {
      loadOne(id);
    }
  };

  const setupGraph = (): boolean => {
    if (ctx || destroyed) return Boolean(ctx);
    const created = createCtx();
    if (!created) return false;
    ctx = created;

    try {
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(targetMasterVolume(), ctx.currentTime);
      masterGain.connect(ctx.destination);

      windGain = ctx.createGain();
      windGain.connect(masterGain);

      cricketGain = ctx.createGain();
      cricketGain.connect(masterGain);

      ambientCallGain = ctx.createGain();
      ambientCallGain.connect(masterGain);

      cueGain = ctx.createGain();
      cueGain.connect(masterGain);

      applyAmbientMix(true);
      startAssetLoading();
      scheduleNextAmbientOpportunity(
        Math.round(3_500 + safeClampUnit(random()) * 3_500),
      );
      if (constructionActive) {
        scheduleConstructionTick(Math.round(2_000 + safeClampUnit(random()) * 1_500));
      }
      return true;
    } catch {
      ctx = null;
      masterGain = null;
      windGain = null;
      cricketGain = null;
      ambientCallGain = null;
      cueGain = null;
      return false;
    }
  };

  return {
    unlock: () => {
      if (destroyed || !prefs.enabled || paused) return;
      if (!setupGraph() || !ctx) return;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        void ctx.resume().catch(() => {});
      }
      applyMasterGain(false);
      if (ambientTimer === null) {
        scheduleNextAmbientOpportunity(
          Math.round(3_500 + safeClampUnit(random()) * 3_500),
        );
      }
      if (constructionActive && constructionTimer === null) {
        scheduleConstructionTick(Math.round(2_000 + safeClampUnit(random()) * 1_500));
      }
    },

    setPreferences: (nextPrefs: SoundPreferences) => {
      prefs = {
        enabled: nextPrefs.enabled,
        volume: clampSoundVolume(nextPrefs.volume),
      };
      if (!prefs.enabled) {
        applyMasterGain(true);
        stopOneShotSources();
        clearDynamicTimers();
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void ctx.suspend().catch(() => {});
        }
        return;
      }
      if (ctx && !paused) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          void ctx.resume().catch(() => {});
        }
        applyMasterGain(false);
        applyAmbientMix(false);
        if (ambientTimer === null) {
          scheduleNextAmbientOpportunity(
            Math.round(4_000 + safeClampUnit(random()) * 4_000),
          );
        }
        if (constructionActive && constructionTimer === null) {
          scheduleConstructionTick(Math.round(2_400 + safeClampUnit(random()) * 1_400));
        }
      }
    },

    setDayPhase: (nextPhase: DayPhase) => {
      if (phase === nextPhase) return;
      const prevPhase = phase;
      phase = nextPhase;
      applyAmbientMix(false);
      if (prevPhase === 'night' && nextPhase === 'morning') {
        scheduleDawnRooster();
      }
    },

    setPaused: (nextPaused: boolean) => {
      if (paused === nextPaused) return;
      paused = nextPaused;
      applyMasterGain(true);
      if (paused) {
        stopOneShotSources();
        clearDynamicTimers();
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void ctx.suspend().catch(() => {});
        }
        return;
      }
      if (!ctx || !prefs.enabled) return;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        void ctx.resume().catch(() => {});
      }
      applyMasterGain(false);
      applyAmbientMix(false);
      scheduleNextAmbientOpportunity(
        Math.round(4_000 + safeClampUnit(random()) * 5_000),
      );
      if (constructionActive) {
        scheduleConstructionTick(Math.round(2_800 + safeClampUnit(random()) * 1_400));
      }
    },

    setConstructionActive: (
      active: boolean,
      callOptions?: { readonly immediate?: boolean },
    ) => {
      const wasActive = constructionActive;
      constructionActive = active;
      if (!active) {
        constructionTimer = clearTimer(constructionTimer);
        return;
      }
      if (destroyed || !prefs.enabled || paused || !ctx) {
        return;
      }
      const immediate = callOptions?.immediate ?? true;
      if (!wasActive && immediate) {
        tryPlayConstructionWork();
        scheduleConstructionTick();
      } else if (constructionTimer === null) {
        scheduleConstructionTick(
          immediate
            ? Math.round(1_200 + safeClampUnit(random()) * 800)
            : Math.round(2_800 + safeClampUnit(random()) * 1_400),
        );
      }
    },

    handleSessionReset: () => {
      stopOneShotSources();
      dawnRoosterTimer = clearTimer(dawnRoosterTimer);
      constructionTimer = clearTimer(constructionTimer);
      if (constructionActive && !destroyed && prefs.enabled && !paused && ctx) {
        scheduleConstructionTick(Math.round(2_800 + safeClampUnit(random()) * 1_400));
      }
    },

    playEvents: (events: readonly VillageSoundEvent[]) => {
      if (destroyed || !prefs.enabled || paused || events.length === 0) return;
      if (!ctx || !cueGain || ctx.state !== 'running') return;

      const currentMs = nowMs();
      const hasDawnCue =
        events.includes('dawn-good') || events.includes('dawn-short');
      let nextOffsetS = 0;

      for (const event of events) {
        const isRepeatingWork = REPEATING_WORK_SOUND_EVENTS.has(event);
        const isMilestone = MILESTONE_SOUND_EVENTS.has(event);
        const cooldownMs = isRepeatingWork
          ? REPEATING_WORK_SOUND_COOLDOWN_MS
          : SOUND_EVENT_COOLDOWN_MS;
        const last = lastPlayedEventMs.get(event) ?? -Infinity;
        if (currentMs - last < cooldownMs) {
          continue;
        }
        if (isRepeatingWork) {
          if (currentMs - lastCombinedWorkSoundMs < COMBINED_WORK_SOUND_COOLDOWN_MS) {
            continue;
          }
          if (
            activeMilestoneCueCount > 0 ||
            activeWorkCueCount >= MAX_CONCURRENT_WORK_VOICES
          ) {
            continue;
          }
        }

        const mapping = getCueSoundForEvent(event);
        if (!buffers.has(mapping.id)) {
          continue;
        }

        let startOffsetS = nextOffsetS;
        if (event === 'family-arrival' && hasDawnCue) {
          startOffsetS = Math.max(startOffsetS, FAMILY_ARRIVAL_AFTER_DAWN_STAGGER_S);
        }

        const played = playCueBuffer(
          mapping.id,
          ctx.currentTime + startOffsetS,
          mapping.gainScale,
          isMilestone ? 'milestone' : isRepeatingWork ? 'work' : 'neutral',
        );
        if (!played) {
          continue;
        }

        lastPlayedEventMs.set(event, currentMs);
        if (isRepeatingWork) {
          lastCombinedWorkSoundMs = currentMs;
        }
        if (isMilestone) {
          lastMilestoneCueMs = currentMs;
        }
        nextOffsetS = startOffsetS + SOUND_EVENT_STAGGER_S;
      }
    },

    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      clearDynamicTimers();
      stopOneShotSources();
      for (const source of loopSources.values()) {
        safeStopSource(source);
      }
      loopSources.clear();
      buffers.clear();
      if (ctx) {
        if (typeof ctx.close === 'function') {
          void ctx.close().catch(() => {});
        }
        ctx = null;
        masterGain = null;
        windGain = null;
        cricketGain = null;
        ambientCallGain = null;
        cueGain = null;
      }
    },
  };
}
