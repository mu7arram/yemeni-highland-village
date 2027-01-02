import { describe, expect, it, vi } from 'vitest';
import { getDepthKey, getFootprintAnchorWorld, gridToScreen, gridToWorld } from '../world/iso';
import { createSampleMap, withoutMapProp } from '../world/sampleMap';
import { placeBuildingAt } from '../sim/buildingPlacement';
import { createVillageSimulation } from '../sim/waterGathering';
import { DEFAULT_TICKS_PER_CELL, SIMULATION_TICK_MS } from '../sim/villagerMovement';
import {
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_TEND_TICKS,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_STONE_GATHER_TICKS,
  DEFAULT_STONE_WORK_CELL,
  DEFAULT_VILLAGER_SPECS,
  DEFAULT_WATER_GATHER_TICKS,
  FOOD_PLOT_PROP_ID,
  STONE_PROP_ID,
} from '../sim/waterGathering';
import type { MapSnapshot } from './mapBridge';

interface MockGraphicsCall {
  readonly method: string;
  readonly args: readonly unknown[];
}

class MockImage {
  name = '';
  x = 0;
  y = 0;
  originX = 0.5;
  originY = 0.5;
  displayWidth = 0;
  displayHeight = 0;
  depth = 0;
  alpha = 1;
  frame: number | { name: string } | undefined;
  frameName = '__BASE';
  flipX = false;
  destroyed = false;
  texture: { key: string };

  constructor(x: number, y: number, key: string, frame?: number | string) {
    if (typeof frame === 'string') {
      this.frame = { name: frame };
      this.frameName = frame;
    } else {
      this.frame = frame;
      this.frameName = frame === undefined ? '__BASE' : String(frame);
    }
    this.x = x;
    this.y = y;
    this.texture = { key };
  }

  destroy(): void {
    this.destroyed = true;
  }

  setName(value: string): this {
    this.name = value;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  setOrigin(x: number, y = x): this {
    this.originX = x;
    this.originY = y;
    return this;
  }

  setDisplaySize(width: number, height: number): this {
    this.displayWidth = width;
    this.displayHeight = height;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setVisible(): this {
    return this;
  }

  setAlpha(value: number): this {
    this.alpha = value;
    return this;
  }

  setFlipX(value: boolean): this {
    this.flipX = value;
    return this;
  }

  setTexture(key: string, frame?: string | number): this {
    this.texture = { key };
    if (typeof frame === 'string') {
      this.frame = { name: frame };
      this.frameName = frame;
    } else {
      this.frame = frame;
      this.frameName = frame === undefined ? '__BASE' : String(frame);
    }
    return this;
  }

  rotation = 0;
  scaleX = 1;
  scaleY = 1;
  tint = 0xffffff;
  visible = true;

  setRotation(value: number): this {
    this.rotation = value;
    return this;
  }

  setScale(x: number, y = x): this {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }

  setTint(value: number): this {
    this.tint = value;
    return this;
  }
}

class MockRope {
  name = '';
  x = 0;
  y = 0;
  depth = 0;
  alpha = 1;
  scaleX = 1;
  scaleY = 1;
  dirty = false;
  destroyed = false;
  texture: { key: string };
  frame: { width: number; height: number };
  vertices: Float32Array;
  horizontal: boolean;

  constructor(
    x: number,
    y: number,
    key: string,
    points: number | readonly unknown[],
    horizontal: boolean,
  ) {
    const pointCount = Array.isArray(points) ? points.length : (points as number);
    this.x = x;
    this.y = y;
    this.texture = { key };
    this.frame = { width: 512, height: 512 };
    this.vertices = new Float32Array(pointCount * 4);
    this.horizontal = horizontal;
  }

  setName(value: string): this {
    this.name = value;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setAlpha(value: number): this {
    this.alpha = value;
    return this;
  }

  setScale(x: number, y = x): this {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }

  destroy(): void {
    this.destroyed = true;
  }
}

class MockGraphics {
  name = '';
  x = 0;
  y = 0;
  depth = 0;
  destroyed = false;
  readonly calls: MockGraphicsCall[] = [];

  destroy(): void {
    this.destroyed = true;
  }

  setName(value: string): this {
    this.name = value;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setVisible(): this {
    return this;
  }

  clear(): this {
    this.calls.push({ method: 'clear', args: [] });
    return this;
  }

  fillStyle(color: number, alpha?: number): this {
    this.calls.push({ method: 'fillStyle', args: [color, alpha] });
    return this;
  }

  lineStyle(lineWidth: number, color: number, alpha?: number): this {
    this.calls.push({ method: 'lineStyle', args: [lineWidth, color, alpha] });
    return this;
  }

  beginPath(): this {
    return this;
  }

  moveTo(): this {
    return this;
  }

  lineTo(): this {
    return this;
  }

  closePath(): this {
    return this;
  }

  fillPath(): this {
    return this;
  }

  strokePath(): this {
    return this;
  }

  fillEllipse(x: number, y: number, width: number, height: number): this {
    this.calls.push({ method: 'fillEllipse', args: [x, y, width, height] });
    return this;
  }

  strokeEllipse(x: number, y: number, width: number, height: number): this {
    this.calls.push({ method: 'strokeEllipse', args: [x, y, width, height] });
    return this;
  }

  fillCircle(x: number, y: number, radius: number): this {
    this.calls.push({ method: 'fillCircle', args: [x, y, radius] });
    return this;
  }

  strokeCircle(x: number, y: number, radius: number): this {
    this.calls.push({ method: 'strokeCircle', args: [x, y, radius] });
    return this;
  }

  fillRect(x: number, y: number, width: number, height: number): this {
    this.calls.push({ method: 'fillRect', args: [x, y, width, height] });
    return this;
  }

  strokeRect(x: number, y: number, width: number, height: number): this {
    this.calls.push({ method: 'strokeRect', args: [x, y, width, height] });
    return this;
  }
}

vi.mock('phaser', () => {
  class MockEventEmitter {
    private readonly handlers = new Map<
      string,
      Set<{ readonly fn: (...args: unknown[]) => void; readonly context: unknown }>
    >();

    on(event: string, fn: (...args: unknown[]) => void, context?: unknown): this {
      let set = this.handlers.get(event);
      if (!set) {
        set = new Set();
        this.handlers.set(event, set);
      }
      set.add({ fn, context });
      return this;
    }

    once(event: string, fn: (...args: unknown[]) => void, context?: unknown): this {
      const wrapper = (...args: unknown[]) => {
        this.off(event, wrapper, context);
        fn.apply(context, args);
      };
      return this.on(event, wrapper, context);
    }

    off(event: string, fn: (...args: unknown[]) => void, context?: unknown): this {
      const set = this.handlers.get(event);
      if (!set) return this;
      for (const entry of set) {
        if (entry.fn === fn && (context === undefined || entry.context === context)) {
          set.delete(entry);
        }
      }
      return this;
    }

    emit(event: string, ...args: unknown[]): void {
      for (const entry of [...(this.handlers.get(event) ?? [])]) {
        entry.fn.apply(entry.context, args);
      }
    }
  }

  class MockScene {
    readonly createdGraphics: MockGraphics[] = [];
    readonly createdImages: MockImage[] = [];
    readonly createdRopes: MockRope[] = [];
    readonly loadedImages: Array<{ readonly key: string; readonly url: string }> = [];
    readonly loadedAtlases: Array<{
      readonly key: string;
      readonly textureUrl: string;
      readonly atlasUrl: string;
    }> = [];
    readonly loadedTextureKeys = new Set<string>();
    readonly loadedAtlasFrames = new Map<string, Set<string>>();
    useWebGLRopeMock = false;
    readonly sys = {
      game: {
        renderer: {
          type: 0,
        },
      },
    };
    readonly load = {
      image: (key: string, url: string) => {
        this.loadedImages.push({ key, url });
      },
      spritesheet: (key: string, url: string) => {
        this.loadedImages.push({ key, url });
      },
      atlas: (key: string, textureUrl: string, atlasUrl: string) => {
        this.loadedAtlases.push({ key, textureUrl, atlasUrl });
      },
    };
    readonly textures = {
      exists: (key: string) => this.loadedTextureKeys.has(key),
      get: (key: string) => ({
        has: (frameName: string) =>
          this.loadedAtlasFrames.get(key)?.has(frameName) ?? false,
      }),
      createCanvas: (key: string) => {
        this.loadedTextureKeys.add(key);
        const noop = () => {};
        return {
          getContext: () => ({
            clearRect: noop,
            beginPath: noop,
            moveTo: noop,
            bezierCurveTo: noop,
            quadraticCurveTo: noop,
            closePath: noop,
            createLinearGradient: () => ({ addColorStop: noop }),
            fill: noop,
            stroke: noop,
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
          }),
          refresh: noop,
        };
      },
    };
    readonly add = {
      graphics: () => {
        const g = new MockGraphics();
        this.createdGraphics.push(g);
        return g;
      },
      image: (x: number, y: number, key: string, frame?: number) => {
        const img = new MockImage(x, y, key, frame);
        this.createdImages.push(img);
        return img;
      },
      rope: (
        x: number,
        y: number,
        key: string,
        _frame: unknown,
        points: number | readonly unknown[] = 2,
        horizontal = true,
      ) => {
        const rope = new MockRope(x, y, key, points, horizontal);
        this.createdRopes.push(rope);
        return rope;
      },
    };
    readonly cameras = {
      main: {
        zoom: 1,
        width: 960,
        height: 540,
        scrollX: 0,
        scrollY: 0,
        setZoom: (zoom: number) => {
          this.cameras.main.zoom = zoom;
        },
        centerOn: (x: number, y: number) => {
          this.cameras.main.scrollX = x - this.cameras.main.width / 2;
          this.cameras.main.scrollY = y - this.cameras.main.height / 2;
        },
        setSize: (width: number, height: number) => {
          this.cameras.main.width = width;
          this.cameras.main.height = height;
        },
      },
    };
    readonly input = Object.assign(new MockEventEmitter(), {
      addPointer: () => {},
    });
    readonly scale = new MockEventEmitter();
    readonly events = new MockEventEmitter();
  }

  return {
    Scene: MockScene,
    WEBGL: 2,
    Scale: { Events: { RESIZE: 'resize' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown', DESTROY: 'destroy' } },
    Input: {
      Events: {
        POINTER_DOWN: 'pointerdown',
        POINTER_MOVE: 'pointermove',
        POINTER_UP: 'pointerup',
        POINTER_UP_OUTSIDE: 'pointerupoutside',
        GAME_OUT: 'gameout',
        POINTER_WHEEL: 'wheel',
      },
    },
  };
});

import { DAY_PHASE_LIGHTING, IsometricMapScene } from './isometricMapScene';
import { VILLAGE_ASSET_SPECS } from './villageAssets';

function enableLoadedVillageTextures(scene: IsometricMapScene): void {
  const textureKeys = (scene as unknown as { loadedTextureKeys: Set<string> })
    .loadedTextureKeys;
  for (const spec of VILLAGE_ASSET_SPECS) {
    textureKeys.add(spec.key);
  }
}

function getCreatedImages(scene: IsometricMapScene): MockImage[] {
  return (scene as unknown as { createdImages: MockImage[] }).createdImages;
}

function getLoadedImages(
  scene: IsometricMapScene,
): Array<{ readonly key: string; readonly url: string }> {
  return (
    scene as unknown as {
      loadedImages: Array<{ readonly key: string; readonly url: string }>;
    }
  ).loadedImages;
}

function getVillagerGraphics(scene: IsometricMapScene, villagerId: string): MockGraphics {
  const graphicsList = (scene as unknown as { createdGraphics: MockGraphics[] })
    .createdGraphics;
  const found = graphicsList.find((item) => item.name === `villager-visual-${villagerId}`);
  if (!found) {
    throw new Error(`Expected villager-visual-${villagerId} graphics object to be created.`);
  }
  return found;
}

function getOverlayGraphics(scene: IsometricMapScene): MockGraphics {
  const graphicsList = (scene as unknown as { createdGraphics: MockGraphics[] })
    .createdGraphics;
  const found = graphicsList.find((item) => item.name === 'map-overlay');
  if (!found) {
    throw new Error('Expected map-overlay graphics object to be created.');
  }
  return found;
}

function getPlacedBuildingGraphics(
  scene: IsometricMapScene,
  buildingId: string,
): MockGraphics {
  const graphicsList = (scene as unknown as { createdGraphics: MockGraphics[] })
    .createdGraphics;
  const found = graphicsList.find(
    (item) => item.name === `placed-building-${buildingId}`,
  );
  if (!found) {
    throw new Error(
      `Expected placed-building-${buildingId} graphics object to be created.`,
    );
  }
  return found;
}

function getDaylightGraphics(scene: IsometricMapScene): MockGraphics {
  const graphicsList = (scene as unknown as { createdGraphics: MockGraphics[] })
    .createdGraphics;
  const found = graphicsList.find((item) => item.name === 'day-cycle-lighting');
  if (!found) {
    throw new Error('Expected day-cycle-lighting graphics object to be created.');
  }
  return found;
}

describe('IsometricMapScene multi-villager and concurrent water-gathering integration', () => {
  it('grounds all three villager visuals at distinct anchors and updates positions/depths independently', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    scene.create();

    const visual1 = getVillagerGraphics(scene, 'villager-1');
    const visual2 = getVillagerGraphics(scene, 'villager-2');
    const visual3 = getVillagerGraphics(scene, 'villager-3');

    const start1 = gridToWorld(DEFAULT_VILLAGER_SPECS[0].route[0]);
    const start2 = gridToWorld(DEFAULT_VILLAGER_SPECS[1].route[0]);
    const start3 = gridToWorld(DEFAULT_VILLAGER_SPECS[2].route[0]);

    expect({ x: visual1.x, y: visual1.y }).toEqual(start1);
    expect({ x: visual2.x, y: visual2.y }).toEqual(start2);
    expect({ x: visual3.x, y: visual3.y }).toEqual(start3);
    expect(visual1.depth).toBe(getDepthKey(start1, 2));
    expect(visual2.depth).toBe(getDepthKey(start2, 2));
    expect(visual3.depth).toBe(getDepthKey(start3, 2));

    // Sub-tick delta (< 20 ms) accumulates without advancing positions
    scene.update(0, 10);
    expect({ x: visual1.x, y: visual1.y }).toEqual(start1);

    // Completing the 20 ms tick advances each villager along its own starting direction
    scene.update(10, 10);
    const expected1 = gridToWorld({
      col: DEFAULT_VILLAGER_SPECS[0].route[0].col + 1 / DEFAULT_TICKS_PER_CELL,
      row: DEFAULT_VILLAGER_SPECS[0].route[0].row,
    });
    const expected2 = gridToWorld({
      col: DEFAULT_VILLAGER_SPECS[1].route[0].col,
      row: DEFAULT_VILLAGER_SPECS[1].route[0].row + 1 / DEFAULT_TICKS_PER_CELL,
    });
    const expected3 = gridToWorld({
      col: DEFAULT_VILLAGER_SPECS[2].route[0].col - 1 / DEFAULT_TICKS_PER_CELL,
      row: DEFAULT_VILLAGER_SPECS[2].route[0].row,
    });

    expect(visual1.x).toBeCloseTo(expected1.x, 6);
    expect(visual1.y).toBeCloseTo(expected1.y, 6);
    expect(visual2.x).toBeCloseTo(expected2.x, 6);
    expect(visual2.y).toBeCloseTo(expected2.y, 6);
    expect(visual3.x).toBeCloseTo(expected3.x, 6);
    expect(visual3.y).toBeCloseTo(expected3.y, 6);

    const latest = snapshots[snapshots.length - 1];
    expect(latest.villagers).toHaveLength(3);
    expect(latest.availableWellWorkPositions).toBe(2);
    expect(latest.totalWellWorkPositions).toBe(2);
  });

  it('supports clicking and cycling villagers, two concurrent gatherers, clean 3rd-villager rejection, and shared water stock', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    scene.create();
    const visual1 = getVillagerGraphics(scene, 'villager-1');
    const visual2 = getVillagerGraphics(scene, 'villager-2');
    const visual3 = getVillagerGraphics(scene, 'villager-3');

    // Cannot assign before selecting a villager
    expect(scene.assignGatherWaterTask().ok).toBe(false);

    // Cycling selectVillager() steps villager-1 -> villager-2 -> villager-3 -> villager-1
    scene.selectVillager();
    expect(snapshots[snapshots.length - 1].selectedVillagerId).toBe('villager-1');
    scene.selectVillager();
    expect(snapshots[snapshots.length - 1].selectedVillagerId).toBe('villager-2');
    scene.selectVillager();
    expect(snapshots[snapshots.length - 1].selectedVillagerId).toBe('villager-3');
    scene.deselectVillager();
    expect(snapshots[snapshots.length - 1].selectedVillagerId).toBeNull();

    // Click directly on Villager 2's screen position to select Villager 2
    const cam = (
      scene as unknown as {
        cameras: {
          main: {
            scrollX: number;
            scrollY: number;
            zoom: number;
            width: number;
            height: number;
          };
        };
      }
    ).cameras.main;
    const v2Screen = gridToScreen(DEFAULT_VILLAGER_SPECS[1].route[0], {
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
      zoom: cam.zoom,
      viewportWidth: cam.width,
      viewportHeight: cam.height,
    });

    const inputEmitter = (
      scene as unknown as {
        input: { emit: (event: string, ...args: unknown[]) => void };
      }
    ).input;
    inputEmitter.emit('pointerdown', {
      id: 1,
      x: v2Screen.x,
      y: v2Screen.y - 12,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 1,
      x: v2Screen.x,
      y: v2Screen.y - 12,
      isDown: false,
      wasCanceled: false,
    });

    let latest = snapshots[snapshots.length - 1];
    expect(latest.selectedVillagerId).toBe('villager-2');
    expect(
      visual2.calls.some(
        (call) =>
          call.method === 'strokeEllipse' &&
          call.args[0] === 0 &&
          call.args[1] === 1 &&
          call.args[2] === 34,
      ),
    ).toBe(true);
    const lastClearIdx3 = visual3.calls
      .map((call) => call.method)
      .lastIndexOf('clear');
    expect(
      visual3.calls
        .slice(lastClearIdx3)
        .some(
          (call) =>
            call.method === 'strokeEllipse' &&
            call.args[0] === 0 &&
            call.args[1] === 1 &&
            call.args[2] === 34,
        ),
    ).toBe(false);

    // Assign Villager 2 -> claims (7, 6)
    const assign2 = scene.assignGatherWaterTask();
    expect(assign2.ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableWellWorkPositions).toBe(1);
    expect(
      latest.villagers.find((v) => v.id === 'villager-2')?.assignedWorkCell,
    ).toEqual({ col: 7, row: 6 });

    // Select Villager 1 and assign -> claims (6, 7)
    scene.selectVillager('villager-1');
    const assign1 = scene.assignGatherWaterTask();
    expect(assign1.ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableWellWorkPositions).toBe(0);
    expect(
      latest.villagers.find((v) => v.id === 'villager-1')?.assignedWorkCell,
    ).toEqual({ col: 6, row: 7 });

    // Select Villager 3 and try to assign while both spots are occupied -> rejected cleanly
    scene.selectVillager('villager-3');
    const assign3Rejected = scene.assignGatherWaterTask();
    expect(assign3Rejected.ok).toBe(false);
    expect(assign3Rejected.message).toMatch(/occupied/i);
    latest = snapshots[snapshots.length - 1];
    expect(latest.villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'walking-route',
    );
    expect(latest.waterCount).toBe(0);

    // Advance 4 cells (4 * 35 = 140 ticks): both Villager 1 and Villager 2 reach their distinct well spots
    for (let tick = 0; tick < 4 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }

    const wellProp = map.props.find((prop) => prop.id === 'village-well');
    expect(wellProp).toBeDefined();
    const wellDepth = getDepthKey(getFootprintAnchorWorld(wellProp!.footprint), 1);

    const world67 = gridToWorld({ col: 6, row: 7 });
    const world76 = gridToWorld({ col: 7, row: 6 });
    expect({ x: visual1.x, y: visual1.y }).toEqual(world67);
    expect({ x: visual2.x, y: visual2.y }).toEqual(world76);
    expect(visual1.depth).toBeGreaterThan(wellDepth);
    expect(visual2.depth).toBeGreaterThan(wellDepth);

    // Advance half of gathering ticks -> both render progress bars and ~50% progress
    for (let tick = 0; tick < DEFAULT_WATER_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(
      latest.villagers.find((v) => v.id === 'villager-1')?.gatheringProgress,
    ).toBeCloseTo(0.5, 2);
    expect(
      latest.villagers.find((v) => v.id === 'villager-2')?.gatheringProgress,
    ).toBeCloseTo(0.5, 2);
    expect(visual1.calls.some((call) => call.method === 'strokeRect')).toBe(true);
    expect(visual2.calls.some((call) => call.method === 'strokeRect')).toBe(true);

    // Complete round 1 -> waterCount increments to 2, spots stay reserved while repeating
    for (let tick = 0; tick < DEFAULT_WATER_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.waterCount).toBe(2);
    expect(latest.completedWaterTasks).toBe(2);
    expect(latest.availableWellWorkPositions).toBe(0);
    expect(latest.villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'gathering-water',
    );
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-water',
    );

    // Stop both -> spots reopen immediately and both return to routes
    expect(scene.stopWorkingTask('villager-1').ok).toBe(true);
    expect(scene.stopWorkingTask('villager-2').ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableWellWorkPositions).toBe(2);
    expect(latest.villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'returning-to-route',
    );
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'returning-to-route',
    );

    // Finish 1 return cell -> both resume their idle loops
    for (let tick = 0; tick < DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'walking-route',
    );
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'walking-route',
    );
  });
});

describe('IsometricMapScene placeholder building placement integration', () => {
  it('previews valid/invalid footprints, enforces 3 stone cost, places grounded 2x2 construction sites on click/confirm, and ignores dragged or canceled pointers', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      initialStone: 3,
    });

    scene.create();
    const overlay = getOverlayGraphics(scene);

    const cam = (
      scene as unknown as {
        cameras: {
          main: {
            scrollX: number;
            scrollY: number;
            zoom: number;
            width: number;
            height: number;
          };
        };
      }
    ).cameras.main;

    const inputEmitter = (
      scene as unknown as {
        input: { emit: (event: string, ...args: unknown[]) => void };
      }
    ).input;

    const toScreen = (col: number, row: number) =>
      gridToScreen(
        { col, row },
        {
          scrollX: cam.scrollX,
          scrollY: cam.scrollY,
          zoom: cam.zoom,
          viewportWidth: cam.width,
          viewportHeight: cam.height,
        },
      );

    // Selecting a villager then entering placement mode clears villager selection
    scene.selectVillager('villager-1');
    expect(snapshots[snapshots.length - 1].selectedVillagerId).toBe('villager-1');

    scene.enterPlacementMode({ col: 7, row: 7 });
    let latest = snapshots[snapshots.length - 1];
    expect(latest.placementActive).toBe(true);
    expect(latest.selectedVillagerId).toBeNull();
    expect(latest.placementPreview?.valid).toBe(false);
    expect(latest.placementPreview?.primaryReason).toBe('village-path');

    // Invalid preview draws warning color (0x7d2316) on overlay
    expect(
      overlay.calls.some(
        (call) => call.method === 'lineStyle' && call.args[1] === 0x7d2316,
      ),
    ).toBe(true);

    // Click on invalid well work spot (6, 7) -> rejected cleanly, mode remains active
    const invalidScreen = toScreen(6, 7);
    inputEmitter.emit('pointerdown', {
      id: 1,
      x: invalidScreen.x,
      y: invalidScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 1,
      x: invalidScreen.x,
      y: invalidScreen.y,
      isDown: false,
      wasCanceled: false,
    });

    latest = snapshots[snapshots.length - 1];
    expect(latest.placementActive).toBe(true);
    expect(latest.placedBuildings).toHaveLength(0);
    expect(latest.lastPlacementFeedback?.outcome).toBe('rejected');
    expect(latest.lastPlacementFeedback?.message).toMatch(/well work position/i);

    // Hover over valid site (10, 8) updates candidate preview to valid
    const validScreen = toScreen(10, 8);
    inputEmitter.emit('pointermove', {
      id: 0,
      x: validScreen.x,
      y: validScreen.y,
      isDown: false,
      wasTouch: false,
    });

    latest = snapshots[snapshots.length - 1];
    expect(latest.placementPreview?.origin).toEqual({ col: 10, row: 8 });
    expect(latest.placementPreview?.valid).toBe(true);

    // Dragging > DRAG_THRESHOLD_PX pans without placing
    inputEmitter.emit('pointerdown', {
      id: 2,
      x: validScreen.x,
      y: validScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointermove', {
      id: 2,
      x: validScreen.x + 25,
      y: validScreen.y,
      isDown: true,
      wasTouch: false,
    });
    inputEmitter.emit('pointerup', {
      id: 2,
      x: validScreen.x + 25,
      y: validScreen.y,
      isDown: false,
      wasCanceled: false,
    });
    expect(snapshots[snapshots.length - 1].placedBuildings).toHaveLength(0);

    // Canceled touch pointer does not place
    const afterDragScreen = toScreen(10, 8);
    inputEmitter.emit('pointerdown', {
      id: 3,
      x: afterDragScreen.x,
      y: afterDragScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 3,
      x: afterDragScreen.x,
      y: afterDragScreen.y,
      isDown: false,
      wasCanceled: true,
    });
    expect(snapshots[snapshots.length - 1].placedBuildings).toHaveLength(0);

    // Clean click at valid site (10, 8) places placeholder-building-1 anchored & depth-sorted
    inputEmitter.emit('pointerdown', {
      id: 4,
      x: afterDragScreen.x,
      y: afterDragScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 4,
      x: afterDragScreen.x,
      y: afterDragScreen.y,
      isDown: false,
      wasCanceled: false,
    });

    latest = snapshots[snapshots.length - 1];
    expect(latest.placementActive).toBe(false);
    expect(latest.placedBuildings).toHaveLength(1);
    expect(latest.placedBuildings[0].status).toBe('under-construction');
    expect(latest.unfinishedSiteCount).toBe(1);
    expect(latest.stoneCount).toBe(0);
    expect(latest.lastPlacementFeedback?.outcome).toBe('placed');

    const placedVisual = getPlacedBuildingGraphics(scene, 'placeholder-building-1');
    const expectedAnchorWorld = getFootprintAnchorWorld({
      col: 10,
      row: 8,
      cols: 2,
      rows: 2,
    });
    expect({ x: placedVisual.x, y: placedVisual.y }).toEqual(expectedAnchorWorld);
    expect(placedVisual.depth).toBe(getDepthKey(expectedAnchorWorld, 1));

    // Overlapping placement attempt at (11, 8) is rejected cleanly
    scene.enterPlacementMode({ col: 11, row: 8 });
    const overlapConfirm = scene.confirmPlacement();
    expect(overlapConfirm.ok).toBe(false);
    expect(overlapConfirm.reasons).toContain('occupied-building');
    expect(snapshots[snapshots.length - 1].placedBuildings).toHaveLength(1);

    // Exiting placement mode clears active preview cleanly
    scene.exitPlacementMode();
    expect(snapshots[snapshots.length - 1].placementActive).toBe(false);
    expect(snapshots[snapshots.length - 1].placementPreview).toBeNull();
  });
});

