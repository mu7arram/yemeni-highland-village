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

import type { CreateVillageSimulationOptions } from '../sim/waterGathering';
import { IsometricMapScene } from '../game/isometricMapScene';
import {
  derivePlacementUiState,
  handlePlacementKeyboardCommand,
  inspectCellWithPlacedBuildings,
} from './placementUi';

function createSceneController(
  snapshots: MapSnapshot[],
  simulationOptions: CreateVillageSimulationOptions = {},
): {
  readonly scene: IsometricMapScene;
  readonly controller: MapController;
} {
  const map = createSampleMap();
  const scene = new IsometricMapScene(
    map,
    (snapshot) => snapshots.push(snapshot),
    simulationOptions,
  );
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
    enterPlacementMode: (origin) => scene.enterPlacementMode(origin),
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

  return { scene, controller };
}

describe('building placement UI state and keyboard integration', () => {
  it('exposes insufficient stone state at valid sites and leaves resources unchanged on rejected confirm', () => {
    const snapshots: MapSnapshot[] = [];
    const { controller } = createSceneController(snapshots, { initialStone: 0 });
    const latest = () => snapshots[snapshots.length - 1];

    const idleUi = derivePlacementUiState(latest());
    expect(idleUi.badgeTone).toBe('inactive');
    expect(idleUi.hasEnoughStone).toBe(false);
    expect(idleUi.stoneCostLabel).toBe('Cost: 3 stone (0 / 3 available)');

    handlePlacementKeyboardCommand('b', false, latest(), controller);
    controller.moveSelection('east');
    controller.moveSelection('east');
    controller.moveSelection('east');
    controller.moveSelection('south');

    const needStoneUi = derivePlacementUiState(latest());
    expect(needStoneUi.badgeTone).toBe('insufficient-stone');
    expect(needStoneUi.badgeIcon).toBe('!');
    expect(needStoneUi.badgeText).toBe('Needs 3 stone');
    expect(needStoneUi.canConfirm).toBe(false);
    expect(needStoneUi.liveAnnouncement).toMatch(/requires 3 stone/i);

    const rejected = handlePlacementKeyboardCommand('Enter', false, latest(), controller);
    expect(rejected.handled).toBe(true);
    expect(rejected.announcement).toMatch(/requires 3 stone/i);
    expect(latest().placedBuildings).toHaveLength(0);
    expect(latest().stoneCount).toBe(0);
    expect(latest().placementActive).toBe(true);
  });

  it('derives accessible valid/invalid states, deducts 3 stone on Enter, and inspects construction sites', () => {
    const map = createSampleMap();
    const snapshots: MapSnapshot[] = [];
    const { controller } = createSceneController(snapshots, { initialStone: 3 });

    const latest = () => snapshots[snapshots.length - 1];

    // Idle state
    const idleUi = derivePlacementUiState(latest());
    expect(idleUi.badgeTone).toBe('inactive');
    expect(idleUi.badgeIcon).toBe('○');
    expect(idleUi.hasEnoughStone).toBe(true);
    expect(idleUi.stoneCostLabel).toBe('Cost: 3 stone (3 available)');
    expect(idleUi.canConfirm).toBe(false);

    // Enter placement mode via B shortcut on default (7, 7) footpath tile -> invalid
    const enterKey = handlePlacementKeyboardCommand('b', false, latest(), controller);
    expect(enterKey.handled).toBe(true);
    expect(latest().placementActive).toBe(true);

    const invalidUi = derivePlacementUiState(latest());
    expect(invalidUi.badgeTone).toBe('invalid');
    expect(invalidUi.badgeIcon).toBe('✕');
    expect(invalidUi.badgeText).toBe('Invalid site');
    expect(invalidUi.canConfirm).toBe(false);
    expect(invalidUi.liveAnnouncement).toMatch(/footpath/i);

    // Pressing Enter on invalid site emits rejection feedback, adds no building, and keeps 3 stone
    const rejectedConfirm = handlePlacementKeyboardCommand(
      'Enter',
      false,
      latest(),
      controller,
    );
    expect(rejectedConfirm.handled).toBe(true);
    expect(rejectedConfirm.announcement).toMatch(/cannot place/i);
    expect(latest().lastPlacementFeedback?.outcome).toBe('rejected');
    expect(latest().placedBuildings).toHaveLength(0);
    expect(latest().stoneCount).toBe(3);
    expect(latest().placementActive).toBe(true);

    // Move to valid open 2x2 site (10, 8) using navigation steps: 3 east, 1 south
    controller.moveSelection('east');
    controller.moveSelection('east');
    controller.moveSelection('east');
    controller.moveSelection('south');

    const validUi = derivePlacementUiState(latest());
    expect(validUi.badgeTone).toBe('valid');
    expect(validUi.badgeIcon).toBe('✓');
    expect(validUi.badgeText).toBe('Valid 2×2 site');
    expect(validUi.candidateSummary).toContain('Col 10–11, Row 8–9');
    expect(validUi.canConfirm).toBe(true);

    // Confirm via Enter -> places unfinished site, deducts 3 stone, exits placement mode
    const placedConfirm = handlePlacementKeyboardCommand(
      'Enter',
      false,
      latest(),
      controller,
    );
    expect(placedConfirm.handled).toBe(true);
    expect(placedConfirm.failed).toBe(false);
    expect(placedConfirm.announcement).toMatch(/construction site/i);
    expect(latest().placementActive).toBe(false);
    expect(latest().placedBuildings).toHaveLength(1);
    expect(latest().unfinishedSiteCount).toBe(1);
    expect(latest().completedBuildingCount).toBe(0);
    expect(latest().stoneCount).toBe(0);
    expect(latest().lastPlacementFeedback?.outcome).toBe('placed');

    const afterPlaceUi = derivePlacementUiState(latest());
    expect(afterPlaceUi.badgeTone).toBe('inactive');
    expect(afterPlaceUi.candidateSummary).toContain('In progress: 1 · Built: 0');

    // Inspecting any cell in the placed 2x2 footprint reports blocked + unfinished structure metadata
    const inspection = inspectCellWithPlacedBuildings(
      map,
      latest().placedBuildings,
      { col: 11, row: 9 },
    );
    expect(inspection?.walkable).toBe(false);
    expect(inspection?.placedBuilding?.id).toBe('placeholder-building-1');
    expect(inspection?.placedBuilding?.status).toBe('under-construction');

    // Re-enter via B and cancel via Escape without altering placed count
    handlePlacementKeyboardCommand('B', false, latest(), controller);
    expect(latest().placementActive).toBe(true);
    const escapeResult = handlePlacementKeyboardCommand(
      'Escape',
      false,
      latest(),
      controller,
    );
    expect(escapeResult.handled).toBe(true);
    expect(latest().placementActive).toBe(false);
    expect(latest().placedBuildings).toHaveLength(1);
  });
});

