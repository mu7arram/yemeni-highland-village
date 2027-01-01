import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_TICKS_PER_DAY,
  advanceVillageTick,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildPlacementValidationContext,
  confirmVillageBuildingPlacement,
  createVillageSimulation,
  deriveFirstChapterProgress,
  recordFirstChapterVillagerSelection,
  stopVillagerTask,
  type VillageSimulationState,
} from '../sim/waterGathering';
import {
  PLACEHOLDER_BUILDING_KIND,
  enterPlacementMode,
  evaluateBuildingPlacement,
  setPlacementCandidate,
} from '../sim/buildingPlacement';

function withCompletedFirstChapter(state: VillageSimulationState): VillageSimulationState {
  return {
    ...state,
    firstChapter: {
      ...state.firstChapter,
      mode: 'completed',
      prerequisitesMetOnDay: 1,
    },
  };
}

function runRepeat(ticksPerCell: number, days = 5) {
  const map = createSampleMap();
  let state = createVillageSimulation(map, { ticksPerCell });
  state = assignGatherWaterTask(map, state, 'villager-1').state;
  state = assignGatherStoneTask(map, state, 'villager-2').state;
  state = assignTendPlotTask(map, state, 'villager-3').state;
  let waterShort = 0;
  let foodShort = 0;
  for (let t = 1; t <= days * DEFAULT_TICKS_PER_DAY; t += 1) {
    const prevDay = state.dayCycle.day;
    state = advanceVillageTick(state, map);
    if (state.dayCycle.day > prevDay) {
      const lu = state.dayCycle.lastUpkeep!;
      if (lu.waterShortage > 0) waterShort += 1;
      if (lu.shortage > 0) foodShort += 1;
    }
    expect(state.resources.water).toBeGreaterThanOrEqual(0);
    expect(state.resources.stone).toBeGreaterThanOrEqual(0);
    expect(state.resources.food).toBeGreaterThanOrEqual(0);
  }
  return {
    water: state.completedWaterTasks,
    stone: state.completedStoneTasks,
    food: state.completedFoodTasks,
    waterShort,
    foodShort,
  };
}

function runProgression(ticksPerCell: number, days = 6) {
  const map = createSampleMap();
  let state = recordFirstChapterVillagerSelection(
    createVillageSimulation(map, { ticksPerCell }),
    'villager-1',
  );
  state = assignGatherWaterTask(map, state, 'villager-1').state;
  state = assignGatherStoneTask(map, state, 'villager-2').state;
  state = assignTendPlotTask(map, state, 'villager-3').state;
  let completeTick: number | null = null;
  let placed = false;

  for (let t = 1; t <= days * DEFAULT_TICKS_PER_DAY; t += 1) {
    state = advanceVillageTick(state, map);
    if (!placed && state.resources.stone >= CONSTRUCTION_STONE_COST) {
      const ctx = buildPlacementValidationContext(state);
      let cell: { col: number; row: number } | null = null;
      for (let row = 1; row < map.size.rows - 2 && !cell; row += 1) {
        for (let col = 1; col < map.size.cols - 2; col += 1) {
          if (evaluateBuildingPlacement(map, ctx, { col, row }, PLACEHOLDER_BUILDING_KIND).valid) {
            cell = { col, row };
            break;
          }
        }
      }
      if (cell) {
        state = {
          ...state,
          buildingPlacement: setPlacementCandidate(
            enterPlacementMode(state.buildingPlacement, cell, PLACEHOLDER_BUILDING_KIND),
            cell,
          ),
        };
        const res = confirmVillageBuildingPlacement(map, state);
        if (res.ok && res.building) {
          state = assignConstructBuildingTask(map, res.state, 'villager-2', res.building.id).state;
          placed = true;
        }
      }
    }
    if (completeTick === null && state.completedBuildings >= 1) {
      completeTick = t;
      state = assignGatherStoneTask(map, state, 'villager-2').state;
    }
  }
  return {
    completeTick,
    chapterMode: deriveFirstChapterProgress(state).mode,
    arrivedVillagerPaces: state.villagers.slice(3).map((v) => v.villager.ticksPerCell),
  };
}

