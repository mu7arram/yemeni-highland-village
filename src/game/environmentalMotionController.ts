import * as Phaser from 'phaser';
import { getDepthKey, type WorldPoint } from '../world/iso';
import {
  MAX_ACTIVE_LEAVES,
  TREE_MOTION_PROFILES,
  TREE_STRIP_SEGMENTS,
  advanceBreeze,
  advanceLeafPool,
  clearLeafPool,
  computeTreePhaseOffset,
  computeTreeStripVertices,
  createBreezeState,
  createLeafPool,
  createPresentationRng,
  resetTreeStripVertices,
  sampleBreezeAtPoint,
  type AnimatedTreeAssetKey,
  type BreezePhase,
  type BreezeSample,
  type BreezeState,
  type LeafEmitter,
  type LeafPoolState,
  type TreeMotionProfile,
} from './environmentalMotion';
import type { VillageAssetSpec } from './villageAssets';

export const ENV_LEAF_TEXTURE_KEY = 'env-olive-leaf';

const OFFSCREEN_CULL_MARGIN_PX = 140;

export interface CameraWorldBoundsLike {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface AnimatedTreeHandle {
  readonly assetKey: AnimatedTreeAssetKey;
  readonly profile: TreeMotionProfile;
  readonly anchorWorld: WorldPoint;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly phaseOffset: number;
  readonly rope: Phaser.GameObjects.Rope | null;
  readonly emitter: LeafEmitter | null;
}

export interface EnvironmentalMotionMetrics {
  readonly treeCount: number;
  readonly activeRopeCount: number;
  readonly activeLeafCount: number;
  readonly poolCapacity: number;
  readonly reducedMotion: boolean;
  readonly paused: boolean;
  readonly breezePhase: BreezePhase;
  readonly breezeElapsedSec: number;
}

/**
 * Creates a single lightweight procedural olive-leaf texture (32x16) once per
 * texture manager so drifting leaves require zero network requests or per-frame drawing.
 */
export function ensureLeafTexture(scene: Phaser.Scene): boolean {
  if (typeof scene.textures?.exists !== 'function') {
    return false;
  }
  if (scene.textures.exists(ENV_LEAF_TEXTURE_KEY)) {
    return true;
  }
  if (typeof scene.textures?.createCanvas !== 'function') {
    return false;
  }
  const canvasTexture = scene.textures.createCanvas(ENV_LEAF_TEXTURE_KEY, 32, 16);
  if (!canvasTexture) {
    return false;
  }
  const ctx = canvasTexture.getContext();
  if (!ctx) {
    return false;
  }

  ctx.clearRect(0, 0, 32, 16);

  // Soft slender lanceolate olive leaf blade (tinted at runtime to muted olive hues)
  ctx.beginPath();
  ctx.moveTo(2, 8);
  ctx.bezierCurveTo(9, 2, 22, 2, 30, 8);
  ctx.bezierCurveTo(22, 14, 9, 14, 2, 8);
  ctx.closePath();

  const gradient = ctx.createLinearGradient(2, 2, 28, 14);
  gradient.addColorStop(0, '#f4f3ea');
  gradient.addColorStop(0.55, '#d8dacd');
  gradient.addColorStop(1, '#aeb3a0');
  ctx.fillStyle = gradient;
  ctx.fill();

  // Subtle painted edge outline and central vein
  ctx.strokeStyle = 'rgba(72, 76, 58, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(4, 8);
  ctx.quadraticCurveTo(16, 7.2, 27, 8);
  ctx.strokeStyle = 'rgba(248, 246, 236, 0.55)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  canvasTexture.refresh();
  return true;
}

/**
 * Presentation-layer controller coordinating shared highland breeze, animated
 * tree canopies (WebGL Rope strips), pooled olive leaves, reduced-motion handling,
 * hidden-tab pausing, and cleanup. Never mutates simulation state.
 */
export class EnvironmentalMotionController {
  private readonly scene: Phaser.Scene;
  private readonly rng: () => number;
  private readonly breeze: BreezeState;
  private readonly leafPool: LeafPoolState;
  private readonly animatedTrees: AnimatedTreeHandle[] = [];
  private readonly leafSprites: Phaser.GameObjects.Image[] = [];
  private readonly visibleEmittersBuffer: LeafEmitter[] = [];
  private readonly scratchSample: BreezeSample = {
    horizontal: 0,
    vertical: 0,
    gustStrength: 0,
    flutterPhase: 0,
    dirX: 1,
    dirY: 0,
  };

