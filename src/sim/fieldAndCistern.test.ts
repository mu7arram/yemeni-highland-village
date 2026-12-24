import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  GROWING_FIELD_KIND,
  MAX_EXTRA_GROWING_FIELDS,
  MAX_RAIN_CISTERNS,
  RAIN_CISTERN_DAWN_WATER,
  RAIN_CISTERN_KIND,
  evaluateBuildingPlacement,
} from './buildingPlacement';
import {
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildPlacementValidationContext,
  createVillageSimulation,
  getAllFoodFields,
  getVillagerById,
  hasCompletedRainCistern,
  placeVillageBuildingAt,
  stopVillagerTask,
  type VillageSimulationState,
} from './waterGathering';
import { serializeVillageSimulation, validateAndHydrateVillageSave } from './villageSave';

/** Helper that builds a legitimate 9-villager village with default tick rates. */
function createNineVillagerVillage(options: {
  extraFields: number;
  withCistern: boolean;
  initialFood: number;
  initialWater: number;
}): VillageSimulationState {
  const map = createSampleMap();
  let sim = createVillageSimulation(map, {
    initialStone: 20,
    initialFood: 50,
    initialWater: 50,
    constructionWorkTicksRequired: 2,
  });

  // Complete chapter 1 prerequisites on Day 1 cleanly (villager-3 needs ~475 ticks for first harvest)
  sim = assignGatherWaterTask(map, sim, 'villager-1').state;
  sim = assignTendPlotTask(map, sim, 'villager-3').state;
  sim = advanceVillageTicks(sim, 600, map);
  sim = stopVillagerTask(sim, 'villager-1', map).state;
  sim = stopVillagerTask(sim, 'villager-3', map).state;

  // Build 3 Highland Houses for 3 families (3 -> 5 -> 7 -> 9)
  const houseOrigins = [
    { col: 10, row: 8 },
    { col: 0, row: 0 },
    { col: 9, row: 0 },
  ];
  for (const origin of houseOrigins) {
    const placed = placeVillageBuildingAt(map, sim, origin);
    if (!placed.ok) throw new Error(placed.message);
    sim = placed.state;
    const beforeCompleted = sim.completedBuildings;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', placed.building.id).state;
    for (let guard = 0; guard < 120 && sim.completedBuildings <= beforeCompleted; guard += 1) {
      sim = advanceVillageTicks(sim, 25, map);
    }
    if (sim.completedBuildings <= beforeCompleted) {
      throw new Error(`House at (${origin.col}, ${origin.row}) did not complete.`);
    }
  }
  sim = stopVillagerTask(sim, 'villager-2', map).state;

  // Optionally build extra Growing Field(s)
  const fieldOrigins = [
    { col: 10, row: 13 },
    { col: 12, row: 13 },
  ];
  for (let i = 0; i < options.extraFields; i += 1) {
    const placed = placeVillageBuildingAt(map, sim, fieldOrigins[i], GROWING_FIELD_KIND);
    if (!placed.ok) throw new Error(placed.message);
    sim = placed.state;
    const beforeCompleted = sim.completedBuildings;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', placed.building.id).state;
    for (let guard = 0; guard < 120 && sim.completedBuildings <= beforeCompleted; guard += 1) {
      sim = advanceVillageTicks(sim, 25, map);
    }
    if (sim.completedBuildings <= beforeCompleted) {
      throw new Error(`Field at (${fieldOrigins[i].col}, ${fieldOrigins[i].row}) did not complete.`);
    }
    sim = stopVillagerTask(sim, 'villager-2', map).state;
  }

  // Optionally build Rain Cistern
  if (options.withCistern) {
    const placed = placeVillageBuildingAt(map, sim, { col: 5, row: 9 }, RAIN_CISTERN_KIND);
    if (!placed.ok) throw new Error(placed.message);
    sim = placed.state;
    const beforeCompleted = sim.completedBuildings;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', placed.building.id).state;
    for (let guard = 0; guard < 120 && sim.completedBuildings <= beforeCompleted; guard += 1) {
      sim = advanceVillageTicks(sim, 25, map);
    }
    if (sim.completedBuildings <= beforeCompleted) {
      throw new Error('Rain Cistern did not complete.');
    }
    sim = stopVillagerTask(sim, 'villager-2', map).state;
  }

  // Advance across 3 good dawns so all 3 families arrive -> 9 villagers
  for (let dawn = 0; dawn < 6 && sim.villagers.length < 9; dawn += 1) {
    sim = {
      ...sim,
      resources: { ...sim.resources, food: 50, water: 50 },
    };
    sim = advanceVillageTicks(sim, sim.dayCycle.ticksPerDay - sim.dayCycle.tickInDay, map);
  }
  if (sim.villagers.length < 9) {
    throw new Error(`Expected 9 villagers, got ${sim.villagers.length}.`);
  }

  // Align to exact start of morning with chosen starting stocks
  sim = {
    ...sim,
    resources: { stone: 0, food: options.initialFood, water: options.initialWater },
  };
  return sim;
}