function runSwapStress(ticksPerCell: number, swapInterval: number, days = 5) {
  const map = createSampleMap();
  let state = withCompletedFirstChapter(
    createVillageSimulation(map, { ticksPerCell, initialWater: 6, initialFood: 6 }),
  );
  state = assignGatherWaterTask(map, state, 'villager-1').state;
  state = assignGatherStoneTask(map, state, 'villager-2').state;
  state = assignTendPlotTask(map, state, 'villager-3').state;
  let waterShortDawns = 0;
  let foodShortDawns = 0;
  let tiredDawns = 0;
  const totalTicks = days * DEFAULT_TICKS_PER_DAY;
  for (let t = 1; t <= totalTicks; t += 1) {
    const prevDay = state.dayCycle.day;
    state = advanceVillageTick(state, map);
    if (state.dayCycle.day > prevDay) {
      const lu = state.dayCycle.lastUpkeep!;
      if (lu.waterShortage > 0) waterShortDawns += 1;
      if (lu.shortage > 0) foodShortDawns += 1;
      if (state.dayCycle.isTired) tiredDawns += 1;
    }
    if (t < totalTicks && t % swapInterval === 0) {
      state = stopVillagerTask(state, 'villager-1', map).state;
      state = stopVillagerTask(state, 'villager-2', map).state;
      const toWater = (t / swapInterval) % 2 === 0;
      state = (toWater
        ? assignGatherWaterTask(map, state, 'villager-1')
        : assignGatherStoneTask(map, state, 'villager-1')
      ).state;
      state = (toWater
        ? assignGatherStoneTask(map, state, 'villager-2')
        : assignGatherWaterTask(map, state, 'villager-2')
      ).state;
    }
  }
  return {
    water: state.completedWaterTasks,
    stone: state.completedStoneTasks,
    food: state.completedFoodTasks,
    waterShortDawns,
    foodShortDawns,
    tiredDawns,
  };
}

function runConstrainedRecovery(ticksPerCell: number, days = 5) {
  const map = createSampleMap();
  let state = withCompletedFirstChapter(
    createVillageSimulation(map, { ticksPerCell, initialFood: 1, initialWater: 1 }),
  );
  let dawn2Tired = false;
  let recoveredDawn: number | null = null;
  for (let t = 1; t <= days * DEFAULT_TICKS_PER_DAY; t += 1) {
    const prevDay = state.dayCycle.day;
    state = advanceVillageTick(state, map);
    if (state.dayCycle.day > prevDay) {
      const lu = state.dayCycle.lastUpkeep!;
      if (state.dayCycle.day === 2) {
        dawn2Tired = state.dayCycle.isTired;
      } else if (
        recoveredDawn === null &&
        lu.shortage === 0 &&
        lu.waterShortage === 0 &&
        !state.dayCycle.isTired
      ) {
        recoveredDawn = state.dayCycle.day;
      }
    }
    if (t === DEFAULT_TICKS_PER_DAY + 1) {
      state = assignGatherWaterTask(map, state, 'villager-1').state;
      state = assignGatherStoneTask(map, state, 'villager-2').state;
      state = assignTendPlotTask(map, state, 'villager-3').state;
    }
    expect(state.resources.water).toBeGreaterThanOrEqual(0);
    expect(state.resources.stone).toBeGreaterThanOrEqual(0);
    expect(state.resources.food).toBeGreaterThanOrEqual(0);
  }
  return { dawn2Tired, recoveredDawn };
}

describe('travel pace comparison (35 vs 47 ticks/cell)', () => {
  it('matches reference repeat jobs and guided progression outcomes', () => {
    expect(runRepeat(35)).toEqual({ water: 58, stone: 46, food: 19, waterShort: 0, foodShort: 0 });
    expect(runRepeat(47)).toEqual({ water: 58, stone: 45, food: 19, waterShort: 0, foodShort: 0 });

    expect(runProgression(35)).toEqual({
      completeTick: 1350,
      chapterMode: 'completed',
      arrivedVillagerPaces: [35, 35],
    });
    expect(runProgression(47)).toEqual({
      completeTick: 1638,
      chapterMode: 'completed',
      arrivedVillagerPaces: [47, 47],
    });
  });

  it('tracks full-upkeep swap stress intervals (600, 900, 1200) and constrained recovery', () => {
    expect(runSwapStress(35, 600)).toMatchObject({ water: 18, stone: 6, food: 15, waterShortDawns: 3 });
    expect(runSwapStress(47, 600)).toMatchObject({ water: 4, stone: 0, food: 7, waterShortDawns: 4 });

    const s900At35 = runSwapStress(35, 900);
    const s900At47 = runSwapStress(47, 900);
    const s1200At35 = runSwapStress(35, 1200);
    const s1200At47 = runSwapStress(47, 1200);
    expect(s900At47.water).toBeLessThanOrEqual(s900At35.water);
    expect(s1200At47.water).toBeLessThanOrEqual(s1200At35.water);

    expect(runConstrainedRecovery(35)).toEqual({ dawn2Tired: true, recoveredDawn: 4 });
    expect(runConstrainedRecovery(47)).toEqual({ dawn2Tired: true, recoveredDawn: 4 });
  });
});
