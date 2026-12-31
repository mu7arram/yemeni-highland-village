import type { WorldPoint } from '../world/iso';
import type { VillageAssetKey } from './villageAssets';

/** Maximum per-frame elapsed time processed by environmental motion (ms). */
export const MAX_ENV_DELTA_MS = 100;

/** Number of vertical segments used for each animated tree strip. */
export const TREE_STRIP_SEGMENTS = 16;

/** Number of vertex pairs (rows) in each animated tree strip. */
export const TREE_STRIP_POINT_COUNT = TREE_STRIP_SEGMENTS + 1;

/** Number of floats stored in a tree strip's `vertices` Float32Array. */
export const TREE_STRIP_VERTEX_FLOATS = TREE_STRIP_POINT_COUNT * 4;

/** Conservative global maximum of simultaneously active drifting leaves. */
export const MAX_ACTIVE_LEAVES = 6;

/** Speed at which soft breeze waves sweep across world space (world px/s). */
export const BREEZE_WAVE_SPEED_PX_PER_SEC = 260;

/** Restrained olive-green, muted yellow-green, and soft earthy leaf tints. */
export const OLIVE_LEAF_TINTS: readonly number[] = [
  0x7c8a62,
  0x939e72,
  0xa8a676,
  0x8c8760,
  0x9c8e6b,
];

export type AnimatedTreeAssetKey = 'tree-olive' | 'tree-juniper-a' | 'tree-juniper-b';

export function isAnimatedTreeAssetKey(
  key: VillageAssetKey,
): key is AnimatedTreeAssetKey {
  return (
    key === 'tree-olive' || key === 'tree-juniper-a' || key === 'tree-juniper-b'
  );
}

export interface LeafSpawnBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface TreeMotionProfile {
  readonly canopyTopV: number;
  readonly trunkLockV: number;
  readonly paintedWidthFraction: number;
  readonly maxGustSwayFraction: number;
  readonly outerRustleFraction: number;
  readonly flexExponent: number;
  readonly flutterHz: number;
  readonly shedsLeaves: boolean;
  readonly leafSpawnBounds?: LeafSpawnBounds;
}

/**
 * Per-species foliage profiles calibrated from the approved 512x512 WebP textures.
 * Rows at or below `trunkLockV` stay rigidly locked so roots, lower trunks, and
 * painted ground shadows never drift.
 */
export const TREE_MOTION_PROFILES: Readonly<
  Record<AnimatedTreeAssetKey, TreeMotionProfile>
> = {
  'tree-olive': {
    canopyTopV: 0.137,
    trunkLockV: 0.69,
    paintedWidthFraction: 0.746,
    maxGustSwayFraction: 0.024,
    outerRustleFraction: 0.0055,
    flexExponent: 1.85,
    flutterHz: 0.24,
    shedsLeaves: true,
    leafSpawnBounds: { left: 0.18, right: 0.82, top: 0.22, bottom: 0.56 },
  },
  'tree-juniper-a': {
    canopyTopV: 0.094,
    trunkLockV: 0.74,
    paintedWidthFraction: 0.52,
    maxGustSwayFraction: 0.019,
    outerRustleFraction: 0.003,
    flexExponent: 2.4,
    flutterHz: 0.19,
    shedsLeaves: false,
  },
  'tree-juniper-b': {
    canopyTopV: 0.088,
    trunkLockV: 0.69,
    paintedWidthFraction: 0.602,
    maxGustSwayFraction: 0.021,
    outerRustleFraction: 0.0035,
    flexExponent: 2.25,
    flutterHz: 0.21,
    shedsLeaves: false,
  },
};

export type BreezePhase = 'quiet' | 'gust';

export interface GustWindow {
  startSec: number;
  durationSec: number;
  peakStrength: number;
}

export interface BreezeState {
  elapsedSec: number;
  phase: BreezePhase;
  phaseRemainingSec: number;
  gustWriteIndex: number;
  readonly gustHistory: [GustWindow, GustWindow, GustWindow];
}

export interface BreezeSample {
  horizontal: number;
  vertical: number;
  gustStrength: number;
  flutterPhase: number;
  dirX: number;
  dirY: number;
}

export interface LeafEmitter {
  readonly anchorWorld: WorldPoint;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly bounds: LeafSpawnBounds;
}