  private reducedMotion = false;
  private documentHidden = false;
  private destroyed = false;
  private mediaQuery: MediaQueryList | null = null;
  private handleMediaChange: ((event: MediaQueryListEvent) => void) | null = null;
  private handleVisibilityChange: (() => void) | null = null;
  private readonly onReducedMotionChange?: (enabled: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    seed?: number,
    onReducedMotionChange?: (enabled: boolean) => void,
  ) {
    this.scene = scene;
    this.onReducedMotionChange = onReducedMotionChange;
    this.rng = createPresentationRng(seed);
    this.breeze = createBreezeState(this.rng);
    this.leafPool = createLeafPool(MAX_ACTIVE_LEAVES, this.rng);

    this.initLeafPoolSprites();
    this.attachLifecycleListeners();
  }

  registerTree(
    assetKey: AnimatedTreeAssetKey,
    spec: VillageAssetSpec,
    anchorWorld: WorldPoint,
    displayWidth: number,
    rope: Phaser.GameObjects.Rope | null,
  ): void {
    if (this.destroyed) {
      return;
    }

    const displayHeight = (displayWidth * spec.displayHeight) / spec.displayWidth;
    const frameWidth = rope?.frame?.width ?? spec.pixelWidth;
    const frameHeight = rope?.frame?.height ?? spec.pixelHeight;
    const profile = TREE_MOTION_PROFILES[assetKey];
    const phaseOffset = computeTreePhaseOffset(
      anchorWorld.x,
      anchorWorld.y,
      this.animatedTrees.length,
    );

    if (rope && rope.vertices) {
      resetTreeStripVertices(rope.vertices, frameWidth, frameHeight, TREE_STRIP_SEGMENTS);
      rope.dirty = false;
    }

    const emitter: LeafEmitter | null =
      profile.shedsLeaves && profile.leafSpawnBounds
        ? {
            anchorWorld,
            displayWidth,
            displayHeight,
            originX: spec.originX,
            originY: spec.originY,
            bounds: profile.leafSpawnBounds,
          }
        : null;

    this.animatedTrees.push({
      assetKey,
      profile,
      anchorWorld,
      displayWidth,
      displayHeight,
      originX: spec.originX,
      originY: spec.originY,
      frameWidth,
      frameHeight,
      phaseOffset,
      rope,
      emitter,
    });
  }

  update(deltaMs: number, cameraWorldView?: CameraWorldBoundsLike): void {
    if (this.destroyed || this.reducedMotion || this.documentHidden) {
      return;
    }

    advanceBreeze(this.breeze, deltaMs, this.rng);

    this.visibleEmittersBuffer.length = 0;

    for (let i = 0; i < this.animatedTrees.length; i += 1) {
      const tree = this.animatedTrees[i];
      if (!this.isTreeInView(tree, cameraWorldView)) {
        continue;
      }

      if (tree.rope && tree.rope.vertices) {
        sampleBreezeAtPoint(
          this.breeze,
          tree.anchorWorld.x,
          tree.anchorWorld.y,
          tree.phaseOffset,
          this.scratchSample,
        );
        computeTreeStripVertices(
          tree.rope.vertices,
          tree.frameWidth,
          tree.frameHeight,
          tree.profile,
          this.scratchSample,
          tree.phaseOffset,
          TREE_STRIP_SEGMENTS,
        );
        tree.rope.dirty = false;
      }

      if (tree.emitter) {
        this.visibleEmittersBuffer.push(tree.emitter);
      }
    }

    const allowEmission = this.leafSprites.length > 0;
    advanceLeafPool(
      this.leafPool,
      deltaMs,
      this.breeze,
      this.visibleEmittersBuffer,
      this.rng,
      allowEmission,
    );
    this.syncLeafSprites();
  }

