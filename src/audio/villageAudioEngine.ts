import type { DayPhase } from '../sim/dayCycle';
import { clampSoundVolume, type SoundPreferences } from './soundPreferences';
import { getAmbientSoundMix, type VillageSoundEvent } from './villageSoundEvents';

/** Minimum time between identical non-repeating cue events. */
export const SOUND_EVENT_COOLDOWN_MS = 180;

/** Minimum time between repeating gathering/harvest cues so ongoing jobs stay gentle. */
export const REPEATING_WORK_SOUND_COOLDOWN_MS = 8000;

const REPEATING_WORK_SOUND_EVENTS: ReadonlySet<VillageSoundEvent> = new Set([
  'water-collected',
  'stone-collected',
  'harvest',
]);

/** Short stagger between simultaneous cue events so they remain clear and gentle. */
export const SOUND_EVENT_STAGGER_S = 0.06;

/**
 * Generates a smoothed noise buffer for the ambient highland wind loop.
 * Uses a stateful random source (defaulting to `Math.random`) and crossfades
 * the end of the buffer into its start so looping produces no click.
 */
export function createWindNoiseBufferData(
  length: number,
  random: () => number = Math.random,
): Float32Array {
  const safeLength = Math.max(2, Math.floor(length));
  const fadeLength = Math.min(Math.floor(safeLength * 0.1), 2048);
  const totalLength = safeLength + fadeLength;
  const raw = new Float32Array(totalLength);

  let lastOut = 0;
  for (let i = 0; i < totalLength; i += 1) {
    const white = random() * 2 - 1;
    lastOut = (lastOut + 0.12 * white) / 1.12;
    raw[i] = lastOut * 1.4;
  }

  const output = new Float32Array(safeLength);
  for (let i = 0; i < safeLength; i += 1) {
    output[i] = raw[i];
  }

  // Blend the extra tail into the start so raw[safeLength - 1] flows smoothly into output[0]
  if (fadeLength > 0) {
    for (let i = 0; i < fadeLength; i += 1) {
      const t = i / fadeLength;
      output[i] = raw[safeLength + i] * (1 - t) + raw[i] * t;
    }
  }

  return output;
}

export interface VillageAudioEngine {
  unlock(): void;
  setPreferences(prefs: SoundPreferences): void;
  setDayPhase(phase: DayPhase): void;
  setPaused(paused: boolean): void;
  playEvents(events: readonly VillageSoundEvent[]): void;
  destroy(): void;
}

export type AudioContextConstructor = new () => AudioContext;

