import { describe, expect, it, vi } from 'vitest';
import { getDepthKey, getFootprintAnchorWorld, gridToScreen, gridToWorld } from '../world/iso';
import { createSampleMap } from '../world/sampleMap';
import { DEFAULT_TICKS_PER_CELL, DEFAULT_VILLAGER_ROUTE, SIMULATION_TICK_MS } from '../sim/villagerMovement';
import { DEFAULT_WATER_GATHER_TICKS, DEFAULT_WELL_WORK_CELL } from '../sim/waterGathering';
import type { MapSnapshot } from './mapBridge';

interface MockGraphicsCall {
  readonly method: string;
  readonly args: readonly unknown[];
}

class MockGraphics {
  name = '';
  x = 0;
  y = 0;
  depth = 0;
  readonly calls: MockGraphicsCall[] = [];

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
    private readonly handlers = new Map<string, Set<(...args: unknown[]) => void>>();

    on(event: string, fn: (...args: unknown[]) => void): this {
      let set = this.handlers.get(event);
      if (!set) {
        set = new Set();
        this.handlers.set(event, set);
      }
      set.add(fn);
      return this;
    }

    once(event: string, fn: (...args: unknown[]) => void): this {
      const wrapper = (...args: unknown[]) => {
        this.off(event, wrapper);
        fn(...args);
      };
      return this.on(event, wrapper);
    }

    off(event: string, fn: (...args: unknown[]) => void): this {
      this.handlers.get(event)?.delete(fn);
      return this;
    }