describe('IsometricMapScene deterministic stone-gathering integration', () => {
  it('gathers stone at the single-capacity boulder work spot alongside water gathering and updates progress/counts', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    scene.create();
    const visual2 = getVillagerGraphics(scene, 'villager-2');

    // Cannot assign stone before selecting a villager
    expect(scene.assignGatherStoneTask().ok).toBe(false);

    let latest = snapshots[snapshots.length - 1];
    expect(latest.stoneCount).toBe(0);
    expect(latest.completedStoneTasks).toBe(0);
    expect(latest.availableStoneWorkPositions).toBe(1);
    expect(latest.totalStoneWorkPositions).toBe(1);

    // Select Villager 2 and assign Gather stone -> occupies (14, 2)
    scene.selectVillager('villager-2');
    const assignStone2 = scene.assignGatherStoneTask();
    expect(assignStone2.ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableStoneWorkPositions).toBe(0);
    expect(latest.availableWellWorkPositions).toBe(2);
    expect(
      latest.villagers.find((v) => v.id === 'villager-2')?.activeTaskKind,
    ).toBe('gather-stone');
    expect(
      latest.villagers.find((v) => v.id === 'villager-2')?.assignedWorkCell,
    ).toEqual(DEFAULT_STONE_WORK_CELL);

    // Selecting Villager 1 and attempting Gather stone is rejected cleanly without queuing
    scene.selectVillager('villager-1');
    const stoneRejected1 = scene.assignGatherStoneTask();
    expect(stoneRejected1.ok).toBe(false);
    expect(stoneRejected1.message).toMatch(/occupied/i);
    latest = snapshots[snapshots.length - 1];
    expect(latest.villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'walking-route',
    );

    // Villager 1 can still gather water concurrently
    const assignWater1 = scene.assignGatherWaterTask();
    expect(assignWater1.ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableWellWorkPositions).toBe(1);
    expect(latest.availableStoneWorkPositions).toBe(0);

    // Advance 11 cells (11 * 35 = 385 ticks): Villager 2 reaches (14, 2) and Villager 1 already completed water
    for (let tick = 0; tick < 11 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }

    const boulderProp = map.props.find((prop) => prop.id === STONE_PROP_ID);
    expect(boulderProp).toBeDefined();
    const boulderDepth = getDepthKey(getFootprintAnchorWorld(boulderProp!.footprint), 1);

    const world142 = gridToWorld(DEFAULT_STONE_WORK_CELL);
    expect({ x: visual2.x, y: visual2.y }).toEqual(world142);
    expect(visual2.depth).toBeGreaterThan(boulderDepth);

    latest = snapshots[snapshots.length - 1];
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-stone',
    );
    expect(latest.waterCount).toBeGreaterThanOrEqual(1);
    expect(latest.stoneCount).toBe(0);

    // Advance halfway through stone gathering -> ~50% progress & warm stone progress bar fill
    for (let tick = 0; tick < DEFAULT_STONE_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(
      latest.villagers.find((v) => v.id === 'villager-2')?.gatheringProgress,
    ).toBeCloseTo(0.5, 2);
    expect(
      visual2.calls.some(
        (call) => call.method === 'fillStyle' && call.args[0] === 0x76553d,
      ),
    ).toBe(true);

    // Complete round 1 -> stoneCount increments to 1, Villager 2 repeats gathering, spot stays reserved
    for (let tick = 0; tick < DEFAULT_STONE_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.stoneCount).toBe(1);
    expect(latest.completedStoneTasks).toBe(1);
    expect(latest.availableStoneWorkPositions).toBe(0);
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-stone',
    );

    // Stopping stone frees the stone spot immediately
    expect(scene.stopWorkingTask('villager-2').ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.availableStoneWorkPositions).toBe(1);
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'returning-to-route',
    );

    // Finish 9 return cells (9 * 35 = 315 ticks) -> Villager 2 resumes its idle route
    for (let tick = 0; tick < 9 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'walking-route',
    );
    expect(latest.availableStoneWorkPositions).toBe(1);
  });
});