  setReducedMotion(enabled: boolean): void {
    if (this.destroyed || this.reducedMotion === enabled) {
      return;
    }
    this.reducedMotion = enabled;
    if (enabled) {
      this.resetAllTreesToRest();
      this.clearActiveLeaves();
    }
    this.onReducedMotionChange?.(enabled);
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  isDocumentHidden(): boolean {
    return this.documentHidden;
  }

  setDocumentHidden(hidden: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.documentHidden = hidden;
  }

  clearActiveLeaves(): void {
    clearLeafPool(this.leafPool);
    for (let i = 0; i < this.leafSprites.length; i += 1) {
      this.leafSprites[i].setVisible(false);
    }
  }

  getMetrics(): EnvironmentalMotionMetrics {
    let activeRopeCount = 0;
    for (let i = 0; i < this.animatedTrees.length; i += 1) {
      if (this.animatedTrees[i].rope !== null) {
        activeRopeCount += 1;
      }
    }
    let activeLeafCount = 0;
    for (let i = 0; i < this.leafPool.slots.length; i += 1) {
      if (this.leafPool.slots[i].active) {
        activeLeafCount += 1;
      }
    }
    return {
      treeCount: this.animatedTrees.length,
      activeRopeCount,
      activeLeafCount,
      poolCapacity: this.leafPool.slots.length,
      reducedMotion: this.reducedMotion,
      paused: this.documentHidden,
      breezePhase: this.breeze.phase,
      breezeElapsedSec: this.breeze.elapsedSec,
    };
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.detachLifecycleListeners();
    clearLeafPool(this.leafPool);
    for (let i = 0; i < this.leafSprites.length; i += 1) {
      this.leafSprites[i].destroy();
    }
    this.leafSprites.length = 0;
    this.animatedTrees.length = 0;
    this.visibleEmittersBuffer.length = 0;
  }

  private initLeafPoolSprites(): void {
    if (
      typeof this.scene.add?.image !== 'function' ||
      !ensureLeafTexture(this.scene)
    ) {
      return;
    }
    for (let i = 0; i < this.leafPool.slots.length; i += 1) {
      const sprite = this.scene.add.image(0, 0, ENV_LEAF_TEXTURE_KEY);
      sprite.setName(`env-leaf-${i}`);
      sprite.setVisible(false);
      sprite.setAlpha(0);
      this.leafSprites.push(sprite);
    }
  }

  private resetAllTreesToRest(): void {
    for (let i = 0; i < this.animatedTrees.length; i += 1) {
      const tree = this.animatedTrees[i];
      if (tree.rope && tree.rope.vertices) {
        resetTreeStripVertices(
          tree.rope.vertices,
          tree.frameWidth,
          tree.frameHeight,
          TREE_STRIP_SEGMENTS,
        );
        tree.rope.dirty = false;
      }
    }
  }

  private isTreeInView(
    tree: AnimatedTreeHandle,
    cameraWorldView?: CameraWorldBoundsLike,
  ): boolean {
    if (!cameraWorldView) {
      return true;
    }
    const left = tree.anchorWorld.x - tree.originX * tree.displayWidth;
    const right = left + tree.displayWidth;
    const top = tree.anchorWorld.y - tree.originY * tree.displayHeight;
    const bottom = top + tree.displayHeight;
    return (
      right >= cameraWorldView.left - OFFSCREEN_CULL_MARGIN_PX &&
      left <= cameraWorldView.right + OFFSCREEN_CULL_MARGIN_PX &&
      bottom >= cameraWorldView.top - OFFSCREEN_CULL_MARGIN_PX &&
      top <= cameraWorldView.bottom + OFFSCREEN_CULL_MARGIN_PX
    );
  }

  private syncLeafSprites(): void {
    const count = Math.min(this.leafSprites.length, this.leafPool.slots.length);
    for (let i = 0; i < count; i += 1) {
      const slot = this.leafPool.slots[i];
      const sprite = this.leafSprites[i];
      if (!slot.active || slot.alpha <= 0.005) {
        sprite.setVisible(false);
        continue;
      }
      sprite.setVisible(true);
      sprite.setPosition(slot.x, slot.y);
      sprite.setDepth(getDepthKey({ x: 0, y: slot.depthY }, 1.5));
      sprite.setAlpha(slot.alpha);
      sprite.setRotation(slot.rotation);
      sprite.setScale(slot.scaleX, slot.scaleY);
      sprite.setTint(slot.tint);
    }
  }

  private attachLifecycleListeners(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.mediaQuery = mql;
      this.reducedMotion = mql.matches;
      this.handleMediaChange = (event: MediaQueryListEvent) => {
        this.setReducedMotion(event.matches);
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', this.handleMediaChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(this.handleMediaChange);
      }
    }

    if (typeof document !== 'undefined') {
      this.documentHidden = document.hidden === true;
      this.handleVisibilityChange = () => {
        this.setDocumentHidden(document.hidden === true);
      };
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private detachLifecycleListeners(): void {
    if (this.mediaQuery && this.handleMediaChange) {
      if (typeof this.mediaQuery.removeEventListener === 'function') {
        this.mediaQuery.removeEventListener('change', this.handleMediaChange);
      } else if (typeof this.mediaQuery.removeListener === 'function') {
        this.mediaQuery.removeListener(this.handleMediaChange);
      }
    }
    this.mediaQuery = null;
    this.handleMediaChange = null;

    if (this.handleVisibilityChange && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.handleVisibilityChange = null;
  }
}
