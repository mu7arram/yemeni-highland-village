import { describe, expect, it, vi } from 'vitest';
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
    setVisible(): this {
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
  VILLAGE_VIEW_ENTERED_MESSAGE,
  VILLAGE_VIEW_ENTER_LABEL,
  VILLAGE_VIEW_EXIT_LABEL,
  VILLAGE_VIEW_PLACEMENT_DEFERRED_MESSAGE,
  VILLAGE_VIEW_PLACEMENT_TOOLTIP,
  VILLAGE_VIEW_RESTORED_MESSAGE,
  attachVillageViewEscapeListener,
  canEnterVillageView,
  deriveVillageViewEntryControlState,
  handleVillageViewCanvasKeyDown,
  requestEnterVillageView,
  requestExitVillageView,
  resolveEscapeAction,
  resolveRestoreFocusTarget,
  type EscapeListenerTarget,
} from './villageViewUi';

function createSceneController(snapshots: MapSnapshot[]): {
  readonly scene: IsometricMapScene;
  readonly controller: MapController;
  readonly getCamera: () => { scrollX: number; scrollY: number; zoom: number };
} {
  const map = createSampleMap();
  const scene = new IsometricMapScene(map, (snapshot) => snapshots.push(snapshot), {
    initialStone: 3,
    initialWater: 2,
  });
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
    assignTendPlotTask: (villagerId) => scene.assignTendPlotTask(villagerId),
    stopTendPlotTask: (villagerId) => scene.stopTendPlotTask(villagerId),
    stopWorkingTask: (villagerId) => scene.stopWorkingTask(villagerId),
    assignConstructBuildingTask: (villagerId, buildingId) =>
      scene.assignConstructBuildingTask(villagerId, buildingId),
    enterPlacementMode: (origin, kind) => scene.enterPlacementMode(origin, kind),
    exitPlacementMode: () => scene.exitPlacementMode(),
    setPlacementCandidate: (origin) => scene.setPlacementCandidate(origin),
    confirmPlacement: () => scene.confirmPlacement(),
    skipFirstChapter: () => scene.skipFirstChapter(),
    resumeFirstChapter: () => scene.resumeFirstChapter(),
    skipSecondChapter: () => scene.skipSecondChapter(),
    resumeSecondChapter: () => scene.resumeSecondChapter(),
    setVillageViewMode: (active) => scene.setVillageViewMode(active),
    refreshBounds: () => {},
    exportSave: (savedAt) => scene.exportSave(savedAt),
    loadSave: (raw) => scene.loadSave(raw),
    destroy: () => {},
  };

  const getCamera = () => {
    const cam = (
      scene as unknown as {
        cameras: { main: { scrollX: number; scrollY: number; zoom: number } };
      }
    ).cameras.main;
    return { scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom };
  };

  return { scene, controller, getCamera };
}

class SpyEscapeTarget implements EscapeListenerTarget {
  readonly listeners = new Set<(event: KeyboardEvent) => void>();

  addEventListener(_type: 'keydown', listener: (event: KeyboardEvent) => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'keydown', listener: (event: KeyboardEvent) => void): void {
    this.listeners.delete(listener);
  }

  dispatchEscape(defaultPrevented = false): {
    preventDefault: ReturnType<typeof vi.fn>;
    stopPropagation: ReturnType<typeof vi.fn>;
  } {
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    const event = {
      key: 'Escape',
      defaultPrevented,
      preventDefault,
      stopPropagation,
    } as unknown as KeyboardEvent;
    for (const listener of [...this.listeners]) {
      listener(event);
    }
    return { preventDefault, stopPropagation };
  }
}

