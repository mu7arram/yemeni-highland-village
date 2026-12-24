import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  FIRST_CHAPTER_STEP_ORDER,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  deriveFirstChapterProgress,
  deriveMigratedFirstChapterState,
  placeVillageBuildingAt,
  recordFirstChapterVillagerSelection,
  resumeFirstChapter,
  skipFirstChapter,
  stopTendPlotTask,
} from './waterGathering';

describe('firstChapter simulation progression, skipping, and derivation', () => {
  it('starts active at select-villager and advances deterministically through all 7 goals into completed sandbox play', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 4,
      foodWorkTicksRequired: 4,
      constructionWorkTicksRequired: 4,
      ticksPerDay: 200,
    };
    let state = createVillageSimulation(map, options);

    let progress = deriveFirstChapterProgress(state);
    expect(progress.mode).toBe('active');
    expect(progress.activeStepId).toBe('select-villager');
    expect(progress.completedCount).toBe(0);
    expect(progress.totalCount).toBe(FIRST_CHAPTER_STEP_ORDER.length);
    expect(progress.steps.map((s) => s.id)).toEqual(FIRST_CHAPTER_STEP_ORDER);

    // 1. Selecting a villager completes step 1 and activates gather-water
    state = recordFirstChapterVillagerSelection(state, 'villager-1');
    expect(state.firstChapter.villagerSelected).toBe(true);
    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('gather-water');
    expect(progress.completedCount).toBe(1);

    // Unknown villager id leaves state unchanged
    expect(recordFirstChapterVillagerSelection(state, 'unknown-id')).toBe(state);

    // 2. Gather 1 water
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    for (let i = 0; i < 60 && state.completedWaterTasks < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.completedWaterTasks).toBe(1);
    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('gather-stone');
    expect(progress.completedCount).toBe(2);

    // 3. Gather 3 stone
    for (let cycle = 0; cycle < 3; cycle += 1) {
      while (state.villagers.find((v) => v.id === 'villager-2')?.activity !== 'walking-route') {
        state = advanceVillageTicks(state, 1);
      }
      state = assignGatherStoneTask(map, state, 'villager-2').state;
      const targetStone = cycle + 1;
      for (let i = 0; i < 80 && state.resources.stone < targetStone; i += 1) {
        state = advanceVillageTicks(state, 1);
      }
    }
    expect(state.resources.stone).toBe(3);
    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('harvest-food');
    expect(progress.completedCount).toBe(3);

    // 4. Tend growing plot and harvest food (repeatable tending builds >= 3 food)
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 100 && state.completedFoodTasks < 2; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.completedFoodTasks).toBeGreaterThanOrEqual(2);
    expect(state.resources.food).toBeGreaterThanOrEqual(4);
    state = stopTendPlotTask(state, 'villager-3').state;

    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('place-building');
    expect(progress.completedCount).toBe(4);

    // 5. Place a 2x2 building site (stone drops 3 -> 0; gather-stone stays complete)
    const placed = placeVillageBuildingAt(map, state, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    state = placed.state;
    expect(state.resources.stone).toBe(0);
    progress = deriveFirstChapterProgress(state);
    expect(progress.steps.find((s) => s.id === 'gather-stone')?.completed).toBe(true);
    expect(progress.activeStepId).toBe('complete-building');
    expect(progress.completedCount).toBe(5);

    // 6. Construct the placed building
    while (state.villagers.find((v) => v.id === 'villager-2')?.activity !== 'walking-route') {
      state = advanceVillageTicks(state, 1);
    }
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    for (let i = 0; i < 80 && state.completedBuildings < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.completedBuildings).toBe(1);
    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('daily-food-cycle');
    expect(progress.completedCount).toBe(6);

    // 7. Reach Day 2 boundary with enough food -> chapter completes into sandbox play
    const remainingDayTicks = state.dayCycle.ticksPerDay - state.dayCycle.tickInDay;
    state = advanceVillageTicks(state, remainingDayTicks);
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });

    progress = deriveFirstChapterProgress(state);
    expect(progress.mode).toBe('completed');
    expect(progress.activeStepId).toBeNull();
    expect(progress.completedCount).toBe(7);

    // Subsequent food shortage in sandbox play never regresses completed chapter state
    state = advanceVillageTicks(state, options.ticksPerDay);
    expect(state.dayCycle.day).toBe(3);
    expect(state.dayCycle.lastUpkeep?.shortage).toBeGreaterThan(0);
    expect(state.firstChapter.mode).toBe('completed');
    expect(state.firstChapter.completedOnDay).toBe(2);
    expect(deriveFirstChapterProgress(state).completedCount).toBe(7);
  });

  it('keeps daily-food-cycle active after a food shortage until a subsequent day settles cleanly, and supports out-of-order steps', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 3,
      stoneWorkTicksRequired: 3,
      foodWorkTicksRequired: 3,
      constructionWorkTicksRequired: 3,
      ticksPerDay: 160,
      initialStone: 3,
    };
    let state = createVillageSimulation(map, options);

    // Place and build BEFORE gathering water/stone (out of order)
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    for (let i = 0; i < 60 && state.completedBuildings < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.completedBuildings).toBe(1);

    // Active step points to earliest unfinished goal (gather-water) while place/complete are already checked
    const progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('gather-water');
    expect(progress.steps.find((s) => s.id === 'select-villager')?.completed).toBe(true);
    expect(progress.steps.find((s) => s.id === 'place-building')?.completed).toBe(true);
    expect(progress.steps.find((s) => s.id === 'complete-building')?.completed).toBe(true);

    // Gather 1 water and 1 harvest (+2 food, still short of 3 daily requirement)
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 60 && (state.completedWaterTasks < 1 || state.completedFoodTasks < 1); i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    state = stopTendPlotTask(state, 'villager-3').state;
    expect(state.resources.food).toBe(2);

    // Cross Day 1 -> Day 2 with 2 food (short by 1) -> daily-food-cycle must stay active
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(1);
    expect(state.firstChapter.mode).toBe('active');
    expect(deriveFirstChapterProgress(state).activeStepId).toBe('daily-food-cycle');

    // Harvest twice (+4 food) and reach Day 3 cleanly -> completes on Day 3
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 60 && state.resources.food < 4; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    state = stopTendPlotTask(state, 'villager-3').state;
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(3);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 3,
      prerequisitesMetOnDay: 1,
    });
  });

  it('supports skipFirstChapter and resumeFirstChapter without altering village simulation state, and derives migrated state accurately', () => {
    const map = createSampleMap();
    let state = createVillageSimulation(map, {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 120,
      initialStone: 3,
    });

    const skipped = skipFirstChapter(state);
    expect(skipped.firstChapter.mode).toBe('skipped');
    expect(deriveFirstChapterProgress(skipped).activeStepId).toBeNull();

    // Complete all goals while skipped in sandbox play
    state = skipped;
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 120; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter.mode).toBe('skipped');

    // Resuming after prerequisites were met on Day 1 and Day 2 settled cleanly completes immediately
    const resumed = resumeFirstChapter(state);
    expect(resumed.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });

    // Migrated chapter state matches fresh vs mature simulation state
    const freshBase = createVillageSimulation(map);
    expect(deriveMigratedFirstChapterState(freshBase)).toEqual({
      mode: 'active',
      villagerSelected: false,
      completedOnDay: null,
      prerequisitesMetOnDay: null,
    });

    expect(deriveMigratedFirstChapterState(state)).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });
  });

  it('never ticks goal 7 while any of goals 1 to 6 is unfinished, and waits for a clean upkeep day after prerequisites are met', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 140,
    };
    let state = createVillageSimulation(map, options);

    // 1. Select villager, gather water, gather 3 stone, harvest >= 4 food
    state = recordFirstChapterVillagerSelection(state, 'villager-1');
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    for (let i = 0; i < 60 && state.completedWaterTasks < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    for (let cycle = 0; cycle < 3; cycle += 1) {
      while (state.villagers.find((v) => v.id === 'villager-2')?.activity !== 'walking-route') {
        state = advanceVillageTicks(state, 1);
      }
      state = assignGatherStoneTask(map, state, 'villager-2').state;
      const targetStone = cycle + 1;
      for (let i = 0; i < 80 && state.resources.stone < targetStone; i += 1) {
        state = advanceVillageTicks(state, 1);
      }
    }
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 100 && state.resources.food < 4; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    state = stopTendPlotTask(state, 'villager-3').state;

    // Cross Day 1 -> Day 2 cleanly BEFORE building the house
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter.prerequisitesMetOnDay).toBeNull();
    let progress = deriveFirstChapterProgress(state);
    expect(progress.steps.find((s) => s.id === 'daily-food-cycle')?.completed).toBe(false);
    expect(progress.activeStepId).toBe('place-building');

    // Place and finish the house on Day 2 (after Day 2 upkeep already settled)
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    while (state.villagers.find((v) => v.id === 'villager-2')?.activity !== 'walking-route') {
      state = advanceVillageTicks(state, 1);
    }
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    for (let i = 0; i < 80 && state.completedBuildings < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }

    // Chapter must stay active on goal 7 with prerequisitesMetOnDay = 2
    expect(state.dayCycle.day).toBe(2);
    expect(state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });
    progress = deriveFirstChapterProgress(state);
    expect(progress.activeStepId).toBe('daily-food-cycle');
    expect(progress.steps.find((s) => s.id === 'daily-food-cycle')?.completed).toBe(false);
    expect(progress.completedCount).toBe(6);

    // Day 3 upkeep with shortage keeps goal 7 active
    state = { ...state, resources: { ...state.resources, food: 0 } };
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(3);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(3);
    expect(state.firstChapter.mode).toBe('active');
    expect(state.firstChapter.prerequisitesMetOnDay).toBe(2);
    expect(deriveFirstChapterProgress(state).activeStepId).toBe('daily-food-cycle');

    // Stock food and settle Day 4 cleanly -> completes on Day 4
    state = { ...state, resources: { ...state.resources, food: 3 } };
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(4);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 4,
      prerequisitesMetOnDay: 2,
    });
  });

  it('records prerequisitesMetOnDay while skipped and waits for a subsequent clean day after resuming', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 140,
      initialStone: 3,
      initialFood: 3,
    };
    let state = skipFirstChapter(createVillageSimulation(map, options));

    // Cross Day 1 -> Day 2 cleanly while skipped and before prerequisites are met
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter.prerequisitesMetOnDay).toBeNull();

    // Finish goals 1–6 on Day 2 while still skipped
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 80 && (state.completedWaterTasks < 1 || state.completedFoodTasks < 1 || state.completedBuildings < 1); i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    state = stopTendPlotTask(state, 'villager-3').state;

    expect(state.dayCycle.day).toBe(2);
    expect(state.firstChapter).toEqual({
      mode: 'skipped',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });

    // Resuming on Day 2 stays active on goal 7 (does NOT complete from Day 2 upkeep)
    const resumedSameDay = resumeFirstChapter(state);
    expect(resumedSameDay.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });
    expect(deriveFirstChapterProgress(resumedSameDay).activeStepId).toBe('daily-food-cycle');

    // Advancing to Day 3 clean upkeep completes the chapter
    const day3State = advanceVillageTicks(
      { ...resumedSameDay, resources: { ...resumedSameDay.resources, food: 3 } },
      resumedSameDay.dayCycle.ticksPerDay - resumedSameDay.dayCycle.tickInDay,
    );
    expect(day3State.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 3,
      prerequisitesMetOnDay: 2,
    });
  });

  it('handles out-of-order completion finishing the final prerequisite on Day 2 after clean upkeep', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 140,
      initialStone: 3,
      initialFood: 3,
    };
    let state = createVillageSimulation(map, options);

    // Place & build + harvest first, leaving water for Day 2
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    state = assignTendPlotTask(map, state, 'villager-3').state;
    for (let i = 0; i < 80 && (state.completedBuildings < 1 || state.completedFoodTasks < 1); i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    state = stopTendPlotTask(state, 'villager-3').state;

    // Day 2 clean upkeep arrives before water is gathered
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.lastUpkeep?.shortage).toBe(0);
    expect(state.firstChapter.prerequisitesMetOnDay).toBeNull();
    expect(deriveFirstChapterProgress(state).activeStepId).toBe('gather-water');
    expect(deriveFirstChapterProgress(state).steps.find((s) => s.id === 'daily-food-cycle')?.completed).toBe(false);

    // Gather water on Day 2 -> records prerequisitesMetOnDay = 2 and activates goal 7
    state = assignGatherWaterTask(map, state, 'villager-1').state;
    for (let i = 0; i < 80 && state.completedWaterTasks < 1; i += 1) {
      state = advanceVillageTicks(state, 1);
    }
    expect(state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });
    expect(deriveFirstChapterProgress(state).activeStepId).toBe('daily-food-cycle');

    // Day 3 clean upkeep completes the chapter
    state = { ...state, resources: { ...state.resources, food: 3 } };
    state = advanceVillageTicks(state, state.dayCycle.ticksPerDay - state.dayCycle.tickInDay);
    expect(state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 3,
      prerequisitesMetOnDay: 2,
    });
  });
});