export interface CreateVillageAudioEngineOptions {
  readonly initialPreferences: SoundPreferences;
  readonly initialDayPhase: DayPhase;
  readonly createAudioContext?: () => AudioContext | null;
  readonly nowMs?: () => number;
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

/**
 * Synthesizes soft highland village cues and ambient wind/crickets purely with
 * the browser Web Audio API. No external files, downloads, or libraries required.
 */
export function createVillageAudioEngine(
  options: CreateVillageAudioEngineOptions,
): VillageAudioEngine {
  const createCtx = options.createAudioContext ?? defaultCreateAudioContext;
  const nowMs = options.nowMs ?? (() => Date.now());

  let prefs: SoundPreferences = {
    enabled: options.initialPreferences.enabled,
    volume: clampSoundVolume(options.initialPreferences.volume),
  };
  let phase: DayPhase = options.initialDayPhase;
  let paused = false;
  let destroyed = false;

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let cricketGain: GainNode | null = null;
  let ambientTimer: ReturnType<typeof setInterval> | null = null;
  const lastPlayedMs = new Map<VillageSoundEvent, number>();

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
        masterGain.gain.setTargetAtTime(target, t, 0.04);
      }
    } catch {
      // Ignore audio scheduling errors in restricted browser environments.
    }
  };

  const applyAmbientMix = (immediate: boolean): void => {
    if (!ctx || !windGain || !cricketGain) return;
    const mix = getAmbientSoundMix(phase);
    const t = ctx.currentTime;
    const targetWind = mix.windGain * 0.09;
    const targetCricket = mix.cricketGain * 0.035;
    try {
      if (immediate) {
        windGain.gain.setValueAtTime(targetWind, t);
        cricketGain.gain.setValueAtTime(targetCricket, t);
      } else {
        windGain.gain.setTargetAtTime(targetWind, t, 0.8);
        cricketGain.gain.setTargetAtTime(targetCricket, t, 0.8);
      }
    } catch {
      // Ignore audio scheduling errors.
    }
  };

  const scheduleCricketChirp = (): void => {
    if (!ctx || !cricketGain || !prefs.enabled || paused || destroyed) return;
    if (ctx.state !== 'running') return;
    const mix = getAmbientSoundMix(phase);
    if (mix.cricketGain <= 0.02) return;

    try {
      const start = ctx.currentTime + 0.02;
      const chirpCount = 2;
      for (let i = 0; i < chirpCount; i += 1) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const t0 = start + i * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(4150 + i * 60, t0);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.45, t0 + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
        osc.connect(env);
        env.connect(cricketGain);
        osc.start(t0);
        osc.stop(t0 + 0.07);
      }
    } catch {
      // Ignore scheduling errors.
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

      // Gentle filtered wind noise loop
      windGain = ctx.createGain();
      windGain.connect(masterGain);

      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 2);
      const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      const windSamples = createWindNoiseBufferData(length);
      for (let i = 0; i < length; i += 1) {
        data[i] = windSamples[i];
      }

      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(340, ctx.currentTime);
      windFilter.Q.setValueAtTime(0.7, ctx.currentTime);

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windSource.start();

      // Cricket sub-bus driven by soft gentle chirps at evening/night
      cricketGain = ctx.createGain();
      cricketGain.connect(masterGain);

      applyAmbientMix(true);
      ambientTimer = setInterval(scheduleCricketChirp, 1900);
      return true;
    } catch {
      ctx = null;
      masterGain = null;
      windGain = null;
      cricketGain = null;
      return false;
    }
  };

  const playTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    peakGain: number,
  ): void => {
    if (!ctx || !masterGain) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.018, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(env);
    env.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  };

  const synthesizeEvent = (event: VillageSoundEvent, startTime: number): void => {
    switch (event) {
      case 'water-collected':
        playTone('sine', 520, 820, startTime, 0.16, 0.18);
        playTone('sine', 780, 1040, startTime + 0.05, 0.12, 0.08);
        break;
      case 'stone-collected':
        playTone('triangle', 230, 125, startTime, 0.11, 0.2);
        playTone('sine', 360, 210, startTime + 0.015, 0.06, 0.06);
        break;
      case 'harvest':
        playTone('triangle', 293.66, 293.66, startTime, 0.15, 0.14);
        playTone('triangle', 440, 440, startTime + 0.08, 0.22, 0.15);
        break;
      case 'site-placed':
        playTone('triangle', 175, 92, startTime, 0.16, 0.22);
        playTone('sine', 260, 180, startTime + 0.02, 0.09, 0.08);
        break;
      case 'house-finished':
        playTone('sine', 293.66, 293.66, startTime, 0.36, 0.16);
        playTone('triangle', 369.99, 369.99, startTime + 0.08, 0.34, 0.14);
        playTone('sine', 440, 440, startTime + 0.16, 0.38, 0.16);
        playTone('sine', 587.33, 587.33, startTime + 0.25, 0.48, 0.14);
        break;
      case 'dawn-good':
        playTone('sine', 392, 392, startTime, 0.28, 0.12);
        playTone('sine', 493.88, 493.88, startTime + 0.11, 0.28, 0.12);
        playTone('sine', 587.33, 587.33, startTime + 0.22, 0.4, 0.14);
        break;
      case 'dawn-short':
        playTone('triangle', 329.63, 329.63, startTime, 0.28, 0.13);
        playTone('triangle', 261.63, 246.94, startTime + 0.15, 0.42, 0.14);
        break;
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
    },

    setPreferences: (nextPrefs: SoundPreferences) => {
      prefs = {
        enabled: nextPrefs.enabled,
        volume: clampSoundVolume(nextPrefs.volume),
      };
      if (!prefs.enabled) {
        applyMasterGain(true);
        if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void ctx.suspend().catch(() => {});
        }
        return;
      }
      if (ctx && !paused && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        void ctx.resume().catch(() => {});
      }
      applyMasterGain(false);
    },

    setDayPhase: (nextPhase: DayPhase) => {
      if (phase === nextPhase) return;
      phase = nextPhase;
      applyAmbientMix(false);
    },

    setPaused: (nextPaused: boolean) => {
      if (paused === nextPaused) return;
      paused = nextPaused;
      applyMasterGain(true);
      if (!ctx) return;
      if (paused) {
        if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
          void ctx.suspend().catch(() => {});
        }
      } else if (prefs.enabled) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          void ctx.resume().catch(() => {});
        }
      }
    },

    playEvents: (events: readonly VillageSoundEvent[]) => {
      if (destroyed || !prefs.enabled || paused || events.length === 0) return;
      if (!ctx || !masterGain || ctx.state !== 'running') return;

      const currentMs = nowMs();
      let offsetIndex = 0;
      for (const event of events) {
        const cooldownMs = REPEATING_WORK_SOUND_EVENTS.has(event)
          ? REPEATING_WORK_SOUND_COOLDOWN_MS
          : SOUND_EVENT_COOLDOWN_MS;
        const last = lastPlayedMs.get(event) ?? -Infinity;
        if (currentMs - last < cooldownMs) {
          continue;
        }
        lastPlayedMs.set(event, currentMs);
        try {
          synthesizeEvent(event, ctx.currentTime + offsetIndex * SOUND_EVENT_STAGGER_S);
        } catch {
          // Ignore individual cue synthesis errors.
        }
        offsetIndex += 1;
      }
    },

    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      if (ambientTimer !== null) {
        clearInterval(ambientTimer);
        ambientTimer = null;
      }
      if (ctx) {
        if (typeof ctx.close === 'function') {
          void ctx.close().catch(() => {});
        }
        ctx = null;
        masterGain = null;
        windGain = null;
        cricketGain = null;
      }
    },
  };
}