describe('Village View UI logic and keyboard guards', () => {
  it('handles entry, exit, and placement-mode deferral cleanly', () => {
    expect(canEnterVillageView(false)).toBe(true);
    expect(canEnterVillageView(true)).toBe(false);

    expect(deriveVillageViewEntryControlState(false)).toEqual({
      label: VILLAGE_VIEW_ENTER_LABEL,
      title: VILLAGE_VIEW_ENTER_LABEL,
      ariaDisabled: false,
    });
    expect(deriveVillageViewEntryControlState(true)).toEqual({
      label: VILLAGE_VIEW_ENTER_LABEL,
      title: VILLAGE_VIEW_PLACEMENT_TOOLTIP,
      ariaDisabled: true,
    });
    expect(VILLAGE_VIEW_EXIT_LABEL).toBe('Show interface');

    expect(requestEnterVillageView(true)).toEqual({
      active: false,
      deferred: true,
      announcement: VILLAGE_VIEW_PLACEMENT_DEFERRED_MESSAGE,
    });
    expect(requestEnterVillageView(false)).toEqual({
      active: true,
      deferred: false,
      announcement: VILLAGE_VIEW_ENTERED_MESSAGE,
    });

    expect(requestExitVillageView(false)).toEqual({
      active: false,
      changed: false,
      announcement: null,
    });
    expect(requestExitVillageView(true)).toEqual({
      active: false,
      changed: true,
      announcement: VILLAGE_VIEW_RESTORED_MESSAGE,
    });
  });

  it('enforces Escape precedence: Village View > open panel > placement > villager selection > none', () => {
    expect(
      resolveEscapeAction({
        villageViewActive: true,
        openPanel: 'build',
        placementActive: true,
        selectedVillagerId: 'villager-1',
      }),
    ).toBe('exit-village-view');

    expect(
      resolveEscapeAction({
        villageViewActive: false,
        openPanel: 'menu',
        placementActive: true,
        selectedVillagerId: 'villager-1',
      }),
    ).toBe('close-panel');

    expect(
      resolveEscapeAction({
        villageViewActive: false,
        openPanel: null,
        placementActive: true,
        selectedVillagerId: 'villager-1',
      }),
    ).toBe('exit-placement');

    expect(
      resolveEscapeAction({
        villageViewActive: false,
        openPanel: null,
        placementActive: false,
        selectedVillagerId: 'villager-1',
      }),
    ).toBe('deselect-villager');

    expect(
      resolveEscapeAction({
        villageViewActive: false,
        openPanel: null,
        placementActive: false,
        selectedVillagerId: null,
      }),
    ).toBe('none');
  });

  it('allows camera keys during Village View while blocking gameplay shortcuts and leaving Tab/modifiers unhandled', () => {
    const snapshots: MapSnapshot[] = [];
    const { controller, getCamera } = createSceneController(snapshots);
    const latest = () => snapshots[snapshots.length - 1];

    controller.selectVillager('villager-2');
    controller.setVillageViewMode(true);
    const onExit = vi.fn();

    const initialCell = latest().selectedCell;
    const blockedKeys: Array<[string, boolean]> = [
      ['g', false],
      ['G', false],
      ['t', false],
      ['T', false],
      ['f', false],
      ['F', false],
      ['c', false],
      ['C', false],
      ['b', false],
      ['B', false],
      ['v', false],
      ['V', false],
      ['1', false],
      ['2', false],
      ['3', false],
      ['9', false],
      ['ArrowUp', false],
      ['ArrowDown', false],
      ['ArrowLeft', false],
      ['ArrowRight', false],
      ['Enter', false],
      [' ', false],
    ];

    for (const [key, shiftKey] of blockedKeys) {
      const res = handleVillageViewCanvasKeyDown(key, shiftKey, false, controller, onExit);
      expect(res, `key ${JSON.stringify(key)} should be blocked`).toEqual({
        handled: true,
        blocked: true,
      });
    }

    expect(latest().selectedVillagerId).toBe('villager-2');
    expect(latest().selectedCell).toEqual(initialCell);
    expect(latest().placementActive).toBe(false);
    expect(latest().villagers.every((v) => !v.hasActiveTask)).toBe(true);
    expect(onExit).not.toHaveBeenCalled();

    // Tab and modifier combos remain unhandled
    expect(
      handleVillageViewCanvasKeyDown('Tab', false, false, controller, onExit),
    ).toEqual({ handled: false, blocked: false });
    expect(
      handleVillageViewCanvasKeyDown('w', false, true, controller, onExit),
    ).toEqual({ handled: false, blocked: false });

    // Camera pan & zoom controls work within bounds
    const startCam = getCamera();
    expect(
      handleVillageViewCanvasKeyDown('d', false, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    const afterPanRight = getCamera();
    expect(afterPanRight.scrollX).not.toBe(startCam.scrollX);

    expect(
      handleVillageViewCanvasKeyDown('ArrowDown', true, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    const afterShiftArrow = getCamera();
    expect(afterShiftArrow.scrollY).not.toBe(afterPanRight.scrollY);

    expect(
      handleVillageViewCanvasKeyDown('+', false, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    expect(getCamera().zoom).toBeGreaterThan(startCam.zoom);

    expect(
      handleVillageViewCanvasKeyDown('-', false, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    expect(getCamera().zoom).toBeCloseTo(startCam.zoom, 5);

    expect(
      handleVillageViewCanvasKeyDown('0', false, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    expect(getCamera().zoom).toBeCloseTo(startCam.zoom, 5);

    // Escape exits without deselecting
    expect(
      handleVillageViewCanvasKeyDown('Escape', false, false, controller, onExit),
    ).toEqual({ handled: true, blocked: false });
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(latest().selectedVillagerId).toBe('villager-2');
  });

  it('resolves focus restore targets accurately for button vs Escape exits', () => {
    expect(resolveRestoreFocusTarget('button', false)).toBe('entry-button');
    expect(resolveRestoreFocusTarget('button', true)).toBe('entry-button');
    expect(resolveRestoreFocusTarget('escape', true)).toBe('canvas');
    expect(resolveRestoreFocusTarget('escape', false)).toBe('entry-button');
  });

  it('attaches and removes the global Escape listener across 10 repeated cycles without accumulation', () => {
    const target = new SpyEscapeTarget();
    const exits: number[] = [];

    for (let cycle = 0; cycle < 10; cycle += 1) {
      const detach = attachVillageViewEscapeListener(target, () => {
        exits.push(cycle);
      });
      expect(target.listeners.size).toBe(1);

      const prevented = target.dispatchEscape(true);
      expect(prevented.preventDefault).not.toHaveBeenCalled();
      expect(exits).toHaveLength(cycle);

      const active = target.dispatchEscape(false);
      expect(active.preventDefault).toHaveBeenCalledTimes(1);
      expect(active.stopPropagation).toHaveBeenCalledTimes(1);
      expect(exits).toHaveLength(cycle + 1);

      detach();
      expect(target.listeners.size).toBe(0);
      target.dispatchEscape(false);
      expect(exits).toHaveLength(cycle + 1);
    }
  });
});