describe('IsometricMapScene villager-driven construction loop integration', () => {
  it('connects stone gathering, 3-stone site placement, construction progress, builder switching, completion, and concurrent gathering', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      ticksPerCell: 2,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 2,
      constructionWorkTicksRequired: 10,
    });

    scene.create();
    const latest = () => snapshots[snapshots.length - 1];

    // Insufficient stone at valid site (10, 8) rejects without changing state or resources
    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(latest().placementPreview?.siteValid).toBe(true);
    expect(latest().placementPreview?.hasEnoughStone).toBe(false);
    expect(latest().placementPreview?.valid).toBe(false);
    const insufficientConfirm = scene.confirmPlacement();
    expect(insufficientConfirm.ok).toBe(false);
    expect(insufficientConfirm.reasons).toContain('insufficient-stone');
    expect(latest().placedBuildings).toHaveLength(0);
    expect(latest().stoneCount).toBe(0);
    scene.exitPlacementMode();

    // Gather 3 stone with Villager 2 in a single repeating order
    expect(scene.assignGatherStoneTask('villager-2').ok).toBe(true);
    for (let tick = 0; tick < 120 && latest().stoneCount < 3; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().stoneCount).toBe(3);
    expect(latest().villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-stone',
    );

    // Confirm valid site at (10, 8) -> deducts 3 stone and creates 1 unfinished site
    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(latest().placementPreview?.valid).toBe(true);
    const placed = scene.confirmPlacement();
    expect(placed.ok).toBe(true);
    expect(latest().stoneCount).toBe(0);
    expect(latest().unfinishedSiteCount).toBe(1);
    expect(latest().completedBuildingCount).toBe(0);
    expect(latest().constructionSites[0].status).toBe('under-construction');

    const siteGraphics = getPlacedBuildingGraphics(scene, 'placeholder-building-1');
    expect(
      siteGraphics.calls.some(
        (call) => call.method === 'lineStyle' && call.args[1] === 0x8c5a2b,
      ),
    ).toBe(true);

    // Assign Villager 2 as builder and verify single-builder occupancy rejection
    const assignBuilder2 = scene.assignConstructBuildingTask('villager-2');
    expect(assignBuilder2.ok).toBe(true);
    expect(latest().constructionSites[0].assignedBuilderId).toBe('villager-2');

    const rejectedBuilder1 = scene.assignConstructBuildingTask('villager-1');
    expect(rejectedBuilder1.ok).toBe(false);
    expect(rejectedBuilder1.message).toMatch(/already assigned/i);

    // Advance until Villager 2 arrives and completes 5 / 10 ticks of construction
    let safety = 0;
    while (
      latest().villagers.find((v) => v.id === 'villager-2')?.activity !==
        'constructing' &&
      safety < 100
    ) {
      scene.update(safety * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      safety += 1;
    }
    expect(
      latest().villagers.find((v) => v.id === 'villager-2')?.activity,
    ).toBe('constructing');

    for (let tick = 0; tick < 5; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().constructionSites[0].progress).toBeCloseTo(0.5, 2);
    expect(latest().constructionSites[0].workTicksCompleted).toBe(5);

    // Switch Villager 2 to Gather water -> progress preserved (5/10), no refund, site opens
    const switched = scene.assignGatherWaterTask('villager-2');
    expect(switched.ok).toBe(true);
    expect(switched.message).toMatch(/progress preserved/i);
    expect(latest().stoneCount).toBe(0);
    expect(latest().constructionSites[0].workTicksCompleted).toBe(5);
    expect(latest().constructionSites[0].assignedBuilderId).toBeNull();

    // Assign Villager 1 to finish construction while Villager 3 gathers stone concurrently
    expect(scene.assignConstructBuildingTask('villager-1').ok).toBe(true);
    expect(scene.assignGatherStoneTask('villager-3').ok).toBe(true);

    for (let tick = 0; tick < 120; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }

    expect(latest().completedBuildingCount).toBe(1);
    expect(latest().unfinishedSiteCount).toBe(0);
    expect(latest().constructionSites[0].status).toBe('completed');
    expect(latest().constructionSites[0].progress).toBe(1);
    expect(latest().waterCount).toBeGreaterThanOrEqual(1);
    expect(latest().stoneCount).toBeGreaterThanOrEqual(1);

    // Completed building graphics were redrawn with the neutral placeholder structure top fill (0xd3d7da)
    const lastClearIdx = siteGraphics.calls
      .map((call) => call.method)
      .lastIndexOf('clear');
    expect(
      siteGraphics.calls
        .slice(lastClearIdx)
        .some((call) => call.method === 'fillStyle' && call.args[0] === 0xd3d7da),
    ).toBe(true);
  });
});

