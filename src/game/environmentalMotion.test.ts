import { describe, expect, it } from 'vitest';
import {
  MAX_ACTIVE_LEAVES,
  MAX_ENV_DELTA_MS,
  TREE_MOTION_PROFILES,
  TREE_STRIP_SEGMENTS,
  TREE_STRIP_VERTEX_FLOATS,
  advanceBreeze,
  advanceLeafPool,
  clampEnvDeltaMs,
  clearLeafPool,
  computeRopeCenterForAnchor,
  computeTreePhaseOffset,
  computeTreeStripVertices,
  createBreezeState,
  createLeafPool,
  createPresentationRng,
  isAnimatedTreeAssetKey,
  resetTreeStripVertices,
  sampleBreezeAtPoint,
  type LeafEmitter,
} from './environmentalMotion';

function createOliveEmitter(x = 0, y = 0): LeafEmitter {
  return {
    anchorWorld: { x, y },
    displayWidth: 200,
    displayHeight: 200,
    originX: 0.5,
    originY: 0.85,
    bounds: TREE_MOTION_PROFILES['tree-olive'].leafSpawnBounds!,
  };
}

describe('environmentalMotion', () => {
  it('identifies only the three approved tree textures as animated', () => {
    expect(isAnimatedTreeAssetKey('tree-olive')).toBe(true);
    expect(isAnimatedTreeAssetKey('tree-juniper-a')).toBe(true);
    expect(isAnimatedTreeAssetKey('tree-juniper-b')).toBe(true);
    expect(isAnimatedTreeAssetKey('boulder')).toBe(false);
    expect(isAnimatedTreeAssetKey('dwelling-completed')).toBe(false);
    expect(isAnimatedTreeAssetKey('villager-1')).toBe(false);
  });

  it('clamps non-finite, negative, and excessively large environmental deltas', () => {
    expect(clampEnvDeltaMs(-16)).toBe(0);
    expect(clampEnvDeltaMs(Number.NaN)).toBe(0);
    expect(clampEnvDeltaMs(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampEnvDeltaMs(16.6)).toBeCloseTo(16.6);
    expect(clampEnvDeltaMs(60_000)).toBe(MAX_ENV_DELTA_MS);
  });

  it('transitions naturally between quiet and gust periods with bounded samples', () => {
    const rng = createPresentationRng(42);
    const breeze = createBreezeState(rng);
    let sawQuiet = false;
    let sawGust = false;
    let maxHoriz = 0;

    for (let i = 0; i < 600; i += 1) {
      advanceBreeze(breeze, 100, rng);
      if (breeze.phase === 'quiet') sawQuiet = true;
      if (breeze.phase === 'gust') sawGust = true;
      const sample = sampleBreezeAtPoint(breeze, 120, 80, 0.5);
      expect(Number.isFinite(sample.horizontal)).toBe(true);
      expect(Number.isFinite(sample.vertical)).toBe(true);
      expect(Math.abs(sample.horizontal)).toBeLessThanOrEqual(1.25);
      expect(Math.abs(sample.vertical)).toBeLessThanOrEqual(0.5);
      expect(sample.gustStrength).toBeGreaterThanOrEqual(0);
      expect(sample.gustStrength).toBeLessThanOrEqual(1);
      maxHoriz = Math.max(maxHoriz, Math.abs(sample.horizontal));
    }

    expect(sawQuiet).toBe(true);
    expect(sawGust).toBe(true);
    expect(maxHoriz).toBeGreaterThan(0.35);
  });

  it('progresses consistently across different frame rates for identical elapsed time', () => {
    const rngA = createPresentationRng(1234);
    const rngB = createPresentationRng(1234);
    const breezeA = createBreezeState(rngA);
    const breezeB = createBreezeState(rngB);

    // 10 seconds at 60 FPS (600 steps of 16.6667 ms) vs 20 FPS (200 steps of 50 ms)
    for (let i = 0; i < 600; i += 1) {
      advanceBreeze(breezeA, 1000 / 60, rngA);
    }
    for (let i = 0; i < 200; i += 1) {
      advanceBreeze(breezeB, 50, rngB);
    }

    expect(breezeA.elapsedSec).toBeCloseTo(breezeB.elapsedSec, 2);
    const sampleA = sampleBreezeAtPoint(breezeA, 100, -40, 1.2);
    const sampleB = sampleBreezeAtPoint(breezeB, 100, -40, 1.2);
    expect(sampleA.horizontal).toBeCloseTo(sampleB.horizontal, 2);
    expect(sampleA.gustStrength).toBeCloseTo(sampleB.gustStrength, 2);
  });

  it('gives spatially separated trees distinct phase-shifted breeze responses', () => {
    const rng = createPresentationRng(77);
    const breeze = createBreezeState(rng);
    for (let i = 0; i < 90; i += 1) {
      advanceBreeze(breeze, 50, rng);
    }

    const phaseA = computeTreePhaseOffset(-400, 120, 0);
    const phaseB = computeTreePhaseOffset(520, -240, 1);
    const sampleA = sampleBreezeAtPoint(breeze, -400, 120, phaseA);
    const sampleB = sampleBreezeAtPoint(breeze, 520, -240, phaseB);

    expect(phaseA).not.toBe(phaseB);
    expect(sampleA.horizontal).not.toBeCloseTo(sampleB.horizontal, 4);
  });

  it('keeps roots, lower trunks, and ground shadows strictly locked at exact 0 displacement', () => {
    const rest = new Float32Array(TREE_STRIP_VERTEX_FLOATS);
    const deformed = new Float32Array(TREE_STRIP_VERTEX_FLOATS);
    const frameW = 512;
    const frameH = 512;
    resetTreeStripVertices(rest, frameW, frameH, TREE_STRIP_SEGMENTS);

    const peakSample = {
      horizontal: 1.25,
      vertical: 0.4,
      gustStrength: 1.0,
      flutterPhase: 1.73,
      dirX: 1,
      dirY: 0,
    };

    for (const key of ['tree-olive', 'tree-juniper-a', 'tree-juniper-b'] as const) {
      const profile = TREE_MOTION_PROFILES[key];
      computeTreeStripVertices(
        deformed,
        frameW,
        frameH,
        profile,
        peakSample,
        0.9,
        TREE_STRIP_SEGMENTS,
      );

      let upperMoved = false;
      for (let i = 0; i <= TREE_STRIP_SEGMENTS; i += 1) {
        const v = i / TREE_STRIP_SEGMENTS;
        const idx = i * 4;
        if (v >= profile.trunkLockV) {
          expect(deformed[idx]).toBe(rest[idx]);
          expect(deformed[idx + 1]).toBe(rest[idx + 1]);
          expect(deformed[idx + 2]).toBe(rest[idx + 2]);
          expect(deformed[idx + 3]).toBe(rest[idx + 3]);
        } else if (Math.abs(deformed[idx] - rest[idx]) > 0.5) {
          upperMoved = true;
        }
      }
      expect(upperMoved).toBe(true);
    }

    // Resetting restores every single vertex identically
    resetTreeStripVertices(deformed, frameW, frameH, TREE_STRIP_SEGMENTS);
    expect(Array.from(deformed)).toEqual(Array.from(rest));
  });

  it('gives olive trees a broader sway response than junipers and restricts shedding to olives', () => {
    const olive = TREE_MOTION_PROFILES['tree-olive'];
    const junA = TREE_MOTION_PROFILES['tree-juniper-a'];
    const junB = TREE_MOTION_PROFILES['tree-juniper-b'];

    expect(olive.shedsLeaves).toBe(true);
    expect(olive.leafSpawnBounds).toBeDefined();
    expect(junA.shedsLeaves).toBe(false);
    expect(junB.shedsLeaves).toBe(false);

    const frameW = 512;
    const oliveMaxPx = frameW * olive.paintedWidthFraction * olive.maxGustSwayFraction;
    const junAMaxPx = frameW * junA.paintedWidthFraction * junA.maxGustSwayFraction;
    const junBMaxPx = frameW * junB.paintedWidthFraction * junB.maxGustSwayFraction;

    expect(oliveMaxPx).toBeGreaterThan(junBMaxPx);
    expect(junBMaxPx).toBeGreaterThan(junAMaxPx);
  });

  it('computes centered Rope position matching the original Image anchor', () => {
    const center = computeRopeCenterForAnchor({ x: 100, y: 200 }, 200, 200, 0.5, 0.85);
    expect(center.x).toBeCloseTo(100, 5);
    expect(center.y).toBeCloseTo(130, 5);
    // Bottom of the image: 130 + 100 = 230; anchor at 0.85 => 230 - 30 = 200
    expect(center.y + 0.5 * 200 - (1 - 0.85) * 200).toBeCloseTo(200, 5);
  });

  it('caps drifting leaves at MAX_ACTIVE_LEAVES, spawns inside olive foliage, and reuses expired slots', () => {
    const rng = createPresentationRng(99);
    const breeze = createBreezeState(rng);
    const pool = createLeafPool(MAX_ACTIVE_LEAVES, rng);
    const emitter = createOliveEmitter(200, 100);
    const leftWorld = emitter.anchorWorld.x - emitter.originX * emitter.displayWidth;
    const topWorld = emitter.anchorWorld.y - emitter.originY * emitter.displayHeight;

    let sawActive = false;
    let sawExpiredAfterActive = false;
    let peakActive = 0;

    for (let step = 0; step < 900; step += 1) {
      advanceBreeze(breeze, 50, rng);
      const prevActive = pool.slots.filter((s) => s.active).length;
      advanceLeafPool(pool, 50, breeze, [emitter], rng, true);
      const activeSlots = pool.slots.filter((s) => s.active);

      expect(pool.slots).toHaveLength(MAX_ACTIVE_LEAVES);
      expect(activeSlots.length).toBeLessThanOrEqual(MAX_ACTIVE_LEAVES);
      peakActive = Math.max(peakActive, activeSlots.length);

      if (activeSlots.length > 0) {
        sawActive = true;
      }
      if (sawActive && activeSlots.length < prevActive) {
        sawExpiredAfterActive = true;
      }

      // Freshly spawned leaves must begin within olive foliage bounds
      for (const slot of activeSlots) {
        if (slot.ageSec === 0) {
          expect(slot.x).toBeGreaterThanOrEqual(leftWorld + emitter.bounds.left * emitter.displayWidth - 15);
          expect(slot.x).toBeLessThanOrEqual(leftWorld + emitter.bounds.right * emitter.displayWidth + 15);
          expect(slot.y).toBeGreaterThanOrEqual(topWorld + emitter.bounds.top * emitter.displayHeight - 10);
          expect(slot.y).toBeLessThanOrEqual(topWorld + emitter.bounds.bottom * emitter.displayHeight + 10);
        }
      }
    }

    expect(sawActive).toBe(true);
    expect(sawExpiredAfterActive).toBe(true);
    expect(peakActive).toBeGreaterThanOrEqual(1);
    expect(peakActive).toBeLessThanOrEqual(MAX_ACTIVE_LEAVES);

    // Clearing deactivates all leaves cleanly
    clearLeafPool(pool);
    expect(pool.slots.every((s) => !s.active && s.alpha === 0)).toBe(true);
  });

  it('does not emit new leaves when emission is disabled or no olive trees are visible', () => {
    const rng = createPresentationRng(55);
    const breeze = createBreezeState(rng);
    const pool = createLeafPool(MAX_ACTIVE_LEAVES, rng);
    const emitter = createOliveEmitter(0, 0);

    for (let i = 0; i < 400; i += 1) {
      advanceBreeze(breeze, 50, rng);
      advanceLeafPool(pool, 50, breeze, [emitter], rng, false);
      advanceLeafPool(pool, 50, breeze, [], rng, true);
    }

    expect(pool.slots.every((s) => !s.active)).toBe(true);
  });

  it('handles a huge single elapsed delta without bursting leaves', () => {
    const rng = createPresentationRng(12);
    const breeze = createBreezeState(rng);
    const pool = createLeafPool(MAX_ACTIVE_LEAVES, rng);
    const emitter = createOliveEmitter(0, 0);

    advanceBreeze(breeze, 120_000, rng);
    advanceLeafPool(pool, 120_000, breeze, [emitter], rng, true);

    expect(breeze.elapsedSec).toBeCloseTo(MAX_ENV_DELTA_MS / 1000, 5);
    expect(pool.slots.filter((s) => s.active).length).toBe(0);
  });
});
