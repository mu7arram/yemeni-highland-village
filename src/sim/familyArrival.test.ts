import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  RAIN_CISTERN_KIND,
  evaluateBuildingPlacement,
} from './buildingPlacement';
import {
  FAMILY_SIZE,
  MAX_ARRIVING_FAMILIES,
  MAX_VILLAGERS,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildPlacementValidationContext,
  createVillageSimulation,
  deriveFamilyArrivalStatus,
  getVillagerById,
  placeVillageBuildingAt,
  resolveFamilyHomeCells,
  stopVillagerTask,
  type VillageSimulationState,
} from './waterGathering';
import { getVillagerAssetKey } from '../game/villageAssets';

function createReadyForFamiliesVillage(
  options: {
    initialStone?: number;
    initialFood?: number;
    initialWater?: number;
    ticksPerDay?: number;
  } = {},
): VillageSimulationState {
  const map = createSampleMap();
  const ticksPerDay = options.ticksPerDay ?? 200;
  let sim = createVillageSimulation(map, {
    ticksPerCell: 1,
    workTicksRequired: 2,
    stoneWorkTicksRequired: 2,
    foodWorkTicksRequired: 2,
    constructionWorkTicksRequired: 2,
    ticksPerDay,
    initialStone: options.initialStone ?? 12,
    initialFood: options.initialFood ?? 10,
    initialWater: options.initialWater ?? 10,
  });

  // Complete goals 1-6 on Day 1 cleanly
  sim = assignGatherWaterTask(map, sim, 'villager-1').state;
  sim = assignGatherStoneTask(map, sim, 'villager-2').state;
  sim = assignTendPlotTask(map, sim, 'villager-3').state;
  sim = advanceVillageTicks(sim, 40, map);
  sim = stopVillagerTask(sim, 'villager-1', map).state;
  sim = stopVillagerTask(sim, 'villager-2', map).state;
  sim = stopVillagerTask(sim, 'villager-3', map).state;
  sim = advanceVillageTicks(sim, 20, map);

  // Place & build house 1
  const placed = placeVillageBuildingAt(map, sim, { col: 10, row: 8 });
  expect(placed.ok).toBe(true);
  if (!placed.ok) throw new Error('expected placement to succeed');
  sim = placed.state;
  sim = assignConstructBuildingTask(map, sim, 'villager-2', placed.building.id).state;
  sim = advanceVillageTicks(sim, 40, map);
  sim = advanceVillageTicks(
    {
      ...sim,
      resources: {
        water: options.initialWater ?? 10,
        stone: options.initialStone ?? 12,
        food: options.initialFood ?? 10,
      },
    },
    ticksPerDay - sim.dayCycle.tickInDay - 1,
    map,
  );
  return sim;
}