describe('IsometricMapScene local save export and load integration', () => {
  it('exports and restores resources, active tasks, unfinished construction progress, completed structures, and Phaser visuals', () => {
    const map = createSampleMap();
    const simOptions = {
      ticksPerCell: 2,
      workTicksRequired: 6,
      stoneWorkTicksRequired: 4,
      constructionWorkTicksRequired: 10,
      initialWater: 2,
      initialStone: 7,
    };

    const sourceSnapshots: MapSnapshot[] = [];
    const sourceScene = new IsometricMapScene(
      map,
      (snapshot) => sourceSnapshots.push(snapshot),
      simOptions,
    );
    sourceScene.create();

    // Place and finish building #1 at (10, 8)
    sourceScene.enterPlacementMode({ col: 10, row: 8 });
    expect(sourceScene.confirmPlacement().ok).toBe(true);
    expect(
      sourceScene.assignConstructBuildingTask('villager-2', 'placeholder-building-1').ok,
    ).toBe(true);
    for (let tick = 0; tick < 80; tick += 1) {
      sourceScene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(sourceSnapshots[sourceSnapshots.length - 1].completedBuildingCount).toBe(1);

    // Place unfinished site #2 at (1, 1), advance partial construction to 4/10, and start water gathering
    sourceScene.enterPlacementMode({ col: 1, row: 1 });
    expect(sourceScene.confirmPlacement().ok).toBe(true);
    expect(
      sourceScene.assignConstructBuildingTask('villager-1', 'placeholder-building-2').ok,
    ).toBe(true);
    let safety = 0;
    while (
      sourceSnapshots[sourceSnapshots.length - 1].villagers.find(
        (v) => v.id === 'villager-1',
      )?.activity !== 'constructing' &&
      safety < 120
    ) {
      sourceScene.update(safety * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      safety += 1;
    }
    for (let tick = 0; tick < 4; tick += 1) {
      sourceScene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(sourceScene.assignGatherWaterTask('villager-3').ok).toBe(true);
    sourceScene.update(SIMULATION_TICK_MS, SIMULATION_TICK_MS);

    const saved = sourceScene.exportSave('2026-12-13T18:15:00.000Z');
    const sourceSnap = sourceSnapshots[sourceSnapshots.length - 1];

    // Create a second scene with an extra building that should be cleared/destroyed on load
    const targetSnapshots: MapSnapshot[] = [];
    const targetScene = new IsometricMapScene(
      map,
      (snapshot) => targetSnapshots.push(snapshot),
      simOptions,
    );
    targetScene.create();
    targetScene.enterPlacementMode({ col: 1, row: 12 });
    expect(targetScene.confirmPlacement().ok).toBe(true);
    const staleBuildingGraphics = getPlacedBuildingGraphics(
      targetScene,
      'placeholder-building-1',
    );
    expect(staleBuildingGraphics.destroyed).toBe(false);

    const loadResult = targetScene.loadSave(JSON.parse(JSON.stringify(saved)));
    expect(loadResult.ok).toBe(true);
    expect(loadResult.summary).toEqual({
      schemaVersion: 8,
      savedAt: '2026-12-13T18:15:00.000Z',
      water: sourceSnap.waterCount,
      stone: sourceSnap.stoneCount,
      food: sourceSnap.foodCount,
      day: sourceSnap.day,
      dayPhase: sourceSnap.dayPhase,
      isTired: false,
      villagerCount: 3,
      chapterMode: 'active',
      unfinishedSiteCount: 1,
      completedBuildingCount: 1,
    });

    // Stale pre-load building graphics were destroyed and replaced by saved buildings
    expect(staleBuildingGraphics.destroyed).toBe(true);

    const restoredSnap = targetSnapshots[targetSnapshots.length - 1];
    expect(restoredSnap.sessionRevision).toBe(1);
    expect(restoredSnap.waterCount).toBe(sourceSnap.waterCount);
    expect(restoredSnap.stoneCount).toBe(sourceSnap.stoneCount);
    expect(restoredSnap.completedBuildingCount).toBe(1);
    expect(restoredSnap.unfinishedSiteCount).toBe(1);
    expect(restoredSnap.constructionSites[1].workTicksCompleted).toBe(
      sourceSnap.constructionSites[1].workTicksCompleted,
    );
    expect(restoredSnap.villagers).toEqual(sourceSnap.villagers);

    // Completed and unfinished buildings both exist as non-destroyed graphics in the restored scene
    const restoredGraphicsList = (
      targetScene as unknown as { createdGraphics: MockGraphics[] }
    ).createdGraphics;
    const restoredSite1 = restoredGraphicsList.find(
      (item) => item.name === 'placed-building-placeholder-building-1' && !item.destroyed,
    );
    const restoredSite2 = restoredGraphicsList.find(
      (item) => item.name === 'placed-building-placeholder-building-2' && !item.destroyed,
    );
    expect(restoredSite1).toBeDefined();
    expect(restoredSite2).toBeDefined();

    // Subsequent ticks finish construction consistently
    for (let tick = 0; tick < 30; tick += 1) {
      targetScene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const afterTicks = targetSnapshots[targetSnapshots.length - 1];
    expect(afterTicks.completedBuildingCount).toBe(2);
    expect(afterTicks.unfinishedSiteCount).toBe(0);
  });

  it('rejects unsupported or malformed save data without mutating the current scene session', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      initialStone: 4,
      initialWater: 2,
    });
    scene.create();
    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(scene.confirmPlacement().ok).toBe(true);
    const beforeSnap = snapshots[snapshots.length - 1];
    const siteGraphics = getPlacedBuildingGraphics(scene, 'placeholder-building-1');

    const unsupportedResult = scene.loadSave({ schemaVersion: 99 });
    expect(unsupportedResult.ok).toBe(false);
    expect(unsupportedResult.summary).toBeNull();
    expect(unsupportedResult.message).toMatch(/unsupported save format/i);

    const malformedResult = scene.loadSave('corrupted');
    expect(malformedResult.ok).toBe(false);

    const afterSnap = snapshots[snapshots.length - 1];
    expect(afterSnap).toEqual(beforeSnap);
    expect(afterSnap.sessionRevision).toBe(0);
    expect(siteGraphics.destroyed).toBe(false);
  });

  it('renders the growing plot, advances tending on fixed deltas, enforces single-occupant rejection, and preserves food + tending progress across save/load and v1 migration', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      ticksPerCell: 2,
      foodWorkTicksRequired: 10,
      initialWater: 5,
    });
    scene.create();

    const initialSnap = snapshots[snapshots.length - 1];
    expect(initialSnap.foodCount).toBe(0);
    expect(initialSnap.availableFoodWorkPositions).toBe(1);
    expect(initialSnap.totalFoodWorkPositions).toBe(1);

    // Growing plot prop graphics exist in the scene
    const createdGraphics = (
      scene as unknown as { createdGraphics: MockGraphics[] }
    ).createdGraphics;
    const plotProp = map.props.find((p) => p.id === FOOD_PLOT_PROP_ID)!;
    const plotDepth = getDepthKey(getFootprintAnchorWorld(plotProp.footprint), 1);
    expect(createdGraphics.some((g) => g.depth === plotDepth)).toBe(true);

    // Assign Villager 3 to tend the growing plot -> spot becomes occupied and second villager is rejected
    expect(scene.assignTendPlotTask('villager-3').ok).toBe(true);
    expect(snapshots[snapshots.length - 1].availableFoodWorkPositions).toBe(0);
    const rejectedSecond = scene.assignTendPlotTask('villager-1');
    expect(rejectedSecond.ok).toBe(false);
    expect(rejectedSecond.message).toMatch(/occupied/i);

    // Advance 5 segments * 2 ticks = 10 ticks to reach (6, 13), then 6 tending ticks (60% progress)
    for (let i = 0; i < 16; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const midSnap = snapshots[snapshots.length - 1];
    const v3Mid = midSnap.villagers.find((v) => v.id === 'villager-3')!;
    expect(v3Mid.activity).toBe('tending-plot');
    expect(v3Mid.assignedWorkCell).toEqual(DEFAULT_FOOD_WORK_CELL);
    expect(v3Mid.gatheringProgress).toBeCloseTo(0.6, 2);
    expect(midSnap.foodCount).toBe(0);

    // Save mid-tending, load into a fresh scene, and finish remaining 4 ticks -> +2 food
    const midSave = scene.exportSave('2026-12-14T06:10:00.000Z');
    const restoredSnapshots: MapSnapshot[] = [];
    const restoredScene = new IsometricMapScene(
      map,
      (snapshot) => restoredSnapshots.push(snapshot),
      { ticksPerCell: 2, foodWorkTicksRequired: 10 },
    );
    restoredScene.create();
    const loadMidResult = restoredScene.loadSave(JSON.parse(JSON.stringify(midSave)));
    expect(loadMidResult.ok).toBe(true);
    expect(restoredSnapshots[restoredSnapshots.length - 1].foodCount).toBe(0);
    expect(
      restoredSnapshots[restoredSnapshots.length - 1].villagers.find(
        (v) => v.id === 'villager-3',
      )?.gatheringProgress,
    ).toBeCloseTo(0.6, 2);

    for (let i = 0; i < 4; i += 1) {
      restoredScene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const harvestedSnap = restoredSnapshots[restoredSnapshots.length - 1];
    expect(harvestedSnap.foodCount).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(harvestedSnap.completedFoodTasks).toBe(1);
    expect(
      harvestedSnap.villagers.find((v) => v.id === 'villager-3')?.activity,
    ).toBe('tending-plot');

    // Repeats automatically for a second harvest without reassigning
    for (let i = 0; i < 10; i += 1) {
      restoredScene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const harvested2Snap = restoredSnapshots[restoredSnapshots.length - 1];
    expect(harvested2Snap.foodCount).toBe(DEFAULT_FOOD_HARVEST_YIELD * 2);
    expect(harvested2Snap.completedFoodTasks).toBe(2);

    // Stopping tending returns villager to idle route and reopens plot spot
    expect(restoredScene.stopTendPlotTask('villager-3').ok).toBe(true);
    for (let i = 0; i < 8; i += 1) {
      restoredScene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(restoredSnapshots[restoredSnapshots.length - 1].availableFoodWorkPositions).toBe(1);

    // Migrating a schema v1 save in the scene initializes foodCount to 0 and preserves water/stone
    const v2Clean = restoredScene.exportSave('2026-12-14T06:12:00.000Z');
    const v1Payload = {
      schemaVersion: 1,
      savedAt: v2Clean.savedAt,
      mapId: v2Clean.mapId,
      mapSize: v2Clean.mapSize,
      resources: { water: 3, stone: 5 },
      completedWaterTasks: 3,
      completedStoneTasks: 5,
      completedBuildings: 0,
      nextBuildingNumber: 1,
      placedBuildings: [],
      villagers: v2Clean.villagers.map((v) => ({
        id: v.id,
        routeIndex: v.routeIndex,
        segmentTick: v.segmentTick,
        tickCount: v.tickCount,
        activity: 'walking-route',
        activeTask: null,
        returnState: null,
      })),
    };
    const v1LoadResult = restoredScene.loadSave(v1Payload);
    expect(v1LoadResult.ok).toBe(true);
    expect(v1LoadResult.message).toMatch(/migrated from save v1/i);
    expect(v1LoadResult.summary?.food).toBe(0);
    expect(restoredSnapshots[restoredSnapshots.length - 1].foodCount).toBe(0);
    expect(restoredSnapshots[restoredSnapshots.length - 1].waterCount).toBe(3);
    expect(restoredSnapshots[restoredSnapshots.length - 1].stoneCount).toBe(5);
    void DEFAULT_FOOD_TEND_TICKS;
  });

  it('relocates the growing plot visual and keeps tending + v2 round-trip stable when loading a conflicting v1 save', () => {
    const map = createSampleMap();
    const v1Map = withoutMapProp(map, FOOD_PLOT_PROP_ID);
    const seed = createVillageSimulation(map, {
      ticksPerCell: 2,
      foodWorkTicksRequired: 6,
      initialStone: 3,
    });
    const placed = placeBuildingAt(
      v1Map,
      {
        ...seed,
        foodWorkCell: { col: 15, row: 3 },
        villagers: seed.villagers.map((entry) => ({
          ...entry,
          foodWorkConnector: null,
        })),
      },
      { col: 5, row: 12 },
    );
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      ticksPerCell: 2,
      foodWorkTicksRequired: 6,
      initialWater: 5,
    });
    scene.create();

    const v1ConflictingSave = {
      schemaVersion: 1,
      savedAt: '2026-12-13T18:30:00.000Z',
      mapId: 'sample-highland-village-16x16',
      mapSize: map.size,
      resources: { water: 2, stone: 4 },
      completedWaterTasks: 2,
      completedStoneTasks: 4,
      completedBuildings: 1,
      nextBuildingNumber: placed.placementState.nextBuildingNumber,
      placedBuildings: [
        {
          id: placed.building.id,
          kind: placed.building.kind,
          footprint: placed.building.footprint,
          status: 'completed',
          stoneCost: placed.building.stoneCost,
          workCell: placed.building.workCell,
          workTargetCell: placed.building.workTargetCell,
          workTicksCompleted: placed.building.workTicksRequired,
          workTicksRequired: placed.building.workTicksRequired,
        },
      ],
      villagers: seed.villagers.map((entry) => ({
        id: entry.id,
        routeIndex: entry.villager.routeIndex,
        segmentTick: entry.villager.segmentTick,
        tickCount: entry.villager.tickCount,
        activity: 'walking-route',
        activeTask: null,
        returnState: null,
      })),
    };

    const loadResult = scene.loadSave(v1ConflictingSave);
    expect(loadResult.ok).toBe(true);
    expect(loadResult.message).toMatch(/migrated from save v1/i);

    const latest = snapshots[snapshots.length - 1];
    expect(latest.foodPlotCell).toEqual({ col: 10, row: 13 });
    expect(latest.foodWorkCell).toEqual({ col: 9, row: 13 });
    expect(latest.placedBuildings).toHaveLength(1);
    expect(latest.foodCount).toBe(0);

    const createdGraphics = (
      scene as unknown as { createdGraphics: MockGraphics[] }
    ).createdGraphics;
    const foodPlotVisual = createdGraphics.find((g) => g.name === 'food-plot-visual');
    expect(foodPlotVisual).toBeDefined();
    expect(foodPlotVisual?.depth).toBe(
      getDepthKey(
        getFootprintAnchorWorld({ col: 10, row: 13, cols: 1, rows: 1 }),
        1,
      ),
    );

    expect(scene.assignTendPlotTask('villager-3').ok).toBe(true);
    for (let tick = 0; tick < 30; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(snapshots[snapshots.length - 1].completedFoodTasks).toBeGreaterThanOrEqual(1);
    expect(snapshots[snapshots.length - 1].foodCount).toBe(
      snapshots[snapshots.length - 1].completedFoodTasks * DEFAULT_FOOD_HARVEST_YIELD,
    );

    const v3Exported = scene.exportSave('2026-12-14T09:10:00.000Z');
    expect(v3Exported.foodPlot).toEqual({
      cell: { col: 10, row: 13 },
      workCell: { col: 9, row: 13 },
    });

    const roundTripSnapshots: MapSnapshot[] = [];
    const roundTripScene = new IsometricMapScene(
      map,
      (snapshot) => roundTripSnapshots.push(snapshot),
      { ticksPerCell: 2, foodWorkTicksRequired: 6 },
    );
    roundTripScene.create();
    const reloadV3 = roundTripScene.loadSave(JSON.parse(JSON.stringify(v3Exported)));
    expect(reloadV3.ok).toBe(true);
    const roundTripSnap = roundTripSnapshots[roundTripSnapshots.length - 1];
    expect(roundTripSnap.foodPlotCell).toEqual({ col: 10, row: 13 });
    expect(roundTripSnap.foodWorkCell).toEqual({ col: 9, row: 13 });
    expect(roundTripSnap.foodCount).toBe(snapshots[snapshots.length - 1].foodCount);
    expect(roundTripSnap.placedBuildings).toEqual(latest.placedBuildings);
  });

  it('updates restrained time-of-day lighting below map-overlay, consumes daily food at day boundaries, and re-syncs lighting on save load', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      ticksPerDay: 20,
      initialFood: 4,
    });
    scene.create();
    const latest = () => snapshots[snapshots.length - 1];

    const daylight = getDaylightGraphics(scene);
    const overlay = getOverlayGraphics(scene);
    expect(daylight.depth).toBe(2500);
    expect(daylight.depth).toBeLessThan(overlay.depth);
    expect(DAY_PHASE_LIGHTING.night.alpha).toBeLessThanOrEqual(0.28);

    // Morning starts with restrained warm morning tint
    expect(latest().day).toBe(1);
    expect(latest().dayPhase).toBe('morning');
    expect(daylight.calls.at(-1)).toMatchObject({
      method: 'fillRect',
    });
    expect(daylight.calls.at(-2)).toEqual({
      method: 'fillStyle',
      args: [DAY_PHASE_LIGHTING.morning.color, DAY_PHASE_LIGHTING.morning.alpha],
    });

    // Advance to Midday (tick 5) -> lighting overlay clears (alpha 0)
    for (let i = 0; i < 5; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().dayPhase).toBe('midday');
    expect(daylight.calls.at(-1)).toEqual({ method: 'clear', args: [] });

    // Advance to Evening (tick 10) -> warm amber tint
    for (let i = 0; i < 5; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().dayPhase).toBe('evening');
    expect(daylight.calls.at(-2)).toEqual({
      method: 'fillStyle',
      args: [DAY_PHASE_LIGHTING.evening.color, DAY_PHASE_LIGHTING.evening.alpha],
    });

    // Advance to Night (tick 15) -> restrained cool twilight tint
    for (let i = 0; i < 5; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().dayPhase).toBe('night');
    expect(daylight.calls.at(-2)).toEqual({
      method: 'fillStyle',
      args: [DAY_PHASE_LIGHTING.night.color, DAY_PHASE_LIGHTING.night.alpha],
    });

    const nightSave = scene.exportSave('2026-12-14T11:30:00.000Z');

    // Cross Day 1 -> Day 2 boundary (tick 20) -> consumes 3 food (4 -> 1), Morning tint returns
    for (let i = 0; i < 5; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().day).toBe(2);
    expect(latest().dayPhase).toBe('morning');
    expect(latest().foodCount).toBe(1);
    expect(latest().lastDailyUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 1,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 0,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    // Cross Day 2 -> Day 3 boundary with 1 food -> partial shortage (1 -> 0, short 2)
    for (let i = 0; i < 20; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().day).toBe(3);
    expect(latest().foodCount).toBe(0);
    expect(latest().lastDailyUpkeep).toEqual({
      day: 3,
      villagersFed: 3,
      required: 3,
      consumed: 1,
      shortage: 2,
      remainingFood: 0,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 0,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    // Loading the saved Night state immediately restores Night lighting, Day 1, and 4 food
    const loadedNight = scene.loadSave(JSON.parse(JSON.stringify(nightSave)));
    expect(loadedNight.ok).toBe(true);
    expect(loadedNight.message).toMatch(/Day 1 · Night/);
    expect(latest().day).toBe(1);
    expect(latest().dayPhase).toBe('night');
    expect(latest().foodCount).toBe(4);
    expect(daylight.calls.at(-2)).toEqual({
      method: 'fillStyle',
      args: [DAY_PHASE_LIGHTING.night.color, DAY_PHASE_LIGHTING.night.alpha],
    });

    // Migrating a schema v2 save in the scene preserves food and reports v2 migration
    const v2Save: Record<string, unknown> = {
      ...nightSave,
      schemaVersion: 2,
      villagers: nightSave.villagers.map(
        ({ workSubTick: _sub, homeCell: _home, ...rest }) => {
          void _sub;
          void _home;
          return rest;
        },
      ),
    };
    delete v2Save.dayCycle;
    delete v2Save.firstChapter;
    delete v2Save.nextCompletedSequence;
    delete v2Save.arrivedFamilies;
    delete v2Save.fieldStates;
    delete v2Save.secondChapter;
    const loadedV2 = scene.loadSave(v2Save);
    expect(loadedV2.ok).toBe(true);
    expect(loadedV2.message).toMatch(/migrated from save v2/i);
    expect(latest().day).toBe(1);
    expect(latest().dayPhase).toBe('morning');
    expect(latest().foodCount).toBe(4);
  });

  it('tracks guided chapter progression, skip/resume, full completion into sandbox, v4 save/load, and v3 migration in scene snapshots', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 140,
    });
    scene.create();
    const latest = () => snapshots[snapshots.length - 1];

    // Initial state starts on Step 1
    expect(latest().firstChapter.mode).toBe('active');
    expect(latest().firstChapter.activeStepId).toBe('select-villager');
    expect(latest().firstChapter.completedCount).toBe(0);

    // Selecting a villager advances to gather-water
    scene.selectVillager('villager-1');
    expect(latest().firstChapter.villagerSelected).toBe(true);
    expect(latest().firstChapter.activeStepId).toBe('gather-water');
    expect(latest().firstChapter.completedCount).toBe(1);

    // Skip and save skipped preference, then restore via loadSave
    scene.skipFirstChapter();
    expect(latest().firstChapter.mode).toBe('skipped');
    expect(latest().firstChapter.activeStepId).toBeNull();
    const skippedSave = JSON.parse(
      JSON.stringify(scene.exportSave('2026-12-15T01:10:00.000Z')),
    ) as unknown;

    // Resume back into active chapter
    scene.resumeFirstChapter();
    expect(latest().firstChapter.mode).toBe('active');
    expect(latest().firstChapter.activeStepId).toBe('gather-water');

    // Reloading skipped save restores skipped preference cleanly
    const loadedSkipped = scene.loadSave(skippedSave);
    expect(loadedSkipped.ok).toBe(true);
    expect(loadedSkipped.message).toMatch(/Guide: Skipped/);
    expect(latest().firstChapter.mode).toBe('skipped');

    // Resume and play through all 7 goals (one stone order repeats to 3 stone)
    scene.resumeFirstChapter();
    expect(scene.assignGatherWaterTask('villager-1').ok).toBe(true);
    expect(scene.assignGatherStoneTask('villager-2').ok).toBe(true);
    for (let i = 0; i < 120 && latest().stoneCount < 3; i += 1) {
      scene.update(0, SIMULATION_TICK_MS);
    }
    expect(scene.assignTendPlotTask('villager-3').ok).toBe(true);
    for (let i = 0; i < 100 && latest().foodCount < 4; i += 1) {
      scene.update(0, SIMULATION_TICK_MS);
    }
    expect(scene.stopTendPlotTask('villager-3').ok).toBe(true);

    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(scene.confirmPlacement().ok).toBe(true);
    expect(
      scene.assignConstructBuildingTask('villager-2', 'placeholder-building-1').ok,
    ).toBe(true);
    for (let i = 0; i < 80 && latest().completedBuildingCount < 1; i += 1) {
      scene.update(0, SIMULATION_TICK_MS);
    }

    // Still on Day 1: active step is daily-food-cycle
    expect(latest().firstChapter.mode).toBe('active');
    expect(latest().firstChapter.activeStepId).toBe('daily-food-cycle');

    // Advance across Day 1 -> Day 2 boundary -> chapter completes on Day 2
    while (latest().day < 2) {
      scene.update(0, SIMULATION_TICK_MS);
    }
    expect(latest().firstChapter.mode).toBe('completed');
    expect(latest().firstChapter.completedOnDay).toBe(2);
    expect(latest().firstChapter.completedCount).toBe(7);

    // Export v5 completed save and verify legacy v3/v4 migration in scene.loadSave
    expect(latest().constructionSites[0].label).toBe('Highland House #1');
    expect(latest().placedBuildings[0].label).toBe('Highland House (2×2)');
    expect(latest().placedBuildings[0].kind).toBe('placeholder-structure');
    expect(latest().placedBuildings[0].id).toBe('placeholder-building-1');

    const completedV6Save = JSON.parse(
      JSON.stringify(scene.exportSave('2026-12-15T01:20:00.000Z')),
    ) as Record<string, unknown>;
    const legacyVillagers = (completedV6Save.villagers as Array<Record<string, unknown>>).map(
      ({ workSubTick: _sub, homeCell: _home, ...rest }) => {
        void _sub;
        void _home;
        return rest;
      },
    );
    const rawDayCycle = completedV6Save.dayCycle as Record<string, unknown>;
    const rawUpkeep = rawDayCycle.lastUpkeep as Record<string, unknown> | null;
    const legacyDayCycle: Record<string, unknown> = {
      day: rawDayCycle.day,
      tickInDay: rawDayCycle.tickInDay,
      ticksPerDay: rawDayCycle.ticksPerDay,
      lastUpkeep: rawUpkeep
        ? {
            day: rawUpkeep.day,
            required: rawUpkeep.required,
            consumed: rawUpkeep.consumed,
            shortage: rawUpkeep.shortage,
            remainingFood: rawUpkeep.remainingFood,
          }
        : null,
    };
    const legacyV3Save: Record<string, unknown> = {
      ...completedV6Save,
      schemaVersion: 3,
      dayCycle: legacyDayCycle,
      villagers: legacyVillagers,
    };
    delete legacyV3Save.firstChapter;
    delete legacyV3Save.nextCompletedSequence;
    delete legacyV3Save.arrivedFamilies;
    delete legacyV3Save.fieldStates;
    delete legacyV3Save.secondChapter;

    const loadedV3 = scene.loadSave(legacyV3Save);
    expect(loadedV3.ok).toBe(true);
    expect(loadedV3.message).toMatch(/Guide: Complete/);
    expect(loadedV3.message).toMatch(/migrated from save v3/i);
    expect(latest().firstChapter.mode).toBe('completed');

    const legacyV4Save: Record<string, unknown> = {
      ...completedV6Save,
      schemaVersion: 4,
      dayCycle: legacyDayCycle,
      villagers: legacyVillagers,
      firstChapter: {
        mode: 'completed',
        villagerSelected: true,
        completedOnDay: 2,
      },
    };
    delete legacyV4Save.nextCompletedSequence;
    delete legacyV4Save.arrivedFamilies;
    delete legacyV4Save.fieldStates;
    delete legacyV4Save.secondChapter;
    const loadedV4 = scene.loadSave(legacyV4Save);
    expect(loadedV4.ok).toBe(true);
    expect(loadedV4.message).toMatch(/Guide: Complete/);
    expect(loadedV4.message).toMatch(/migrated from save v4/i);
    expect(latest().firstChapter.completedOnDay).toBe(2);

    const legacyV5Save: Record<string, unknown> = {
      ...completedV6Save,
      schemaVersion: 5,
      dayCycle: legacyDayCycle,
      villagers: legacyVillagers,
    };
    delete legacyV5Save.nextCompletedSequence;
    delete legacyV5Save.arrivedFamilies;
    delete legacyV5Save.fieldStates;
    delete legacyV5Save.secondChapter;
    const loadedV5 = scene.loadSave(legacyV5Save);
    expect(loadedV5.ok).toBe(true);
    expect(loadedV5.message).toMatch(/migrated from save v5/i);
    expect(latest().firstChapter.completedOnDay).toBe(2);

    const loadedV6 = scene.loadSave(completedV6Save);
    expect(loadedV6.ok).toBe(true);
    expect(loadedV6.message).toMatch(/Guide: Complete/);
    expect(latest().firstChapter.completedOnDay).toBe(2);
  });

  it('preloads all approved WebP village assets with expected keys and URLs', () => {
    const map = createSampleMap();
    const scene = new IsometricMapScene(map, () => {});

    scene.preload();

    const queued = getLoadedImages(scene);
    expect(queued).toHaveLength(16);
    expect(queued.map((entry) => entry.key)).toEqual([
      'villager-1',
      'villager-2',
      'villager-3',
      'dwelling-completed',
      'dwelling-construction',
      'cultivated-plot',
      'village-ground',
      'outer-land',
      'terrace-walls',
      'tree-juniper-a',
      'tree-juniper-b',
      'tree-olive',
      'boulder',
      'grain-store',
      'village-well',
      'rain-cistern',
    ]);
    for (const entry of queued) {
      expect(entry.url).toMatch(/assets\/village\/[a-z0-9-]+\.webp$/);
    }
  });

  it('renders approved sprites for villagers, highland dwellings, and cultivated plot with HUD cues preserved', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (s) => snapshots.push(s), {
      ticksPerCell: 2,
      workTicksRequired: 4,
    });
    enableLoadedVillageTextures(scene);

    scene.create();

    const images = getCreatedImages(scene);
    const v1Sprite = images.find((img) => img.name === 'villager-sprite-villager-1');
    const v2Sprite = images.find((img) => img.name === 'villager-sprite-villager-2');
    const v3Sprite = images.find((img) => img.name === 'villager-sprite-villager-3');
    expect(v1Sprite?.texture.key).toBe('villager-1');
    expect(v2Sprite?.texture.key).toBe('villager-2');
    expect(v3Sprite?.texture.key).toBe('villager-3');
    expect(v1Sprite?.originX).toBeCloseTo(0.504, 3);
    expect(v1Sprite?.originY).toBeCloseTo(0.895, 3);
    expect(v1Sprite?.displayWidth).toBe(54);
    expect(v1Sprite?.displayHeight).toBe(54);
    expect(v1Sprite?.flipX).toBe(false);
    expect(v2Sprite?.flipX).toBe(true);
    expect(v3Sprite?.flipX).toBe(true);

    // Selection ring and progress bar still draw into villager-visual Graphics
    scene.selectVillager('villager-1');
    expect(scene.assignGatherWaterTask('villager-1').ok).toBe(true);
    for (
      let i = 0;
      i < 40 &&
      snapshots[snapshots.length - 1]?.villagers.find((v) => v.id === 'villager-1')
        ?.activity !== 'gathering-water';
      i += 1
    ) {
      scene.update(0, SIMULATION_TICK_MS);
    }
    const v1Hud = getVillagerGraphics(scene, 'villager-1');
    expect(
      v1Hud.calls.some(
        (c) => c.method === 'strokeEllipse' && c.args[2] === 34 && c.args[3] === 17,
      ),
    ).toBe(true);
    expect(
      v1Hud.calls.some((c) => c.method === 'strokeRect' && c.args[2] === 28),
    ).toBe(true);

    // Sample-map dwellings and cultivated plot use approved sprites
    const houseWest = images.find((img) => img.name === 'prop-sprite-house-north-west');
    const houseEast = images.find((img) => img.name === 'prop-sprite-house-north-east');
    const plotSprite = images.find((img) => img.name === 'food-plot-sprite');
    expect(houseWest?.texture.key).toBe('dwelling-completed');
    expect(houseEast?.texture.key).toBe('dwelling-completed');
    expect(houseWest?.displayWidth).toBe(376);
    expect(plotSprite?.texture.key).toBe('cultivated-plot');
    expect(plotSprite?.displayWidth).toBe(136);
  });

  it('renders unfinished construction sprites with progress bar and swaps to completed dwelling upon completion', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (s) => snapshots.push(s), {
      ticksPerCell: 2,
      stoneWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
    });
    enableLoadedVillageTextures(scene);
    scene.create();

    const latest = () => snapshots[snapshots.length - 1];
    expect(scene.assignGatherStoneTask('villager-2').ok).toBe(true);
    for (let i = 0; i < 120 && latest().stoneCount < 3; i += 1) {
      scene.update(0, SIMULATION_TICK_MS);
    }

    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(scene.confirmPlacement().ok).toBe(true);

    const images = getCreatedImages(scene);
    const siteSprite = images.find(
      (img) => img.name === 'placed-building-sprite-placeholder-building-1',
    );
    expect(siteSprite?.texture.key).toBe('dwelling-construction');
    expect(siteSprite?.displayWidth).toBe(276);

    const siteGraphics = getPlacedBuildingGraphics(scene, 'placeholder-building-1');
    expect(
      siteGraphics.calls.some((c) => c.method === 'strokeRect' && c.args[2] === 52),
    ).toBe(true);

    expect(
      scene.assignConstructBuildingTask('villager-2', 'placeholder-building-1').ok,
    ).toBe(true);
    for (let i = 0; i < 80 && latest().completedBuildingCount < 1; i += 1) {
      scene.update(0, SIMULATION_TICK_MS);
    }

    expect(siteSprite?.texture.key).toBe('dwelling-completed');
    expect(siteSprite?.displayWidth).toBe(376);
  });

  it('destroys and rebuilds sprite visuals cleanly across loadSave and scene shutdown', () => {
    const map = createSampleMap();
    const scene = new IsometricMapScene(map, () => {});
    enableLoadedVillageTextures(scene);
    scene.create();

    const save = JSON.parse(
      JSON.stringify(scene.exportSave('2026-12-15T15:10:00.000Z')),
    ) as unknown;
    const beforeLoad = [...getCreatedImages(scene)];
    const loadResult = scene.loadSave(save);
    expect(loadResult.ok).toBe(true);

    const oldPlot = beforeLoad.find((img) => img.name === 'food-plot-sprite');
    expect(oldPlot?.destroyed).toBe(true);

    const afterLoadActive = getCreatedImages(scene).filter((img) => !img.destroyed);
    expect(
      afterLoadActive.filter((img) => img.name.startsWith('villager-sprite-')),
    ).toHaveLength(3);
    expect(
      afterLoadActive.filter((img) => img.name === 'food-plot-sprite'),
    ).toHaveLength(1);

    (scene.events as unknown as { emit: (ev: string) => void }).emit('shutdown');
    expect(getCreatedImages(scene).every((img) => img.destroyed)).toBe(true);
  });

  it('renders the painted ground, every wall piece, and each landmark at its approved size', () => {
    const scene = new IsometricMapScene(createSampleMap(), () => {});
    enableLoadedVillageTextures(scene);
    scene.create();

    const images = getCreatedImages(scene);
    const byName = (name: string) => images.find((img) => img.name === name);

    const ground = byName('village-ground-sprite');
    expect([ground?.x, ground?.y]).toEqual([0, 480]);
    expect([ground?.displayWidth, ground?.displayHeight]).toEqual([2048, 1024]);

    const walls = images.filter((img) => img.name.startsWith('terrace-wall-'));
    expect(walls).toHaveLength(24);
    for (const wall of walls) {
      expect(wall.depth).toBe(getDepthKey({ x: wall.x, y: wall.y }, 0));
    }
    expect(byName('terrace-wall-6-4')?.frame).toBe(10);
    expect(byName('terrace-wall-1-11')?.frame).toBe(5);

    const shown = Object.fromEntries(
      images
        .filter((img) => img.name.startsWith('prop-sprite-'))
        .map((img) => [img.name.slice(12), [img.texture.key, img.displayWidth]]),
    );
    expect(shown).toEqual({
      'house-north-west': ['dwelling-completed', 376],
      'house-north-east': ['dwelling-completed', 376],
      'granary-south-west': ['grain-store', 145],
      'village-well': ['village-well', 150],
      'tree-upper-west': ['tree-juniper-a', 205],
      'tree-upper-east': ['tree-olive', 200],
      'tree-lower-west': ['tree-olive', 200],
      'tree-lower-east': ['tree-juniper-b', 200],
      'boulder-upper': ['boulder', 150],
      'boulder-lower': ['boulder', 130],
    });
  });

  it.each(VILLAGE_ASSET_SPECS.map((spec) => spec.key))(
    'uses only the drawn fallback for %s when that picture is missing',
    (missingKey) => {
      const create = (missing: string | null) => {
        const scene = new IsometricMapScene(createSampleMap(), () => {});
        enableLoadedVillageTextures(scene);
        if (missing) {
          (
            scene as unknown as { loadedTextureKeys: Set<string> }
          ).loadedTextureKeys.delete(missing);
        }
        scene.create();
        scene.update(0, SIMULATION_TICK_MS);
        return getCreatedImages(scene).map((img) => `${img.name}:${img.texture.key}`);
      };

      const complete = create(null);
      expect(create(missingKey)).toEqual(
        complete.filter(
          (entry) =>
            !entry.endsWith(`:${missingKey}`) &&
            // Scenery needs land to stand on.
            !(missingKey === 'outer-land' && entry.startsWith('surrounding-')),
        ),
      );
    },
  );

  it('lets the camera move past the village edge and fills large windows with land', () => {
    let snapshot: MapSnapshot | null = null;
    const scene = new IsometricMapScene(createSampleMap(), (next) => {
      snapshot = next;
    });
    scene.create();
    const latest = () => snapshot as unknown as MapSnapshot;
    const cam = (
      scene as unknown as {
        cameras: { main: { scrollX: number; width: number; zoom: number } };
      }
    ).cameras.main;

    expect(latest().minZoom).toBe(0.45);
    for (let i = 0; i < 20; i += 1) scene.panDirection('right');
    const rightEdge = cam.scrollX + cam.width / 2 + cam.width / 2 / cam.zoom;
    expect(rightEdge).toBeCloseTo(1024 + 420 / cam.zoom);

    (
      scene as unknown as {
        scale: { emit: (event: string, size: { width: number; height: number }) => void };
      }
    ).scale.emit('resize', { width: 3840, height: 2160 });
    expect(latest().minZoom).toBeGreaterThan(0.8);
    for (let i = 0; i < 20; i += 1) scene.zoomOut();
    expect(latest().zoom).toBe(latest().minZoom);
  });

  it('fades a tree to half strength only while a villager is behind it', () => {
    const scene = new IsometricMapScene(createSampleMap(), () => {});
    enableLoadedVillageTextures(scene);
    scene.create();
    const tree = getCreatedImages(scene).find(
      (img) => img.name === 'prop-sprite-tree-upper-east',
    );
    const internals = scene as unknown as {
      simulation: ReturnType<typeof createVillageSimulation>;
      updateTreeFade: (deltaMs: number) => void;
    };
    const standAt = (col: number, row: number) => {
      const [first, ...others] = internals.simulation.villagers;
      internals.simulation = {
        ...internals.simulation,
        villagers: [
          { ...first, villager: { ...first.villager, position: { col, row } } },
          ...others,
        ],
      };
    };

    standAt(11, 1);
    internals.updateTreeFade(100);
    expect(tree?.alpha).toBeCloseTo(0.75);
    internals.updateTreeFade(1000);
    expect(tree?.alpha).toBe(0.5);

    standAt(13, 3);
    internals.updateTreeFade(1000);
    expect(tree?.alpha).toBe(1);
  });

  it('shows the finished rain cistern as a picture, or drawn when that picture is missing', () => {
    const createWithCistern = (hasPicture: boolean) => {
      const scene = new IsometricMapScene(createSampleMap(), () => {});
      enableLoadedVillageTextures(scene);
      if (!hasPicture) {
        (
          scene as unknown as { loadedTextureKeys: Set<string> }
        ).loadedTextureKeys.delete('rain-cistern');
      }
      scene.create();
      const internals = scene as unknown as {
        simulation: ReturnType<typeof createVillageSimulation>;
        syncPlacedBuildingVisuals: () => void;
      };
      internals.simulation = {
        ...internals.simulation,
        resources: { ...internals.simulation.resources, stone: 4 },
      };
      scene.enterPlacementMode({ col: 10, row: 10 }, 'rain-cistern');
      expect(scene.confirmPlacement().ok).toBe(true);
      const { buildingPlacement } = internals.simulation;
      const [site] = buildingPlacement.placedBuildings;
      const findSprite = () =>
        getCreatedImages(scene).find(
          (img) => img.name === `placed-building-sprite-${site.id}`,
        );
      expect(findSprite()).toBeUndefined();

      internals.simulation = {
        ...internals.simulation,
        buildingPlacement: {
          ...buildingPlacement,
          placedBuildings: [{ ...site, status: 'completed' }],
        },
      };
      internals.syncPlacedBuildingVisuals();
      return { sprite: findSprite(), graphics: getPlacedBuildingGraphics(scene, site.id) };
    };

    const painted = createWithCistern(true);
    expect(painted.sprite?.texture.key).toBe('rain-cistern');
    expect(painted.sprite?.displayWidth).toBe(118);

    const drawn = createWithCistern(false);
    expect(drawn.sprite).toBeUndefined();
    expect(
      drawn.graphics.calls.some((c) => c.method === 'fillEllipse' && c.args[2] === 42),
    ).toBe(true);
  });
});

