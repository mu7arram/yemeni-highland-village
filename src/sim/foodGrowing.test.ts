import { describe, expect, it } from 'vitest';
import { createSampleMap, getCellAt } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  SIMULATION_TICK_MS,
  validateWalkablePath,
} from './villagerMovement';
import {
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_TEND_TICKS,
  DEFAULT_FOOD_WORK_CELL,
  FOOD_PLOT_PROP_ID,
  findFoodPlotProp,
  isFoodPlotAdjacentWorkCell,
} from './foodGrowing';
import {
  DEFAULT_VILLAGER_SPECS,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  getAvailableFoodWorkCells,
  getAvailableWellWorkCells,
  getGatherStoneProgress,
  getGatherWaterProgress,
  getOccupiedFoodWorkCells,
  getOccupiedWellWorkCells,
  getTaskProgress,
  getTendPlotProgress,
  getVillagerById,
  isFoodWorkCellAvailable,
  placeVillageBuildingAt,
} from './waterGathering';

describe('deterministic food-growing simulation', () => {
  it('validates the designated growing plot and single adjacent work position', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);
    const plotProp = findFoodPlotProp(map);

    expect(plotProp?.id).toBe(FOOD_PLOT_PROP_ID);
    expect(plotProp?.kind).toBe('growing-plot');
    expect(sim.foodPlotPropId).toBe(FOOD_PLOT_PROP_ID);
    expect(sim.foodPlotCell).toEqual({ col: 5, row: 13 });
    expect(sim.foodWorkCell).toEqual(DEFAULT_FOOD_WORK_CELL);
    expect(sim.foodWorkTicksRequired).toBe(DEFAULT_FOOD_TEND_TICKS);
    expect(sim.foodHarvestYield).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(sim.resources.food).toBe(0);
    expect(sim.completedFoodTasks).toBe(0);
    expect(getOccupiedFoodWorkCells(sim)).toEqual([]);
    expect(getAvailableFoodWorkCells(map, sim)).toEqual([DEFAULT_FOOD_WORK_CELL]);
    expect(isFoodWorkCellAvailable(map, sim)).toBe(true);
    expect(
      isFoodPlotAdjacentWorkCell(map, sim.foodPlotCell, DEFAULT_FOOD_WORK_CELL),
    ).toBe(true);
    expect(isFoodPlotAdjacentWorkCell(map, sim.foodPlotCell, { col: 4, row: 13 })).toBe(
      false,
    );
    expect(isFoodPlotAdjacentWorkCell(map, sim.foodPlotCell, { col: -1, row: 13 })).toBe(
      false,
    );
    expect(getCellAt(map, DEFAULT_FOOD_WORK_CELL)?.walkable).toBe(true);

    // Every villager has a validated walkable connector to (6, 13)
    for (const entry of sim.villagers) {
      expect(entry.foodWorkConnector).not.toBeNull();
      expect(entry.foodWorkConnector?.workCell).toEqual(DEFAULT_FOOD_WORK_CELL);
      expect(validateWalkablePath(map, entry.foodWorkConnector!.path)).toEqual({
        valid: true,
      });
    }

    // Invalid configuration options throw cleanly
    expect(() =>
      createVillageSimulation(map, { foodWorkTicksRequired: 0 }),
    ).toThrow(/positive integer/i);
    expect(() =>
      createVillageSimulation(map, { foodHarvestYield: 0 }),
    ).toThrow(/positive integer/i);
    expect(() =>
      createVillageSimulation(map, { initialFood: -1 }),
    ).toThrow(/non-negative integer/i);
    expect(() =>
      createVillageSimulation(map, { foodPlotPropId: 'missing-plot' }),
    ).toThrow(/not found/i);
    expect(() =>
      createVillageSimulation(map, { foodWorkCell: { col: 5, row: 13 } }),
    ).toThrow(/walkable and cardinally adjacent/i);
    expect(() =>
      createVillageSimulation(map, {
        villagers: [
          {
            ...DEFAULT_VILLAGER_SPECS[0],
            foodWorkConnector: [{ col: 5, row: 5 }],
          },
        ],
      }),
    ).toThrow(/must equal foodWorkCell/i);
  });

  it('completes a full tending cycle, harvests fixed +2 food once, and returns to idle route', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const foodWorkTicksRequired = 10;
    const initial = createVillageSimulation(map, {
      ticksPerCell,
      foodWorkTicksRequired,
    });
    const baseline = createVillageSimulation(map, {
      ticksPerCell,
      foodWorkTicksRequired,
    });

    const assigned = assignTendPlotTask(map, initial, 'villager-3');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // Unassigned villagers remain untouched
    expect(getVillagerById(assigned.state, 'villager-1')).toBe(
      getVillagerById(initial, 'villager-1'),
    );
    expect(getVillagerById(assigned.state, 'villager-2')).toBe(
      getVillagerById(initial, 'villager-2'),
    );

    const active3 = getVillagerById(assigned.state, 'villager-3')!;
    expect(active3.activity).toBe('moving-to-plot');
    expect(active3.activeTask?.kind).toBe('tend-plot');
    expect(active3.activeTask?.workCell).toEqual(DEFAULT_FOOD_WORK_CELL);
    expect(validateWalkablePath(map, active3.activeTask!.route)).toEqual({ valid: true });
    expect(getAvailableFoodWorkCells(map, assigned.state)).toEqual([]);
    expect(isFoodWorkCellAvailable(map, assigned.state)).toBe(false);
    // Water spots remain completely unaffected
    expect(getAvailableWellWorkCells(map, assigned.state)).toHaveLength(2);
    expect(getOccupiedWellWorkCells(assigned.state)).toEqual([]);

    // Villager 3 starts at (8, 10); shortest loop slice to (7, 10) is 1 step + 4 connector steps = 5 segments * 4 ticks = 20 ticks
    let sim = advanceVillageTicks(assigned.state, 20);
    let base = advanceVillageTicks(baseline, 20);
    let v3 = getVillagerById(sim, 'villager-3')!;
    expect(v3.activity).toBe('tending-plot');
    expect(v3.villager.currentCell).toEqual({ col: 6, row: 13 });
    expect(v3.villager.facing).toBe('west');
    expect(getTendPlotProgress(v3.activeTask)).toBe(0);
    expect(getGatherWaterProgress(v3.activeTask)).toBe(0);
    expect(getGatherStoneProgress(v3.activeTask)).toBe(0);
    expect(sim.resources.food).toBe(0);

    // Other villagers continue their normal idle loops unaffected
    expect(getVillagerById(sim, 'villager-1')?.villager.position).toEqual(
      getVillagerById(base, 'villager-1')?.villager.position,
    );
    expect(getVillagerById(sim, 'villager-2')?.villager.position).toEqual(
      getVillagerById(base, 'villager-2')?.villager.position,
    );

    // Halfway through tending: 50% progress, no premature food yield
    sim = advanceVillageTicks(sim, 5);
    v3 = getVillagerById(sim, 'villager-3')!;
    expect(getTendPlotProgress(v3.activeTask)).toBe(0.5);
    expect(getTaskProgress(v3.activeTask)).toBe(0.5);
    expect(sim.resources.food).toBe(0);

    // Tick 9: 90% progress, food still 0
    sim = advanceVillageTicks(sim, 4);
    expect(getTendPlotProgress(getVillagerById(sim, 'villager-3')!.activeTask)).toBe(0.9);
    expect(sim.resources.food).toBe(0);

    // Tick 10: completes tending -> +2 food, starts returning while plot spot stays reserved
    sim = advanceVillageTick(sim);
    v3 = getVillagerById(sim, 'villager-3')!;
    expect(sim.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(sim.resources.water).toBe(0);
    expect(sim.resources.stone).toBe(0);
    expect(sim.completedFoodTasks).toBe(1);
    expect(v3.activity).toBe('returning-to-route');
    expect(v3.activeTask).toBeNull();
    expect(v3.returnState?.taskKind).toBe('tend-plot');
    expect(getOccupiedFoodWorkCells(sim)).toEqual([DEFAULT_FOOD_WORK_CELL]);
    expect(isFoodWorkCellAvailable(map, sim)).toBe(false);

    // Return connector length is 5 cells (4 segments * 4 ticks = 16 ticks) -> resumes own idle loop at (7, 10) with no duplicate yield
    sim = advanceVillageTicks(sim, 16);
    base = advanceVillageTicks(baseline, 20 + 10 + 16);
    v3 = getVillagerById(sim, 'villager-3')!;
    expect(sim.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(sim.completedFoodTasks).toBe(1);
    expect(v3.activity).toBe('walking-route');
    expect(v3.returnState).toBeNull();
    expect(getOccupiedFoodWorkCells(sim)).toEqual([]);
    expect(isFoodWorkCellAvailable(map, sim)).toBe(true);
    expect(v3.villager.currentCell).toEqual({ col: 7, row: 10 });
    expect(v3.villager.routeIndex).toBe(1);
    expect(v3.villager.segmentTick).toBe(0);
    expect(v3.villager.facing).toBe('west');
    expect(v3.villager.tickCount).toBe(getVillagerById(base, 'villager-3')!.villager.tickCount);

    // Villager 1 and Villager 2 can also complete growing-plot tending and return to their own idle loops
    for (const [id, resumeCell] of [
      ['villager-1', { col: 5, row: 7 }],
      ['villager-2', { col: 8, row: 7 }],
    ] as const) {
      const assignedOther = assignTendPlotTask(map, sim, id);
      expect(assignedOther.ok).toBe(true);
      if (!assignedOther.ok) return;
      const done = advanceVillageTicks(assignedOther.state, 200);
      const villagerAfter = getVillagerById(done, id)!;
      expect(villagerAfter.activity).toBe('walking-route');
      expect(villagerAfter.villager.route).toEqual(
        DEFAULT_VILLAGER_SPECS.find((item) => item.id === id)!.route,
      );
      expect(
        DEFAULT_VILLAGER_SPECS.find((item) => item.id === id)!.route.some(
          (cell) => cell.col === resumeCell.col && cell.row === resumeCell.row,
        ),
      ).toBe(true);
      sim = done;
    }
    expect(sim.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD * 3);
    expect(sim.completedFoodTasks).toBe(3);
  });

  it('enforces single-occupant plot access without queuing while moving, tending, returning, or blocking missing/invalid plots', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      ticksPerCell: 2,
      foodWorkTicksRequired: 4,
    });

    expect(assignTendPlotTask(map, initial, 'missing-id')).toMatchObject({
      ok: false,
      reason: 'villager-not-found',
    });

    const first = assignTendPlotTask(map, initial, 'villager-3');
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // Already-active villager cannot take a second food, water, or stone task
    const sameFood = assignTendPlotTask(map, first.state, 'villager-3');
    expect(sameFood.ok).toBe(false);
    if (!sameFood.ok) {
      expect(sameFood.reason).toBe('task-already-active');
      expect(sameFood.state).toBe(first.state);
    }
    const sameWater = assignGatherWaterTask(map, first.state, 'villager-3');
    expect(sameWater.ok).toBe(false);
    if (!sameWater.ok) {
      expect(sameWater.reason).toBe('task-already-active');
      expect(sameWater.message).toMatch(/tending the growing plot/i);
    }
    const sameStone = assignGatherStoneTask(map, first.state, 'villager-3');
    expect(sameStone.ok).toBe(false);
    if (!sameStone.ok) {
      expect(sameStone.reason).toBe('task-already-active');
      expect(sameStone.message).toMatch(/tending the growing plot/i);
    }

    // Second villager is rejected cleanly with no queuing while first is moving-to-plot
    const rejectedMoving = assignTendPlotTask(map, first.state, 'villager-1');
    expect(rejectedMoving.ok).toBe(false);
    if (!rejectedMoving.ok) {
      expect(rejectedMoving.reason).toBe('no-available-work-cell');
      expect(rejectedMoving.state).toBe(first.state);
      expect(rejectedMoving.state.resources.food).toBe(0);
    }

    // Advance until Villager 3 is tending-plot (5 segments * 2 = 10 ticks); still rejected
    const tending = advanceVillageTicks(first.state, 10);
    expect(getVillagerById(tending, 'villager-3')?.activity).toBe('tending-plot');
    const rejectedTending = assignTendPlotTask(map, tending, 'villager-2');
    expect(rejectedTending.ok).toBe(false);
    if (!rejectedTending.ok) {
      expect(rejectedTending.reason).toBe('no-available-work-cell');
      expect(rejectedTending.state).toBe(tending);
    }

    // Complete tending (4 ticks) -> enters returning-to-route; spot stays reserved while returning
    const completed = advanceVillageTicks(tending, 4);
    expect(completed.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(getVillagerById(completed, 'villager-3')?.activity).toBe('returning-to-route');
    expect(getVillagerById(completed, 'villager-1')?.activity).toBe('walking-route');
    expect(getVillagerById(completed, 'villager-2')?.activity).toBe('walking-route');
    expect(isFoodWorkCellAvailable(map, completed)).toBe(false);

    // Second tending assignment is rejected without changing state while Villager 3 is returning
    const rejectedReturning = assignTendPlotTask(map, completed, 'villager-1');
    expect(rejectedReturning.ok).toBe(false);
    if (!rejectedReturning.ok) {
      expect(rejectedReturning.reason).toBe('no-available-work-cell');
      expect(rejectedReturning.state).toBe(completed);
    }

    // Finish return connector (4 segments * 2 = 8 ticks) -> Villager 3 resumes idle route and spot reopens
    const resumed = advanceVillageTicks(completed, 8);
    expect(getVillagerById(resumed, 'villager-3')?.activity).toBe('walking-route');
    expect(isFoodWorkCellAvailable(map, resumed)).toBe(true);

    const nextAccepted = assignTendPlotTask(map, resumed, 'villager-1');
    expect(nextAccepted.ok).toBe(true);

    // Missing growing plot or blocked work cell fails cleanly without mutating food count
    const mapWithoutPlot = {
      ...map,
      props: map.props.filter((prop) => prop.id !== FOOD_PLOT_PROP_ID),
    };
    const missingPlot = assignTendPlotTask(mapWithoutPlot, resumed, 'villager-2');
    expect(missingPlot.ok).toBe(false);
    if (!missingPlot.ok) {
      expect(missingPlot.reason).toBe('food-plot-not-found');
      expect(missingPlot.state.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    }

    const mapBlockedWorkCell = {
      ...map,
      cells: map.cells.map((cell) =>
        cell.col === DEFAULT_FOOD_WORK_CELL.col &&
        cell.row === DEFAULT_FOOD_WORK_CELL.row
          ? { ...cell, walkable: false }
          : cell,
      ),
    };
    const blockedWorkCell = assignTendPlotTask(
      mapBlockedWorkCell,
      resumed,
      'villager-2',
    );
    expect(blockedWorkCell.ok).toBe(false);
    if (!blockedWorkCell.ok) {
      expect(blockedWorkCell.reason).toBe('invalid-work-cell');
      expect(blockedWorkCell.state.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    }
  });

  it('keeps the plot work position reserved when a villager switches off before leaving (6, 13) and preserves construction progress when switching', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      ticksPerCell: 4,
      workTicksRequired: 4,
      foodWorkTicksRequired: 4,
      constructionWorkTicksRequired: 20,
      initialStone: 3,
    });

    const assignedFood = assignTendPlotTask(map, initial, 'villager-3');
    expect(assignedFood.ok).toBe(true);
    if (!assignedFood.ok) return;

    // 5 segments * 4 ticks = 20 travel ticks + 4 tending ticks = 24 ticks -> completes at (6, 13)
    const completed = advanceVillageTicks(assignedFood.state, 24);
    const v3Completed = getVillagerById(completed, 'villager-3')!;
    expect(completed.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(v3Completed.activity).toBe('returning-to-route');
    expect(v3Completed.villager.currentCell).toEqual(DEFAULT_FOOD_WORK_CELL);

    // Immediately reassign Villager 3 to water while still standing on (6, 13)
    const switchedToWater = assignGatherWaterTask(map, completed, 'villager-3');
    expect(switchedToWater.ok).toBe(true);
    if (!switchedToWater.ok) return;

    const v3Switched = getVillagerById(switchedToWater.state, 'villager-3')!;
    expect(v3Switched.activity).toBe('moving-to-well');
    expect(v3Switched.returnState).toBeNull();
    expect(v3Switched.villager.currentCell).toEqual(DEFAULT_FOOD_WORK_CELL);

    // Plot spot stays reserved while Villager 3 still occupies (6, 13)
    expect(isFoodWorkCellAvailable(map, switchedToWater.state)).toBe(false);
    expect(getOccupiedFoodWorkCells(switchedToWater.state)).toEqual([
      DEFAULT_FOOD_WORK_CELL,
    ]);
    const rejectedImmediate = assignTendPlotTask(
      map,
      switchedToWater.state,
      'villager-1',
    );
    expect(rejectedImmediate.ok).toBe(false);
    if (!rejectedImmediate.ok) {
      expect(rejectedImmediate.reason).toBe('no-available-work-cell');
      expect(rejectedImmediate.state).toBe(switchedToWater.state);
    }

    // Advance 4 ticks (1 full cell) -> Villager 3 moves to (7, 13) and plot spot reopens
    const movedClear = advanceVillageTicks(switchedToWater.state, 4);
    expect(getVillagerById(movedClear, 'villager-3')?.villager.currentCell).toEqual({
      col: 7,
      row: 13,
    });
    expect(isFoodWorkCellAvailable(map, movedClear)).toBe(true);
    expect(assignTendPlotTask(map, movedClear, 'villager-1').ok).toBe(true);

    // Switching off an active construction site to tend-plot preserves construction ticks without stone refund
    const placed = placeVillageBuildingAt(map, initial, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const builtAssign = assignConstructBuildingTask(
      map,
      placed.state,
      'villager-2',
      placed.building.id,
    );
    expect(builtAssign.ok).toBe(true);
    if (!builtAssign.ok) return;

    const midBuild = advanceVillageTicks(builtAssign.state, 3 * 4 + 6);
    expect(midBuild.buildingPlacement.placedBuildings[0].workTicksCompleted).toBe(6);

    const switchedToPlot = assignTendPlotTask(map, midBuild, 'villager-2');
    expect(switchedToPlot.ok).toBe(true);
    if (!switchedToPlot.ok) return;
    expect(switchedToPlot.state.resources.stone).toBe(0);
    expect(switchedToPlot.state.buildingPlacement.placedBuildings[0].workTicksCompleted).toBe(6);
    expect(getVillagerById(switchedToPlot.state, 'villager-2')?.activity).toBe('moving-to-plot');
  });

  it('matches fixed tick stepping with bounded elapsed-time accumulation', () => {
    const map = createSampleMap();
    const defaultSim = createVillageSimulation(map);
    const defaultFood = assignTendPlotTask(map, defaultSim, 'villager-3');
    expect(defaultFood.ok).toBe(true);
    if (!defaultFood.ok) return;

    const totalTicks = 5 * DEFAULT_TICKS_PER_CELL + DEFAULT_FOOD_TEND_TICKS;
    let acc = 0;
    let stepped = defaultFood.state;
    for (let i = 0; i < totalTicks * 2; i += 1) {
      const result = advanceVillageSimulationElapsed(
        acc,
        SIMULATION_TICK_MS / 2,
        stepped,
      );
      acc = result.accumulatorMs;
      stepped = result.state;
    }

    expect(acc).toBe(0);
    expect(stepped.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(stepped).toEqual(advanceVillageTicks(defaultFood.state, totalTicks));
  });
});
