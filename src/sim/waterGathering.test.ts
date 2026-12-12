import { describe, expect, it } from 'vitest';
import { createSampleMap, getCellAt } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  DEFAULT_VILLAGER_ROUTE,
  MAX_FRAME_DELTA_MS,
  SIMULATION_TICK_MS,
  validateWalkablePath,
} from './villagerMovement';
import {
  DEFAULT_WATER_GATHER_TICKS,
  DEFAULT_WELL_WORK_CELL,
  WELL_PROP_ID,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignGatherWaterTask,
  buildValidatedRouteToWorkCell,
  createVillageSimulation,
  findWellProp,
  getGatherWaterProgress,
  isWellAdjacentWorkCell,
} from './waterGathering';

describe('water-gathering simulation', () => {
  it('initializes around the village well and validates the adjacent walkable work cell', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);
    const well = findWellProp(map);

    expect(well?.id).toBe(WELL_PROP_ID);
    expect(sim.wellCell).toEqual({ col: 6, row: 6 });
    expect(sim.wellWorkCell).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(isWellAdjacentWorkCell(map, sim.wellCell, sim.wellWorkCell)).toBe(true);
    expect(getCellAt(map, sim.wellWorkCell)?.walkable).toBe(true);
    expect(sim.activity).toBe('walking-route');
    expect(sim.activeTask).toBeNull();
    expect(sim.resources.water).toBe(0);
    expect(sim.completedWaterTasks).toBe(0);

    expect(() =>
      createVillageSimulation(map, { workTicksRequired: 0 }),
    ).toThrow(/positive integer/i);
    expect(() =>
      createVillageSimulation(map, { wellPropId: 'missing-well' }),
    ).toThrow(/not found/i);
    expect(() =>
      createVillageSimulation(map, { wellWorkCell: { col: 6, row: 6 } }),
    ).toThrow(/walkable and cardinally adjacent/i);
    expect(() =>
      createVillageSimulation(map, { wellWorkCell: { col: 5, row: 6 } }),
    ).not.toThrow();
    expect(() =>
      createVillageSimulation(map, { wellWorkCell: { col: 7, row: 6 } }),
    ).toThrow(/validated route/i);
  });

  it('builds validated walkable routes along the shorter direction including mid-segment turns', () => {
    const map = createSampleMap();
    const base = createVillageSimulation(map, {
      villager: { ticksPerCell: 4 },
      workTicksRequired: 6,
    });

    // At routeIndex 0 -> (7,5), backward around loop (5 steps) is shorter than forward (9 steps)
    const fromStart = buildValidatedRouteToWorkCell(
      map,
      base.villager,
      base.wellWorkRouteIndex,
    );
    expect(fromStart).not.toBeNull();
    expect(fromStart?.segmentTick).toBe(0);
    expect(fromStart?.route[0]).toEqual(DEFAULT_VILLAGER_ROUTE[0]);
    expect(fromStart?.route[fromStart.route.length - 1]).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(fromStart?.route).toHaveLength(6);
    expect(validateWalkablePath(map, fromStart?.route ?? [])).toEqual({ valid: true });

    // Advance 1 tick into segment 0 -> 1: turning back keeps the exact continuous position
    const midSegment = advanceVillageTick(base);
    const fromMid = buildValidatedRouteToWorkCell(
      map,
      midSegment.villager,
      midSegment.wellWorkRouteIndex,
    );
    expect(fromMid).not.toBeNull();
    expect(fromMid?.route[0]).toEqual(DEFAULT_VILLAGER_ROUTE[1]);
    expect(fromMid?.route[1]).toEqual(DEFAULT_VILLAGER_ROUTE[0]);
    expect(fromMid?.segmentTick).toBe(3);

    const assignedMid = assignGatherWaterTask(map, midSegment);
    expect(assignedMid.ok).toBe(true);
    if (assignedMid.ok) {
      expect(assignedMid.state.villager.position).toEqual(midSegment.villager.position);
      expect(assignedMid.state.villager.facing).toBe('west');
    }

    // At routeIndex 7 -> (8,7), moving forward (7 -> 8 -> 9) is 2 steps
    const atIndex7 = advanceVillageTicks(base, 7 * 4);
    const from7 = buildValidatedRouteToWorkCell(
      map,
      atIndex7.villager,
      atIndex7.wellWorkRouteIndex,
    );
    expect(from7?.route).toEqual([
      { col: 8, row: 7 },
      { col: 7, row: 7 },
      { col: 6, row: 7 },
    ]);

    // Already at the well work cell (routeIndex 9): starts gathering immediately facing north
    const atWellCell = advanceVillageTicks(base, 9 * 4);
    const assignedAtWell = assignGatherWaterTask(map, atWellCell);
    expect(assignedAtWell.ok).toBe(true);
    if (assignedAtWell.ok) {
      expect(assignedAtWell.state.activity).toBe('gathering-water');
      expect(assignedAtWell.state.villager.facing).toBe('north');
      expect(assignedAtWell.state.activeTask?.phase).toBe('gathering');
    }
  });

  it('progresses deterministically through walking, gathering, water +1, and route return', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const workTicksRequired = 10;
    const initial = createVillageSimulation(map, {
      villager: { ticksPerCell },
      workTicksRequired,
    });

    const assigned = assignGatherWaterTask(map, initial);
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    let state = assigned.state;
    expect(state.activity).toBe('moving-to-well');
    expect(state.activeTask?.phase).toBe('moving-to-well');

    // 5 cells along backward route * 4 ticks/cell = 20 ticks to reach (6, 7)
    state = advanceVillageTicks(state, 19);
    expect(state.activity).toBe('moving-to-well');
    expect(state.resources.water).toBe(0);

    // Tick 20 arrives at (6, 7) and switches to gathering facing the well (north)
    state = advanceVillageTick(state);
    expect(state.activity).toBe('gathering-water');
    expect(state.villager.position).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(state.villager.currentCell).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(state.villager.facing).toBe('north');
    expect(getGatherWaterProgress(state.activeTask)).toBe(0);

    // Gathering ticks 1..9 keep villager stationary at the well with increasing progress
    state = advanceVillageTicks(state, workTicksRequired - 1);
    expect(state.activity).toBe('gathering-water');
    expect(state.villager.position).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(state.resources.water).toBe(0);
    expect(getGatherWaterProgress(state.activeTask)).toBeCloseTo(0.9, 5);

    // Final work tick completes the task, increments water by 1, and resumes default route
    state = advanceVillageTick(state);
    expect(state.activity).toBe('walking-route');
    expect(state.activeTask).toBeNull();
    expect(state.resources.water).toBe(1);
    expect(state.completedWaterTasks).toBe(1);
    expect(state.villager.routeIndex).toBe(state.wellWorkRouteIndex);
    expect(state.villager.segmentTick).toBe(0);
    expect(state.villager.position).toEqual(DEFAULT_WELL_WORK_CELL);
    expect(state.villager.facing).toBe('west');

    // Next tick resumes walking along the default loop toward (5, 7)
    const resumed = advanceVillageTick(state);
    expect(resumed.activity).toBe('walking-route');
    expect(resumed.villager.position).toEqual({ col: 5.75, row: 7 });
    expect(resumed.villager.facing).toBe('west');
  });

  it('rejects duplicate assignment while a task is active and supports repeated sequential tasks', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      villager: { ticksPerCell: 2 },
      workTicksRequired: 4,
    });

    const firstAssign = assignGatherWaterTask(map, initial);
    expect(firstAssign.ok).toBe(true);
    if (!firstAssign.ok) return;

    const midTask = advanceVillageTicks(firstAssign.state, 3);
    const duplicate = assignGatherWaterTask(map, midTask);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.reason).toBe('task-already-active');
      expect(duplicate.state).toEqual(midTask);
    }

    // Finish first task (5 segments * 2 = 10 walk ticks + 4 work ticks = 14 total ticks)
    const afterFirst = advanceVillageTicks(firstAssign.state, 14);
    expect(afterFirst.resources.water).toBe(1);
    expect(afterFirst.activeTask).toBeNull();

    // Assign second task right from the resumed route
    const secondAssign = assignGatherWaterTask(map, afterFirst);
    expect(secondAssign.ok).toBe(true);
    if (!secondAssign.ok) return;
    expect(secondAssign.state.activity).toBe('gathering-water');

    const afterSecond = advanceVillageTicks(secondAssign.state, 4);
    expect(afterSecond.resources.water).toBe(2);
    expect(afterSecond.completedWaterTasks).toBe(2);
    expect(afterSecond.activeTask).toBeNull();
  });

  it('accumulates bounded elapsed frame time deterministically across defaults', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map);
    const assigned = assignGatherWaterTask(map, initial);
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // 5 backward cells * 35 ticks + 100 gather ticks = 275 fixed ticks total
    const totalDefaultTicks = 5 * DEFAULT_TICKS_PER_CELL + DEFAULT_WATER_GATHER_TICKS;
    expect(totalDefaultTicks).toBe(275);

    let acc = 0;
    let sim = assigned.state;
    // Step with sub-tick 10 ms slices for totalDefaultTicks * 20 ms
    for (let i = 0; i < totalDefaultTicks * 2; i += 1) {
      const step = advanceVillageSimulationElapsed(acc, SIMULATION_TICK_MS / 2, sim);
      acc = step.accumulatorMs;
      sim = step.state;
    }

    expect(acc).toBe(0);
    expect(sim.resources.water).toBe(1);
    expect(sim.activity).toBe('walking-route');
    expect(sim).toEqual(advanceVillageTicks(assigned.state, totalDefaultTicks));

    // Large delta is clamped to MAX_FRAME_DELTA_MS
    const clamped = advanceVillageSimulationElapsed(0, 5000, assigned.state);
    expect(clamped.ticksAdvanced).toBe(Math.floor(MAX_FRAME_DELTA_MS / SIMULATION_TICK_MS));
  });
});