describe('Part 2: houses bring families', () => {
  it('welcomes a family of 2 at dawn after meal when goals 1-6 are met and stock covers newcomers', () => {
    const map = createSampleMap();
    // 3 villagers eat 3 food & drink 3 water; need 5 of each remaining => start with 8/8
    let sim = createReadyForFamiliesVillage({
      initialFood: 8,
      initialWater: 8,
      initialStone: 6,
    });
    expect(sim.villagers).toHaveLength(3);
    const statusBefore = deriveFamilyArrivalStatus(sim);
    expect(statusBefore.waitingHouseId).toBe('placeholder-building-1');
    expect(statusBefore.missingFood).toBe(0);
    expect(statusBefore.missingWater).toBe(0);
    expect(statusBefore.statusMessage).toMatch(/ready to move in at the next dawn/i);

    // Cross Day 1 -> Day 2 dawn
    sim = advanceVillageTicks(sim, 1, map);
    expect(sim.dayCycle.day).toBe(2);
    expect(sim.villagers).toHaveLength(3 + FAMILY_SIZE);
    expect(sim.resources.food).toBe(5); // Newcomers first eat on Day 3
    expect(sim.resources.water).toBe(5);
    expect(sim.arrivedFamilies).toHaveLength(1);
    expect(sim.arrivedFamilies[0]).toEqual({
      houseId: 'placeholder-building-1',
      villagerIds: ['villager-4', 'villager-5'],
      arrivedOnDay: 2,
    });
    expect(sim.dayCycle.lastUpkeep?.villagersFed).toBe(3);
    expect(sim.dayCycle.lastUpkeep?.arrivedVillagerIds).toEqual([
      'villager-4',
      'villager-5',
    ]);

    const v4 = getVillagerById(sim, 'villager-4')!;
    const v5 = getVillagerById(sim, 'villager-5')!;
    expect(v4.label).toBe('Villager 4');
    expect(v5.label).toBe('Villager 5');
    expect(v4.homeCell).not.toBeNull();
    expect(v5.homeCell).not.toBeNull();
    // Family members must not stand on the exact same cell when space allows
    expect(v4.homeCell).not.toEqual(v5.homeCell);

    // Newcomers reuse the 3 approved villager pictures in turn
    expect(getVillagerAssetKey('villager-4')).toBe('villager-1');
    expect(getVillagerAssetKey('villager-5')).toBe('villager-2');
    expect(getVillagerAssetKey('villager-6')).toBe('villager-3');
    expect(getVillagerAssetKey('villager-7')).toBe('villager-1');
    expect(getVillagerAssetKey('villager-9')).toBe('villager-3');

    // Home cells are protected from building placement
    const blockHome = evaluateBuildingPlacement(
      map,
      buildPlacementValidationContext(sim),
      v4.homeCell!,
    );
    expect(blockHome.valid).toBe(false);

    // Newcomers can do all four jobs (water, stone, food, construction)
    const waterAssign = assignGatherWaterTask(map, sim, 'villager-4');
    expect(waterAssign.ok).toBe(true);
    sim = waterAssign.state;
    const stoneAssign = assignGatherStoneTask(map, sim, 'villager-5');
    expect(stoneAssign.ok).toBe(true);
    sim = stoneAssign.state;
    sim = advanceVillageTicks(sim, 30, map);
    expect(sim.completedWaterTasks).toBeGreaterThanOrEqual(2);
    expect(sim.completedStoneTasks).toBeGreaterThanOrEqual(4);

    // Food & construction jobs
    sim = stopVillagerTask(sim, 'villager-4', map).state;
    const foodAssign = assignTendPlotTask(map, sim, 'villager-4');
    expect(foodAssign.ok).toBe(true);
    sim = foodAssign.state;
    const site2 = placeVillageBuildingAt(map, sim, { col: 12, row: 12 });
    expect(site2.ok, site2.ok ? '' : site2.message).toBe(true);
    if (!site2.ok) return;
    sim = site2.state;
    const buildAssign = assignConstructBuildingTask(
      map,
      sim,
      'villager-5',
      site2.building.id,
    );
    expect(buildAssign.ok).toBe(true);
    sim = buildAssign.state;
    sim = advanceVillageTicks(sim, 40, map);
    expect(sim.completedBuildings).toBe(2);
    expect(sim.completedFoodTasks).toBeGreaterThanOrEqual(2);

    // Stopping returns newcomer cleanly to their home cell
    sim = stopVillagerTask(sim, 'villager-4', map).state;
    sim = advanceVillageTicks(sim, 40, map);
    expect(getVillagerById(sim, 'villager-4')?.activity).toBe('walking-route');
    expect(getVillagerById(sim, 'villager-4')?.villager.currentCell).toEqual(v4.homeCell);
  });

  it('brings families from 3 houses finished on the same day across 3 separate good dawns, oldest first, capped at 9 villagers', () => {
    const map = createSampleMap();
    const ticksPerDay = 200;
    let sim = createReadyForFamiliesVillage({
      initialFood: 40,
      initialWater: 40,
      initialStone: 12,
      ticksPerDay,
    });
    // Roll back before Day 1 end so we can finish houses 2, 3, and 4 on the same day
    sim = advanceVillageTicks(sim, 1, map); // Day 2: family 1 moves into house 1 (pop 5)
    expect(sim.villagers).toHaveLength(5);

    const h2 = placeVillageBuildingAt(map, sim, { col: 12, row: 12 });
    const h3 = placeVillageBuildingAt(map, h2.state, { col: 0, row: 0 });
    const h4 = placeVillageBuildingAt(map, h3.state, { col: 9, row: 0 });
    expect(h2.ok, h2.ok ? '' : h2.message).toBe(true);
    expect(h3.ok, h3.ok ? '' : h3.message).toBe(true);
    expect(h4.ok, h4.ok ? '' : h4.message).toBe(true);
    sim = h4.state;

    // Finish h3 FIRST, then h2, then h4 on the same day (Day 2)
    sim = assignConstructBuildingTask(map, sim, 'villager-1', h3.building!.id).state;
    sim = advanceVillageTicks(sim, 25, map);
    sim = assignConstructBuildingTask(map, sim, 'villager-2', h2.building!.id).state;
    sim = advanceVillageTicks(sim, 25, map);
    sim = assignConstructBuildingTask(map, sim, 'villager-3', h4.building!.id).state;
    sim = advanceVillageTicks(sim, 25, map);
    expect(sim.completedBuildings).toBe(4);
    expect(deriveFamilyArrivalStatus(sim).noMoreFamiliesWaiting).toBe(true);

    // Day 3 dawn: only 1 family moves in -> oldest finished (h3) -> pop 7
    sim = advanceVillageTicks(sim, ticksPerDay - sim.dayCycle.tickInDay, map);
    expect(sim.dayCycle.day).toBe(3);
    expect(sim.villagers).toHaveLength(7);
    expect(sim.arrivedFamilies[1].houseId).toBe(h3.building!.id);

    // Day 4 dawn: next oldest finished (h2) -> pop 9 (MAX_VILLAGERS)
    sim = advanceVillageTicks(sim, ticksPerDay, map);
    expect(sim.dayCycle.day).toBe(4);
    expect(sim.villagers).toHaveLength(MAX_VILLAGERS);
    expect(sim.arrivedFamilies).toHaveLength(MAX_ARRIVING_FAMILIES);
    expect(sim.arrivedFamilies[2].houseId).toBe(h2.building!.id);

    // Day 5 dawn: house 4 stays empty because village is capped at 3 arriving families (9 villagers)
    sim = advanceVillageTicks(sim, ticksPerDay, map);
    expect(sim.dayCycle.day).toBe(5);
    expect(sim.villagers).toHaveLength(MAX_VILLAGERS);
    expect(sim.arrivedFamilies).toHaveLength(MAX_ARRIVING_FAMILIES);
  });

  it('brings nobody on a dawn with missing stock and reports the exact shortfall', () => {
    const map = createSampleMap();
    // 3 eat 3 food & drink 3 water; need 5 left => need 8 food & 8 water.
    // Give 6 food (2 short for newcomer stock) and 8 water.
    let sim = createReadyForFamiliesVillage({
      initialFood: 6,
      initialWater: 8,
    });
    const status = deriveFamilyArrivalStatus(sim);
    expect(status.missingFood).toBe(2);
    expect(status.missingWater).toBe(0);
    expect(status.statusMessage).toBe(
      'A family is ready to move in. Store 2 more food.',
    );

    sim = advanceVillageTicks(sim, 1, map);
    expect(sim.dayCycle.day).toBe(2);
    expect(sim.villagers).toHaveLength(3);
    expect(sim.arrivedFamilies).toHaveLength(0);
    // After Day 2 morning consumed 3 food & 3 water (leaving 3 food & 5 water), need 5 more food & 3 more water to reach 8/8
    expect(deriveFamilyArrivalStatus(sim).statusMessage).toBe(
      'A family is ready to move in. Store 5 more food and 3 more water.',
    );
  });

  it('falls back to nearest distinct reachable free cells when a house is shut in', () => {
    const map = createSampleMap();
    const base = createVillageSimulation(map);
    const shutInFootprint = { col: 12, row: 14, cols: 2, rows: 2 };
    const stateWithWalls: VillageSimulationState = {
      ...base,
      buildingPlacement: {
        ...base.buildingPlacement,
        placedBuildings: [
          {
            id: 'h-center',
            kind: 'placeholder-structure',
            label: 'Highland House (2×2)',
            footprint: shutInFootprint,
            anchor: { col: 13, row: 15 },
            blocksMovement: true,
            visualHeight: 40,
            status: 'completed',
            stoneCost: 3,
            workCell: { col: 12, row: 13 },
            workTargetCell: { col: 12, row: 14 },
            workTicksCompleted: 150,
            workTicksRequired: 150,
            completedSequence: 1,
          },
          {
            id: 'h-north',
            kind: 'placeholder-structure',
            label: 'Highland House (2×2)',
            footprint: { col: 12, row: 12, cols: 2, rows: 2 },
            anchor: { col: 13, row: 13 },
            blocksMovement: true,
            visualHeight: 40,
            status: 'completed',
            stoneCost: 3,
            workCell: { col: 11, row: 12 },
            workTargetCell: { col: 12, row: 12 },
            workTicksCompleted: 150,
            workTicksRequired: 150,
            completedSequence: 2,
          },
          {
            id: 'h-west',
            kind: 'placeholder-structure',
            label: 'Highland House (2×2)',
            footprint: { col: 10, row: 14, cols: 2, rows: 2 },
            anchor: { col: 11, row: 15 },
            blocksMovement: true,
            visualHeight: 40,
            status: 'completed',
            stoneCost: 3,
            workCell: { col: 9, row: 14 },
            workTargetCell: { col: 10, row: 14 },
            workTicksCompleted: 150,
            workTicksRequired: 150,
            completedSequence: 3,
          },
          {
            id: 'h-east',
            kind: 'placeholder-structure',
            label: 'Highland House (2×2)',
            footprint: { col: 14, row: 14, cols: 2, rows: 2 },
            anchor: { col: 15, row: 15 },
            blocksMovement: true,
            visualHeight: 40,
            status: 'completed',
            stoneCost: 3,
            workCell: { col: 14, row: 13 },
            workTargetCell: { col: 14, row: 14 },
            workTicksCompleted: 150,
            workTicksRequired: 150,
            completedSequence: 4,
          },
        ],
        nextBuildingNumber: 5,
        nextCompletedSequence: 5,
      },
    };

    const homes = resolveFamilyHomeCells(map, stateWithWalls, shutInFootprint, 2);
    expect(homes).toHaveLength(2);
    expect(homes[0]).not.toEqual(homes[1]);
    for (const home of homes) {
      expect(home.col >= 0 && home.col < 16 && home.row >= 0 && home.row < 16).toBe(true);
    }
  });

  it('requires at least current villagers daily water even with a finished cistern', () => {
    const map = createSampleMap();
    let sim = createReadyForFamiliesVillage({
      initialFood: 20,
      initialWater: 2,
      initialStone: 4,
    });

    // Build and finish a Rain Cistern (adds 6 water only AFTER dawn drinking)
    const cistern = placeVillageBuildingAt(
      map,
      { ...sim, resources: { ...sim.resources, stone: 4 } },
      { col: 5, row: 9 },
      RAIN_CISTERN_KIND,
    );
    expect(cistern.ok, cistern.ok ? '' : cistern.message).toBe(true);
    if (!cistern.ok) return;
    sim = {
      ...cistern.state,
      completedBuildings: cistern.state.completedBuildings + 1,
      buildingPlacement: {
        ...cistern.state.buildingPlacement,
        placedBuildings: cistern.state.buildingPlacement.placedBuildings.map((b) =>
          b.id === cistern.building.id
            ? {
                ...b,
                status: 'completed' as const,
                workTicksCompleted: b.workTicksRequired,
                completedSequence: cistern.state.buildingPlacement.nextCompletedSequence,
              }
            : b,
        ),
        nextCompletedSequence: cistern.state.buildingPlacement.nextCompletedSequence + 1,
      },
      resources: { stone: 0, food: 20, water: 2 },
    };

    const status = deriveFamilyArrivalStatus(sim);
    expect(status.waterTargetForNextFamily).toBe(3);
    expect(status.missingWater).toBe(1);
    expect(status.statusMessage).toBe(
      'A family is ready to move in. Store 1 more water.',
    );

    // At dawn, current 3 villagers are 1 water short -> nobody arrives!
    sim = advanceVillageTicks(sim, 1, map);
    expect(sim.villagers).toHaveLength(3);
    expect(sim.dayCycle.lastUpkeep?.waterShortage).toBe(1);
    expect(sim.arrivedFamilies).toHaveLength(0);
  });
});