export interface LeafInstance {
  active: boolean;
  settled: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  groundY: number;
  depthY: number;
  ageSec: number;
  lifetimeSec: number;
  alpha: number;
  rotation: number;
  spinPhase: number;
  scaleX: number;
  scaleY: number;
  baseScale: number;
  tint: number;
}

export interface LeafPoolState {
  readonly slots: LeafInstance[];
  nextEmitTimerSec: number;
  readonly scratchSample: BreezeSample;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function range(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

/** Clamps an environmental update delta to avoid jumps after hidden tabs or stalls. */
export function clampEnvDeltaMs(rawDeltaMs: number): number {
  if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) {
    return 0;
  }
  return Math.min(MAX_ENV_DELTA_MS, rawDeltaMs);
}

/** Lightweight presentation-only PRNG (Mulberry32). Never used for simulation state. */
export function createPresentationRng(
  seed: number = ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0),
): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates a fresh shared breeze state starting with a gentle calm lead-in. */
export function createBreezeState(rng: () => number): BreezeState {
  return {
    elapsedSec: 0,
    phase: 'quiet',
    phaseRemainingSec: range(rng, 3.0, 5.0),
    gustWriteIndex: 0,
    gustHistory: [
      { startSec: -100, durationSec: 0, peakStrength: 0 },
      { startSec: -100, durationSec: 0, peakStrength: 0 },
      { startSec: -100, durationSec: 0, peakStrength: 0 },
    ],
  };
}

/** Advances the shared breeze state machine by a clamped delta. */
export function advanceBreeze(
  state: BreezeState,
  rawDeltaMs: number,
  rng: () => number,
): void {
  const deltaSec = clampEnvDeltaMs(rawDeltaMs) / 1000;
  if (deltaSec <= 0) {
    return;
  }

  state.elapsedSec += deltaSec;
  state.phaseRemainingSec -= deltaSec;

  if (state.phaseRemainingSec <= 0) {
    if (state.phase === 'quiet') {
      const durationSec = range(rng, 2.5, 5.0);
      const peakStrength = range(rng, 0.55, 0.95);
      const slot = state.gustHistory[state.gustWriteIndex];
      slot.startSec = state.elapsedSec;
      slot.durationSec = durationSec;
      slot.peakStrength = peakStrength;
      state.gustWriteIndex = (state.gustWriteIndex + 1) % state.gustHistory.length;
      state.phase = 'gust';
      state.phaseRemainingSec = durationSec;
    } else {
      state.phase = 'quiet';
      state.phaseRemainingSec = range(rng, 6.0, 18.0);
    }
  }
}

/**
 * Samples the shared breeze at a world point with spatial wave delay and
 * per-tree phase variation. Accepts an optional `out` object to avoid allocation.
 */
export function sampleBreezeAtPoint(
  state: BreezeState,
  worldX: number,
  worldY: number,
  treePhaseOffset: number,
  out: BreezeSample = {
    horizontal: 0,
    vertical: 0,
    gustStrength: 0,
    flutterPhase: 0,
    dirX: 1,
    dirY: 0,
  },
): BreezeSample {
  const t = state.elapsedSec;
  const windAngle = 0.16 + Math.sin(t * ((Math.PI * 2) / 21.0)) * 0.34;
  const dirX = Math.cos(windAngle);
  const dirY = Math.sin(windAngle);

  const lagSec = (worldX * dirX + worldY * dirY) / BREEZE_WAVE_SPEED_PX_PER_SEC;
  const localTime = t - lagSec;

  let gustStrength = 0;
  for (let i = 0; i < state.gustHistory.length; i += 1) {
    const gust = state.gustHistory[i];
    if (gust.durationSec <= 0) {
      continue;
    }
    const u = (localTime - gust.startSec) / gust.durationSec;
    if (u > 0 && u < 1) {
      const s = Math.sin(Math.PI * u);
      gustStrength += gust.peakStrength * Math.pow(s, 1.6);
    }
  }
  gustStrength = clamp(gustStrength, 0, 1.0);

  // Slow envelope dipping close to stillness between gentle breeze swells.
  const stillnessWave = 0.5 + 0.5 * Math.sin(localTime * ((Math.PI * 2) / 14.5) + treePhaseOffset * 0.35);
  const baseEnvelope = 0.08 + 0.24 * stillnessWave * stillnessWave;

  const swayA = Math.sin(localTime * ((Math.PI * 2) / 5.6) + treePhaseOffset);
  const swayB = Math.sin(localTime * ((Math.PI * 2) / 8.9) + treePhaseOffset * 0.65 + 1.1);
  const ambientSway = (0.62 * swayA + 0.38 * swayB) * baseEnvelope;

  const gustSway =
    gustStrength *
    (0.76 + 0.24 * Math.sin(localTime * ((Math.PI * 2) / 4.2) + treePhaseOffset * 0.45));

  const horizontal = clamp((ambientSway + gustSway) * (0.85 + 0.25 * dirX), -1.25, 1.25);
  const vertical = clamp(gustStrength * 0.28 * dirY + 0.08 * ambientSway, -0.5, 0.5);

  out.horizontal = horizontal;
  out.vertical = vertical;
  out.gustStrength = gustStrength;
  out.flutterPhase = localTime;
  out.dirX = dirX;
  out.dirY = dirY;
  return out;
}

