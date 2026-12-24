import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  SIMULATION_TICK_MS,
} from './villagerMovement';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_CONSTRUCTION_TICKS,
  buildVillagerConnectorToWorkCell,
  getPlacedFootprintCellKeys,
  validateWalkablePathWithoutBuildings,
} from './construction';
import { evaluateBuildingPlacement } from './buildingPlacement';
import {
  advanceVillageSimulationElapsed,
  advanceVillageTick,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  createVillageSimulation,
  getConstructionProgress,
  getConstructionSiteBuilder,
  getConstructionSiteById,
  getTaskProgress,
  getUnfinishedConstructionSites,
  getVillagerById,
  placeVillageBuildingAt,
  stopVillagerTask,
} from './waterGathering';

describe('villager-driven construction simulation', () => {
  it('rejects invalid placement and insufficient stone without mutating state or resources', () => {
    const map = createSampleMap();

    for (const stone of [0, 1, 2]) {
      const sim = createVillageSimulation(map, { initialStone: stone });
      const evalValidSite = evaluateBuildingPlacement(map, sim, { col: 10, row: 8 });
      expect(evalValidSite.siteValid).toBe(true);
      expect(evalValidSite.hasEnoughStone).toBe(false);
      expect(evalValidSite.valid).toBe(false);
      expect(evalValidSite.primaryReason).toBe('insufficient-stone');

      const rejected = placeVillageBuildingAt(map, sim, { col: 10, row: 8 });
      expect(rejected.ok).toBe(false);
      expect(rejected.state).toBe(sim);
      expect(rejected.state.resources.stone).toBe(stone);
      expect(rejected.state.buildingPlacement.placedBuildings).toHaveLength(0);

      // Spatial rejection takes priority over insufficient-stone on invalid ground
      const invalidSite = evaluateBuildingPlacement(map, sim, { col: 7, row: 7 });
      expect(invalidSite.siteValid).toBe(false);
      expect(invalidSite.primaryReason).toBe('village-path');
      expect(invalidSite.reasons).toContain('insufficient-stone');

      const rejectedInvalid = placeVillageBuildingAt(map, sim, { col: 7, row: 7 });
      expect(rejectedInvalid.ok).toBe(false);
      expect(rejectedInvalid.state).toBe(sim);
      expect(rejectedInvalid.state.resources.stone).toBe(stone);
    }
  });

  it('deducts exactly 3 stone on valid placement, creates an unfinished site, and validates routes across terrace bands', () => {
    const map = createSampleMap();
    const simWithStone = createVillageSimulation(map, { initialStone: 5 });

    const placed = placeVillageBuildingAt(map, simWithStone, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    expect(placed.state.resources.stone).toBe(5 - CONSTRUCTION_STONE_COST);
    expect(placed.building.status).toBe('under-construction');
    expect(placed.building.stoneCost).toBe(CONSTRUCTION_STONE_COST);
    expect(placed.building.workTicksCompleted).toBe(0);
    expect(placed.building.workTicksRequired).toBe(DEFAULT_CONSTRUCTION_TICKS);
    expect(placed.building.workCell).toEqual({ col: 11, row: 7 });
    expect(placed.building.workTargetCell).toEqual({ col: 11, row: 8 });
    expect(getUnfinishedConstructionSites(placed.state)).toHaveLength(1);
    expect(placed.state.completedBuildings).toBe(0);

    // Every villager has a validated route avoiding placed footprints to upper, middle, and lower sites
    for (const origin of [
      { col: 0, row: 0 },
      { col: 10, row: 8 },
      { col: 12, row: 12 },
    ]) {
      const testSim = createVillageSimulation(map, { initialStone: 3 });
      const testPlaced = placeVillageBuildingAt(map, testSim, origin);
      expect(testPlaced.ok).toBe(true);
      if (!testPlaced.ok) continue;

      const blockedKeys = getPlacedFootprintCellKeys([testPlaced.building.footprint]);
      for (const villager of testPlaced.state.villagers) {
        const connector = buildVillagerConnectorToWorkCell(
          map,
          blockedKeys,
          villager,
          testPlaced.building.workCell,
        );
        expect(connector).not.toBeNull();
        expect(
          validateWalkablePathWithoutBuildings(
            map,
            [testPlaced.building.footprint],
            connector!.path,
          ),
        ).toEqual({ valid: true });
      }
    }
  });

  it('drives deterministic fixed-tick travel, single-builder occupancy without queuing, and completion', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      initialStone: 3,
      ticksPerCell: 2,
      constructionWorkTicksRequired: 8,
    });

    const placed = placeVillageBuildingAt(map, initial, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.state.resources.stone).toBe(0);

    // Cannot assign before any site exists on a fresh sim
    expect(assignConstructBuildingTask(map, initial, 'villager-1')).toMatchObject({
      ok: false,
      reason: 'no-construction-site',
    });

    // Assign Villager 2 to build (10, 8) -> workCell (11, 7)
    const assigned2 = assignConstructBuildingTask(
      map,
      placed.state,
      'villager-2',
      placed.building.id,
    );
    expect(assigned2.ok).toBe(true);
    if (!assigned2.ok) return;

    const v2Assigned = getVillagerById(assigned2.state, 'villager-2')!;
    expect(v2Assigned.activity).toBe('moving-to-site');
    expect(v2Assigned.activeTask?.kind).toBe('construct-building');
    expect(v2Assigned.activeTask?.workCell).toEqual({ col: 11, row: 7 });
    expect(
      validateWalkablePathWithoutBuildings(
        map,
        [placed.building.footprint],
        v2Assigned.activeTask!.route,
      ),
    ).toEqual({ valid: true });
    expect(getConstructionSiteBuilder(assigned2.state, placed.building.id)?.id).toBe(
      'villager-2',
    );

    // Second villager assignment is rejected cleanly while Villager 2 is walking to site
    const rejectedMoving = assignConstructBuildingTask(
      map,
      assigned2.state,
      'villager-1',
      placed.building.id,
    );
    expect(rejectedMoving.ok).toBe(false);
    if (!rejectedMoving.ok) {
      expect(rejectedMoving.reason).toBe('construction-site-occupied');
      expect(rejectedMoving.state).toBe(assigned2.state);
    }

    // Villager 2 starts at (10, 5), shortest loop to (10, 7) is 2 steps + 1 step to (11, 7) = 3 segments * 2 ticks = 6 ticks
    const arrived = advanceVillageTicks(assigned2.state, 6);
    const v2Arrived = getVillagerById(arrived, 'villager-2')!;
    expect(v2Arrived.activity).toBe('constructing');
    expect(v2Arrived.villager.currentCell).toEqual({ col: 11, row: 7 });
    expect(v2Arrived.villager.facing).toBe('south');

    // Second villager still rejected cleanly while constructing
    const rejectedBuilding = assignConstructBuildingTask(
      map,
      arrived,
      'villager-3',
      placed.building.id,
    );
    expect(rejectedBuilding.ok).toBe(false);
    if (!rejectedBuilding.ok) {
      expect(rejectedBuilding.reason).toBe('construction-site-occupied');
      expect(rejectedBuilding.state).toBe(arrived);
    }

    // Advance 4 ticks -> 50% construction progress
    const halfDone = advanceVillageTicks(arrived, 4);
    const siteHalf = getConstructionSiteById(halfDone, placed.building.id)!;
    expect(siteHalf.workTicksCompleted).toBe(4);
    expect(getConstructionProgress(siteHalf)).toBe(0.5);
    expect(
      getTaskProgress(
        getVillagerById(halfDone, 'villager-2')!.activeTask,
        halfDone.buildingPlacement.placedBuildings,
      ),
    ).toBe(0.5);

    // Complete remaining 4 ticks -> status becomes 'completed', completedBuildings = 1, builder returns
    const almostComplete = advanceVillageTicks(halfDone, 3);
    expect(getConstructionSiteById(almostComplete, placed.building.id)?.status).toBe(
      'under-construction',
    );

    const completed = advanceVillageTick(almostComplete);
    const completedSite = getConstructionSiteById(completed, placed.building.id)!;
    expect(completedSite.status).toBe('completed');
    expect(completedSite.workTicksCompleted).toBe(8);
    expect(getConstructionProgress(completedSite)).toBe(1);
    expect(completed.completedBuildings).toBe(1);
    expect(getUnfinishedConstructionSites(completed)).toHaveLength(0);
    expect(getConstructionSiteBuilder(completed, placed.building.id)).toBeNull();
    expect(getVillagerById(completed, 'villager-2')?.activity).toBe(
      'returning-to-route',
    );

    // Cannot assign a builder to an already completed site
    const assignCompleted = assignConstructBuildingTask(
      map,
      completed,
      'villager-1',
      placed.building.id,
    );
    expect(assignCompleted.ok).toBe(false);
    if (!assignCompleted.ok) {
      expect(assignCompleted.reason).toBe('construction-already-completed');
    }

    // Finish 1 return segment (2 ticks) -> resumes Villager 2 idle loop
    const resumed = advanceVillageTicks(completed, 2);
    expect(getVillagerById(resumed, 'villager-2')?.activity).toBe('walking-route');
    expect(getVillagerById(resumed, 'villager-2')?.villager.currentCell).toEqual({
      col: 10,
      row: 7,
    });

    // Elapsed accumulation matches fixed ticks identically on default timing
    const defaultInit = createVillageSimulation(map, { initialStone: 3 });
    const defaultPlaced = placeVillageBuildingAt(map, defaultInit, { col: 10, row: 8 });
    expect(defaultPlaced.ok).toBe(true);
    if (!defaultPlaced.ok) return;
    const defaultAssigned = assignConstructBuildingTask(
      map,
      defaultPlaced.state,
      'villager-2',
    );
    expect(defaultAssigned.ok).toBe(true);
    if (!defaultAssigned.ok) return;

    const totalDefaultTicks =
      3 * DEFAULT_TICKS_PER_CELL + DEFAULT_CONSTRUCTION_TICKS;
    let acc = 0;
    let stepped = defaultAssigned.state;
    for (let i = 0; i < totalDefaultTicks * 2; i += 1) {
      const res = advanceVillageSimulationElapsed(
        acc,
        SIMULATION_TICK_MS / 2,
        stepped,
      );
      acc = res.accumulatorMs;
      stepped = res.state;
    }
    expect(acc).toBe(0);
    expect(stepped.completedBuildings).toBe(1);
    expect(stepped).toEqual(advanceVillageTicks(defaultAssigned.state, totalDefaultTicks));
  });

  it('preserves progress without refund when switching builder mid-walk or mid-construction and opens site for another villager', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      initialStone: 3,
      ticksPerCell: 4,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 4,
      constructionWorkTicksRequired: 10,
    });

    const placed = placeVillageBuildingAt(map, initial, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    // Assign Villager 2, advance mid-segment while walking to site (tick 5 of 12)
    const assigned2 = assignConstructBuildingTask(
      map,
      placed.state,
      'villager-2',
      placed.building.id,
    );
    expect(assigned2.ok).toBe(true);
    if (!assigned2.ok) return;

    const midWalk = advanceVillageTicks(assigned2.state, 5);
    const v2BeforeWalkSwitch = getVillagerById(midWalk, 'villager-2')!;
    expect(v2BeforeWalkSwitch.activity).toBe('moving-to-site');

    // Switch mid-walk to gather-stone -> zero position jump, site released, stone stays 0
    const switchedMidWalk = assignGatherStoneTask(map, midWalk, 'villager-2');
    expect(switchedMidWalk.ok).toBe(true);
    if (!switchedMidWalk.ok) return;

    const v2AfterWalkSwitch = getVillagerById(switchedMidWalk.state, 'villager-2')!;
    expect(v2AfterWalkSwitch.activity).toBe('moving-to-stone');
    expect(v2AfterWalkSwitch.villager.position).toEqual(
      v2BeforeWalkSwitch.villager.position,
    );
    expect(getConstructionSiteBuilder(switchedMidWalk.state, placed.building.id)).toBeNull();
    expect(switchedMidWalk.state.resources.stone).toBe(0);

    // Assign Villager 1 to the site and advance until 6 / 10 construction ticks complete
    const assigned1 = assignConstructBuildingTask(
      map,
      switchedMidWalk.state,
      'villager-1',
      placed.building.id,
    );
    expect(assigned1.ok).toBe(true);
    if (!assigned1.ok) return;

    // Wait enough ticks for Villager 1 to reach (11, 7) and build 6 ticks
    let sim = assigned1.state;
    while (getVillagerById(sim, 'villager-1')?.activity !== 'constructing') {
      sim = advanceVillageTick(sim);
    }
    sim = advanceVillageTicks(sim, 6);

    const partialSite = getConstructionSiteById(sim, placed.building.id)!;
    expect(partialSite.workTicksCompleted).toBe(6);
    expect(partialSite.status).toBe('under-construction');
    expect(sim.resources.stone).toBe(0);

    // Villager 2 is currently holding the stone spot; trying to switch Villager 1 to stone is rejected cleanly without dropping construction!
    const failedSwitch = assignGatherStoneTask(map, sim, 'villager-1');
    expect(failedSwitch.ok).toBe(false);
    if (!failedSwitch.ok) {
      expect(failedSwitch.reason).toBe('no-available-work-cell');
      expect(failedSwitch.state).toBe(sim);
      expect(
        getVillagerById(failedSwitch.state, 'villager-1')?.activity,
      ).toBe('constructing');
    }

    // Switch Villager 1 to gather water -> preserves 6/10 progress, no stone refund, releases site!
    const switchedToWater = assignGatherWaterTask(map, sim, 'villager-1');
    expect(switchedToWater.ok).toBe(true);
    if (!switchedToWater.ok) return;

    const v1AfterSwitch = getVillagerById(switchedToWater.state, 'villager-1')!;
    expect(v1AfterSwitch.activity).toBe('moving-to-well');
    expect(switchedToWater.state.resources.stone).toBe(0);
    expect(
      getConstructionSiteById(switchedToWater.state, placed.building.id)
        ?.workTicksCompleted,
    ).toBe(6);
    expect(
      getConstructionSiteBuilder(switchedToWater.state, placed.building.id),
    ).toBeNull();

    // Stop Villager 1 & Villager 2 after gathering at least 1 unit each so they return to idle routes
    let afterWaterAndStone = switchedToWater.state;
    for (let i = 0; i < 120 && (afterWaterAndStone.resources.water < 1 || afterWaterAndStone.resources.stone < 1); i += 1) {
      afterWaterAndStone = advanceVillageTick(afterWaterAndStone);
    }
    expect(afterWaterAndStone.resources.water).toBeGreaterThanOrEqual(1);
    expect(afterWaterAndStone.resources.stone).toBeGreaterThanOrEqual(1);
    afterWaterAndStone = stopVillagerTask(afterWaterAndStone, 'villager-1').state;
    afterWaterAndStone = stopVillagerTask(afterWaterAndStone, 'villager-2').state;
    afterWaterAndStone = advanceVillageTicks(afterWaterAndStone, 60);
    expect(
      getConstructionSiteById(afterWaterAndStone, placed.building.id)
        ?.workTicksCompleted,
    ).toBe(6);

    // Assign Villager 2 to finish the remaining 4 ticks of construction!
    const assignedTakeover = assignConstructBuildingTask(
      map,
      afterWaterAndStone,
      'villager-2',
      placed.building.id,
    );
    expect(assignedTakeover.ok).toBe(true);
    if (!assignedTakeover.ok) return;

    afterWaterAndStone = assignedTakeover.state;
    while (getVillagerById(afterWaterAndStone, 'villager-2')?.activity !== 'constructing') {
      afterWaterAndStone = advanceVillageTick(afterWaterAndStone);
    }
    afterWaterAndStone = advanceVillageTicks(afterWaterAndStone, 4);

    const finishedSite = getConstructionSiteById(
      afterWaterAndStone,
      placed.building.id,
    )!;
    expect(finishedSite.status).toBe('completed');
    expect(finishedSite.workTicksCompleted).toBe(10);
    expect(afterWaterAndStone.completedBuildings).toBe(1);
  });

  it('protects active construction work spots from overlapping placements and handles concurrent gathering + construction', () => {
    const map = createSampleMap();
    const initial = createVillageSimulation(map, {
      initialStone: 6,
      ticksPerCell: 2,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 4,
      constructionWorkTicksRequired: 6,
    });

    const first = placeVillageBuildingAt(map, initial, { col: 10, row: 8 });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.state.resources.stone).toBe(3);

    // Place a second site on open lower terrace (12, 12) whose workCell is clear of footpath
    const lowerSite = placeVillageBuildingAt(map, first.state, { col: 12, row: 12 });
    expect(lowerSite.ok).toBe(true);
    if (!lowerSite.ok) return;
    expect(lowerSite.state.resources.stone).toBe(0);

    // Give 3 more stone to test placing on lowerSite's workCell
    const simWithMoreStone = {
      ...lowerSite.state,
      resources: { ...lowerSite.state.resources, stone: 3 },
    };
    const overlapWorkCell = evaluateBuildingPlacement(
      map,
      simWithMoreStone,
      lowerSite.building.workCell,
    );
    expect(overlapWorkCell.valid).toBe(false);
    expect(overlapWorkCell.primaryReason).toBe('construction-work-position');

    // Concurrent tasks: Villager 1 builds first site, Villager 2 gathers water, Villager 3 gathers stone
    const b1 = assignConstructBuildingTask(
      map,
      first.state,
      'villager-1',
      first.building.id,
    );
    expect(b1.ok).toBe(true);
    if (!b1.ok) return;
    const w2 = assignGatherWaterTask(map, b1.state, 'villager-2');
    expect(w2.ok).toBe(true);
    if (!w2.ok) return;
    const s3 = assignGatherStoneTask(map, w2.state, 'villager-3');
    expect(s3.ok).toBe(true);
    if (!s3.ok) return;

    const afterAll = advanceVillageTicks(s3.state, 100);
    expect(afterAll.completedBuildings).toBe(1);
    expect(afterAll.resources.water).toBeGreaterThanOrEqual(1);
    expect(afterAll.resources.stone).toBeGreaterThanOrEqual(4);
    expect(getConstructionSiteById(afterAll, first.building.id)?.status).toBe(
      'completed',
    );
  });
});
