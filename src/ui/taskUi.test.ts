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

import { DEFAULT_CONSTRUCTION_TICKS } from '../sim/construction';
import {
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_TEND_TICKS,
} from '../sim/foodGrowing';
import type { CreateVillageSimulationOptions } from '../sim/waterGathering';
import { IsometricMapScene } from '../game/isometricMapScene';
import {
  deriveSequentialVillagerTarget,
  deriveVillagerTaskHint,
  describeTaskTransition,
  formatActivityLabel,
  formatShortActivity,
  handleTaskKeyboardCommand,
} from './taskUi';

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

describe('villager stone and water task UI integration', () => {
  it('handles T/G shortcuts with modifier guard, formats activities/hints, and announces single-capacity rejection and completion', () => {
    const snapshots: MapSnapshot[] = [];
    const { scene, controller } = createSceneController(snapshots);

    const latest = () => snapshots[snapshots.length - 1];

    expect(deriveVillagerTaskHint(latest(), null)).toMatch(
      /Gather water, Gather stone, or Tend plot/i,
    );

    // Fix 6: stationary newcomer standing at home reports "Resting" instead of "Walking"
    expect(
      formatShortActivity({
        id: 'villager-4',
        label: 'Villager 4',
        currentCell: { col: 10, row: 10 },
        facing: 'south',
        activity: 'walking-route',
        hasActiveTask: false,
        activeTaskKind: null,
        isWaitingForWater: false,
        isStationaryHome: true,
        gatheringProgress: 0,
        assignedWorkCell: null,
        assignedBuildingId: null,
      }),
    ).toBe('Resting');
    expect(
      formatActivityLabel({
        id: 'villager-4',
        label: 'Villager 4',
        currentCell: { col: 10, row: 10 },
        facing: 'south',
        activity: 'walking-route',
        hasActiveTask: false,
        activeTaskKind: null,
        isWaitingForWater: false,
        isStationaryHome: true,
        gatheringProgress: 0,
        assignedWorkCell: null,
        assignedBuildingId: null,
      }),
    ).toBe('Resting at home (Col 10, Row 10)');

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
      /gathering stone \(repeating/i,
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

    // Finish stone gathering -> announces Stone gathered! and continues gathering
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
      /stone count is now 1/i,
    );

    // Stopping Villager 2 via Stop working frees the stone spot immediately
    controller.selectVillager('villager-2');
    const stopStone = controller.stopWorkingTask();
    expect(stopStone.ok).toBe(true);
    const reopenedSnap = latest();
    expect(reopenedSnap.availableStoneWorkPositions).toBe(1);
    controller.selectVillager('villager-1');
    const acceptedAfterStop = handleTaskKeyboardCommand('t', false, controller);
    expect(acceptedAfterStop.handled).toBe(true);
    expect(acceptedAfterStop.announcement).toMatch(/limestone boulder/i);
  });

  it('handles C shortcut for construction, switching announcements, single-builder rejection, and completion', () => {
    const snapshots: MapSnapshot[] = [];
    const { scene, controller } = createSceneController(snapshots, {
      initialStone: 3,
      constructionWorkTicksRequired: 20,
    });
    const latest = () => snapshots[snapshots.length - 1];

    // Modifier-held C shortcut is ignored
    expect(handleTaskKeyboardCommand('c', true, controller)).toEqual({
      handled: false,
      announcement: null,
    });

    // Place a 2x2 construction site at (10, 8)
    controller.enterPlacementMode({ col: 10, row: 8 });
    expect(controller.confirmPlacement().ok).toBe(true);
    expect(latest().unfinishedSiteCount).toBe(1);

    // Select Villager 2 and press C to assign construction
    controller.selectVillager('villager-2');
    const selectedSnap = latest();
    expect(deriveVillagerTaskHint(selectedSnap, selectedSnap.villagers[1])).toMatch(
      /Build site \(C\)/i,
    );

    const assignBuild = handleTaskKeyboardCommand('c', false, controller);
    expect(assignBuild.handled).toBe(true);
    expect(assignBuild.announcement).toMatch(/construction site/i);

    const movingSnap = latest();
    expect(describeTaskTransition(selectedSnap, movingSnap)).toMatch(
      /walking to the construction site/i,
    );
    const v2Moving = movingSnap.villagers.find((v) => v.id === 'villager-2')!;
    expect(formatShortActivity(v2Moving)).toBe('To site');
    expect(formatActivityLabel(v2Moving)).toMatch(/Col 11, Row 7/);

    // Selecting Villager 1 and pressing C rejects cleanly without queuing
    controller.selectVillager('villager-1');
    const rejectedSecond = handleTaskKeyboardCommand('C', false, controller);
    expect(rejectedSecond.handled).toBe(true);
    expect(rejectedSecond.announcement).toMatch(/already assigned/i);

    // Advance 3 cells (3 * 35 ticks) -> Villager 2 reaches (11, 7) and starts constructing
    for (let tick = 0; tick < 3 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const arrivedSnap = latest();
    const v2Building = arrivedSnap.villagers.find((v) => v.id === 'villager-2')!;
    expect(v2Building.activity).toBe('constructing');
    expect(formatShortActivity(v2Building)).toBe('Building 0%');
    expect(formatActivityLabel(v2Building)).toMatch(/Constructing site/);

    // Advance 10 ticks -> 50% progress
    for (let tick = 0; tick < 10; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const midBuildSnap = latest();
    expect(midBuildSnap.constructionSites[0].progress).toBeCloseTo(0.5, 2);
    expect(
      deriveVillagerTaskHint(
        midBuildSnap,
        midBuildSnap.villagers.find((v) => v.id === 'villager-2')!,
      ),
    ).toMatch(/switch tasks while keeping site progress/i);

    // Switch Villager 2 to Gather water via G -> progress preserved, announcement mentions preserved progress
    controller.selectVillager('villager-2');
    const beforeSwitch = latest();
    const switchToWater = handleTaskKeyboardCommand('g', false, controller);
    expect(switchToWater.handled).toBe(true);
    expect(switchToWater.announcement).toMatch(/construction progress preserved/i);
    const afterSwitch = latest();
    expect(describeTaskTransition(beforeSwitch, afterSwitch)).toMatch(
      /progress is preserved/i,
    );
    expect(afterSwitch.constructionSites[0].assignedBuilderId).toBeNull();
    expect(afterSwitch.constructionSites[0].workTicksCompleted).toBe(10);

    // Assign Villager 3 via C to finish the remaining 10 ticks of construction
    controller.selectVillager('villager-3');
    const assignTakeover = handleTaskKeyboardCommand('c', false, controller);
    expect(assignTakeover.handled).toBe(true);
    expect(assignTakeover.announcement).toMatch(/construction site/i);

    let prevSnap = latest();
    for (let tick = 0; tick < 12 * DEFAULT_TICKS_PER_CELL + DEFAULT_CONSTRUCTION_TICKS; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      if (latest().completedBuildingCount === 1) {
        break;
      }
      prevSnap = latest();
    }

    const doneSnap = latest();
    expect(doneSnap.completedBuildingCount).toBe(1);
    expect(doneSnap.unfinishedSiteCount).toBe(0);
    expect(describeTaskTransition(prevSnap, doneSnap)).toMatch(
      /Construction complete!/i,
    );
  });

  it('suppresses task transition announcements when a saved village replaces sessionRevision', () => {
    const snapshots: MapSnapshot[] = [];
    const { scene, controller } = createSceneController(snapshots, {
      initialWater: 2,
      initialStone: 4,
    });
    const saved = controller.exportSave('2026-12-13T18:10:00.000Z');

    const freshSnapshots: MapSnapshot[] = [];
    const fresh = createSceneController(freshSnapshots);
    const beforeLoad = freshSnapshots[freshSnapshots.length - 1];
    expect(fresh.controller.loadSave(saved).ok).toBe(true);
    const afterLoad = freshSnapshots[freshSnapshots.length - 1];

    expect(afterLoad.sessionRevision).toBe(beforeLoad.sessionRevision + 1);
    expect(afterLoad.waterCount).toBe(2);
    expect(describeTaskTransition(beforeLoad, afterLoad)).toBeNull();
    void scene;
  });

  it('handles F shortcut for growing-plot tending, single-occupant rejection, progress labels, switching from construction, and +2 food harvest announcement', () => {
    const snapshots: MapSnapshot[] = [];
    const { scene, controller } = createSceneController(snapshots, {
      initialStone: 3,
      initialWater: 5,
      constructionWorkTicksRequired: 20,
    });
    const latest = () => snapshots[snapshots.length - 1];

    // Modifier-held F shortcut is ignored
    expect(handleTaskKeyboardCommand('f', true, controller)).toEqual({
      handled: false,
      announcement: null,
    });

    // Select Villager 3 and press F to assign growing-plot tending
    controller.selectVillager('villager-3');
    const selectedSnap = latest();
    expect(
      describeTaskTransition(snapshots[snapshots.length - 2], selectedSnap),
    ).toMatch(/Tend plot \(F\)/i);

    const assignFood = handleTaskKeyboardCommand('f', false, controller);
    expect(assignFood.handled).toBe(true);
    expect(assignFood.announcement).toMatch(/growing plot/i);

    const movingSnap = latest();
    expect(describeTaskTransition(selectedSnap, movingSnap)).toMatch(
      /walking to the growing plot/i,
    );
    const v3Moving = movingSnap.villagers.find((v) => v.id === 'villager-3')!;
    expect(formatShortActivity(v3Moving)).toBe('To plot');
    expect(formatActivityLabel(v3Moving)).toMatch(/Col 6, Row 13/);
    expect(deriveVillagerTaskHint(movingSnap, v3Moving)).toMatch(
      /tending the growing plot \(repeating/i,
    );

    // Selecting Villager 1 while plot spot is occupied -> hint and F rejection stay clear
    controller.selectVillager('villager-1');
    const v1Idle = latest().villagers.find((v) => v.id === 'villager-1')!;
    expect(deriveVillagerTaskHint(latest(), v1Idle)).toMatch(
      /growing-plot work position is currently occupied/i,
    );
    const rejectedFood = handleTaskKeyboardCommand('F', false, controller);
    expect(rejectedFood.handled).toBe(true);
    expect(rejectedFood.announcement).toMatch(/occupied/i);

    // Advance 5 cells -> Villager 3 reaches (6, 13) and reaches ~50% tending
    for (let tick = 0; tick < 5 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const startTendingSnap = latest();
    for (let tick = 0; tick < Math.floor(DEFAULT_FOOD_TEND_TICKS / 2); tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const midTendingSnap = latest();
    const v3Mid = midTendingSnap.villagers.find((v) => v.id === 'villager-3')!;
    expect(formatShortActivity(v3Mid)).toMatch(/^Food \d+%$/);
    expect(formatActivityLabel(v3Mid)).toMatch(/Tending growing plot/);

    // Complete tending cycle 1 -> announces Food harvested! +2 food and continues tending
    for (let tick = 0; tick < Math.ceil(DEFAULT_FOOD_TEND_TICKS / 2); tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const harvestedSnap = latest();
    expect(harvestedSnap.foodCount).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(harvestedSnap.completedFoodTasks).toBe(1);
    expect(harvestedSnap.availableFoodWorkPositions).toBe(0);
    expect(describeTaskTransition(startTendingSnap, harvestedSnap)).toMatch(
      /Food harvested! \+2 food \(Food count is now 2, harvests: 1\)\. Villager 3 continues tending/i,
    );

    // Cycle 2 completes automatically without reassigning
    for (let tick = 0; tick < DEFAULT_FOOD_TEND_TICKS; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const harvested2Snap = latest();
    expect(harvested2Snap.foodCount).toBe(DEFAULT_FOOD_HARVEST_YIELD * 2);
    expect(harvested2Snap.completedFoodTasks).toBe(2);
    expect(describeTaskTransition(harvestedSnap, harvested2Snap)).toMatch(
      /Food harvested! \+2 food \(Food count is now 4, harvests: 2\)/i,
    );

    // Stopping tending announces return and frees plot spot once Villager 3 returns to route
    controller.selectVillager('villager-3');
    const beforeStop = latest();
    const stopResult = controller.stopTendPlotTask();
    expect(stopResult.ok).toBe(true);
    expect(stopResult.message).toMatch(/stopped tending/i);
    expect(describeTaskTransition(beforeStop, latest())).toMatch(
      /stopped tending the growing plot/i,
    );

    // Finish return route -> plot spot reopens
    for (let tick = 0; tick < 4 * DEFAULT_TICKS_PER_CELL; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    expect(latest().availableFoodWorkPositions).toBe(1);

    // Switching off active tend-plot directly to water announces cleanly
    controller.selectVillager('villager-3');
    expect(handleTaskKeyboardCommand('f', false, controller).handled).toBe(true);
    const beforeSwitchFromPlot = latest();
    expect(handleTaskKeyboardCommand('g', false, controller).handled).toBe(true);
    expect(describeTaskTransition(beforeSwitchFromPlot, latest())).toMatch(
      /stopped tending the growing plot and switched to the village well/i,
    );
    // Finish return/water so plot spot is free for the construction switch check below
    for (let tick = 0; tick < 12 * DEFAULT_TICKS_PER_CELL + 100; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }

    // Switching off an active construction site to tend-plot via F preserves site progress
    controller.enterPlacementMode({ col: 10, row: 8 });
    expect(controller.confirmPlacement().ok).toBe(true);
    controller.selectVillager('villager-2');
    expect(handleTaskKeyboardCommand('c', false, controller).handled).toBe(true);
    let safety = 0;
    while (
      latest().villagers.find((v) => v.id === 'villager-2')?.activity !== 'constructing' &&
      safety < 12 * DEFAULT_TICKS_PER_CELL
    ) {
      scene.update(safety * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
      safety += 1;
    }
    for (let tick = 0; tick < 5; tick += 1) {
      scene.update(tick * SIMULATION_TICK_MS, SIMULATION_TICK_MS);
    }
    const beforeSwitch = latest();
    expect(beforeSwitch.constructionSites[0].workTicksCompleted).toBe(5);
    const switchToPlot = handleTaskKeyboardCommand('f', false, controller);
    expect(switchToPlot.handled).toBe(true);
    expect(switchToPlot.failed).toBe(false);
    expect(switchToPlot.announcement).toMatch(/construction progress preserved/i);
    const afterSwitch = latest();
    expect(describeTaskTransition(beforeSwitch, afterSwitch)).toMatch(
      /growing plot to tend food.*progress is preserved/i,
    );
    expect(afterSwitch.constructionSites[0].workTicksCompleted).toBe(5);

    // Assigning an already-occupied plot spot reports failed: true cleanly
    controller.selectVillager('villager-1');
    const failedPlot = handleTaskKeyboardCommand('f', false, controller);
    expect(failedPlot.handled).toBe(true);
    expect(failedPlot.failed).toBe(true);
  });
});

describe('sequential villager selection and assignment', () => {
  it('cycles through idle villagers in order, assigns distinct jobs without unintended reassignment, and wraps to working villagers', () => {
    const snapshots: MapSnapshot[] = [];
    const { controller } = createSceneController(snapshots, {
      initialWater: 4,
    });
    const latest = () => snapshots[snapshots.length - 1];

    // No villager selected -> suggests first idle villager
    expect(
      deriveSequentialVillagerTarget(latest().villagers, latest().selectedVillagerId),
    ).toEqual({
      nextVillagerId: 'villager-1',
      isIdleTarget: true,
      otherIdleCount: 3,
    });

    // Select Villager 1 and assign Gather water
    controller.selectVillager('villager-1');
    expect(
      deriveSequentialVillagerTarget(latest().villagers, latest().selectedVillagerId),
    ).toEqual({
      nextVillagerId: 'villager-2',
      isIdleTarget: true,
      otherIdleCount: 2,
    });
    expect(controller.assignGatherWaterTask().ok).toBe(true);

    // Move to next idle villager (Villager 2) and assign Gather stone
    const secondTarget = deriveSequentialVillagerTarget(
      latest().villagers,
      latest().selectedVillagerId,
    );
    expect(secondTarget).toEqual({
      nextVillagerId: 'villager-2',
      isIdleTarget: true,
      otherIdleCount: 2,
    });
    controller.selectVillager(secondTarget.nextVillagerId!);
    expect(controller.assignGatherStoneTask().ok).toBe(true);

    // Villager 1 remains assigned to water
    expect(latest().villagers.find((v) => v.id === 'villager-1')?.activeTaskKind).toBe(
      'gather-water',
    );

    // Move to next idle villager (Villager 3) and assign Tend plot
    const thirdTarget = deriveSequentialVillagerTarget(
      latest().villagers,
      latest().selectedVillagerId,
    );
    expect(thirdTarget).toEqual({
      nextVillagerId: 'villager-3',
      isIdleTarget: true,
      otherIdleCount: 1,
    });
    controller.selectVillager(thirdTarget.nextVillagerId!);
    expect(controller.assignTendPlotTask().ok).toBe(true);

    // All three keep their distinct jobs with no unintended reassignment
    const afterAllAssigned = latest().villagers;
    expect(afterAllAssigned.find((v) => v.id === 'villager-1')?.activeTaskKind).toBe(
      'gather-water',
    );
    expect(afterAllAssigned.find((v) => v.id === 'villager-2')?.activeTaskKind).toBe(
      'gather-stone',
    );
    expect(afterAllAssigned.find((v) => v.id === 'villager-3')?.activeTaskKind).toBe(
      'tend-plot',
    );

    // With no idle villagers left, sequential target cycles to the next working villager
    expect(
      deriveSequentialVillagerTarget(latest().villagers, latest().selectedVillagerId),
    ).toEqual({
      nextVillagerId: 'villager-1',
      isIdleTarget: false,
      otherIdleCount: 0,
    });
  });

  it('wraps around idle villagers when starting mid-roster and returns null for a single villager', () => {
    const snapshots: MapSnapshot[] = [];
    const { controller } = createSceneController(snapshots);
    const latest = () => snapshots[snapshots.length - 1];

    // Assign Villager 3, leave Villager 1 and 2 idle, select Villager 2 -> wraps to Villager 1
    controller.selectVillager('villager-3');
    expect(controller.assignTendPlotTask().ok).toBe(true);
    controller.selectVillager('villager-2');

    expect(
      deriveSequentialVillagerTarget(latest().villagers, latest().selectedVillagerId),
    ).toEqual({
      nextVillagerId: 'villager-1',
      isIdleTarget: true,
      otherIdleCount: 1,
    });

    // Single-villager edge case
    expect(deriveSequentialVillagerTarget([latest().villagers[0]], 'villager-1')).toEqual({
      nextVillagerId: null,
      isIdleTarget: false,
      otherIdleCount: 0,
    });
  });
});
