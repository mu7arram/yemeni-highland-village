import { describe, expect, it } from 'vitest';
import { createSampleMap, getCellAt } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  MAX_FRAME_DELTA_MS,
  SIMULATION_TICK_MS,
  validateWalkablePath,
} from './villagerMovement';
import {
  DEFAULT_VILLAGER_SPECS,
  DEFAULT_WATER_GATHER_TICKS,
  DEFAULT_WELL_WORK_CELLS,
  WELL_PROP_ID,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildShortestRouteToWorkCell,
  createVillageSimulation,
  findWellProp,
  getAvailableWellWorkCells,
  getGatherWaterProgress,
  getOccupiedWellWorkCells,
  getVillagerById,
  isWellAdjacentWorkCell,
  placeVillageBuildingAt,
  stopVillagerTask,
  type VillageSimulationState,
} from './waterGathering';

describe('multi-villager water-gathering simulation', () => {
  it('initializes three villagers with non-overlapping loops and two valid well work positions', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);
    const well = findWellProp(map);

    expect(well?.id).toBe(WELL_PROP_ID);
    expect(sim.wellCell).toEqual({ col: 6, row: 6 });
    expect(sim.wellWorkCells).toEqual(DEFAULT_WELL_WORK_CELLS);
    expect(sim.villagers).toHaveLength(3);
    expect(sim.villagers.map((entry) => entry.id)).toEqual([
      'villager-1',
      'villager-2',
      'villager-3',
    ]);
    expect(sim.resources.water).toBe(0);
    expect(sim.completedWaterTasks).toBe(0);
    expect(getOccupiedWellWorkCells(sim)).toEqual([]);
    expect(getAvailableWellWorkCells(map, sim)).toEqual(DEFAULT_WELL_WORK_CELLS);

    const seenIdleCells = new Set<string>();
    const workCellKeys = new Set(
      sim.wellWorkCells.map((cell) => `${cell.col},${cell.row}`),
    );

    for (const workCell of sim.wellWorkCells) {
      expect(isWellAdjacentWorkCell(map, sim.wellCell, workCell)).toBe(true);
      expect(getCellAt(map, workCell)?.walkable).toBe(true);
    }

    for (const entry of sim.villagers) {
      expect(entry.activity).toBe('walking-route');
      expect(entry.activeTask).toBeNull();
      expect(entry.returnState).toBeNull();
      for (const workCell of sim.wellWorkCells) {
        expect(buildShortestRouteToWorkCell(map, entry, workCell)).not.toBeNull();
      }
      for (const cell of entry.villager.route) {
        const key = `${cell.col},${cell.row}`;
        expect(seenIdleCells.has(key)).toBe(false);
        expect(workCellKeys.has(key)).toBe(false);
        seenIdleCells.add(key);
      }
    }

    expect(() =>
      createVillageSimulation(map, { workTicksRequired: 0 }),
    ).toThrow(/positive integer/i);
    expect(() =>
      createVillageSimulation(map, { wellPropId: 'missing-well' }),
    ).toThrow(/not found/i);
    expect(() =>
      createVillageSimulation(map, { wellWorkCells: [{ col: 6, row: 6 }] }),
    ).toThrow(/walkable and cardinally adjacent/i);
    expect(() =>
      createVillageSimulation(map, {
        wellWorkCells: [
          { col: 6, row: 7 },
          { col: 6, row: 7 },
        ],
      }),
    ).toThrow(/duplicate/i);
    expect(() =>
      createVillageSimulation(map, {
        villagers: [
          DEFAULT_VILLAGER_SPECS[0],
          {
            ...DEFAULT_VILLAGER_SPECS[1],
            id: 'villager-1',
          },
        ],
      }),
    ).toThrow(/duplicate villager id/i);
    expect(() =>
      createVillageSimulation(map, {
        villagers: [
          DEFAULT_VILLAGER_SPECS[0],
          {
            ...DEFAULT_VILLAGER_SPECS[1],
            route: DEFAULT_VILLAGER_SPECS[0].route,
          },
        ],
      }),
    ).toThrow(/overlaps/i);
  });

  it('keeps idle and task state independent per villager across the whole lifecycle', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const workTicksRequired = 10;
    const initial = createVillageSimulation(map, { ticksPerCell, workTicksRequired });
    const baseline = createVillageSimulation(map, { ticksPerCell, workTicksRequired });

    const assigned = assignGatherWaterTask(map, initial, 'villager-1');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // Unassigned villagers remain untouched at assignment time
    expect(getVillagerById(assigned.state, 'villager-2')).toBe(
      getVillagerById(initial, 'villager-2'),
    );
    expect(getVillagerById(assigned.state, 'villager-3')).toBe(
      getVillagerById(initial, 'villager-3'),
    );

    const active1 = getVillagerById(assigned.state, 'villager-1')!;
    expect(active1.activity).toBe('moving-to-well');
    expect(active1.activeTask?.workCell).toEqual({ col: 6, row: 7 });
    expect(validateWalkablePath(map, active1.activeTask!.route)).toEqual({ valid: true });

    // Villager 1 route: (4,5)->(5,5)->(5,6)->(5,7)->(6,7) = 4 segments * 4 = 16 ticks
    let sim = advanceVillageTicks(assigned.state, 16);
    let base = advanceVillageTicks(baseline, 16);
    expect(getVillagerById(sim, 'villager-1')?.activity).toBe('gathering-water');
    expect(getVillagerById(sim, 'villager-1')?.villager.facing).toBe('north');
    expect(getVillagerById(sim, 'villager-2')).toEqual(getVillagerById(base, 'villager-2'));
    expect(getVillagerById(sim, 'villager-3')).toEqual(getVillagerById(base, 'villager-3'));

    // Halfway through gathering: progress 50%, others still on idle routes
    sim = advanceVillageTicks(sim, 5);
    base = advanceVillageTicks(base, 5);
    expect(getGatherWaterProgress(getVillagerById(sim, 'villager-1')?.activeTask ?? null)).toBeCloseTo(
      0.5,
      5,
    );
    expect(getVillagerById(sim, 'villager-2')).toEqual(getVillagerById(base, 'villager-2'));
    expect(getVillagerById(sim, 'villager-3')).toEqual(getVillagerById(base, 'villager-3'));

    // Finish remaining 5 gathering ticks -> water +1 and repeats gathering at 0%
    sim = advanceVillageTicks(sim, 5);
    const repeating1 = getVillagerById(sim, 'villager-1')!;
    expect(sim.resources.water).toBe(1);
    expect(sim.completedWaterTasks).toBe(1);
    expect(repeating1.activity).toBe('gathering-water');
    expect(getGatherWaterProgress(repeating1.activeTask)).toBe(0);
    expect(repeating1.villager.currentCell).toEqual({ col: 6, row: 7 });

    // Stopping returns cleanly along connector [(6,7), (5,7)] to Villager 1's own loop
    const stopped1 = stopVillagerTask(sim, 'villager-1');
    expect(stopped1.ok).toBe(true);
    if (!stopped1.ok) return;
    sim = stopped1.state;
    expect(getVillagerById(sim, 'villager-1')?.activity).toBe('returning-to-route');
    expect(getVillagerById(sim, 'villager-1')?.activeTask).toBeNull();

    // Step 1 return segment (4 ticks) -> resumes Villager 1's own loop at (5,7)
    sim = advanceVillageTicks(sim, 4);
    base = advanceVillageTicks(baseline, 30);
    const resumed1 = getVillagerById(sim, 'villager-1')!;
    expect(resumed1.activity).toBe('walking-route');
    expect(resumed1.returnState).toBeNull();
    expect(resumed1.villager.currentCell).toEqual({ col: 5, row: 7 });
    expect(getVillagerById(sim, 'villager-2')).toEqual(getVillagerById(base, 'villager-2'));
    expect(getVillagerById(sim, 'villager-3')).toEqual(getVillagerById(base, 'villager-3'));
  });

  it('supports two concurrent gatherers at distinct well positions and handles same-tick completion', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const workTicksRequired = 8;
    const initial = createVillageSimulation(map, { ticksPerCell, workTicksRequired });

    const first = assignGatherWaterTask(map, initial, 'villager-1');
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const second = assignGatherWaterTask(map, first.state, 'villager-2');
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    const v1 = getVillagerById(second.state, 'villager-1')!;
    const v2 = getVillagerById(second.state, 'villager-2')!;
    expect(v1.activeTask?.workCell).toEqual({ col: 6, row: 7 });
    expect(v2.activeTask?.workCell).toEqual({ col: 7, row: 6 });
    expect(v1.activeTask?.workCell).not.toEqual(v2.activeTask?.workCell);
    expect(getOccupiedWellWorkCells(second.state)).toEqual([
      { col: 6, row: 7 },
      { col: 7, row: 6 },
    ]);
    expect(getAvailableWellWorkCells(map, second.state)).toEqual([]);

    // Villager 1 needs 4 segments (16 ticks) to reach (6,7); Villager 2 needs 4 segments (16 ticks) to reach (7,6)
    const bothAtWell = advanceVillageTicks(second.state, 16);
    const atWell1 = getVillagerById(bothAtWell, 'villager-1')!;
    const atWell2 = getVillagerById(bothAtWell, 'villager-2')!;
    expect(atWell1.activity).toBe('gathering-water');
    expect(atWell1.villager.position).toEqual({ col: 6, row: 7 });
    expect(atWell1.villager.facing).toBe('north');
    expect(atWell2.activity).toBe('gathering-water');
    expect(atWell2.villager.position).toEqual({ col: 7, row: 6 });
    expect(atWell2.villager.facing).toBe('west');
    expect(bothAtWell.resources.water).toBe(0);

    // One tick before completion, water is still 0
    const almostDone = advanceVillageTicks(bothAtWell, workTicksRequired - 1);
    expect(almostDone.resources.water).toBe(0);

    // Exact same completion tick increments shared water stock by +2 and repeats gathering
    const justCompleted = advanceVillageTick(almostDone);
    expect(justCompleted.resources.water).toBe(2);
    expect(justCompleted.completedWaterTasks).toBe(2);
    expect(getOccupiedWellWorkCells(justCompleted)).toHaveLength(2);
    expect(getAvailableWellWorkCells(map, justCompleted)).toEqual([]);
    expect(getVillagerById(justCompleted, 'villager-1')?.activity).toBe('gathering-water');
    expect(getVillagerById(justCompleted, 'villager-2')?.activity).toBe('gathering-water');

    // Stopping both immediately frees the well spots and starts returning to routes
    const stopped1 = stopVillagerTask(justCompleted, 'villager-1');
    const stopped2 = stopVillagerTask(stopped1.state, 'villager-2');
    expect(stopped1.ok).toBe(true);
    expect(stopped2.ok).toBe(true);
    expect(getOccupiedWellWorkCells(stopped2.state)).toEqual([]);
    expect(getAvailableWellWorkCells(map, stopped2.state)).toEqual(DEFAULT_WELL_WORK_CELLS);
    expect(getVillagerById(stopped2.state, 'villager-1')?.activity).toBe('returning-to-route');
    expect(getVillagerById(stopped2.state, 'villager-2')?.activity).toBe('returning-to-route');

    // Return segments complete back to each villager's own loop
    const bothReturned = advanceVillageTicks(stopped2.state, ticksPerCell);
    expect(getVillagerById(bothReturned, 'villager-1')?.activity).toBe('walking-route');
    expect(getVillagerById(bothReturned, 'villager-1')?.villager.currentCell).toEqual({
      col: 5,
      row: 7,
    });
    expect(getVillagerById(bothReturned, 'villager-2')?.activity).toBe('walking-route');
    expect(getVillagerById(bothReturned, 'villager-2')?.villager.currentCell).toEqual({
      col: 8,
      row: 6,
    });
  });

  it('rejects assignment cleanly when well positions are unavailable, invalid, or duplicate', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, { ticksPerCell: 2, workTicksRequired: 4 });

    const missing = assignGatherWaterTask(map, initial, 'villager-99');
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.reason).toBe('villager-not-found');
      expect(missing.state).toBe(initial);
    }

    const first = assignGatherWaterTask(map, initial, 'villager-1');
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    // Duplicate assignment to same villager fails cleanly
    const duplicate = assignGatherWaterTask(map, first.state, 'villager-1');
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.reason).toBe('task-already-active');
      expect(duplicate.state).toBe(first.state);
    }

    const second = assignGatherWaterTask(map, first.state, 'villager-2');
    expect(second.ok).toBe(true);
    if (!second.ok) return;

    // Third villager rejected while both work positions are held (even while walking to well)
    const thirdRejectedMoving = assignGatherWaterTask(map, second.state, 'villager-3');
    expect(thirdRejectedMoving.ok).toBe(false);
    if (!thirdRejectedMoving.ok) {
      expect(thirdRejectedMoving.reason).toBe('no-available-work-cell');
      expect(thirdRejectedMoving.state).toBe(second.state);
      expect(thirdRejectedMoving.state.resources.water).toBe(0);
    }

    // Advance until both are actively gathering, still rejected cleanly
    const gatheringBoth = advanceVillageTicks(second.state, 8);
    const thirdRejectedGathering = assignGatherWaterTask(map, gatheringBoth, 'villager-3');
    expect(thirdRejectedGathering.ok).toBe(false);
    if (!thirdRejectedGathering.ok) {
      expect(thirdRejectedGathering.reason).toBe('no-available-work-cell');
      expect(thirdRejectedGathering.state).toBe(gatheringBoth);
    }

    // Complete round 1 -> still holds well spots until stopped
    const afterCompletion = advanceVillageTicks(gatheringBoth, 4);
    expect(afterCompletion.resources.water).toBe(2);
    const stopped1 = stopVillagerTask(afterCompletion, 'villager-1');
    expect(stopped1.ok).toBe(true);
    if (!stopped1.ok) return;
    // Stopping villager-1 frees its well spot immediately even while returning
    const thirdAccepted = assignGatherWaterTask(map, stopped1.state, 'villager-3');
    expect(thirdAccepted.ok).toBe(true);
    if (!thirdAccepted.ok) return;
    expect(getVillagerById(thirdAccepted.state, 'villager-3')?.activeTask?.workCell).toEqual({
      col: 6,
      row: 7,
    });

    // Can switch directly from gather-water to gather-stone without returning first
    const switchedToStone = assignGatherStoneTask(map, thirdAccepted.state, 'villager-3');
    expect(switchedToStone.ok).toBe(true);
    expect(getVillagerById(switchedToStone.state, 'villager-3')?.activity).toBe(
      'moving-to-stone',
    );

    // Missing well or blocked work cells on map fail cleanly without mutating water stock
    const mapWithoutWell = {
      ...map,
      props: map.props.filter((prop) => prop.id !== WELL_PROP_ID),
    };
    const missingWell = assignGatherWaterTask(mapWithoutWell, afterCompletion, 'villager-3');
    expect(missingWell.ok).toBe(false);
    if (!missingWell.ok) {
      expect(missingWell.reason).toBe('well-not-found');
      expect(missingWell.state.resources.water).toBe(2);
    }

    const mapBlockedWorkCells = {
      ...map,
      cells: map.cells.map((cell) =>
        (cell.col === 6 && cell.row === 7) || (cell.col === 7 && cell.row === 6)
          ? { ...cell, walkable: false }
          : cell,
      ),
    };
    const blockedWork = assignGatherWaterTask(
      mapBlockedWorkCells,
      afterCompletion,
      'villager-3',
    );
    expect(blockedWork.ok).toBe(false);
    if (!blockedWork.ok) {
      expect(blockedWork.reason).toBe('invalid-work-cell');
      expect(blockedWork.state.resources.water).toBe(2);
    }
  });

  it('supports mid-segment turns while returning and accumulates elapsed time deterministically', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, { ticksPerCell: 4, workTicksRequired: 4 });
    const assigned = assignGatherWaterTask(map, initial, 'villager-1');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // 16 ticks to well + 4 ticks gathering = 20 ticks -> completes 1 water, stays gathering until stopped
    const completedRound = advanceVillageTicks(assigned.state, 20);
    const stoppedReturn = stopVillagerTask(completedRound, 'villager-1');
    expect(stoppedReturn.ok).toBe(true);
    if (!stoppedReturn.ok) return;
    const midReturn = advanceVillageTick(stoppedReturn.state);
    const v1Mid = getVillagerById(midReturn, 'villager-1')!;
    expect(v1Mid.activity).toBe('returning-to-route');
    expect(v1Mid.villager.position).toEqual({ col: 5.75, row: 7 });

    const turnAround = buildShortestRouteToWorkCell(map, v1Mid, { col: 6, row: 7 });
    expect(turnAround).not.toBeNull();
    expect(turnAround?.route).toEqual([
      { col: 5, row: 7 },
      { col: 6, row: 7 },
    ]);
    expect(turnAround?.segmentTick).toBe(3);

    const reassigned = assignGatherWaterTask(map, midReturn, 'villager-1');
    expect(reassigned.ok).toBe(true);
    if (reassigned.ok) {
      expect(getVillagerById(reassigned.state, 'villager-1')?.villager.position).toEqual({
        col: 5.75,
        row: 7,
      });
      expect(getVillagerById(reassigned.state, 'villager-1')?.villager.facing).toBe('east');
    }

    // Default timings: bounded elapsed-time accumulation matches fixed tick stepping
    const defaultSim = createVillageSimulation(map);
    const defaultAssigned1 = assignGatherWaterTask(map, defaultSim, 'villager-1');
    expect(defaultAssigned1.ok).toBe(true);
    if (!defaultAssigned1.ok) return;
    const defaultAssigned2 = assignGatherWaterTask(
      map,
      defaultAssigned1.state,
      'villager-2',
    );
    expect(defaultAssigned2.ok).toBe(true);
    if (!defaultAssigned2.ok) return;

    const totalTicks = 4 * DEFAULT_TICKS_PER_CELL + DEFAULT_WATER_GATHER_TICKS;
    let acc = 0;
    let stepped = defaultAssigned2.state;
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
    expect(stepped.resources.water).toBe(2);
    expect(stepped).toEqual(advanceVillageTicks(defaultAssigned2.state, totalTicks));

    const clamped = advanceVillageSimulationElapsed(0, 5000, defaultAssigned2.state);
    expect(clamped.ticksAdvanced).toBe(Math.floor(MAX_FRAME_DELTA_MS / SIMULATION_TICK_MS));
  });

  it('switches cleanly between every pair of the four jobs while walking, working, and returning with no jumps or blocked cells', () => {
    const map = createSampleMap();
    const baseOptions = {
      ticksPerCell: 4,
      workTicksRequired: 8,
      stoneWorkTicksRequired: 8,
      foodWorkTicksRequired: 8,
      constructionWorkTicksRequired: 20,
      initialStone: 3,
    };

    type JobKind = 'gather-water' | 'gather-stone' | 'tend-plot' | 'construct-building';
    const jobs: readonly JobKind[] = [
      'gather-water',
      'gather-stone',
      'tend-plot',
      'construct-building',
    ];
    const assignJob = (
      state: VillageSimulationState,
      job: JobKind,
    ) => {
      switch (job) {
        case 'gather-water':
          return assignGatherWaterTask(map, state, 'villager-2');
        case 'gather-stone':
          return assignGatherStoneTask(map, state, 'villager-2');
        case 'tend-plot':
          return assignTendPlotTask(map, state, 'villager-2');
        case 'construct-building':
          return assignConstructBuildingTask(
            map,
            state,
            'villager-2',
            'placeholder-building-1',
          );
      }
    };

    for (const fromJob of jobs) {
      for (const toJob of jobs) {
        for (const phase of ['walking', 'working', 'returning'] as const) {
          let sim = createVillageSimulation(map, baseOptions);
          const placed = placeVillageBuildingAt(map, sim, { col: 10, row: 8 });
          expect(placed.ok).toBe(true);
          sim = placed.state;

          const startRes = assignJob(sim, fromJob);
          expect(startRes.ok, `${fromJob}->${toJob} (${phase}) start`).toBe(true);
          sim = startRes.state;

          if (phase === 'walking') {
            sim = advanceVillageTicks(sim, 2);
          } else {
            let guard = 0;
            while (guard < 120) {
              const v = getVillagerById(sim, 'villager-2')!;
              if (
                v.activity === 'gathering-water' ||
                v.activity === 'gathering-stone' ||
                v.activity === 'tending-plot' ||
                v.activity === 'constructing'
              ) {
                break;
              }
              sim = advanceVillageTick(sim);
              guard += 1;
            }
            sim = advanceVillageTicks(sim, 2);
            if (phase === 'returning') {
              const stopped = stopVillagerTask(sim, 'villager-2');
              expect(stopped.ok, `${fromJob}->${toJob} (${phase}) stop`).toBe(true);
              sim = advanceVillageTicks(stopped.state, 2);
            }
          }

          const before = getVillagerById(sim, 'villager-2')!;
          const result = assignJob(sim, toJob);

          if (fromJob === toJob && phase !== 'returning') {
            expect(result.ok, `${fromJob}->${toJob} (${phase}) same`).toBe(false);
            if (!result.ok) {
              expect(result.reason).toBe('task-already-active');
              expect(result.state).toBe(sim);
            }
            continue;
          }

          expect(result.ok, `${fromJob}->${toJob} (${phase}) switch`).toBe(true);
          if (!result.ok) continue;

          const after = getVillagerById(result.state, 'villager-2')!;
          // No position jump at switch instant
          expect(
            Math.abs(after.villager.position.col - before.villager.position.col) +
              Math.abs(after.villager.position.row - before.villager.position.row),
            `${fromJob}->${toJob} (${phase}) switch jump`,
          ).toBeLessThanOrEqual(0.0001);

          // Route is validated walkable and avoids placed building footprint
          expect(after.activeTask?.kind).toBe(toJob);
          expect(validateWalkablePath(map, after.activeTask!.route)).toEqual({
            valid: true,
          });
          // Every step stays on walkable ground and moves smoothly
          let stepSim = result.state;
          let prevPos = after.villager.position;
          for (let t = 0; t < 10; t += 1) {
            stepSim = advanceVillageTick(stepSim);
            const v = getVillagerById(stepSim, 'villager-2')!;
            const dist =
              Math.abs(v.villager.position.col - prevPos.col) +
              Math.abs(v.villager.position.row - prevPos.row);
            expect(dist, `${fromJob}->${toJob} (${phase}) tick ${t}`).toBeLessThanOrEqual(
              0.3,
            );
            expect(getCellAt(map, v.villager.currentCell)?.walkable).toBe(true);
            prevPos = v.villager.position;
          }
        }
      }
    }
  });
});
