import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  DAILY_FOOD_PER_VILLAGER,
  DAY_PHASE_ORDER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_TICKS_PER_DAY,
  MIN_TICKS_PER_DAY,
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignTendPlotTask,
  createVillageSimulation,
  getDailyFoodRequirement,
  getDayPhaseForTick,
  getDayProgress,
  getVillagerById,
} from './waterGathering';
import {
  advanceDayCycleTick,
  createInitialDayCycleState,
  settleDailyFoodUpkeep,
} from './dayCycle';
import { SIMULATION_TICK_MS } from './villagerMovement';

describe('deterministic day cycle and daily food upkeep simulation', () => {
  it('initializes at Day 1 Morning with documented daily upkeep constants and validates options', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);

    expect(DEFAULT_TICKS_PER_DAY).toBe(1200);
    expect(MIN_TICKS_PER_DAY).toBe(4);
    expect(DAILY_FOOD_PER_VILLAGER).toBe(1);
    expect(DAY_PHASE_ORDER).toEqual(['morning', 'midday', 'evening', 'night']);
    expect(sim.dayCycle).toEqual({
      day: 1,
      tickInDay: 0,
      ticksPerDay: DEFAULT_TICKS_PER_DAY,
      phase: 'morning',
      foodPerVillagerPerDay: DAILY_FOOD_PER_VILLAGER,
      lastUpkeep: null,
    });
    expect(getDayProgress(sim.dayCycle)).toBe(0);
    expect(getDailyFoodRequirement(sim.villagers.length)).toBe(3);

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

    // Verify default 1200-tick day phase quarter boundaries
    expect(getDayPhaseForTick(0, DEFAULT_TICKS_PER_DAY)).toBe('morning');
    expect(getDayPhaseForTick(299, DEFAULT_TICKS_PER_DAY)).toBe('morning');
    expect(getDayPhaseForTick(300, DEFAULT_TICKS_PER_DAY)).toBe('midday');
    expect(getDayPhaseForTick(599, DEFAULT_TICKS_PER_DAY)).toBe('midday');
    expect(getDayPhaseForTick(600, DEFAULT_TICKS_PER_DAY)).toBe('evening');
    expect(getDayPhaseForTick(899, DEFAULT_TICKS_PER_DAY)).toBe('evening');
    expect(getDayPhaseForTick(900, DEFAULT_TICKS_PER_DAY)).toBe('night');
    expect(getDayPhaseForTick(1199, DEFAULT_TICKS_PER_DAY)).toBe('night');

    // Verify step-by-step phase and day rollover with a 20-tick day
    let sim = createVillageSimulation(map, { ticksPerDay: 20, initialFood: 5 });
    expect(sim.dayCycle.day).toBe(1);
    expect(sim.dayCycle.phase).toBe('morning');

    sim = advanceVillageTicks(sim, 4);
    expect(sim.dayCycle.tickInDay).toBe(4);
    expect(sim.dayCycle.phase).toBe('morning');
    expect(sim.resources.food).toBe(5);
    expect(sim.dayCycle.lastUpkeep).toBeNull();

    sim = advanceVillageTick(sim); // tick 5 -> midday
    expect(sim.dayCycle.tickInDay).toBe(5);
    expect(sim.dayCycle.phase).toBe('midday');
    expect(sim.resources.food).toBe(5);

    sim = advanceVillageTicks(sim, 5); // tick 10 -> evening
    expect(sim.dayCycle.tickInDay).toBe(10);
    expect(sim.dayCycle.phase).toBe('evening');
    expect(getDayProgress(sim.dayCycle)).toBe(0.5);

    sim = advanceVillageTicks(sim, 5); // tick 15 -> night
    expect(sim.dayCycle.tickInDay).toBe(15);
    expect(sim.dayCycle.phase).toBe('night');

    sim = advanceVillageTicks(sim, 4); // tick 19 -> last tick of Day 1, still no food consumed
    expect(sim.dayCycle.day).toBe(1);
    expect(sim.dayCycle.tickInDay).toBe(19);
    expect(sim.dayCycle.phase).toBe('night');
    expect(sim.resources.food).toBe(5);
    expect(sim.dayCycle.lastUpkeep).toBeNull();

    sim = advanceVillageTick(sim); // tick 20 -> Day 2 Morning, consumes 3 food once
    expect(sim.dayCycle.day).toBe(2);
    expect(sim.dayCycle.tickInDay).toBe(0);
    expect(sim.dayCycle.phase).toBe('morning');
    expect(sim.resources.food).toBe(2);
    expect(sim.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 2,
    });

    // Sub-tick elapsed time does not advance day or consume food until a full SIMULATION_TICK_MS accumulates
    const subTick = advanceVillageSimulationElapsed(0, SIMULATION_TICK_MS / 2, sim);
    expect(subTick.ticksAdvanced).toBe(0);
    expect(subTick.state).toBe(sim);

    // Bounded elapsed-time accumulation across a full day matches direct fixed ticking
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

  it('settles exact stock, partial shortage, and empty stock without negative food or villager penalties', () => {
    const map = createSampleMap();

    // Exact stock: 3 -> 0 with shortage 0
    const exactDay = advanceVillageTicks(
      createVillageSimulation(map, { ticksPerDay: 8, initialFood: 3 }),
      8,
    );
    expect(exactDay.resources.food).toBe(0);
    expect(exactDay.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 0,
    });

    // Partial shortage: 1 -> 0 with consumed 1 and shortage 2
    const partialShortage = advanceVillageTicks(
      createVillageSimulation(map, { ticksPerDay: 8, initialFood: 1 }),
      8,
    );
    expect(partialShortage.resources.food).toBe(0);
    expect(partialShortage.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 1,
      shortage: 2,
      remainingFood: 0,
    });

    // Empty stock across multiple days: stays 0, never negative, and villagers keep working normally
    let empty = createVillageSimulation(map, {
      ticksPerDay: 8,
      ticksPerCell: 2,
      foodWorkTicksRequired: 4,
      initialFood: 0,
    });
    empty = advanceVillageTicks(empty, 8);
    expect(empty.dayCycle.day).toBe(2);
    expect(empty.resources.food).toBe(0);
    expect(empty.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 0,
      shortage: 3,
      remainingFood: 0,
    });

    // Villager can still be assigned and harvest during a shortage without health/death/morale penalties
    const assigned = assignTendPlotTask(map, empty, 'villager-3');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // Advance 8 ticks -> Day 3 boundary, then finish tending -> food grows normally
    const day3 = advanceVillageTicks(assigned.state, 8);
    expect(day3.dayCycle.day).toBe(3);
    expect(day3.resources.food).toBe(0);
    const harvested = advanceVillageTicks(day3, 10);
    expect(harvested.resources.food).toBeGreaterThanOrEqual(0);
    expect(harvested.completedFoodTasks).toBeGreaterThanOrEqual(1);
    expect(getVillagerById(harvested, 'villager-3')?.activity).toBe('tending-plot');

    // Direct advanceDayCycleTick check with MIN_TICKS_PER_DAY = 4
    const cycle = createInitialDayCycleState({ ticksPerDay: MIN_TICKS_PER_DAY });
    const step1 = advanceDayCycleTick(cycle, 2, 3);
    expect(step1.crossedDayBoundary).toBe(false);
    expect(step1.dayCycle.phase).toBe('midday');
    const step2 = advanceDayCycleTick(step1.dayCycle, 2, 3);
    expect(step2.dayCycle.phase).toBe('evening');
    const step3 = advanceDayCycleTick(step2.dayCycle, 2, 3);
    expect(step3.dayCycle.phase).toBe('night');
    const step4 = advanceDayCycleTick(step3.dayCycle, 2, 3);
    expect(step4.crossedDayBoundary).toBe(true);
    expect(step4.dayCycle.day).toBe(2);
    expect(step4.dayCycle.phase).toBe('morning');
    expect(step4.remainingFood).toBe(0);
    expect(step4.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 2,
      shortage: 1,
      remainingFood: 0,
    });
  });

  it('grants harvest yield before settling upkeep when a harvest and day boundary occur on the same tick', () => {
    const map = createSampleMap();
    // Villager 3 takes 5 segments * 2 ticks = 10 ticks to reach (6, 13), plus 6 tending ticks = 16 ticks for first harvest.
    const sim = createVillageSimulation(map, {
      ticksPerDay: 16,
      ticksPerCell: 2,
      foodWorkTicksRequired: 6,
      initialFood: 2,
    });

    const assigned = assignTendPlotTask(map, sim, 'villager-3');
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;

    // After 15 ticks: still Day 1, no harvest yet, food = 2
    const beforeBoundary = advanceVillageTicks(assigned.state, 15);
    expect(beforeBoundary.dayCycle.day).toBe(1);
    expect(beforeBoundary.resources.food).toBe(2);
    expect(beforeBoundary.completedFoodTasks).toBe(0);

    // Tick 16: harvest adds +2 food (2 -> 4), then Day 2 boundary consumes 3 food (4 -> 1)
    const onBoundary = advanceVillageTick(beforeBoundary);
    expect(onBoundary.completedFoodTasks).toBe(1);
    expect(onBoundary.dayCycle.day).toBe(2);
    expect(onBoundary.resources.food).toBe(2 + DEFAULT_FOOD_HARVEST_YIELD - 3);
    expect(onBoundary.dayCycle.lastUpkeep).toEqual({
      day: 2,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: 1,
    });
  });
});
