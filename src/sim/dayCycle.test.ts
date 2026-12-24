import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DAY_PHASE_ORDER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_TEND_TICKS,
  DEFAULT_TICKS_PER_DAY,
  MIN_TICKS_PER_DAY,
  TIRED_WORK_DURATION_MULTIPLIER,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  getDailyFoodRequirement,
  getDailyWaterRequirement,
  getDayPhaseForTick,
  getDayProgress,
  getVillagerById,
  placeVillageBuildingAt,
  skipFirstChapter,
  stopVillagerTask,
} from './waterGathering';
import {
  advanceDayCycleTick,
  createInitialDayCycleState,
  settleDailyFoodUpkeep,
} from './dayCycle';
import { SIMULATION_TICK_MS } from './villagerMovement';

describe('deterministic day cycle and daily food/water upkeep simulation', () => {
  it('initializes at Day 1 Morning with documented daily upkeep constants and validates options', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);

    expect(DEFAULT_TICKS_PER_DAY).toBe(1200);
    expect(MIN_TICKS_PER_DAY).toBe(4);
    expect(DAILY_FOOD_PER_VILLAGER).toBe(1);
    expect(DAILY_WATER_PER_VILLAGER).toBe(1);
    expect(TIRED_WORK_DURATION_MULTIPLIER).toBe(2);
    expect(DEFAULT_FOOD_TEND_TICKS).toBe(300);
    expect(DAY_PHASE_ORDER).toEqual(['morning', 'midday', 'evening', 'night']);
    expect(sim.dayCycle).toEqual({
      day: 1,
      tickInDay: 0,
      ticksPerDay: DEFAULT_TICKS_PER_DAY,
      phase: 'morning',
      foodPerVillagerPerDay: DAILY_FOOD_PER_VILLAGER,
      waterPerVillagerPerDay: DAILY_WATER_PER_VILLAGER,
      isTired: false,
      lastUpkeep: null,
    });
    expect(getDayProgress(sim.dayCycle)).toBe(0);
    expect(getDailyFoodRequirement(sim.villagers.length)).toBe(3);
    expect(getDailyWaterRequirement(sim.villagers.length)).toBe(3);

    expect(() =>
      createInitialDayCycleState({ ticksPerDay: MIN_TICKS_PER_DAY - 1 }),
    ).toThrow(/ticksPerDay/i);
    expect(() =>
      createInitialDayCycleState({ ticksPerDay: 10.5 }),
    ).toThrow(/ticksPerDay/i);
    expect(() =>
      createInitialDayCycleState({ foodPerVillagerPerDay: -1 }),
    ).toThrow(/foodPerVillagerPerDay/i);
    expect(() =>
      createInitialDayCycleState({ waterPerVillagerPerDay: -1 }),
    ).toThrow(/waterPerVillagerPerDay/i);
    expect(() =>
      createVillageSimulation(map, { ticksPerDay: 2 }),
    ).toThrow(/ticksPerDay/i);
    expect(() =>
      createVillageSimulation(map, { foodPerVillagerPerDay: -1 }),
    ).toThrow(/foodPerVillagerPerDay/i);
    expect(() => getDayPhaseForTick(-1, 20)).toThrow(/tickInDay/i);
    expect(() => getDayPhaseForTick(20, 20)).toThrow(/tickInDay/i);
    expect(() => settleDailyFoodUpkeep(-1, 3, 2)).toThrow(/availableFood/i);
    expect(() => settleDailyFoodUpkeep(0, 3, 1)).toThrow(/nextDay/i);
  });

  it('advances deterministically through all four phases and exact day boundaries only on fixed ticks', () => {
    const map = createSampleMap();

    expect(getDayPhaseForTick(0, DEFAULT_TICKS_PER_DAY)).toBe('morning');
    expect(getDayPhaseForTick(299, DEFAULT_TICKS_PER_DAY)).toBe('morning');
    expect(getDayPhaseForTick(300, DEFAULT_TICKS_PER_DAY)).toBe('midday');
    expect(getDayPhaseForTick(599, DEFAULT_TICKS_PER_DAY)).toBe('midday');
    expect(getDayPhaseForTick(600, DEFAULT_TICKS_PER_DAY)).toBe('evening');
    expect(getDayPhaseForTick(899, DEFAULT_TICKS_PER_DAY)).toBe('evening');
    expect(getDayPhaseForTick(900, DEFAULT_TICKS_PER_DAY)).toBe('night');
    expect(getDayPhaseForTick(1199, DEFAULT_TICKS_PER_DAY)).toBe('night');

    // Verify step-by-step phase and day rollover with a 20-tick day (protected period: food only)
    let sim = createVillageSimulation(map, {
      ticksPerDay: 20,
      initialFood: 5,
      initialWater: 2,
    });
    sim = advanceVillageTicks(sim, 19);
    expect(sim.dayCycle.day).toBe(1);
    expect(sim.dayCycle.phase).toBe('night');
    expect(sim.resources.food).toBe(5);
    expect(sim.dayCycle.lastUpkeep).toBeNull();

    sim = advanceVillageTick(sim); // tick 20 -> Day 2 Morning
    expect(sim.dayCycle.day).toBe(2);
    expect(sim.dayCycle.phase).toBe('morning');
    expect(sim.resources.food).toBe(2);
    expect(sim.resources.water).toBe(2);
    expect(sim.dayCycle.isTired).toBe(false);
    expect(sim.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 2,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 2,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    const subTick = advanceVillageSimulationElapsed(0, SIMULATION_TICK_MS / 2, sim);
    expect(subTick.ticksAdvanced).toBe(0);
    expect(subTick.state).toBe(sim);

    const freshA = createVillageSimulation(map, { ticksPerDay: 20, initialFood: 6 });
    let acc = 0;
    let stepped = freshA;
    for (let i = 0; i < 40; i += 1) {
      const res = advanceVillageSimulationElapsed(acc, SIMULATION_TICK_MS / 2, stepped);
      acc = res.accumulatorMs;
      stepped = res.state;
    }
    expect(acc).toBe(0);
    expect(stepped).toEqual(advanceVillageTicks(freshA, 20));
    expect(stepped.dayCycle.day).toBe(2);
    expect(stepped.resources.food).toBe(3);
  });

  it('settles food shortage only, water shortage only, both, and recovery without negative stocks', () => {
    const base = createInitialDayCycleState({ ticksPerDay: MIN_TICKS_PER_DAY });

    // Short food only
    const foodShort = advanceDayCycleTick(
      { ...base, tickInDay: MIN_TICKS_PER_DAY - 1 },
      1,
      3,
      5,
      true,
    );
    expect(foodShort.dayCycle.isTired).toBe(true);
    expect(foodShort.remainingFood).toBe(0);
    expect(foodShort.remainingWater).toBe(2);
    expect(foodShort.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 1,
      shortage: 2,
      remainingFood: 0,
      waterRequired: 3,
      waterConsumed: 3,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 2,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    // Short water only
    const waterShort = advanceDayCycleTick(
      { ...base, tickInDay: MIN_TICKS_PER_DAY - 1 },
      5,
      3,
      2,
      true,
    );
    expect(waterShort.dayCycle.isTired).toBe(true);
    expect(waterShort.remainingFood).toBe(2);
    expect(waterShort.remainingWater).toBe(0);
    expect(waterShort.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 2,
      waterRequired: 3,
      waterConsumed: 2,
      waterShortage: 1,
      cisternWaterAdded: 0,
      remainingWater: 0,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    // Short both -> tired
    const bothShort = advanceDayCycleTick(
      { ...base, tickInDay: MIN_TICKS_PER_DAY - 1 },
      0,
      3,
      0,
      true,
    );
    expect(bothShort.dayCycle.isTired).toBe(true);
    expect(bothShort.remainingFood).toBe(0);
    expect(bothShort.remainingWater).toBe(0);

    // Next good dawn ends tiredness
    const recovered = advanceDayCycleTick(
      { ...bothShort.dayCycle, tickInDay: MIN_TICKS_PER_DAY - 1 },
      4,
      3,
      4,
      true,
    );
    expect(recovered.dayCycle.isTired).toBe(false);
    expect(recovered.remainingFood).toBe(1);
    expect(recovered.remainingWater).toBe(1);
  });

  it('orders tick effects as: finished gather/harvest -> dawn upkeep -> waiting plot takes water', () => {
    const map = createSampleMap();
    // Villager 3 takes 5 segments * 2 ticks = 10 ticks to reach (6, 13), plus 6 tending ticks = 16 ticks.
    // Villager 1 takes 4 segments * 2 ticks = 8 ticks to reach (6, 7), plus 8 gathering ticks = 16 ticks.
    const sim = createVillageSimulation(map, {
      ticksPerDay: 16,
      ticksPerCell: 2,
      workTicksRequired: 8,
      foodWorkTicksRequired: 6,
      initialFood: 2,
      initialWater: 1,
    });

    const assigned = assignTendPlotTask(map, sim, 'villager-3');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    const atPlot = advanceVillageTicks(assigned.state, 10);
    expect(atPlot.resources.water).toBe(0);
    expect(getVillagerById(atPlot, 'villager-3')?.activity).toBe('tending-plot');

    const waterAssigned = assignGatherWaterTask(map, sim, 'villager-1');
    expect(waterAssigned.ok).toBe(true);
    const combo = assignTendPlotTask(map, waterAssigned.state, 'villager-3').state;
    const beforeBoundary = advanceVillageTicks(combo, 15);
    expect(beforeBoundary.dayCycle.day).toBe(1);
    expect(beforeBoundary.resources.food).toBe(2);
    expect(beforeBoundary.resources.water).toBe(0);

    // Tick 16: harvest adds +2 food (2 -> 4), well adds +1 water (0 -> 1),
    // dawn consumes 3 food (4 -> 1), then waiting plot takes 1 water (1 -> 0) and restarts tending!
    const onBoundary = advanceVillageTick(beforeBoundary);
    expect(onBoundary.dayCycle.day).toBe(2);
    expect(onBoundary.completedFoodTasks).toBe(1);
    expect(onBoundary.completedWaterTasks).toBe(1);
    expect(onBoundary.resources.food).toBe(2 + DEFAULT_FOOD_HARVEST_YIELD - 3);
    expect(onBoundary.resources.water).toBe(0);
    expect(getVillagerById(onBoundary, 'villager-3')?.activity).toBe('tending-plot');
  });

  it('doubles work duration while tired, leaves walking unchanged, and handles waiting-for-water with no refund', () => {
    const map = createSampleMap();
    const restedBase = createVillageSimulation(map, {
      ticksPerCell: 2,
      workTicksRequired: 10,
      constructionWorkTicksRequired: 10,
      foodWorkTicksRequired: 10,
      initialStone: 3,
      initialWater: 0,
    });

    // Plot waits for water when water is 0, then starts automatically when water arrives
    let waitSim = assignTendPlotTask(map, restedBase, 'villager-3').state;
    waitSim = advanceVillageTicks(waitSim, 10);
    expect(getVillagerById(waitSim, 'villager-3')?.activity).toBe('waiting-for-water');

    // Stopping while waiting returns cleanly
    const stoppedWait = stopVillagerTask(waitSim, 'villager-3');
    expect(stoppedWait.ok).toBe(true);
    expect(getVillagerById(stoppedWait.state, 'villager-3')?.activity).toBe('returning-to-route');

    // Gathering 1 water starts the waiting plot automatically
    waitSim = assignGatherWaterTask(map, waitSim, 'villager-1').state;
    for (let i = 0; i < 40 && waitSim.completedWaterTasks < 1; i += 1) {
      waitSim = advanceVillageTick(waitSim);
    }
    expect(waitSim.completedWaterTasks).toBe(1);
    expect(waitSim.resources.water).toBe(0);
    expect(getVillagerById(waitSim, 'villager-3')?.activity).toBe('tending-plot');

    // Leaving while tending does NOT refund the spent water
    const stoppedTending = stopVillagerTask(waitSim, 'villager-3');
    expect(stoppedTending.ok).toBe(true);
    expect(stoppedTending.state.resources.water).toBe(0);

    // Tired villager walks at exact same speed, works twice as long
    const placed = placeVillageBuildingAt(map, restedBase, { col: 10, row: 8 }).state;
    const tiredStart: typeof placed = {
      ...placed,
      dayCycle: { ...placed.dayCycle, isTired: true },
    };

    const restedBuilder = assignConstructBuildingTask(
      map,
      placed,
      'villager-2',
      'placeholder-building-1',
    ).state;
    const tiredBuilder = assignConstructBuildingTask(
      map,
      tiredStart,
      'villager-2',
      'placeholder-building-1',
    ).state;

    // 3 segments * 2 ticks = 6 ticks walking -> both arrive at exact same tick
    const restedArrived = advanceVillageTicks(restedBuilder, 6);
    const tiredArrived = advanceVillageTicks(tiredBuilder, 6);
    expect(getVillagerById(restedArrived, 'villager-2')?.activity).toBe('constructing');
    expect(getVillagerById(tiredArrived, 'villager-2')?.activity).toBe('constructing');

    // Rested finishes 10 ticks of construction in 10 ticks; tired needs 20 ticks
    expect(advanceVillageTicks(restedArrived, 10).completedBuildings).toBe(1);
    expect(advanceVillageTicks(tiredArrived, 10).completedBuildings).toBe(0);
    expect(advanceVillageTicks(tiredArrived, 19).completedBuildings).toBe(0);
    expect(advanceVillageTicks(tiredArrived, 20).completedBuildings).toBe(1);
  });

  it('protects players until goals 1-6 are met (including skipped guide) and never tires mid-day', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 100,
      initialStone: 3,
      initialFood: 0,
      initialWater: 0,
    };

    // Skipped guide before goals 1-6 are met: dawn does NOT drink or tire
    let skipped = skipFirstChapter(createVillageSimulation(map, options));
    skipped = advanceVillageTicks(skipped, 100);
    expect(skipped.dayCycle.day).toBe(2);
    expect(skipped.dayCycle.isTired).toBe(false);
    expect(skipped.dayCycle.lastUpkeep?.waterRequired).toBe(0);

    // Complete goals 1-6 mid-day on Day 2 -> still NOT tired during Day 2
    skipped = placeVillageBuildingAt(map, skipped, { col: 10, row: 8 }).state;
    skipped = assignGatherWaterTask(map, skipped, 'villager-1').state;
    skipped = assignConstructBuildingTask(
      map,
      skipped,
      'villager-2',
      'placeholder-building-1',
    ).state;
    skipped = assignTendPlotTask(map, skipped, 'villager-3').state;
    skipped = advanceVillageTicks(skipped, 50);
    expect(skipped.dayCycle.day).toBe(2);
    expect(skipped.firstChapter.prerequisitesMetOnDay).toBe(2);
    expect(skipped.dayCycle.isTired).toBe(false);

    // At Day 3 dawn, drinking and tiredness kick in
    skipped = stopVillagerTask(skipped, 'villager-1').state;
    skipped = stopVillagerTask(skipped, 'villager-3').state;
    skipped = { ...skipped, resources: { ...skipped.resources, food: 0, water: 0 } };
    skipped = advanceVillageTicks(skipped, 50);
    expect(skipped.dayCycle.day).toBe(3);
    expect(skipped.dayCycle.lastUpkeep?.waterRequired).toBe(3);
    expect(skipped.dayCycle.isTired).toBe(true);
  });

  it('verifies 8-day economy: 1 farmer + 1 water carrier builds ~5 food and ~5 water/day surplus, while 1 farmer alone runs short every day', () => {
    const map = createSampleMap();

    // Case A: 1 farmer + 1 water carrier (default timings: 1200 ticks/day, 300 ticks/food, 100 ticks/water)
    let surplusSim = createVillageSimulation(map, { initialWater: 3, initialFood: 3 });
    surplusSim = {
      ...surplusSim,
      firstChapter: {
        mode: 'completed',
        villagerSelected: true,
        completedOnDay: 2,
        prerequisitesMetOnDay: 1,
      },
    };
    surplusSim = assignGatherWaterTask(map, surplusSim, 'villager-1').state;
    surplusSim = assignTendPlotTask(map, surplusSim, 'villager-3').state;

    for (let day = 1; day <= 8; day += 1) {
      surplusSim = advanceVillageTicks(surplusSim, DEFAULT_TICKS_PER_DAY);
      expect(surplusSim.dayCycle.isTired, `surplus day ${day}`).toBe(false);
    }
    // Over 8 days with 1 farmer + 1 water carrier, both food and water surpluses should be ~5/day (~35-45 net over 8 days)
    expect(surplusSim.resources.food).toBeGreaterThanOrEqual(32);
    expect(surplusSim.resources.food).toBeLessThanOrEqual(48);
    expect(surplusSim.resources.water).toBeGreaterThanOrEqual(32);
    expect(surplusSim.resources.water).toBeLessThanOrEqual(48);

    // Case B: 1 farmer with NO water carrier runs short every day
    let shortageSim = createVillageSimulation(map, { initialWater: 0, initialFood: 0 });
    shortageSim = {
      ...shortageSim,
      firstChapter: {
        mode: 'completed',
        villagerSelected: true,
        completedOnDay: 2,
        prerequisitesMetOnDay: 1,
      },
    };
    shortageSim = assignTendPlotTask(map, shortageSim, 'villager-3').state;

    for (let day = 1; day <= 8; day += 1) {
      shortageSim = advanceVillageTicks(shortageSim, DEFAULT_TICKS_PER_DAY);
      expect(shortageSim.dayCycle.isTired, `shortage day ${day}`).toBe(true);
      expect(shortageSim.dayCycle.lastUpkeep?.shortage).toBe(3);
      expect(shortageSim.dayCycle.lastUpkeep?.waterShortage).toBe(3);
    }
    expect(shortageSim.resources.food).toBe(0);
    expect(shortageSim.resources.water).toBe(0);
  });

  it('allows tired villagers starting from 0 food and 0 water to recover using normal jobs', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, { initialFood: 0, initialWater: 0 });
    sim = {
      ...sim,
      dayCycle: { ...sim.dayCycle, day: 2, isTired: true },
      firstChapter: {
        mode: 'completed',
        villagerSelected: true,
        completedOnDay: 2,
        prerequisitesMetOnDay: 1,
      },
    };

    // Assign normal jobs while tired: 2 water carriers + 1 farmer recovers quickly
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = assignGatherWaterTask(map, sim, 'villager-2').state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;

    let recovered = false;
    for (let d = 0; d < 4; d += 1) {
      sim = advanceVillageTicks(sim, DEFAULT_TICKS_PER_DAY);
      if (!sim.dayCycle.isTired) {
        recovered = true;
        break;
      }
    }
    expect(recovered).toBe(true);
    expect(sim.resources.food).toBeGreaterThanOrEqual(0);
    expect(sim.resources.water).toBeGreaterThanOrEqual(0);
  });
});
