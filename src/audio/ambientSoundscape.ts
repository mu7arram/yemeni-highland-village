import type { DayPhase } from '../sim/dayCycle';
import { AMBIENT_CALL_IDS, type AmbientCallId } from './villageAudioCatalog';

/** Minimum time between repeating the exact same ambient animal/bird call. */
export const AMBIENT_CALL_COOLDOWN_MS = 38_000;

/** Shorter morning cooldown so the rooster remains gently favored around dawn. */
export const ROOSTER_MORNING_COOLDOWN_MS = 18_000;

/** Number of most recent calls excluded when other candidates are available. */
export const AMBIENT_RECENT_EXCLUSION_COUNT = 3;

/** Quiet gap enforced after one ambient call ends before another may start. */
export const AMBIENT_MIN_QUIET_GAP_MS = 2_500;

/** Minimum/maximum delay ranges (ms) between ambient call opportunities per phase. */
export const AMBIENT_CALL_DELAY_MS_BY_PHASE: Readonly<
  Record<DayPhase, readonly [number, number]>
> = {
  morning: [8_000, 16_000],
  midday: [11_000, 22_000],
  evening: [12_000, 24_000],
  night: [28_000, 50_000],
};

/** Phase-based gain multiplier applied to animal and bird calls. */
export const AMBIENT_CALL_GAIN_BY_PHASE: Readonly<Record<DayPhase, number>> = {
  morning: 1,
  midday: 0.92,
  evening: 0.85,
  night: 0.55,
};

/** Relative selection weights for ambient animal/bird calls across the day cycle. */
export const AMBIENT_CALL_WEIGHTS_BY_PHASE: Readonly<
  Record<DayPhase, Readonly<Partial<Record<AmbientCallId, number>>>>
> = {
  morning: {
    rooster: 5,
    'daytime-birds': 3,
    dove: 2.5,
    chickens: 2,
    goat: 1.2,
    sheep: 1.2,
    cow: 1,
    donkey: 0.8,
  },
  midday: {
    'daytime-birds': 3,
    dove: 2.5,
    chickens: 2,
    goat: 1.8,
    sheep: 1.8,
    cow: 1.5,
    donkey: 1.2,
    rooster: 0.4,
  },
  evening: {
    dove: 3,
    sheep: 2,
    goat: 2,
    cow: 1.8,
    donkey: 1.2,
    'daytime-birds': 1.2,
    chickens: 0.8,
    rooster: 0.2,
  },
  night: {
    dove: 0.4,
    donkey: 0.3,
    sheep: 0.3,
    goat: 0.3,
  },
};

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(0.999999, Math.max(0, value));
}

/** Returns a varied delay in milliseconds before the next ambient call opportunity. */
export function getNextAmbientCallDelayMs(
  phase: DayPhase,
  random: () => number = Math.random,
): number {
  const [minMs, maxMs] = AMBIENT_CALL_DELAY_MS_BY_PHASE[phase];
  return Math.round(minMs + clampUnit(random()) * (maxMs - minMs));
}

/** Returns a gentle post-dawn delay before a favored morning rooster call. */
export function getDawnRoosterDelayMs(random: () => number = Math.random): number {
  return Math.round(2_400 + clampUnit(random()) * 2_000);
}

/** Returns the phase gain multiplier for ambient calls. */
export function getAmbientCallGainForPhase(phase: DayPhase): number {
  return AMBIENT_CALL_GAIN_BY_PHASE[phase];
}

export interface SelectNextAmbientCallOptions {
  readonly phase: DayPhase;
  readonly nowMs: number;
  readonly lastPlayedByCall: ReadonlyMap<AmbientCallId, number>;
  readonly recentCalls: readonly AmbientCallId[];
  readonly availableCalls: ReadonlySet<AmbientCallId>;
  readonly random?: () => number;
}

/**
 * Selects the next ambient call using phase weights, per-call cooldowns, and
 * recent-call exclusion so calls leave quiet room and avoid repeating loops.
 * Returns `null` when no loaded candidate is eligible.
 */