describe('IsometricMapScene Village View mode integration', () => {
  it('keeps simulation running, preserves selection and camera state, allows pan/zoom, and blocks tap selection and hover', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      initialStone: 3,
      initialWater: 2,
    });
    scene.create();

    const cam = (
      scene as unknown as {
        cameras: {
          main: {
            scrollX: number;
            scrollY: number;
            zoom: number;
            width: number;
            height: number;
          };
        };
      }
    ).cameras.main;
    const inputEmitter = (
      scene as unknown as {
        input: {
          emit: (event: string, ...args: unknown[]) => void;
          listenerCount?: (event: string) => number;
        };
      }
    ).input;
    const latest = () => snapshots[snapshots.length - 1];

    // Select Villager 1 and assign water gathering before entering Village View
    scene.selectVillager('villager-1');
    expect(scene.assignGatherWaterTask().ok).toBe(true);
    const beforeEnterCam = {
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
      zoom: cam.zoom,
    };
    const beforeEnterCell = latest().selectedCell;

    const visual1 = getVillagerGraphics(scene, 'villager-1');
    const overlay = getOverlayGraphics(scene);

    // Enter Village View -> no camera jump, overlays cleared, selection ring hidden, villager still selected internally
    scene.setVillageViewMode(true);
    expect({ scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom }).toEqual(
      beforeEnterCam,
    );
    const lastOverlayClear = overlay.calls.map((c) => c.method).lastIndexOf('clear');
    expect(overlay.calls.slice(lastOverlayClear + 1)).toHaveLength(0);
    const lastV1Clear = visual1.calls.map((c) => c.method).lastIndexOf('clear');
    expect(
      visual1.calls
        .slice(lastV1Clear + 1)
        .some((c) => c.method === 'strokeEllipse' && c.args[2] === 34),
    ).toBe(false);

    // Simulation ticks advance normally during Village View
    const startX = visual1.x;
    const startY = visual1.y;
    for (let tick = 0; tick < 2 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(visual1.x !== startX || visual1.y !== startY).toBe(true);
    expect(latest().tickInDay).toBeGreaterThan(0);

    // Hover does not highlight tiles or set hoveredCell
    const hoverScreen = gridToScreen(
      { col: 9, row: 9 },
      {
        scrollX: cam.scrollX,
        scrollY: cam.scrollY,
        zoom: cam.zoom,
        viewportWidth: cam.width,
        viewportHeight: cam.height,
      },
    );
    inputEmitter.emit('pointermove', {
      id: 0,
      x: hoverScreen.x,
      y: hoverScreen.y,
      isDown: false,
      wasTouch: false,
    });
    expect(latest().hoveredCell).toBeNull();

    // Tap on empty tile or another villager does not change selection
    const v2Screen = gridToScreen(latest().villagers[1].currentCell, {
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
      zoom: cam.zoom,
      viewportWidth: cam.width,
      viewportHeight: cam.height,
    });
    inputEmitter.emit('pointerdown', {
      id: 1,
      x: v2Screen.x,
      y: v2Screen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 1,
      x: v2Screen.x,
      y: v2Screen.y,
      isDown: false,
      wasCanceled: false,
    });
    expect(latest().selectedVillagerId).toBe('villager-1');
    expect(latest().selectedCell).toEqual(beforeEnterCell);

    // Drag pan continues working in Village View
    inputEmitter.emit('pointerdown', {
      id: 2,
      x: 400,
      y: 250,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointermove', {
      id: 2,
      x: 320,
      y: 210,
      isDown: true,
      wasTouch: false,
    });
    inputEmitter.emit('pointerup', {
      id: 2,
      x: 320,
      y: 210,
      isDown: false,
      wasCanceled: false,
    });
    const afterDragCam = { scrollX: cam.scrollX, scrollY: cam.scrollY };
    expect(
      afterDragCam.scrollX !== beforeEnterCam.scrollX ||
        afterDragCam.scrollY !== beforeEnterCam.scrollY,
    ).toBe(true);

    // Wheel zoom continues working in Village View
    inputEmitter.emit(
      'wheel',
      { x: 480, y: 270 },
      [],
      0,
      -100,
    );
    expect(cam.zoom).toBeGreaterThan(beforeEnterCam.zoom);

    // Two-finger pinch zoom continues working in Village View
    const afterWheelZoom = cam.zoom;
    inputEmitter.emit('pointerdown', { id: 10, x: 420, y: 270, isDown: true, wasCanceled: false });
    inputEmitter.emit('pointerdown', { id: 11, x: 540, y: 270, isDown: true, wasCanceled: false });
    inputEmitter.emit('pointermove', { id: 11, x: 600, y: 270, isDown: true, wasTouch: true });
    inputEmitter.emit('pointerup', { id: 11, x: 600, y: 270, isDown: false, wasCanceled: false });
    inputEmitter.emit('pointerup', { id: 10, x: 420, y: 270, isDown: false, wasCanceled: false });
    expect(cam.zoom).toBeGreaterThan(afterWheelZoom);

    const exploredCam = {
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
      zoom: cam.zoom,
    };

    // Exit Village View -> exact explored camera and selection preserved, selection ring and overlay restored
    scene.setVillageViewMode(false);
    expect({ scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom }).toEqual(
      exploredCam,
    );
    expect(latest().selectedVillagerId).toBe('villager-1');
    const restoredV1Clear = visual1.calls.map((c) => c.method).lastIndexOf('clear');
    expect(
      visual1.calls
        .slice(restoredV1Clear + 1)
        .some((c) => c.method === 'strokeEllipse' && c.args[2] === 34),
    ).toBe(true);
    const restoredOverlayClear = overlay.calls.map((c) => c.method).lastIndexOf('clear');
    expect(overlay.calls.slice(restoredOverlayClear + 1).length).toBeGreaterThan(0);

    // Tap selection works again after exiting Village View
    const emptyTileScreen = gridToScreen(
      { col: 10, row: 10 },
      {
        scrollX: cam.scrollX,
        scrollY: cam.scrollY,
        zoom: cam.zoom,
        viewportWidth: cam.width,
        viewportHeight: cam.height,
      },
    );
    inputEmitter.emit('pointerdown', {
      id: 20,
      x: emptyTileScreen.x,
      y: emptyTileScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 20,
      x: emptyTileScreen.x,
      y: emptyTileScreen.y,
      isDown: false,
      wasCanceled: false,
    });
    expect(latest().selectedVillagerId).toBeNull();
    expect(latest().selectedCell).toEqual({ col: 10, row: 10 });
  });

  it('defers Village View while placement mode is active and stays stable across repeated toggles', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      initialStone: 3,
    });
    scene.create();
    const latest = () => snapshots[snapshots.length - 1];
    const overlay = getOverlayGraphics(scene);

    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(latest().placementActive).toBe(true);

    // Calling setVillageViewMode(true) while placing does nothing
    scene.setVillageViewMode(true);
    expect(latest().placementActive).toBe(true);
    const lastClear = overlay.calls.map((c) => c.method).lastIndexOf('clear');
    expect(overlay.calls.slice(lastClear + 1).length).toBeGreaterThan(0);

    // Exit placement mode and repeat toggle 10 times cleanly
    scene.exitPlacementMode();
    expect(latest().placementActive).toBe(false);
    scene.selectVillager('villager-3');

    const cam = (
      scene as unknown as {
        cameras: { main: { scrollX: number; scrollY: number; zoom: number } };
      }
    ).cameras.main;
    const stableCam = { scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom };

    for (let i = 0; i < 10; i += 1) {
      scene.setVillageViewMode(true);
      scene.setVillageViewMode(true); // idempotent
      scene.setVillageViewMode(false);
      scene.setVillageViewMode(false); // idempotent
    }

    expect({ scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom }).toEqual(
      stableCam,
    );
    expect(latest().selectedVillagerId).toBe('villager-3');
  });

  it('hides overhead progress bars and warning badges for selected and unselected villagers and construction sites, then restores them immediately on exit', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
      initialStone: 3,
      initialWater: 0,
    });
    enableLoadedVillageTextures(scene);
    scene.create();
    const latest = () => snapshots[snapshots.length - 1];

    // Assign Villager 2 (unselected) to gather stone and Villager 3 to tend plot (0 water -> waiting-for-water)
    expect(scene.assignGatherStoneTask('villager-2').ok).toBe(true);
    expect(scene.assignTendPlotTask('villager-3').ok).toBe(true);

    // Place a construction site so its overhead progress bar is also rendered
    scene.enterPlacementMode({ col: 10, row: 8 });
    expect(scene.confirmPlacement().ok).toBe(true);

    // Advance until Villager 2 is gathering stone and Villager 3 is waiting for water
    let step = 0;
    while (
      (latest().villagers.find((v) => v.id === 'villager-2')?.activity !== 'gathering-stone' ||
        latest().villagers.find((v) => v.id === 'villager-3')?.activity !== 'waiting-for-water') &&
      step < 20 * DEFAULT_TICKS_PER_CELL
    ) {
      scene.update(step * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      step += 1;
    }
    // Select Villager 1 and send to gather water; stop right when Villager 1 arrives so Villager 3 stays waiting
    scene.selectVillager('villager-1');
    expect(scene.assignGatherWaterTask('villager-1').ok).toBe(true);
    let waterStep = 0;
    while (
      latest().villagers.find((v) => v.id === 'villager-1')?.activity !== 'gathering-water' &&
      waterStep < 15 * DEFAULT_TICKS_PER_CELL
    ) {
      scene.update(waterStep * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      waterStep += 1;
    }
    expect(latest().villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'gathering-water',
    );
    expect(latest().villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-stone',
    );
    expect(latest().villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'waiting-for-water',
    );

    const visual1 = getVillagerGraphics(scene, 'villager-1');
    const visual2 = getVillagerGraphics(scene, 'villager-2');
    const visual3 = getVillagerGraphics(scene, 'villager-3');
    const siteGraphics = getPlacedBuildingGraphics(scene, 'placeholder-building-1');

    const callsSinceLastClear = (g: MockGraphics) => {
      const idx = g.calls.map((c) => c.method).lastIndexOf('clear');
      return g.calls.slice(idx + 1);
    };
    const hasProgressBar = (g: MockGraphics, width: number, height: number) =>
      callsSinceLastClear(g).some(
        (c) => c.method === 'strokeRect' && c.args[2] === width && c.args[3] === height,
      );
    const hasWarningBadge = (g: MockGraphics) =>
      callsSinceLastClear(g).some((c) => c.method === 'strokeCircle' && c.args[2] === 7);

    // Before Village View: overhead bars and warning badge are visible
    expect(hasProgressBar(visual1, 28, 5)).toBe(true);
    expect(hasProgressBar(visual2, 28, 5)).toBe(true);
    expect(hasWarningBadge(visual3)).toBe(true);
    expect(hasProgressBar(siteGraphics, 52, 6)).toBe(true);

    // Enter Village View -> immediate refresh hides all overhead bars and warning badges
    scene.setVillageViewMode(true);
    expect(hasProgressBar(visual1, 28, 5)).toBe(false);
    expect(hasProgressBar(visual2, 28, 5)).toBe(false);
    expect(hasWarningBadge(visual3)).toBe(false);
    expect(hasProgressBar(siteGraphics, 52, 6)).toBe(false);

    // Sprites remain intact and active villagers keep working
    expect(
      getCreatedImages(scene).some((img) => img.name === 'villager-sprite-villager-1' && !img.destroyed),
    ).toBe(true);
    expect(
      getCreatedImages(scene).some((img) => img.name === 'villager-sprite-villager-2' && !img.destroyed),
    ).toBe(true);
    expect(
      getCreatedImages(scene).some((img) => img.name === 'villager-sprite-villager-3' && !img.destroyed),
    ).toBe(true);

    // Exit Village View -> immediate refresh restores bars & warning badge for both selected and unselected villagers
    scene.setVillageViewMode(false);
    expect(hasProgressBar(visual1, 28, 5)).toBe(true);
    expect(hasProgressBar(visual2, 28, 5)).toBe(true);
    expect(hasWarningBadge(visual3)).toBe(true);
    expect(hasProgressBar(siteGraphics, 52, 6)).toBe(true);
  });

  it('preserves Village View mode requested before scene create() finishes during startup loading', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    // React synchronization effect requests Village View before Phaser create() runs
    scene.setVillageViewMode(true);
    scene.create();

    const overlay = getOverlayGraphics(scene);
    const lastOverlayClear = overlay.calls.map((c) => c.method).lastIndexOf('clear');
    expect(overlay.calls.slice(lastOverlayClear + 1)).toHaveLength(0);

    // Pointer taps stay ignored immediately after startup in Village View
    const cam = (
      scene as unknown as {
        cameras: {
          main: {
            scrollX: number;
            scrollY: number;
            zoom: number;
            width: number;
            height: number;
          };
        };
      }
    ).cameras.main;
    const inputEmitter = (
      scene as unknown as {
        input: { emit: (event: string, ...args: unknown[]) => void };
      }
    ).input;
    const tileScreen = gridToScreen(
      { col: 10, row: 10 },
      {
        scrollX: cam.scrollX,
        scrollY: cam.scrollY,
        zoom: cam.zoom,
        viewportWidth: cam.width,
        viewportHeight: cam.height,
      },
    );
    const beforeCell = snapshots[snapshots.length - 1].selectedCell;
    inputEmitter.emit('pointerdown', {
      id: 1,
      x: tileScreen.x,
      y: tileScreen.y,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 1,
      x: tileScreen.x,
      y: tileScreen.y,
      isDown: false,
      wasCanceled: false,
    });
    expect(snapshots[snapshots.length - 1].selectedCell).toEqual(beforeCell);

    // Exiting Village View immediately restores the overlay and tap selection
    scene.setVillageViewMode(false);
    const restoredClear = overlay.calls.map((c) => c.method).lastIndexOf('clear');
    expect(overlay.calls.slice(restoredClear + 1).length).toBeGreaterThan(0);
  });
});

