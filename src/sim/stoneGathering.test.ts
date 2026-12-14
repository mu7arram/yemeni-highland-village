import { describe, expect, it } from 'vitest';
import { createSampleMap, getCellAt } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  SIMULATION_TICK_MS,
  validateWalkablePath,
} from './villagerMovement';
import {
  DEFAULT_STONE_GATHER_TICKS,
  DEFAULT_STONE_WORK_CELL,
  STONE_PROP_ID,
  findStoneProp,
  isStoneAdjacentWorkCell,
} from './stoneGathering';
import {
  DEFAULT_VILLAGER_SPECS,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignGatherStoneTask,
  assignGatherWaterTask,
  createVillageSimulation,
  getAvailableStoneWorkCells,
  getAvailableWellWorkCells,
  getGatherStoneProgress,
  getGatherWaterProgress,
  getOccupiedStoneWorkCells,
  getOccupiedWellWorkCells,
  getTaskProgress,
  getVillagerById,
  isStoneWorkCellAvailable,
} from './waterGathering';

describe('deterministic stone-gathering simulation', () => {
  it('validates the designated boulder stone source and single adjacent work position', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);
    const stoneProp = findStoneProp(map);

    expect(stoneProp?.id).toBe(STONE_PROP_ID);
    expect(stoneProp?.kind).toBe('boulder');
    expect(sim.stonePropId).toBe(STONE_PROP_ID);
    expect(sim.stoneCell).toEqual({ col: 14, row: 1 });
    expect(sim.stoneWorkCell).toEqual(DEFAULT_STONE_WORK_CELL);
    expect(sim.stoneWorkTicksRequired).toBe(DEFAULT_STONE_GATHER_TICKS);
    expect(sim.resources.stone).toBe(0);
    expect(sim.completedStoneTasks).toBe(0);
    expect(getOccupiedStoneWorkCells(sim)).toEqual([]);
    expect(getAvailableStoneWorkCells(map, sim)).toEqual([DEFAULT_STONE_WORK_CELL]);
    expect(isStoneWorkCellAvailable(map, sim)).toBe(true);
    expect(isStoneAdjacentWorkCell(map, sim.stoneCell, DEFAULT_STONE_WORK_CELL)).toBe(
      true,
    );
    expect(getCellAt(map, DEFAULT_STONE_WORK_CELL)?.walkable).toBe(true);

    // Every villager has a validated walkable stone connector to (14, 2)
    for (const entry of sim.villagers) {
      expect(entry.stoneWorkConnector).not.toBeNull();
      expect(entry.stoneWorkConnector?.workCell).toEqual(DEFAULT_STONE_WORK_CELL);
      expect(validateWalkablePath(map, entry.stoneWorkConnector!.path)).toEqual({
        valid: true,
      });
    }

    // Invalid configuration options throw cleanly
    expect(() =>
      createVillageSimulation(map, { stoneWorkTicksRequired: 0 }),
    ).toThrow(/positive integer/i);
    expect(() =>
      createVillageSimulation(map, { stonePropId: 'missing-boulder' }),
    ).toThrow(/not found/i);
    expect(() =>
      createVillageSimulation(map, { stoneWorkCell: { col: 14, row: 1 } }),
    ).toThrow(/walkable and cardinally adjacent/i);
    expect(() =>
      createVillageSimulation(map, {
        villagers: [
          {
            ...DEFAULT_VILLAGER_SPECS[0],
            stoneWorkConnector: [{ col: 5, row: 5 }],
          },
        ],
      }),
    ).toThrow(/must equal stoneWorkCell/i);
  });

  it('completes a full stone-gathering lifecycle, adds +1 stone deterministically, and returns to idle route', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const stoneWorkTicksRequired = 10;
    const initial = createVillageSimulation(map, {
      ticksPerCell,
      stoneWorkTicksRequired,
    });
    const baseline = createVillageSimulation(map, {
      ticksPerCell,
      stoneWorkTicksRequired,
    });

    const assigned = assignGatherStoneTask(map, initial, 'villager-2');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // Unassigned villagers remain untouched
    expect(getVillagerById(assigned.state, 'villager-1')).toBe(
      getVillagerById(initial, 'villager-1'),
    );
    expect(getVillagerById(assigned.state, 'villager-3')).toBe(
      getVillagerById(initial, 'villager-3'),
    );

    const active2 = getVillagerById(assigned.state, 'villager-2')!;
    expect(active2.activity).toBe('moving-to-stone');
    expect(active2.activeTask?.kind).toBe('gather-stone');
    expect(active2.activeTask?.workCell).toEqual({ col: 14, row: 2 });
    expect(validateWalkablePath(map, active2.activeTask!.route)).toEqual({ valid: true });
    expect(getAvailableStoneWorkCells(map, assigned.state)).toEqual([]);
    expect(isStoneWorkCellAvailable(map, assigned.state)).toBe(false);
    // Water spots remain completely unaffected by stone assignment
    expect(getAvailableWellWorkCells(map, assigned.state)).toHaveLength(2);
    expect(getOccupiedWellWorkCells(assigned.state)).toEqual([]);

    // Villager 2 starts at (10,5); shortest loop slice to (8,5) is 2 steps + 9 connector steps = 11 segments * 4 ticks = 44 ticks
    let sim = advanceVillageTicks(assigned.state, 44);
    let base = advanceVillageTicks(baseline, 44);
    let v2 = getVillagerById(sim, 'villager-2')!;
    expect(v2.activity).toBe('gathering-stone');
    expect(v2.villager.currentCell).toEqual({ col: 14, row: 2 });
    expect(v2.villager.facing).toBe('north');
    expect(getGatherStoneProgress(v2.activeTask)).toBe(0);
    expect(getGatherWaterProgress(v2.activeTask)).toBe(0);
    expect(sim.resources.stone).toBe(0);
    expect(sim.resources.water).toBe(0);

    // Other villagers continue their normal idle loops unaffected
    expect(getVillagerById(sim, 'villager-1')?.villager.position).toEqual(
      getVillagerById(base, 'villager-1')?.villager.position,
    );
    expect(getVillagerById(sim, 'villager-3')?.villager.position).toEqual(
      getVillagerById(base, 'villager-3')?.villager.position,
    );

    // Halfway through gathering: deterministic 50% progress, stone still 0
    sim = advanceVillageTicks(sim, 5);
    v2 = getVillagerById(sim, 'villager-2')!;
    expect(getGatherStoneProgress(v2.activeTask)).toBe(0.5);
    expect(getTaskProgress(v2.activeTask)).toBe(0.5);
    expect(sim.resources.stone).toBe(0);

    // Tick 9: still gathering (90%), stone still 0
    sim = advanceVillageTicks(sim, 4);
    expect(getGatherStoneProgress(getVillagerById(sim, 'villager-2')!.activeTask)).toBe(
      0.9,
    );
    expect(sim.resources.stone).toBe(0);

    // Tick 10: completes gathering -> +1 stone, water untouched, starts returning while stone spot stays reserved
    sim = advanceVillageTick(sim);
    v2 = getVillagerById(sim, 'villager-2')!;
    expect(sim.resources.stone).toBe(1);
    expect(sim.resources.water).toBe(0);
    expect(sim.completedStoneTasks).toBe(1);
    expect(sim.completedWaterTasks).toBe(0);
    expect(v2.activity).toBe('returning-to-route');
    expect(v2.activeTask).toBeNull();
    expect(v2.returnState?.taskKind).toBe('gather-stone');
    expect(getOccupiedStoneWorkCells(sim)).toEqual([DEFAULT_STONE_WORK_CELL]);
    expect(isStoneWorkCellAvailable(map, sim)).toBe(false);

    // Return connector length is 10 cells (9 segments * 4 ticks = 36 ticks) -> resumes own idle loop at (8, 5) and reopens spot
    sim = advanceVillageTicks(sim, 36);
    base = advanceVillageTicks(baseline, 44 + 10 + 36);
    v2 = getVillagerById(sim, 'villager-2')!;
    expect(v2.activity).toBe('walking-route');
    expect(v2.returnState).toBeNull();
    expect(getOccupiedStoneWorkCells(sim)).toEqual([]);
    expect(isStoneWorkCellAvailable(map, sim)).toBe(true);
    expect(v2.villager.currentCell).toEqual({ col: 8, row: 5 });
    expect(v2.villager.routeIndex).toBe(6);
    expect(v2.villager.segmentTick).toBe(0);
    expect(v2.villager.facing).toBe('east');
    expect(v2.villager.tickCount).toBe(getVillagerById(base, 'villager-2')!.villager.tickCount);

    // Villager 1 and Villager 3 can also complete stone tasks and return to their own idle loops
    for (const [id, resumeCell] of [
      ['villager-1', { col: 5, row: 5 }],
      ['villager-3', { col: 7, row: 8 }],
    ] as const) {
      const assignedOther = assignGatherStoneTask(map, sim, id);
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
    expect(sim.resources.stone).toBe(3);
  });

  it('enforces single-capacity without queuing while moving or gathering and handles missing/blocked sources', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      ticksPerCell: 2,
      stoneWorkTicksRequired: 4,
    });

    expect(assignGatherStoneTask(map, initial, 'missing-id')).toMatchObject({
      ok: false,
      reason: 'villager-not-found',
    });

    const first = assignGatherStoneTask(map, initial, 'villager-2');
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // Already-active villager cannot take a second stone or water task
    const sameStone = assignGatherStoneTask(map, first.state, 'villager-2');
    expect(sameStone.ok).toBe(false);
    if (!sameStone.ok) {
      expect(sameStone.reason).toBe('task-already-active');
      expect(sameStone.state).toBe(first.state);
    }
    const sameWater = assignGatherWaterTask(map, first.state, 'villager-2');
    expect(sameWater.ok).toBe(false);
    if (!sameWater.ok) {
      expect(sameWater.reason).toBe('task-already-active');
      expect(sameWater.message).toMatch(/gathering stone/i);
    }

    // Second villager is rejected cleanly with no queuing while first is moving-to-stone
    const rejectedMoving = assignGatherStoneTask(map, first.state, 'villager-1');
    expect(rejectedMoving.ok).toBe(false);
    if (!rejectedMoving.ok) {
      expect(rejectedMoving.reason).toBe('no-available-work-cell');
      expect(rejectedMoving.state).toBe(first.state);
      expect(rejectedMoving.state.resources.stone).toBe(0);
    }

    // Advance until Villager 2 is gathering-stone (11 segments * 2 = 22 ticks); still rejected
    const gathering = advanceVillageTicks(first.state, 22);
    expect(getVillagerById(gathering, 'villager-2')?.activity).toBe('gathering-stone');
    const rejectedGathering = assignGatherStoneTask(map, gathering, 'villager-3');
    expect(rejectedGathering.ok).toBe(false);
    if (!rejectedGathering.ok) {
      expect(rejectedGathering.reason).toBe('no-available-work-cell');
      expect(rejectedGathering.state).toBe(gathering);
    }

    // Complete gathering (4 ticks) -> enters returning-to-route; spot stays reserved while returning
    const completed = advanceVillageTicks(gathering, 4);
    expect(completed.resources.stone).toBe(1);
    expect(getVillagerById(completed, 'villager-2')?.activity).toBe('returning-to-route');
    expect(getVillagerById(completed, 'villager-1')?.activity).toBe('walking-route');
    expect(getVillagerById(completed, 'villager-3')?.activity).toBe('walking-route');
    expect(isStoneWorkCellAvailable(map, completed)).toBe(false);

    // Second stone assignment is rejected without changing state while Villager 2 is returning
    const rejectedReturning = assignGatherStoneTask(map, completed, 'villager-1');
    expect(rejectedReturning.ok).toBe(false);
    if (!rejectedReturning.ok) {
      expect(rejectedReturning.reason).toBe('no-available-work-cell');
      expect(rejectedReturning.state).toBe(completed);
    }

    // Finish return connector (9 segments * 2 = 18 ticks) -> Villager 2 resumes idle route and spot reopens
    const resumed = advanceVillageTicks(completed, 18);
    expect(getVillagerById(resumed, 'villager-2')?.activity).toBe('walking-route');
    expect(isStoneWorkCellAvailable(map, resumed)).toBe(true);

    const nextAccepted = assignGatherStoneTask(map, resumed, 'villager-1');
    expect(nextAccepted.ok).toBe(true);

    // Missing boulder or blocked work cell fails cleanly without mutating stone count
    const mapWithoutBoulder = {
      ...map,
      props: map.props.filter((prop) => prop.id !== STONE_PROP_ID),
    };
    const missingSource = assignGatherStoneTask(mapWithoutBoulder, resumed, 'villager-3');
    expect(missingSource.ok).toBe(false);
    if (!missingSource.ok) {
      expect(missingSource.reason).toBe('stone-source-not-found');
      expect(missingSource.state.resources.stone).toBe(1);
    }

    const mapBlockedWorkCell = {
      ...map,
      cells: map.cells.map((cell) =>
        cell.col === DEFAULT_STONE_WORK_CELL.col &&
        cell.row === DEFAULT_STONE_WORK_CELL.row
          ? { ...cell, walkable: false }
          : cell,
      ),
    };
    const blockedWorkCell = assignGatherStoneTask(
      mapBlockedWorkCell,
      resumed,
      'villager-3',
    );
    expect(blockedWorkCell.ok).toBe(false);
    if (!blockedWorkCell.ok) {
      expect(blockedWorkCell.reason).toBe('invalid-work-cell');
      expect(blockedWorkCell.state.resources.stone).toBe(1);
    }
  });

  it('supports concurrent water + stone tasks, mid-return cross-task turns, and elapsed-time determinism', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      ticksPerCell: 2,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 6,
    });

    // Assign Villager 2 to stone (11 segments * 2 = 22 travel ticks + 6 gather = 28 ticks)
    const stoneAssigned = assignGatherStoneTask(map, initial, 'villager-2');
    expect(stoneAssigned.ok).toBe(true);
    if (!stoneAssigned.ok) return;

    // Wait 14 ticks so Villager 2 has 14 ticks left and Villager 1 (at (4,6)) needs 10 travel + 4 gather = 14 ticks
    const after14 = advanceVillageTicks(stoneAssigned.state, 14);
    const waterAssigned = assignGatherWaterTask(map, after14, 'villager-1');
    expect(waterAssigned.ok).toBe(true);
    if (!waterAssigned.ok) return;

    const beforeSimultaneous = advanceVillageTicks(waterAssigned.state, 13);
    expect(beforeSimultaneous.resources).toEqual({ water: 0, stone: 0, food: 0 });

    const onSimultaneous = advanceVillageTick(beforeSimultaneous);
    expect(onSimultaneous.resources).toEqual({ water: 1, stone: 1, food: 0 });
    expect(onSimultaneous.completedWaterTasks).toBe(1);
    expect(onSimultaneous.completedStoneTasks).toBe(1);

    // Mid-return cross-task turn: Villager 2 is returning from stone; step 1 tick then reassign to water
    const midReturn = advanceVillageTick(onSimultaneous);
    const v2Mid = getVillagerById(midReturn, 'villager-2')!;
    expect(v2Mid.activity).toBe('returning-to-route');
    const switchedToWater = assignGatherWaterTask(map, midReturn, 'villager-2');
    expect(switchedToWater.ok).toBe(true);
    if (!switchedToWater.ok) return;
    expect(getVillagerById(switchedToWater.state, 'villager-2')?.activity).toBe(
      'moving-to-well',
    );
    expect(validateWalkablePath(map, getVillagerById(switchedToWater.state, 'villager-2')!.activeTask!.route)).toEqual({
      valid: true,
    });

    // Default-timing elapsed accumulation matches fixed tick stepping exactly
    const defaultSim = createVillageSimulation(map);
    const defaultStone = assignGatherStoneTask(map, defaultSim, 'villager-2');
    expect(defaultStone.ok).toBe(true);
    if (!defaultStone.ok) return;

    const totalTicks = 11 * DEFAULT_TICKS_PER_CELL + DEFAULT_STONE_GATHER_TICKS;
    let acc = 0;
    let stepped = defaultStone.state;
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
    expect(stepped.resources.stone).toBe(1);
    expect(stepped).toEqual(advanceVillageTicks(defaultStone.state, totalTicks));
  });

  it('keeps the stone work position reserved when a villager switches to water before leaving the stone cell', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      ticksPerCell: 4,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 4,
    });

    const assignedStone = assignGatherStoneTask(map, initial, 'villager-2');
    expect(assignedStone.ok).toBe(true);
    if (!assignedStone.ok) return;

    // 11 segments * 4 ticks = 44 travel ticks + 4 gathering ticks = 48 ticks -> completes at (14, 2)
    const completed = advanceVillageTicks(assignedStone.state, 48);
    const v2Completed = getVillagerById(completed, 'villager-2')!;
    expect(completed.resources.stone).toBe(1);
    expect(v2Completed.activity).toBe('returning-to-route');
    expect(v2Completed.villager.currentCell).toEqual(DEFAULT_STONE_WORK_CELL);

    // Immediately reassign Villager 2 to water while still standing on (14, 2)
    const switchedToWater = assignGatherWaterTask(map, completed, 'villager-2');
    expect(switchedToWater.ok).toBe(true);
    if (!switchedToWater.ok) return;

    const v2Switched = getVillagerById(switchedToWater.state, 'villager-2')!;
    expect(v2Switched.activity).toBe('moving-to-well');
    expect(v2Switched.returnState).toBeNull();
    expect(v2Switched.villager.currentCell).toEqual(DEFAULT_STONE_WORK_CELL);

    // Stone spot stays reserved while Villager 2 still occupies (14, 2)
    expect(isStoneWorkCellAvailable(map, switchedToWater.state)).toBe(false);
    expect(getOccupiedStoneWorkCells(switchedToWater.state)).toEqual([
      DEFAULT_STONE_WORK_CELL,
    ]);
    const rejectedImmediate = assignGatherStoneTask(
      map,
      switchedToWater.state,
      'villager-1',
    );
    expect(rejectedImmediate.ok).toBe(false);
    if (!rejectedImmediate.ok) {
      expect(rejectedImmediate.reason).toBe('no-available-work-cell');
      expect(rejectedImmediate.state).toBe(switchedToWater.state);
    }

    // After 1 tick (position (14, 2.25)), Villager 2 is still on (14, 2) so stone remains reserved
    const oneTickLater = advanceVillageTick(switchedToWater.state);
    expect(getVillagerById(oneTickLater, 'villager-2')?.villager.currentCell).toEqual(
      DEFAULT_STONE_WORK_CELL,
    );
    expect(isStoneWorkCellAvailable(map, oneTickLater)).toBe(false);
    const rejectedStillOnCell = assignGatherStoneTask(map, oneTickLater, 'villager-1');
    expect(rejectedStillOnCell.ok).toBe(false);
    if (!rejectedStillOnCell.ok) {
      expect(rejectedStillOnCell.reason).toBe('no-available-work-cell');
      expect(rejectedStillOnCell.state).toBe(oneTickLater);
    }

    // Advance 3 more ticks (1 full cell = 4 ticks total) -> Villager 2 is clear at (14, 3) and spot reopens
    const movedClear = advanceVillageTicks(oneTickLater, 3);
    expect(getVillagerById(movedClear, 'villager-2')?.villager.currentCell).toEqual({
      col: 14,
      row: 3,
    });
    expect(isStoneWorkCellAvailable(map, movedClear)).toBe(true);
    expect(getOccupiedStoneWorkCells(movedClear)).toEqual([]);

    const acceptedAfterClear = assignGatherStoneTask(map, movedClear, 'villager-1');
    expect(acceptedAfterClear.ok).toBe(true);
  });
});