describe('Part 3: second field and rain cistern', () => {
  it('enforces farmland-only placement, building limits, and plain-word refusals', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, { initialStone: 20 });

    // Growing Field outside terraced farmland (rows 12-15) is rejected
    const badTerrain = evaluateBuildingPlacement(
      map,
      buildPlacementValidationContext(sim),
      { col: 10, row: 8 },
      GROWING_FIELD_KIND,
    );
    expect(badTerrain.valid).toBe(false);
    expect(badTerrain.primaryReason).toBe('wrong-terrain-for-field');
    expect(badTerrain.message).toMatch(/terraced farmland.*rows 12 to 15/i);

    // Place up to MAX_EXTRA_GROWING_FIELDS (2), reject 3rd
    const f1 = placeVillageBuildingAt(map, sim, { col: 10, row: 13 }, GROWING_FIELD_KIND);
    expect(f1.ok).toBe(true);
    sim = f1.state;
    expect(sim.resources.stone).toBe(18);
    expect(f1.building?.workTicksRequired).toBe(100);

    const f2 = placeVillageBuildingAt(map, sim, { col: 12, row: 13 }, GROWING_FIELD_KIND);
    expect(f2.ok).toBe(true);
    sim = f2.state;
    expect(sim.resources.stone).toBe(16);

    const f3 = evaluateBuildingPlacement(
      map,
      buildPlacementValidationContext(sim),
      { col: 14, row: 13 },
      GROWING_FIELD_KIND,
    );
    expect(f3.valid).toBe(false);
    expect(f3.primaryReason).toBe('building-limit-reached');
    expect(f3.message).toMatch(new RegExp(`maximum of ${MAX_EXTRA_GROWING_FIELDS}`, 'i'));

    // Place 1 Rain Cistern, reject 2nd
    const c1 = placeVillageBuildingAt(map, sim, { col: 5, row: 9 }, RAIN_CISTERN_KIND);
    expect(c1.ok).toBe(true);
    sim = c1.state;
    expect(sim.resources.stone).toBe(12);
    expect(c1.building?.workTicksRequired).toBe(100);

    const c2 = evaluateBuildingPlacement(
      map,
      buildPlacementValidationContext(sim),
      { col: 10, row: 8 },
      RAIN_CISTERN_KIND,
    );
    expect(c2.valid).toBe(false);
    expect(c2.primaryReason).toBe('building-limit-reached');
    expect(c2.message).toMatch(new RegExp(`maximum of ${MAX_RAIN_CISTERNS}`, 'i'));
  });

  it('runs two fields independently with isolated water/progress and round-trips through Save v7', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, {
      initialStone: 10,
      initialWater: 1, // Only enough water for ONE field!
      initialFood: 0,
      ticksPerCell: 1,
      foodWorkTicksRequired: 20,
      ticksPerDay: 200,
    });

    const f2 = placeVillageBuildingAt(map, sim, { col: 10, row: 13 }, GROWING_FIELD_KIND);
    expect(f2.ok).toBe(true);
    if (!f2.ok) return;
    sim = f2.state;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', f2.building.id).state;
    sim = advanceVillageTicks(sim, 120, map);
    expect(getAllFoodFields(sim)).toHaveLength(2);

    // Assign villager-3 to original plot (closer, takes the 1 water and starts growing)
    // and villager-1 to second field (reaches it and waits for water independently)
    sim = assignTendPlotTask(map, sim, 'villager-3', 'growing-plot').state;
    sim = assignTendPlotTask(map, sim, 'villager-1', f2.building.id).state;

    // 3rd villager rejected with plain-word message when every field is taken
    const third = assignTendPlotTask(map, sim, 'villager-2');
    expect(third.ok).toBe(false);
    if (!third.ok) {
      expect(third.message).toMatch(/every growing field is already taken/i);
    }

    sim = advanceVillageTicks(sim, 20, map);
    const v1 = getVillagerById(sim, 'villager-1')!;
    const v3 = getVillagerById(sim, 'villager-3')!;
    expect(v3.activity).toBe('tending-plot');
    expect(v1.activity).toBe('waiting-for-water');

    // Save & reload preserves per-field water/progress and both farmers exactly
    const saved = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, sim, '2026-12-24T08:00:00.000Z')),
    ) as unknown;
    const loaded = validateAndHydrateVillageSave(map, saved, {
      ticksPerCell: 1,
      foodWorkTicksRequired: 20,
      ticksPerDay: 200,
    });
    expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state).toEqual(sim);

    // Stopping v3 preserves the primary plot's progress in fieldStates without touching v1
    const stopped = stopVillagerTask(sim, 'villager-3', map).state;
    expect(stopped.fieldStates['growing-plot']?.watered).toBe(true);
    expect(stopped.fieldStates['growing-plot']?.workTicksElapsed).toBeGreaterThan(0);
    expect(getVillagerById(stopped, 'villager-1')?.activity).toBe('waiting-for-water');
  });

  it('adds 6 water every dawn only after the Rain Cistern is finished', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, {
      initialStone: 4,
      initialFood: 10,
      initialWater: 0,
      ticksPerCell: 1,
      ticksPerDay: 200,
    });

    const placed = placeVillageBuildingAt(map, sim, { col: 10, row: 12 }, RAIN_CISTERN_KIND);
    expect(placed.ok, placed.ok ? '' : placed.message).toBe(true);
    if (!placed.ok) return;
    sim = placed.state;
    expect(hasCompletedRainCistern(sim.buildingPlacement.placedBuildings)).toBe(false);

    // Dawn while still under construction adds 0 water
    sim = advanceVillageTicks(sim, 200, map);
    expect(sim.dayCycle.lastUpkeep?.cisternWaterAdded).toBe(0);
    expect(sim.resources.water).toBe(0);

    // Finish cistern
    sim = assignConstructBuildingTask(map, sim, 'villager-2', placed.building.id).state;
    sim = advanceVillageTicks(sim, 140, map);
    expect(hasCompletedRainCistern(sim.buildingPlacement.placedBuildings)).toBe(true);

    // Next dawn adds +6 water
    sim = advanceVillageTicks(sim, sim.dayCycle.ticksPerDay - sim.dayCycle.tickInDay, map);
    expect(sim.dayCycle.lastUpkeep?.cisternWaterAdded).toBe(RAIN_CISTERN_DAWN_WATER);
    expect(sim.resources.water).toBe(RAIN_CISTERN_DAWN_WATER);
  });

  it('long simulated runs at 9 villagers: 1 field runs short on food, 2 fields give food surplus, 2 fields + cistern sustain 1 water carrier', () => {
    const map = createSampleMap();
    const DAYS = 12;

    // Run 1: 9 villagers, 1 field, 2 water carriers
    let run1 = createNineVillagerVillage({
      extraFields: 0,
      withCistern: false,
      initialFood: 12,
      initialWater: 12,
    });
    run1 = assignTendPlotTask(map, run1, 'villager-1').state;
    run1 = assignGatherWaterTask(map, run1, 'villager-2').state;
    run1 = assignGatherWaterTask(map, run1, 'villager-3').state;
    let run1FoodShortDawns = 0;
    for (let d = 0; d < DAYS; d += 1) {
      run1 = advanceVillageTicks(run1, run1.dayCycle.ticksPerDay, map);
      if ((run1.dayCycle.lastUpkeep?.shortage ?? 0) > 0) run1FoodShortDawns += 1;
    }

    // Run 2: 9 villagers, 2 fields, NO cistern, 1 water carrier
    let run2 = createNineVillagerVillage({
      extraFields: 1,
      withCistern: false,
      initialFood: 12,
      initialWater: 12,
    });
    run2 = assignTendPlotTask(map, run2, 'villager-1').state;
    run2 = assignTendPlotTask(map, run2, 'villager-2').state;
    run2 = assignGatherWaterTask(map, run2, 'villager-3').state;
    let run2WaterShortDawns = 0;
    let run2FoodShortDawns = 0;
    for (let d = 0; d < DAYS; d += 1) {
      run2 = advanceVillageTicks(run2, run2.dayCycle.ticksPerDay, map);
      if ((run2.dayCycle.lastUpkeep?.shortage ?? 0) > 0) run2FoodShortDawns += 1;
      if ((run2.dayCycle.lastUpkeep?.waterShortage ?? 0) > 0) run2WaterShortDawns += 1;
    }

    // Run 3: 9 villagers, 2 fields, WITH cistern, 1 water carrier
    let run3 = createNineVillagerVillage({
      extraFields: 1,
      withCistern: true,
      initialFood: 12,
      initialWater: 12,
    });
    run3 = assignTendPlotTask(map, run3, 'villager-1').state;
    run3 = assignTendPlotTask(map, run3, 'villager-2').state;
    run3 = assignGatherWaterTask(map, run3, 'villager-3').state;
    let run3FoodShortDawns = 0;
    let run3WaterShortDawns = 0;
    for (let d = 0; d < DAYS; d += 1) {
      run3 = advanceVillageTicks(run3, run3.dayCycle.ticksPerDay, map);
      if ((run3.dayCycle.lastUpkeep?.shortage ?? 0) > 0) run3FoodShortDawns += 1;
      if ((run3.dayCycle.lastUpkeep?.waterShortage ?? 0) > 0) run3WaterShortDawns += 1;
    }

    console.info(
      `[9-villager ${DAYS}-day runs] ` +
        `1 field: food=${run1.resources.food} water=${run1.resources.water} foodShort=${run1FoodShortDawns} | ` +
        `2 fields (no cistern, 1 water): food=${run2.resources.food} water=${run2.resources.water} foodShort=${run2FoodShortDawns} waterShort=${run2WaterShortDawns} | ` +
        `2 fields + cistern (1 water): food=${run3.resources.food} water=${run3.resources.water} foodShort=${run3FoodShortDawns} waterShort=${run3WaterShortDawns}`,
    );

    // 1 field cannot feed 9 villagers -> food runs out
    expect(run1FoodShortDawns).toBeGreaterThan(0);
    expect(run1.resources.food).toBe(0);

    // 2 fields without cistern + 1 water carrier cannot keep up on water
    expect(run2WaterShortDawns).toBeGreaterThan(0);

    // 2 fields + Rain Cistern + 1 water carrier produces food surplus AND zero water shortages!
    expect(run3FoodShortDawns).toBe(0);
    expect(run3WaterShortDawns).toBe(0);
    expect(run3.resources.food).toBeGreaterThan(12);
    expect(run3.resources.water).toBeGreaterThan(12);
  });
});
