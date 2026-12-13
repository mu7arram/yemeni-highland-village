import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_TICKS_PER_CELL,
  SIMULATION_TICK_MS,
} from '../sim/villagerMovement';
import { DEFAULT_STONE_GATHER_TICKS } from '../sim/stoneGathering';
import { createSampleMap } from '../world/sampleMap';
import type { MapController, MapSnapshot } from '../game/mapBridge';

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

  class MockGraphics {
    setName(): this {
      return this;
    }
    setPosition(): this {
      return this;
    }
    setDepth(): this {
      return this;
    }
    clear(): this {
      return this;
    }
    fillStyle(): this {
      return this;
    }
    lineStyle(): this {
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
    fillEllipse(): this {
      return this;
    }
    strokeEllipse(): this {
      return this;
    }
    fillCircle(): this {
      return this;
    }
    strokeCircle(): this {
      return this;
    }
    fillRect(): this {
      return this;
    }
    strokeRect(): this {
      return this;
    }
  }

  class MockScene {
    readonly add = {
      graphics: () => new MockGraphics(),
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

import { IsometricMapScene } from '../game/isometricMapScene';
import {
  deriveVillagerTaskHint,
  describeTaskTransition,
  formatActivityLabel,
  formatShortActivity,
  handleTaskKeyboardCommand,
} from './taskUi';

function createSceneController(snapshots: MapSnapshot[]): {
  readonly scene: IsometricMapScene;
  readonly controller: MapController;
} {
  const map = createSampleMap();
  const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot));
  scene.create();

  const controller: MapController = {
    panDirection: (direction) => scene.panDirection(direction),
    zoomIn: () => scene.zoomIn(),
    zoomOut: () => scene.zoomOut(),
    resetView: () => scene.resetView(),
    selectCell: (cell) => scene.selectCell(cell),
    moveSelection: (direction) => scene.moveSelection(direction),
    focusSelected: () => scene.focusSelected(),
    selectVillager: (villagerId) => scene.selectVillager(villagerId),
    deselectVillager: () => scene.deselectVillager(),
    assignGatherWaterTask: (villagerId) => scene.assignGatherWaterTask(villagerId),
    assignGatherStoneTask: (villagerId) => scene.assignGatherStoneTask(villagerId),
    enterPlacementMode: (origin) => scene.enterPlacementMode(origin),
    exitPlacementMode: () => scene.exitPlacementMode(),
    setPlacementCandidate: (origin) => scene.setPlacementCandidate(origin),
    confirmPlacement: () => scene.confirmPlacement(),
    destroy: () => {},
  };

  return { scene, controller };
}

describe('villager stone and water task UI integration', () => {
  it('handles T/G shortcuts with modifier guard, formats activities/hints, and announces single-capacity rejection and completion', () => {
    const snapshots: MapSnapshot[] = [];
    const { scene, controller } = createSceneController(snapshots);

    const latest = () => snapshots[snapshots.length - 1];

    expect(deriveVillagerTaskHint(latest(), null)).toMatch(/Gather water or Gather stone/i);

    // Modifier-held shortcuts (e.g. Cmd+T / Ctrl+G) are ignored
    expect(handleTaskKeyboardCommand('t', true, controller)).toEqual({
      handled: false,
      announcement: null,
    });

    // Select Villager 2 and press T to assign stone gathering
    const beforeSelect = latest();
    controller.selectVillager('villager-2');
    const selectedSnap = latest();
    expect(describeTaskTransition(beforeSelect, selectedSnap)).toMatch(
      /Villager 2 selected/i,
    );

    const assignStone = handleTaskKeyboardCommand('t', false, controller);
    expect(assignStone.handled).toBe(true);
    expect(assignStone.announcement).toMatch(/limestone boulder/i);

    const movingSnap = latest();
    expect(describeTaskTransition(selectedSnap, movingSnap)).toMatch(
      /walking to the limestone boulder/i,
    );
    const v2Moving = movingSnap.villagers.find((v) => v.id === 'villager-2')!;
    expect(formatShortActivity(v2Moving)).toBe('To boulder');
    expect(formatActivityLabel(v2Moving)).toMatch(/Col 14, Row 2/);
    expect(deriveVillagerTaskHint(movingSnap, v2Moving)).toMatch(
      /active stone-gathering task/i,
    );

    // Select Villager 1 while stone spot is occupied -> hint and T rejection stay clear
    controller.selectVillager('villager-1');
    const v1Idle = latest().villagers.find((v) => v.id === 'villager-1')!;
    expect(deriveVillagerTaskHint(latest(), v1Idle)).toMatch(
      /limestone boulder work position is currently occupied/i,
    );

    const rejectedStone = handleTaskKeyboardCommand('T', false, controller);
    expect(rejectedStone.handled).toBe(true);
    expect(rejectedStone.announcement).toMatch(/occupied/i);

    // Assign Villager 1 via G shortcut to gather water concurrently
    const assignWater = handleTaskKeyboardCommand('g', false, controller);
    expect(assignWater.handled).toBe(true);
    expect(assignWater.announcement).toMatch(/village well/i);

    // Advance until Villager 2 reaches (14, 2) and reaches ~50% stone gathering
    for (let tick = 0; tick < 11 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const startGatherSnap = latest();
    for (
      let tick = 0;
      tick < Math.floor(DEFAULT_STONE_GATHER_TICKS / 2);
      tick += 1
    ) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const midGatherSnap = latest();
    const v2Mid = midGatherSnap.villagers.find((v) => v.id === 'villager-2')!;
    expect(formatShortActivity(v2Mid)).toMatch(/^Stone \d+%$/);
    expect(formatActivityLabel(v2Mid)).toMatch(/Gathering stone at boulder/);

    // Finish stone gathering -> announces Stone gathered! and count 1
    for (
      let tick = 0;
      tick < Math.ceil(DEFAULT_STONE_GATHER_TICKS / 2);
      tick += 1
    ) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const completedSnap = latest();
    expect(completedSnap.stoneCount).toBe(1);
    expect(completedSnap.availableStoneWorkPositions).toBe(0);
    expect(describeTaskTransition(startGatherSnap, completedSnap)).toMatch(
      /Stone gathered! Stone count is now 1/i,
    );

    // While Villager 2 is returning, hint and T shortcut still report the stone spot occupied
    controller.selectVillager('villager-1');
    const v1WhileReturning = latest().villagers.find((v) => v.id === 'villager-1')!;
    expect(deriveVillagerTaskHint(latest(), v1WhileReturning)).toMatch(
      /limestone boulder work position is currently occupied/i,
    );
    const rejectedReturning = handleTaskKeyboardCommand('t', false, controller);
    expect(rejectedReturning.handled).toBe(true);
    expect(rejectedReturning.announcement).toMatch(/occupied/i);

    // Finish Villager 2's return route -> stone spot reopens and T assignment succeeds
    for (let tick = 0; tick < 9 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const reopenedSnap = latest();
    expect(reopenedSnap.availableStoneWorkPositions).toBe(1);
    const acceptedAfterReturn = handleTaskKeyboardCommand('t', false, controller);
    expect(acceptedAfterReturn.handled).toBe(true);
    expect(acceptedAfterReturn.announcement).toMatch(/limestone boulder/i);
  });
});