    emit(event: string, ...args: unknown[]): void {
      for (const fn of this.handlers.get(event) ?? []) {
        fn(...args);
      }
    }
  }

  class MockScene {
    readonly createdGraphics: MockGraphics[] = [];
    readonly add = {
      graphics: () => {
        const g = new MockGraphics();
        this.createdGraphics.push(g);
        return g;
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

import { IsometricMapScene } from './isometricMapScene';

function getVillagerGraphics(scene: IsometricMapScene): MockGraphics {
  const graphicsList = (scene as unknown as { createdGraphics: MockGraphics[] })
    .createdGraphics;
  const found = graphicsList.find((item) => item.name === 'villager-visual');
  if (!found) {
    throw new Error('Expected villager-visual graphics object to be created.');
  }
  return found;
}

describe('IsometricMapScene simulation and water-gathering integration', () => {
  it('grounds the villager visual at its world anchor and updates position/depth as ticks advance', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    scene.create();

    const villagerVisual = getVillagerGraphics(scene);
    const startWorld = gridToWorld(DEFAULT_VILLAGER_ROUTE[0]);
    expect(villagerVisual.x).toBe(startWorld.x);
    expect(villagerVisual.y).toBe(startWorld.y);
    expect(villagerVisual.depth).toBe(getDepthKey(startWorld, 2));

    // Sub-tick delta (< 20 ms) accumulates without advancing position
    scene.update(0, 10);
    expect(villagerVisual.x).toBe(startWorld.x);
    expect(villagerVisual.y).toBe(startWorld.y);

    // Completing the 20 ms tick advances the villager 1 tick east along the route
    scene.update(10, 10);
    const expectedAfterOneTick = gridToWorld({
      col: DEFAULT_VILLAGER_ROUTE[0].col + 1 / DEFAULT_TICKS_PER_CELL,
      row: DEFAULT_VILLAGER_ROUTE[0].row,
    });
    expect(villagerVisual.x).toBeCloseTo(expectedAfterOneTick.x, 6);
    expect(villagerVisual.y).toBeCloseTo(expectedAfterOneTick.y, 6);
    expect(villagerVisual.depth).toBeCloseTo(getDepthKey(expectedAfterOneTick, 2), 6);

    // Ground shadow stays anchored at local (0, 1) and feet at (-3.5, -1) / (3.5, -1)
    const shadowCall = villagerVisual.calls.find(
      (call) =>
        call.method === 'fillEllipse' &&
        call.args[0] === 0 &&
        call.args[1] === 1 &&
        call.args[2] === 22,
    );
    expect(shadowCall).toBeDefined();

    // Advance enough ticks to cross the north-east corner at (10, 5) -> (10, 6) and turn south
    for (let i = 1; i < 3 * DEFAULT_TICKS_PER_CELL + 1; i += 1) {
      scene.update(i * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const latest = snapshots[snapshots.length - 1];
    expect(latest.villager.facing).toBe('south');
    expect(latest.villager.currentCell).toEqual({ col: 10, row: 5 });
  });

  it('supports clicking the villager, assigning gather water, rendering progress, and incrementing water', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));

    scene.create();
    const villagerVisual = getVillagerGraphics(scene);

    // Cannot assign before selecting villager
    const unselectedAssign = scene.assignGatherWaterTask();
    expect(unselectedAssign.ok).toBe(false);

    // Click directly on the villager's screen position to select it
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
    const villagerScreen = gridToScreen(DEFAULT_VILLAGER_ROUTE[0], {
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
      x: villagerScreen.x,
      y: villagerScreen.y - 12,
      isDown: true,
      wasCanceled: false,
    });
    inputEmitter.emit('pointerup', {
      id: 1,
      x: villagerScreen.x,
      y: villagerScreen.y - 12,
      isDown: false,
      wasCanceled: false,
    });

    let latest = snapshots[snapshots.length - 1];
    expect(latest.selectedVillagerId).toBe('villager-1');

    // Selection ring rendered around local ground contact (0, 1)
    expect(
      villagerVisual.calls.some(
        (call) =>
          call.method === 'strokeEllipse' && call.args[0] === 0 && call.args[1] === 1,
      ),
    ).toBe(true);

    // Assign gather water task
    const assignResult = scene.assignGatherWaterTask();
    expect(assignResult.ok).toBe(true);
    latest = snapshots[snapshots.length - 1];
    expect(latest.villager.activity).toBe('moving-to-well');

    // Duplicate assignment while active fails cleanly
    expect(scene.assignGatherWaterTask().ok).toBe(false);

    // Advance 5 backward cells (5 * 35 = 175 ticks) in 20 ms fixed steps to arrive at (6, 7)
    for (let tick = 0; tick < 5 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }

    const workWorld = gridToWorld(DEFAULT_WELL_WORK_CELL);
    const wellProp = map.props.find((prop) => prop.id === 'village-well');
    expect(wellProp).toBeDefined();
    const wellDepth = getDepthKey(getFootprintAnchorWorld(wellProp!.footprint), 1);

    latest = snapshots[snapshots.length - 1];
    expect(latest.villager.activity).toBe('gathering-water');
    expect(latest.villager.currentCell).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(latest.villager.facing).toBe('north');
    expect(villagerVisual.x).toBe(workWorld.x);
    expect(villagerVisual.y).toBe(workWorld.y);
    expect(villagerVisual.depth).toBeGreaterThan(wellDepth);

    // Advance half of gathering ticks -> progress bar drawn and progress ~50%
    for (let tick = 0; tick < DEFAULT_WATER_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.villager.gatheringProgress).toBeCloseTo(0.5, 2);
    expect(
      villagerVisual.calls.some((call) => call.method === 'strokeRect'),
    ).toBe(true);

    // Advance remaining gathering ticks -> task completes, water increments to 1, resumes route
    for (let tick = 0; tick < DEFAULT_WATER_GATHER_TICKS / 2; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    latest = snapshots[snapshots.length - 1];
    expect(latest.waterCount).toBe(1);
    expect(latest.completedWaterTasks).toBe(1);
    expect(latest.villager.activity).toBe('walking-route');
    expect(latest.villager.hasActiveTask).toBe(false);

    // Subsequent ticks continue walking along default route away from (6, 7)
    scene.update(0, SIMULATION_TICK_MS);
    expect(villagerVisual.x).toBeLessThan(workWorld.x);

    // Selecting another tile deselects the villager
    scene.selectCell({ col: 2, row: 2 });
    latest = snapshots[snapshots.length - 1];
    expect(latest.selectedVillagerId).toBeNull();
    expect(latest.selectedCell).toEqual({ col: 2, row: 2 });
  });
});