describe('environmental motion integration', () => {
  function enableWebGLRope(scene: IsometricMapScene): void {
    (
      scene as unknown as {
        sys: { game: { renderer: { type: number } } };
      }
    ).sys.game.renderer.type = 2;
  }

  function getCreatedRopes(scene: IsometricMapScene): MockRope[] {
    return (scene as unknown as { createdRopes: MockRope[] }).createdRopes;
  }

  function installMediaQueryStub(initialMatches: boolean) {
    let matches = initialMatches;
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const addEventListener = vi.fn(
      (_type: string, cb: (event: { matches: boolean }) => void) => {
        listeners.add(cb);
      },
    );
    const removeEventListener = vi.fn(
      (_type: string, cb: (event: { matches: boolean }) => void) => {
        listeners.delete(cb);
      },
    );
    const originalWindow = globalThis.window;
    const stubWindow = {
      matchMedia: () => ({
        get matches() {
          return matches;
        },
        addEventListener,
        removeEventListener,
      }),
    };
    Object.defineProperty(globalThis, 'window', {
      value: stubWindow,
      configurable: true,
      writable: true,
    });
    return {
      listenerCount: () => listeners.size,
      addEventListener,
      removeEventListener,
      setMatches(next: boolean) {
        matches = next;
        for (const cb of [...listeners]) {
          cb({ matches: next });
        }
      },
      restore() {
        Object.defineProperty(globalThis, 'window', {
          value: originalWindow,
          configurable: true,
          writable: true,
        });
      },
    };
  }

  function installDocumentStub(initialHidden: boolean) {
    let hidden = initialHidden;
    const listeners = new Set<() => void>();
    const addEventListener = vi.fn((_type: string, cb: () => void) => {
      listeners.add(cb);
    });
    const removeEventListener = vi.fn((_type: string, cb: () => void) => {
      listeners.delete(cb);
    });
    const originalDocument = globalThis.document;
    Object.defineProperty(globalThis, 'document', {
      value: {
        get hidden() {
          return hidden;
        },
        addEventListener,
        removeEventListener,
      },
      configurable: true,
      writable: true,
    });
    return {
      listenerCount: () => listeners.size,
      setHidden(next: boolean) {
        hidden = next;
        for (const cb of [...listeners]) {
          cb();
        }
      },
      restore() {
        Object.defineProperty(globalThis, 'document', {
          value: originalDocument,
          configurable: true,
          writable: true,
        });
      },
    };
  }

  it('creates WebGL Rope trees anchored identically and preserves villager-behind-tree fading', () => {
    const scene = new IsometricMapScene(createSampleMap(), () => {});
    enableLoadedVillageTextures(scene);
    enableWebGLRope(scene);
    scene.create();

    const ropes = getCreatedRopes(scene);
    expect(ropes.length).toBeGreaterThanOrEqual(4);

    const upperEast = ropes.find((r) => r.name === 'prop-sprite-tree-upper-east');
    expect(upperEast).toBeDefined();
    expect(upperEast!.horizontal).toBe(false);
    expect(upperEast!.texture.key).toBe('tree-olive');

    // Center matches anchor (12,2) with origin (0.5, 0.85) and display size 200x200
    const anchor = gridToWorld({ col: 12, row: 2 });
    expect(upperEast!.x).toBeCloseTo(anchor.x, 5);
    expect(upperEast!.y).toBeCloseTo(anchor.y - 70, 5);
    expect(upperEast!.scaleX).toBeCloseTo(200 / 512, 5);
    expect(upperEast!.scaleY).toBeCloseTo(200 / 512, 5);

    // Villager-behind-tree fade applies smoothly across the Rope tree
    const internals = scene as unknown as {
      simulation: ReturnType<typeof createVillageSimulation>;
      updateTreeFade: (deltaMs: number) => void;
    };
    const [first, ...others] = internals.simulation.villagers;
    internals.simulation = {
      ...internals.simulation,
      villagers: [
        {
          ...first,
          villager: { ...first.villager, position: { col: 11, row: 1 } },
        },
        ...others,
      ],
    };
    internals.updateTreeFade(100);
    expect(upperEast!.alpha).toBeCloseTo(0.75);
    internals.updateTreeFade(1000);
    expect(upperEast!.alpha).toBe(0.5);

    // Leaves were pre-allocated in a fixed pool of 6
    const metrics = scene.getEnvironmentalMotionMetrics();
    expect(metrics?.poolCapacity).toBe(6);
    expect(metrics?.activeRopeCount).toBe(ropes.length);
  });

  it('respects prefers-reduced-motion at startup and on live preference changes while preserving tree fade', () => {
    const mq = installMediaQueryStub(false);
    try {
      const scene = new IsometricMapScene(createSampleMap(), () => {});
      enableLoadedVillageTextures(scene);
      enableWebGLRope(scene);
      scene.create();

      const olive = getCreatedRopes(scene).find(
        (r) => r.name === 'prop-sprite-tree-upper-east',
      )!;
      const restTopX = olive.vertices[0];
      const restBottomX = olive.vertices[olive.vertices.length - 4];

      // Advance several seconds so canopy moves away from exact rest
      for (let i = 0; i < 120; i += 1) {
        scene.update(i * 50, 50);
      }
      expect(olive.vertices[0]).not.toBe(restTopX);
      expect(olive.vertices[olive.vertices.length - 4]).toBe(restBottomX);

      // Enable reduced motion live -> canopy resets to exact rest, leaves cleared
      mq.setMatches(true);
      expect(scene.getEnvironmentalMotionMetrics()?.reducedMotion).toBe(true);
      expect(olive.vertices[0]).toBe(restTopX);
      expect(scene.getEnvironmentalMotionMetrics()?.activeLeafCount).toBe(0);

      // Further updates do not advance breeze while reduced motion is active
      const frozenElapsed = scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec;
      for (let i = 0; i < 40; i += 1) {
        scene.update(i * 50, 50);
      }
      expect(scene.getEnvironmentalMotionMetrics()?.breezeElapsedSec).toBe(frozenElapsed);

      // Functional tree transparency still works under reduced motion
      const internals = scene as unknown as {
        simulation: ReturnType<typeof createVillageSimulation>;
        updateTreeFade: (deltaMs: number) => void;
      };
      const [first, ...others] = internals.simulation.villagers;
      internals.simulation = {
        ...internals.simulation,
        villagers: [
          { ...first, villager: { ...first.villager, position: { col: 11, row: 1 } } },
          ...others,
        ],
      };
      internals.updateTreeFade(1000);
      expect(olive.alpha).toBe(0.5);

      // Disabling reduced motion resumes cleanly
      mq.setMatches(false);
      scene.update(1000, 50);
      expect(scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec).toBeGreaterThan(
        frozenElapsed,
      );
    } finally {
      mq.restore();
    }
  });

  it('pauses environmental time while document is hidden and resumes without a jump', () => {
    const doc = installDocumentStub(false);
    try {
      const scene = new IsometricMapScene(createSampleMap(), () => {});
      enableLoadedVillageTextures(scene);
      enableWebGLRope(scene);
      scene.create();

      for (let i = 0; i < 30; i += 1) {
        scene.update(i * 50, 50);
      }
      const beforeHide = scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec;
      expect(beforeHide).toBeGreaterThan(1);

      doc.setHidden(true);
      expect(scene.getEnvironmentalMotionMetrics()?.paused).toBe(true);
      for (let i = 0; i < 40; i += 1) {
        scene.update(i * 50, 50);
      }
      expect(scene.getEnvironmentalMotionMetrics()?.breezeElapsedSec).toBe(beforeHide);

      doc.setHidden(false);
      scene.update(99999, 60_000);
      const afterResume = scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec;
      expect(afterResume - beforeHide).toBeCloseTo(0.1, 4);
    } finally {
      doc.restore();
    }
  });

  it('keeps breeze running uninterrupted across Village View toggles and cleans up listeners/objects across resets', () => {
    const mq = installMediaQueryStub(false);
    const doc = installDocumentStub(false);
    try {
      const scene = new IsometricMapScene(createSampleMap(), () => {});
      enableLoadedVillageTextures(scene);
      enableWebGLRope(scene);
      scene.create();

      expect(mq.listenerCount()).toBe(1);
      expect(doc.listenerCount()).toBe(1);

      for (let i = 0; i < 20; i += 1) {
        scene.update(i * 50, 50);
      }
      const elapsedBeforeVV = scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec;

      scene.setVillageViewMode(true);
      scene.update(1050, 50);
      expect(scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec).toBeGreaterThan(
        elapsedBeforeVV,
      );
      scene.setVillageViewMode(false);
      scene.update(1100, 50);
      expect(scene.getEnvironmentalMotionMetrics()!.breezeElapsedSec).toBeGreaterThan(
        elapsedBeforeVV + 0.09,
      );

      // Repeated save/load does not duplicate trees or listeners
      const save = scene.exportSave('2026-12-31T00:00:00.000Z');
      const initialTreeCount = scene.getEnvironmentalMotionMetrics()!.treeCount;
      expect(scene.loadSave(save).ok).toBe(true);
      expect(scene.loadSave(save).ok).toBe(true);
      expect(scene.getEnvironmentalMotionMetrics()!.treeCount).toBe(initialTreeCount);
      expect(mq.listenerCount()).toBe(1);
      expect(doc.listenerCount()).toBe(1);

      // Shutdown cleans up listeners and leaves, and recreate keeps counts bounded
      const events = (
        scene as unknown as { events: { emit: (e: string) => void } }
      ).events;
      events.emit('shutdown');
      expect(mq.listenerCount()).toBe(0);
      expect(doc.listenerCount()).toBe(0);
      expect(scene.getEnvironmentalMotionMetrics()).toBeNull();

      scene.create();
      expect(mq.listenerCount()).toBe(1);
      expect(doc.listenerCount()).toBe(1);
      expect(scene.getEnvironmentalMotionMetrics()!.treeCount).toBe(initialTreeCount);
      events.emit('destroy');
      expect(mq.listenerCount()).toBe(0);
      expect(doc.listenerCount()).toBe(0);
    } finally {
      mq.restore();
      doc.restore();
    }
  });

  it('produces identical simulation snapshots whether environmental motion is active or reduced', () => {
    const mq = installMediaQueryStub(false);
    try {
      const snapsNormal: MapSnapshot[] = [];
      const sceneNormal = new IsometricMapScene(createSampleMap(), (s) =>
        snapsNormal.push(s),
      );
      enableLoadedVillageTextures(sceneNormal);
      enableWebGLRope(sceneNormal);
      sceneNormal.create();

      for (let i = 0; i < 60; i += 1) {
        sceneNormal.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      }

      mq.setMatches(true);
      const snapsReduced: MapSnapshot[] = [];
      const sceneReduced = new IsometricMapScene(createSampleMap(), (s) =>
        snapsReduced.push(s),
      );
      enableLoadedVillageTextures(sceneReduced);
      enableWebGLRope(sceneReduced);
      sceneReduced.create();

      for (let i = 0; i < 60; i += 1) {
        sceneReduced.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      }

      expect(snapsNormal[snapsNormal.length - 1]).toEqual(
        snapsReduced[snapsReduced.length - 1],
      );
    } finally {
      mq.restore();
    }
  });
});