/** Deterministic phase offset per tree so neighbors do not sway identically. */
export function computeTreePhaseOffset(
  anchorX: number,
  anchorY: number,
  index: number,
): number {
  const hash = Math.sin(anchorX * 0.017 + anchorY * 0.023 + index * 2.17) * 43758.5453;
  const frac = hash - Math.floor(hash);
  return frac * Math.PI * 2;
}

/** Converts a tree's ground-contact world anchor to its centered Rope origin position. */
export function computeRopeCenterForAnchor(
  anchorWorld: WorldPoint,
  displayWidth: number,
  displayHeight: number,
  originX: number,
  originY: number,
): WorldPoint {
  return {
    x: anchorWorld.x + (0.5 - originX) * displayWidth,
    y: anchorWorld.y + (0.5 - originY) * displayHeight,
  };
}

/**
 * Restores a vertical Phaser 4 Rope's vertices buffer to exact resting geometry.
 * Matches vertical Rope UV layout: vertex +0 is right (+halfW, uv u1), vertex +2 is left (-halfW, uv u0).
 */
export function resetTreeStripVertices(
  outVertices: Float32Array,
  frameWidth: number,
  frameHeight: number,
  segments = TREE_STRIP_SEGMENTS,
): void {
  const halfW = frameWidth * 0.5;
  const halfH = frameHeight * 0.5;
  for (let i = 0; i <= segments; i += 1) {
    const idx = i * 4;
    const baseY = (i / segments) * frameHeight - halfH;
    outVertices[idx] = halfW;
    outVertices[idx + 1] = baseY;
    outVertices[idx + 2] = -halfW;
    outVertices[idx + 3] = baseY;
  }
}

/**
 * Writes deformed vertical strip vertices for one tree into `outVertices`.
 * Rows at or below `profile.trunkLockV` are guaranteed exact 0.000 displacement.
 */
export function computeTreeStripVertices(
  outVertices: Float32Array,
  frameWidth: number,
  frameHeight: number,
  profile: TreeMotionProfile,
  sample: BreezeSample,
  treePhaseOffset: number,
  segments = TREE_STRIP_SEGMENTS,
): void {
  const halfW = frameWidth * 0.5;
  const halfH = Math.max(1, frameHeight * 0.5);
  const canopySpanV = Math.max(0.01, profile.trunkLockV - profile.canopyTopV);
  const canopyPx = frameWidth * profile.paintedWidthFraction;
  const flutterBase = sample.flutterPhase * profile.flutterHz * Math.PI * 2;

  for (let i = 0; i <= segments; i += 1) {
    const v = i / segments;
    const idx = i * 4;
    const baseY = v * frameHeight - halfH;

    if (v >= profile.trunkLockV) {
      outVertices[idx] = halfW;
      outVertices[idx + 1] = baseY;
      outVertices[idx + 2] = -halfW;
      outVertices[idx + 3] = baseY;
      continue;
    }

    const h = clamp((profile.trunkLockV - v) / canopySpanV, 0, 1);
    const smooth = h * h * (3 - 2 * h);
    const weight = Math.pow(smooth, profile.flexExponent);

    const primarySway = sample.horizontal * canopyPx * profile.maxGustSwayFraction * weight;
    const ripple =
      Math.sin(flutterBase + treePhaseOffset + v * 4.2) *
      canopyPx *
      profile.outerRustleFraction *
      weight *
      (1 - 0.3 * h);
    const edgeDiff =
      Math.sin(flutterBase * 1.37 + treePhaseOffset * 1.7 + v * 3.1) *
      canopyPx *
      profile.outerRustleFraction *
      0.65 *
      weight;

    const swayRight = primarySway + ripple + edgeDiff;
    const swayLeft = primarySway + ripple - edgeDiff;
    const verticalSettle = (0.04 * primarySway * primarySway) / halfH;

    outVertices[idx] = halfW + swayRight;
    outVertices[idx + 1] = baseY + verticalSettle;
    outVertices[idx + 2] = -halfW + swayLeft;
    outVertices[idx + 3] = baseY + verticalSettle;
  }
}