export function selectNextAmbientCall(
  options: SelectNextAmbientCallOptions,
): AmbientCallId | null {
  const random = options.random ?? Math.random;
  const weights = AMBIENT_CALL_WEIGHTS_BY_PHASE[options.phase];
  const recentWindow = new Set(
    options.recentCalls.slice(-AMBIENT_RECENT_EXCLUSION_COUNT),
  );

  const eligible: AmbientCallId[] = [];
  for (const id of AMBIENT_CALL_IDS) {
    if (!options.availableCalls.has(id)) continue;
    const weight = weights[id] ?? 0;
    if (weight <= 0) continue;
    const cooldownMs =
      id === 'rooster' && options.phase === 'morning'
        ? ROOSTER_MORNING_COOLDOWN_MS
        : AMBIENT_CALL_COOLDOWN_MS;
    const lastPlayed = options.lastPlayedByCall.get(id) ?? -Infinity;
    if (options.nowMs - lastPlayed < cooldownMs) continue;
    eligible.push(id);
  }

  if (eligible.length === 0) {
    return null;
  }

  const nonRecent = eligible.filter((id) => !recentWindow.has(id));
  const pool = nonRecent.length > 0 ? nonRecent : eligible;

  let totalWeight = 0;
  for (const id of pool) {
    totalWeight += weights[id] ?? 0;
  }
  if (totalWeight <= 0) {
    return null;
  }

  let threshold = clampUnit(random()) * totalWeight;
  for (const id of pool) {
    threshold -= weights[id] ?? 0;
    if (threshold <= 0) {
      return id;
    }
  }
  return pool[pool.length - 1] ?? null;
}

export interface SeamlessLoopOptions {
  /** Edge padding trimmed from both ends to strip encoder priming/trailing frames. */
  readonly edgeTrimSeconds?: number;
  /** Equal-power crossfade length folding the buffer tail into its opening. */
  readonly crossfadeSeconds?: number;
}

/**
 * Produces click-free, gapless loop samples from decoded PCM channels by
 * trimming small codec priming/trailing edges and folding the tail into the
 * opening with an equal-power (`cos`/`sin`) crossfade.
 */
export function createSeamlessLoopSamples(
  channels: readonly Float32Array[],
  sampleRate: number,
  options: SeamlessLoopOptions = {},
): Float32Array[] {
  if (channels.length === 0) {
    return [];
  }
  const sourceLength = channels[0].length;
  if (sourceLength < 16 || sampleRate <= 0) {
    return channels.map((ch) => new Float32Array(ch));
  }

  const edgeTrimSeconds = options.edgeTrimSeconds ?? 0.045;
  const crossfadeSeconds = options.crossfadeSeconds ?? 0.5;

  const canTrim = sourceLength / sampleRate > 2;
  const trimFrames = canTrim
    ? Math.min(Math.floor(edgeTrimSeconds * sampleRate), Math.floor(sourceLength * 0.05))
    : 0;
  const start = trimFrames;
  const trimmedLength = sourceLength - trimFrames * 2;
  if (trimmedLength < 16) {
    return channels.map((ch) => new Float32Array(ch));
  }

  const fadeFrames = Math.min(
    Math.floor(crossfadeSeconds * sampleRate),
    Math.floor(trimmedLength * 0.25),
  );
  const loopLength = trimmedLength - fadeFrames;
  if (loopLength < 8 || fadeFrames <= 0) {
    return channels.map((ch) => ch.slice(start, start + trimmedLength));
  }

  return channels.map((channel) => {
    const out = new Float32Array(loopLength);
    for (let i = 0; i < loopLength; i += 1) {
      out[i] = channel[start + i] ?? 0;
    }
    for (let i = 0; i < fadeFrames; i += 1) {
      const t = i / fadeFrames;
      const tailWeight = Math.cos(t * Math.PI * 0.5);
      const headWeight = Math.sin(t * Math.PI * 0.5);
      const tailSample = channel[start + loopLength + i] ?? 0;
      const headSample = channel[start + i] ?? 0;
      out[i] = tailSample * tailWeight + headSample * headWeight;
    }
    return out;
  });
}