describe('IsometricMapScene Villager 1 walk atlas integration', () => {
  const KNOWN_ATLAS_FRAMES = [
    'front_idle',
    'front_antic_0',
    'front_antic_1',
    ...Array.from({ length: 8 }, (_, i) => `front_step0_${i}`),
    ...Array.from({ length: 20 }, (_, i) => `front_walk_${String(i).padStart(2, '0')}`),
    ...Array.from({ length: 8 }, (_, i) => `turn_se_ne_${i}`),
    'rear_ne_idle',
    ...Array.from({ length: 20 }, (_, i) => `rear_ne_walk_${String(i).padStart(2, '0')}`),
    ...Array.from({ length: 8 }, (_, i) => `turn_ne_nw_${i}`),
    'rear_nw_idle',
    ...Array.from({ length: 20 }, (_, i) => `rear_nw_walk_${String(i).padStart(2, '0')}`),
    ...Array.from({ length: 8 }, (_, i) => `rear_nw_stop_${i}`),
    ...Array.from({ length: 3 }, (_, i) => `rear_nw_settle_${i}`),
  ];

  function setupAtlasScene(
    frames: readonly string[] = KNOWN_ATLAS_FRAMES,
    options?: ConstructorParameters<typeof IsometricMapScene>[2],
  ) {
    let latest: MapSnapshot | null = null;
    const scene = new IsometricMapScene(
      createSampleMap(),
      (s) => {
        latest = s;
      },
      options,
    );
    const mockScene = scene as unknown as {
      loadedTextureKeys: Set<string>;
      loadedAtlasFrames: Map<string, Set<string>>;
      loadedAtlases: Array<{ key: string; textureUrl: string; atlasUrl: string }>;
      createdImages: MockImage[];
    };
    mockScene.loadedTextureKeys.add('villager-1');
    mockScene.loadedTextureKeys.add('villager-2');
    mockScene.loadedTextureKeys.add('villager-3');
    mockScene.loadedTextureKeys.add('villager-1-walk-atlas');
    mockScene.loadedAtlasFrames.set('villager-1-walk-atlas', new Set(frames));
    scene.preload();
    scene.create();
    return {
      scene,
      mockScene,
      getLatest: () => latest!,
      getSprite: (id: string) =>
        mockScene.createdImages.find((img) => img.name === `villager-sprite-${id}` && !img.destroyed),
    };
  }

  it('loads the walk atlas once and animates only villager-1 while keeping others static', () => {
    const { scene, mockScene, getSprite } = setupAtlasScene();
    expect(mockScene.loadedAtlases).toEqual([
      {
        key: 'villager-1-walk-atlas',
        textureUrl: '/assets/village/villager-1-walk-atlas.webp',
        atlasUrl: '/assets/village/villager-1-walk-atlas.json',
      },
    ]);

    const seenFrames = new Set<string>();
    const seenFlips = new Set<boolean>();
    for (let i = 0; i < 420; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      const v1 = getSprite('villager-1')!;
      expect(v1.texture.key).toBe('villager-1-walk-atlas');
      expect(v1.displayWidth).toBe(54);
      expect(v1.displayHeight).toBe(54);
      expect(v1.originX).toBe(0.504);
      expect(v1.originY).toBe(0.895);
      seenFrames.add(v1.frameName);
      seenFlips.add(v1.flipX);

      // Villager 2 & 3 must stay strictly static on their standalone WebP textures
      expect(getSprite('villager-2')!.texture.key).toBe('villager-2');
      expect(getSprite('villager-3')!.texture.key).toBe('villager-3');
    }

    // Idle loop traverses east -> south -> west -> north
    expect([...seenFrames].some((f) => f.startsWith('front_step0_') || f.startsWith('front_walk_'))).toBe(true);
    expect([...seenFrames].some((f) => f.startsWith('rear_nw_walk_'))).toBe(true);
    expect([...seenFrames].some((f) => f.startsWith('rear_ne_walk_'))).toBe(true);
    expect(seenFlips.has(true)).toBe(true);
    expect(seenFlips.has(false)).toBe(true);

    // Camera pan and zoom must NOT change villager-1's frame
    const frameBeforeCam = getSprite('villager-1')!.frameName;
    scene.panDirection('right');
    scene.zoomIn();
    scene.zoomOut();
    scene.resetView();
    expect(getSprite('villager-1')!.frameName).toBe(frameBeforeCam);
  });

  it('animates villager-1 through water->stone and animates arrived villager-4 and villager-7 independently on the shared atlas', () => {
    const { scene, getSprite } = setupAtlasScene();
    scene.selectVillager('villager-1');
    expect(scene.assignGatherWaterTask('villager-1').ok).toBe(true);
    for (let i = 0; i < 260; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(scene.assignGatherStoneTask('villager-1').ok).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      seen.add(getSprite('villager-1')!.frameName);
    }
    expect([...seen].some((f) => f.startsWith('turn_se_ne_') || f.startsWith('rear_ne_walk_'))).toBe(true);

    // Build a 9-villager village with fast simulation ticks to trigger natural family arrivals.
    const map = createSampleMap();
    const opts = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 120,
      initialStone: 20,
      initialFood: 50,
      initialWater: 50,
    };
    const fast = setupAtlasScene(KNOWN_ATLAS_FRAMES, opts);
    fast.scene.assignGatherWaterTask('villager-1');
    fast.scene.assignGatherStoneTask('villager-2');
    fast.scene.assignTendPlotTask('villager-3');
    for (let i = 0; i < 40; i += 1) fast.scene.update(i * 20, 20);
    for (const origin of [
      { col: 10, row: 8 },
      { col: 1, row: 1 },
      { col: 1, row: 8 },
    ]) {
      fast.scene.enterPlacementMode(origin);
      expect(fast.scene.confirmPlacement().ok).toBe(true);
      const sites = fast.getLatest().constructionSites;
      const latestId = sites[sites.length - 1].id;
      fast.scene.assignConstructBuildingTask('villager-2', latestId);
      for (let i = 0; i < 80; i += 1) {
        fast.scene.update(i * 20, 20);
        if (
          fast.getLatest().constructionSites.find((s) => s.id === latestId)?.status ===
          'completed'
        ) {
          break;
        }
      }
    }
    for (let i = 0; i < 500; i += 1) {
      fast.scene.update(i * 20, 20);
      if (fast.getLatest().villagers.length === 9) break;
    }
    expect(fast.getLatest().villagers).toHaveLength(9);

    // Only one atlas load occurs regardless of population size.
    expect(fast.mockScene.loadedAtlases).toHaveLength(1);

    // Newly arrived villager-4 and villager-7 animate on the shared atlas while the other six stay static.
    expect(fast.getSprite('villager-1')?.texture.key).toBe('villager-1-walk-atlas');
    expect(fast.getSprite('villager-4')?.texture.key).toBe('villager-1-walk-atlas');
    expect(fast.getSprite('villager-7')?.texture.key).toBe('villager-1-walk-atlas');
    expect(fast.getSprite('villager-2')?.texture.key).toBe('villager-2');
    expect(fast.getSprite('villager-3')?.texture.key).toBe('villager-3');
    expect(fast.getSprite('villager-5')?.texture.key).toBe('villager-2');
    expect(fast.getSprite('villager-6')?.texture.key).toBe('villager-3');
    expect(fast.getSprite('villager-8')?.texture.key).toBe('villager-2');
    expect(fast.getSprite('villager-9')?.texture.key).toBe('villager-3');

    // Load save round-trip resets animators cleanly and keeps 1, 4, 7 on the atlas.
    const saved = fast.scene.exportSave('2027-01-01T11:00:00.000Z');
    expect(fast.scene.loadSave(saved).ok).toBe(true);
    for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
      const sprite = fast.getSprite(id)!;
      expect(sprite.texture.key).toBe('villager-1-walk-atlas');
      expect(sprite.displayWidth).toBe(54);
      expect(sprite.displayHeight).toBe(54);
      expect(sprite.originX).toBe(0.504);
      expect(sprite.originY).toBe(0.895);
    }

    // Stagger different assignments across 1, 4 and 7; each progresses frames independently.
    const seenByWalker = new Map<string, Set<string>>([
      ['villager-1', new Set()],
      ['villager-4', new Set()],
      ['villager-7', new Set()],
    ]);
    fast.scene.stopWorkingTask('villager-1');
    fast.scene.stopWorkingTask('villager-3');
    expect(fast.scene.assignGatherStoneTask('villager-1').ok).toBe(true);
    for (let i = 0; i < 6; i += 1) {
      fast.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(fast.scene.assignGatherWaterTask('villager-4').ok).toBe(true);
    for (let i = 6; i < 12; i += 1) {
      fast.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(fast.scene.assignTendPlotTask('villager-7').ok).toBe(true);
    for (let i = 12; i < 120; i += 1) {
      fast.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
        seenByWalker.get(id)!.add(fast.getSprite(id)!.frameName);
      }
    }
    expect(seenByWalker.get('villager-1')!.size).toBeGreaterThan(1);
    expect(seenByWalker.get('villager-4')!.size).toBeGreaterThan(1);
    expect(seenByWalker.get('villager-7')!.size).toBeGreaterThan(1);
    expect(map.size.cols).toBe(16);
  });

  it('falls back cleanly to static villager-1 texture with original static flip rules when atlas or frame is missing', () => {
    // Missing atlas entirely: verify east/north unflipped and south/west flipped
    const noAtlas = setupAtlasScene([]);
    noAtlas.mockScene.loadedTextureKeys.delete('villager-1-walk-atlas');
    const seenByFacing = new Map<string, boolean>();
    for (let i = 0; i < 420; i += 1) {
      noAtlas.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      const v1Snap = noAtlas.getLatest().villagers.find((v) => v.id === 'villager-1')!;
      const v1Sprite = noAtlas.getSprite('villager-1')!;
      expect(v1Sprite.texture.key).toBe('villager-1');
      expect(v1Sprite.displayWidth).toBe(54);
      expect(v1Sprite.displayHeight).toBe(54);
      expect(v1Sprite.originX).toBe(0.504);
      expect(v1Sprite.originY).toBe(0.895);
      const expectedFlip = v1Snap.facing === 'west' || v1Snap.facing === 'south';
      expect(v1Sprite.flipX, `missing atlas facing=${v1Snap.facing}`).toBe(expectedFlip);
      seenByFacing.set(v1Snap.facing, v1Sprite.flipX);
    }
    expect(seenByFacing.get('east')).toBe(false);
    expect(seenByFacing.get('north')).toBe(false);
    expect(seenByFacing.get('south')).toBe(true);
    expect(seenByFacing.get('west')).toBe(true);

    // Individual missing frame: falls back with static flip rules, then resumes atlas when frame exists
    const partial = setupAtlasScene(['front_idle']);
    partial.scene.update(20, 20);
    const partialSprite = partial.getSprite('villager-1')!;
    expect(partialSprite.texture.key).toBe('villager-1');
    expect(partialSprite.flipX).toBe(false);
    expect(partialSprite.displayWidth).toBe(54);
    expect(partialSprite.originX).toBe(0.504);
    expect(partialSprite.originY).toBe(0.895);

    const frameSet = partial.mockScene.loadedAtlasFrames.get('villager-1-walk-atlas')!;
    for (const f of KNOWN_ATLAS_FRAMES) frameSet.add(f);
    partial.scene.update(40, 20);
    expect(partial.getSprite('villager-1')!.texture.key).toBe('villager-1-walk-atlas');
  });

  it('respects live prefers-reduced-motion toggle while keeping simulation moving', () => {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        matchMedia: () => ({
          matches: false,
          addEventListener: (_t: string, cb: (event: { matches: boolean }) => void) => {
            listeners.add(cb);
          },
          removeEventListener: (_t: string, cb: (event: { matches: boolean }) => void) => {
            listeners.delete(cb);
          },
        }),
      },
    });
    try {
      const { scene, getSprite, getLatest } = setupAtlasScene();
      scene.update(20, 20);
      const startCol = getLatest().villagers.find((v) => v.id === 'villager-1')!.currentCell.col;
      for (const cb of listeners) cb({ matches: true });
      for (let i = 0; i < 60; i += 1) {
        scene.update((i + 2) * 20, 20);
      }
      const v1 = getSprite('villager-1')!;
      expect(v1.frameName.endsWith('_idle')).toBe(true);
      expect(
        getLatest().villagers.find((v) => v.id === 'villager-1')!.currentCell.col,
      ).not.toBe(startCol);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  function buildNineVillagerSave() {
    const opts = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 120,
      initialStone: 20,
      initialFood: 50,
      initialWater: 50,
    };
    const fast = setupAtlasScene(KNOWN_ATLAS_FRAMES, opts);
    fast.scene.assignGatherWaterTask('villager-1');
    fast.scene.assignGatherStoneTask('villager-2');
    fast.scene.assignTendPlotTask('villager-3');
    for (let i = 0; i < 40; i += 1) fast.scene.update(i * 20, 20);
    for (const origin of [
      { col: 10, row: 8 },
      { col: 1, row: 1 },
      { col: 1, row: 8 },
    ]) {
      fast.scene.enterPlacementMode(origin);
      expect(fast.scene.confirmPlacement().ok).toBe(true);
      const sites = fast.getLatest().constructionSites;
      const latestId = sites[sites.length - 1].id;
      fast.scene.assignConstructBuildingTask('villager-2', latestId);
      for (let i = 0; i < 80; i += 1) {
        fast.scene.update(i * 20, 20);
        if (
          fast.getLatest().constructionSites.find((s) => s.id === latestId)?.status ===
          'completed'
        ) {
          break;
        }
      }
    }
    for (let i = 0; i < 500; i += 1) {
      fast.scene.update(i * 20, 20);
      if (fast.getLatest().villagers.length === 9) break;
    }
    expect(fast.getLatest().villagers).toHaveLength(9);
    // Leave villagers 1, 4, and 7 idle on their routes so paired production-pace tests control them cleanly.
    fast.scene.stopWorkingTask('villager-1');
    fast.scene.stopWorkingTask('villager-2');
    fast.scene.stopWorkingTask('villager-3');
    return fast.scene.exportSave('2027-01-01T12:00:00.000Z');
  }

  it('isolates villager-1, villager-4, and villager-7 at production pace across assignments, turns, selection, Village View, and failed loads', () => {
    const nineSave = buildNineVillagerSave();
    const threeSave = setupAtlasScene().scene.exportSave('2027-01-01T12:05:00.000Z');

    // Paired production-pace scenes (default 47 ticks/cell, 20 ms ticks).
    const testRun = setupAtlasScene();
    const controlRun = setupAtlasScene();
    expect(testRun.scene.loadSave(nineSave).ok).toBe(true);
    expect(controlRun.scene.loadSave(nineSave).ok).toBe(true);

    // Ensure no animation state leaked into exported save JSON.
    const exportedJson = JSON.stringify(testRun.scene.exportSave('2027-01-01T12:10:00.000Z'));
    expect(exportedJson).not.toContain('walkDistance');
    expect(exportedJson).not.toContain('activeTurn');
    expect(exportedJson).not.toContain('openingProgress');
    expect(exportedJson).not.toContain('frameName');

    // Confirm production pace and simultaneous assignments across distinct routes.
    expect(testRun.scene.assignGatherStoneTask('villager-1').ok).toBe(true);
    expect(controlRun.scene.assignGatherStoneTask('villager-1').ok).toBe(true);
    expect(testRun.scene.assignGatherWaterTask('villager-4').ok).toBe(true);
    expect(controlRun.scene.assignGatherWaterTask('villager-4').ok).toBe(true);
    expect(testRun.scene.assignTendPlotTask('villager-7').ok).toBe(true);
    expect(controlRun.scene.assignTendPlotTask('villager-7').ok).toBe(true);

    const staticExpectations: Array<readonly [string, string]> = [
      ['villager-2', 'villager-2'],
      ['villager-3', 'villager-3'],
      ['villager-5', 'villager-2'],
      ['villager-6', 'villager-3'],
      ['villager-8', 'villager-2'],
      ['villager-9', 'villager-3'],
    ];

    const v1FramesWalk = new Set<string>();
    const v4FramesWalk = new Set<string>();
    const v7FramesWalk = new Set<string>();
    for (let i = 0; i < 90; i += 1) {
      testRun.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      controlRun.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      v1FramesWalk.add(testRun.getSprite('villager-1')!.frameName);
      v4FramesWalk.add(testRun.getSprite('villager-4')!.frameName);
      v7FramesWalk.add(testRun.getSprite('villager-7')!.frameName);
    }
    expect(v1FramesWalk.size).toBeGreaterThan(1);
    expect(v4FramesWalk.size).toBeGreaterThan(1);
    expect(v7FramesWalk.size).toBeGreaterThan(1);

    // Zero-time selection refresh and Village View toggle must not advance any walk.
    const beforeRefresh = (['villager-1', 'villager-4', 'villager-7'] as const).map((id) => ({
      id,
      frame: testRun.getSprite(id)!.frameName,
      flipX: testRun.getSprite(id)!.flipX,
    }));
    testRun.scene.selectVillager('villager-4');
    testRun.scene.setVillageViewMode(true);
    testRun.scene.setVillageViewMode(false);
    testRun.scene.selectVillager('villager-7');
    for (const snap of beforeRefresh) {
      expect(testRun.getSprite(snap.id)!.frameName).toBe(snap.frame);
      expect(testRun.getSprite(snap.id)!.flipX).toBe(snap.flipX);
    }

    // Reassign villager-7 mid-route and stop villager-4; villager-1 must match controlRun identically.
    expect(testRun.scene.stopWorkingTask('villager-4').ok).toBe(true);
    expect(testRun.scene.assignGatherWaterTask('villager-7').ok).toBe(true);

    // Failed load must leave current motion intact.
    const failedLoad = testRun.scene.loadSave({ schemaVersion: 999, bad: true });
    expect(failedLoad.ok).toBe(false);

    const v4FramesAfter = new Set<string>();
    const v7FramesAfter = new Set<string>();
    for (let i = 90; i < 340; i += 1) {
      // Multi-tick update every 10th step to cover multi-tick crossings.
      const dt = i % 10 === 0 ? SIMULATION_TICK_MS * 2 : SIMULATION_TICK_MS;
      testRun.scene.update(i * SIMULATION_TICK_MS, dt);
      controlRun.scene.update(i * SIMULATION_TICK_MS, dt);

      const t1 = testRun.getSprite('villager-1')!;
      const c1 = controlRun.getSprite('villager-1')!;
      expect(t1.frameName, `tick ${i} v1 frame`).toBe(c1.frameName);
      expect(t1.flipX, `tick ${i} v1 flip`).toBe(c1.flipX);
      v4FramesAfter.add(testRun.getSprite('villager-4')!.frameName);
      v7FramesAfter.add(testRun.getSprite('villager-7')!.frameName);

      // Six other villagers remain strictly on their static textures.
      for (const [id, key] of staticExpectations) {
        expect(testRun.getSprite(id)?.texture.key, `tick ${i} ${id}`).toBe(key);
      }
    }
    expect(v4FramesAfter.size).toBeGreaterThan(1);
    expect(v7FramesAfter.size).toBeGreaterThan(1);

    // Confirm repeating job on villager-1 still renders valid atlas frames and arrives cleanly.
    for (let i = 340; i < 620; i += 1) {
      testRun.scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      const t1 = testRun.getSprite('villager-1')!;
      expect(t1.texture.key).toBe('villager-1-walk-atlas');
    }

    // Nine -> three -> nine valid load transitions reset animators cleanly and remove/re-add sprites.
    expect(testRun.scene.loadSave(threeSave).ok).toBe(true);
    expect(testRun.getLatest().villagers).toHaveLength(3);
    expect(testRun.getSprite('villager-4')).toBeUndefined();
    expect(testRun.getSprite('villager-7')).toBeUndefined();
    expect(testRun.getSprite('villager-1')?.texture.key).toBe('villager-1-walk-atlas');
    testRun.scene.update(20, 20);

    expect(testRun.scene.loadSave(nineSave).ok).toBe(true);
    expect(testRun.getLatest().villagers).toHaveLength(9);
    for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
      expect(testRun.getSprite(id)?.texture.key).toBe('villager-1-walk-atlas');
    }

    // Shutdown clears animator state cleanly; recreating scene restarts with 3 villagers.
    testRun.scene.events.emit('shutdown');
    const animatorMap = (testRun.scene as unknown as { villagerWalkAnimators: Map<string, unknown> }).villagerWalkAnimators;
    expect(animatorMap.size).toBe(0);
    testRun.scene.create();
    expect(testRun.getLatest().villagers).toHaveLength(3);
    expect(animatorMap.size).toBe(1);
    expect(testRun.getSprite('villager-1')?.texture.key).toBe('villager-1-walk-atlas');
    expect(testRun.getSprite('villager-4')).toBeUndefined();
  });

  it('applies missing atlas, frame recovery, missing static art fallback, and reduced motion to villagers 1, 4, and 7', () => {
    const nineSave = buildNineVillagerSave();

    // Missing atlas falls back all three to static 'villager-1' with original static flip rules.
    const noAtlas = setupAtlasScene([]);
    noAtlas.mockScene.loadedTextureKeys.delete('villager-1-walk-atlas');
    expect(noAtlas.scene.loadSave(nineSave).ok).toBe(true);
    noAtlas.scene.update(20, 20);
    for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
      const snap = noAtlas.getLatest().villagers.find((v) => v.id === id)!;
      const sprite = noAtlas.getSprite(id)!;
      expect(sprite.texture.key).toBe('villager-1');
      expect(sprite.displayWidth).toBe(54);
      expect(sprite.originX).toBe(0.504);
      expect(sprite.originY).toBe(0.895);
      expect(sprite.flipX).toBe(snap.facing === 'west' || snap.facing === 'south');
    }

    // Missing single frame falls back and resumes when frame is added back.
    const partial = setupAtlasScene(['front_idle']);
    expect(partial.scene.loadSave(nineSave).ok).toBe(true);
    partial.scene.update(20, 20);
    partial.scene.assignGatherWaterTask('villager-1');
    partial.scene.assignGatherStoneTask('villager-4');
    partial.scene.update(40, 20);
    const frameSet = partial.mockScene.loadedAtlasFrames.get('villager-1-walk-atlas')!;
    for (const f of KNOWN_ATLAS_FRAMES) frameSet.add(f);
    partial.scene.update(60, 20);
    for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
      expect(partial.getSprite(id)?.texture.key).toBe('villager-1-walk-atlas');
    }

    // Missing static villager-1 texture before create() keeps drawn fallback (no sprite created) even if atlas is loaded.
    const noStaticScene = new IsometricMapScene(createSampleMap(), () => {});
    const noStaticMock = noStaticScene as unknown as {
      loadedTextureKeys: Set<string>;
      loadedAtlasFrames: Map<string, Set<string>>;
      createdImages: MockImage[];
    };
    noStaticMock.loadedTextureKeys.add('villager-2');
    noStaticMock.loadedTextureKeys.add('villager-3');
    noStaticMock.loadedTextureKeys.add('villager-1-walk-atlas');
    noStaticMock.loadedAtlasFrames.set('villager-1-walk-atlas', new Set(KNOWN_ATLAS_FRAMES));
    noStaticScene.preload();
    noStaticScene.create();
    expect(noStaticScene.loadSave(nineSave).ok).toBe(true);
    noStaticScene.update(20, 20);
    for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
      expect(
        noStaticMock.createdImages.find(
          (img) => img.name === `villager-sprite-${id}` && !img.destroyed,
        ),
        id,
      ).toBeUndefined();
    }
    expect(
      noStaticMock.createdImages.find(
        (img) => img.name === 'villager-sprite-villager-2' && !img.destroyed,
      )?.texture.key,
    ).toBe('villager-2');

    // Reduced motion holds idle pose for all three walkers while simulation keeps advancing.
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const originalWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: {
        matchMedia: () => ({
          matches: true,
          addEventListener: (_t: string, cb: (event: { matches: boolean }) => void) => {
            listeners.add(cb);
          },
          removeEventListener: (_t: string, cb: (event: { matches: boolean }) => void) => {
            listeners.delete(cb);
          },
        }),
      },
    });
    try {
      const reduced = setupAtlasScene();
      expect(reduced.scene.loadSave(nineSave).ok).toBe(true);
      reduced.scene.assignGatherWaterTask('villager-1');
      reduced.scene.assignGatherStoneTask('villager-4');
      for (let i = 0; i < 40; i += 1) {
        reduced.scene.update(i * 20, 20);
      }
      for (const id of ['villager-1', 'villager-4', 'villager-7'] as const) {
        expect(reduced.getSprite(id)?.frameName.endsWith('_idle'), id).toBe(true);
      }
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });
});