function createInactiveLeaf(): LeafInstance {
  return {
    active: false,
    settled: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    groundY: 0,
    depthY: 0,
    ageSec: 0,
    lifetimeSec: 0,
    alpha: 0,
    rotation: 0,
    spinPhase: 0,
    scaleX: 1,
    scaleY: 1,
    baseScale: 0.32,
    tint: OLIVE_LEAF_TINTS[0],
  };
}

/** Pre-allocates a fixed reusable pool of drifting leaves. */
export function createLeafPool(
  maxLeaves = MAX_ACTIVE_LEAVES,
  rng: () => number = createPresentationRng(1),
): LeafPoolState {
  const slots: LeafInstance[] = [];
  for (let i = 0; i < maxLeaves; i += 1) {
    slots.push(createInactiveLeaf());
  }
  return {
    slots,
    nextEmitTimerSec: range(rng, 2.2, 5.0),
    scratchSample: {
      horizontal: 0,
      vertical: 0,
      gustStrength: 0,
      flutterPhase: 0,
      dirX: 1,
      dirY: 0,
    },
  };
}

/** Immediately deactivates every leaf slot without freeing the pool. */
export function clearLeafPool(pool: LeafPoolState): void {
  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    slot.active = false;
    slot.settled = false;
    slot.alpha = 0;
  }
}

function findInactiveLeafSlot(pool: LeafPoolState): LeafInstance | null {
  for (let i = 0; i < pool.slots.length; i += 1) {
    if (!pool.slots[i].active) {
      return pool.slots[i];
    }
  }
  return null;
}

function spawnLeafInSlot(
  slot: LeafInstance,
  emitter: LeafEmitter,
  breezeSample: BreezeSample,
  rng: () => number,
): void {
  const leftWorld = emitter.anchorWorld.x - emitter.originX * emitter.displayWidth;
  const topWorld = emitter.anchorWorld.y - emitter.originY * emitter.displayHeight;
  const fracX = range(rng, emitter.bounds.left, emitter.bounds.right);
  const fracY = range(rng, emitter.bounds.top, emitter.bounds.bottom);

  const spawnX = leftWorld + fracX * emitter.displayWidth;
  const spawnY = topWorld + fracY * emitter.displayHeight;
  const groundY = emitter.anchorWorld.y + range(rng, -6, 18);
  const baseScale = range(rng, 0.25, 0.36);

  slot.active = true;
  slot.settled = false;
  slot.x = spawnX;
  slot.y = spawnY;
  slot.vx = 10 * breezeSample.dirX + breezeSample.horizontal * 18 + range(rng, -4, 4);
  slot.vy = range(rng, 7, 13);
  slot.groundY = Math.max(spawnY + 24, groundY);
  slot.depthY = Math.max(slot.groundY, emitter.anchorWorld.y + 2);
  slot.ageSec = 0;
  slot.lifetimeSec = range(rng, 3.8, 6.8);
  slot.alpha = 0;
  slot.rotation = range(rng, -0.8, 0.8);
  slot.spinPhase = range(rng, 0, Math.PI * 2);
  slot.baseScale = baseScale;
  slot.scaleX = baseScale;
  slot.scaleY = baseScale;
  slot.tint = OLIVE_LEAF_TINTS[Math.floor(rng() * OLIVE_LEAF_TINTS.length)] ?? OLIVE_LEAF_TINTS[0];
}

/**
 * Advances all active leaves and optionally emits sparse new leaves from visible
 * olive trees into inactive slots in the fixed pool.
 */
export function advanceLeafPool(
  pool: LeafPoolState,
  rawDeltaMs: number,
  breeze: BreezeState,
  visibleOliveEmitters: readonly LeafEmitter[],
  rng: () => number,
  allowEmission: boolean,
): void {
  const deltaSec = clampEnvDeltaMs(rawDeltaMs) / 1000;
  if (deltaSec <= 0) {
    return;
  }

  const sample = pool.scratchSample;

  for (let i = 0; i < pool.slots.length; i += 1) {
    const leaf = pool.slots[i];
    if (!leaf.active) {
      continue;
    }

    leaf.ageSec += deltaSec;
    if (leaf.ageSec >= leaf.lifetimeSec) {
      leaf.active = false;
      leaf.settled = false;
      leaf.alpha = 0;
      continue;
    }

    sampleBreezeAtPoint(breeze, leaf.x, leaf.y, leaf.spinPhase, sample);

    if (!leaf.settled) {
      const targetVx =
        sample.dirX * (12 + sample.gustStrength * 20) +
        sample.horizontal * 16 +
        Math.sin(leaf.ageSec * 2.1 + leaf.spinPhase) * 9;
      const targetVy =
        10.5 +
        Math.cos(leaf.ageSec * 1.8 + leaf.spinPhase) * 3.5;

      const blend = Math.min(1, deltaSec * 2.4);
      leaf.vx += (targetVx - leaf.vx) * blend;
      leaf.vy += (targetVy - leaf.vy) * blend;

      leaf.x += leaf.vx * deltaSec;
      leaf.y += leaf.vy * deltaSec;

      leaf.rotation =
        Math.sin(leaf.ageSec * 2.2 + leaf.spinPhase) * 0.55 +
        clamp(leaf.vx * 0.012, -0.45, 0.45);
      const tilt = 0.58 + 0.42 * Math.abs(Math.cos(leaf.ageSec * 1.65 + leaf.spinPhase));
      leaf.scaleX = leaf.baseScale;
      leaf.scaleY = leaf.baseScale * tilt;

      if (leaf.y >= leaf.groundY) {
        leaf.y = leaf.groundY;
        leaf.settled = true;
        leaf.vx *= 0.25;
        leaf.vy = 0;
        if (leaf.lifetimeSec - leaf.ageSec > 0.9) {
          leaf.lifetimeSec = leaf.ageSec + 0.9;
        }
      }
    } else {
      leaf.vx *= Math.max(0, 1 - deltaSec * 6);
      leaf.x += leaf.vx * deltaSec;
    }

    const fadeIn = clamp(leaf.ageSec / 0.45, 0, 1);
    const fadeOut = clamp((leaf.lifetimeSec - leaf.ageSec) / 0.9, 0, 1);
    leaf.alpha = 0.88 * Math.min(fadeIn, fadeOut);
  }

  if (!allowEmission || visibleOliveEmitters.length === 0) {
    return;
  }

  pool.nextEmitTimerSec -= deltaSec;
  if (pool.nextEmitTimerSec > 0) {
    return;
  }

  const emitter =
    visibleOliveEmitters[Math.floor(rng() * visibleOliveEmitters.length)] ??
    visibleOliveEmitters[0];
  sampleBreezeAtPoint(breeze, emitter.anchorWorld.x, emitter.anchorWorld.y, 0, sample);

  const firstSlot = findInactiveLeafSlot(pool);
  if (firstSlot) {
    spawnLeafInSlot(firstSlot, emitter, sample, rng);
  }

  if (sample.gustStrength > 0.55 && rng() < 0.45) {
    const secondEmitter =
      visibleOliveEmitters[Math.floor(rng() * visibleOliveEmitters.length)] ?? emitter;
    const secondSlot = findInactiveLeafSlot(pool);
    if (secondSlot) {
      spawnLeafInSlot(secondSlot, secondEmitter, sample, rng);
      secondSlot.ageSec = 0;
      secondSlot.x += range(rng, -12, 12);
      secondSlot.y += range(rng, -8, 6);
    }
  }

  pool.nextEmitTimerSec =
    sample.gustStrength > 0.4 ? range(rng, 1.8, 4.0) : range(rng, 5.5, 11.0);
}
