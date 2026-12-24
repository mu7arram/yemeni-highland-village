import { describe, expect, it } from 'vitest';
import { getFootprintAnchor } from '../world/iso';
import { createSampleMap } from '../world/sampleMap';
import {
  PLACEHOLDER_BUILDING_KIND,
  PLACEHOLDER_BUILDING_SPEC,
  confirmCandidatePlacement,
  enterPlacementMode,
  evaluateBuildingPlacement,
  exitPlacementMode,
  getPlacedBuildingAtCell,
  placeBuildingAt,
  setPlacementCandidate,
} from './buildingPlacement';
import {
  advanceVillageTicks,
  assignGatherWaterTask,
  confirmVillageBuildingPlacement,
  createVillageSimulation,
  placeVillageBuildingAt,
} from './waterGathering';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_CONSTRUCTION_TICKS,
} from './construction';

describe('placeholder building placement simulation', () => {
  it('evaluates valid 2x2 sites with explicit ground-contact anchors and stone availability', () => {
    const map = createSampleMap();
    const simNoStone = createVillageSimulation(map);

    const noStoneSite = evaluateBuildingPlacement(map, simNoStone, { col: 10, row: 8 });
    expect(noStoneSite.siteValid).toBe(true);
    expect(noStoneSite.hasEnoughStone).toBe(false);
    expect(noStoneSite.valid).toBe(false);
    expect(noStoneSite.primaryReason).toBe('insufficient-stone');
    expect(noStoneSite.workPosition).toEqual({
      workCell: { col: 11, row: 7 },
      targetCell: { col: 11, row: 8 },
    });

    const sim = createVillageSimulation(map, { initialStone: CONSTRUCTION_STONE_COST });
    const middleSite = evaluateBuildingPlacement(map, sim, { col: 10, row: 8 });
    expect(middleSite.valid).toBe(true);
    expect(middleSite.siteValid).toBe(true);
    expect(middleSite.hasEnoughStone).toBe(true);
    expect(middleSite.primaryReason).toBeNull();
    expect(middleSite.reasons).toEqual([]);
    expect(middleSite.footprint).toEqual({ col: 10, row: 8, cols: 2, rows: 2 });
    expect(middleSite.anchor).toEqual(
      getFootprintAnchor({ col: 10, row: 8, cols: 2, rows: 2 }),
    );
    expect(middleSite.anchor).toEqual({ col: 10.5, row: 8.5 });
    expect(middleSite.cells).toHaveLength(4);
    expect(middleSite.cells.every((item) => item.valid && item.reason === null)).toBe(true);

    expect(evaluateBuildingPlacement(map, sim, { col: 0, row: 0 }).valid).toBe(true);
    expect(evaluateBuildingPlacement(map, sim, { col: 12, row: 12 }).valid).toBe(true);
  });

  it('rejects out-of-bounds footprints', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);

    for (const badOrigin of [
      { col: -1, row: 8 },
      { col: 15, row: 8 },
      { col: 10, row: 15 },
      { col: 10.5, row: 8 },
    ]) {
      const evaluation = evaluateBuildingPlacement(map, sim, badOrigin);
      expect(evaluation.valid).toBe(false);
      expect(evaluation.primaryReason).toBe('out-of-bounds');
      expect(evaluation.reasons).toContain('out-of-bounds');
    }
  });

  it('rejects blocked terrace walls and existing map props', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);

    const wallOverlap = evaluateBuildingPlacement(map, sim, { col: 10, row: 10 });
    expect(wallOverlap.valid).toBe(false);
    expect(wallOverlap.primaryReason).toBe('blocked-terrain');

    const houseOverlap = evaluateBuildingPlacement(map, sim, { col: 1, row: 5 });
    expect(houseOverlap.valid).toBe(false);
    expect(houseOverlap.primaryReason).toBe('occupied-prop');

    const granaryOverlap = evaluateBuildingPlacement(map, sim, { col: 2, row: 8 });
    expect(granaryOverlap.valid).toBe(false);
    expect(granaryOverlap.primaryReason).toBe('occupied-prop');

    const treeOverlap = evaluateBuildingPlacement(map, sim, { col: 2, row: 1 });
    expect(treeOverlap.valid).toBe(false);
    expect(treeOverlap.primaryReason).toBe('occupied-prop');

    const boulderOverlap = evaluateBuildingPlacement(map, sim, { col: 13, row: 0 });
    expect(boulderOverlap.valid).toBe(false);
    expect(boulderOverlap.primaryReason).toBe('occupied-prop');
  });

  it('rejects interference with the village well, well work positions, village path, and villager routes', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map);

    // Covers the village well at (6, 6)
    const wellOverlap = evaluateBuildingPlacement(map, sim, { col: 5, row: 5 });
    expect(wellOverlap.valid).toBe(false);
    expect(wellOverlap.primaryReason).toBe('village-well');

    // Covers well work positions at (6, 7) and (7, 6)
    const workSpotSouth = evaluateBuildingPlacement(map, sim, { col: 6, row: 7 });
    expect(workSpotSouth.valid).toBe(false);
    expect(workSpotSouth.primaryReason).toBe('well-work-position');

    const workSpotEast = evaluateBuildingPlacement(map, sim, { col: 7, row: 5 });
    expect(workSpotEast.valid).toBe(false);
    expect(workSpotEast.primaryReason).toBe('well-work-position');

    // Interferes with the north-south and east-west footpath
    const northPath = evaluateBuildingPlacement(map, sim, { col: 7, row: 0 });
    expect(northPath.valid).toBe(false);
    expect(northPath.primaryReason).toBe('village-path');

    const eastSpurPath = evaluateBuildingPlacement(map, sim, { col: 11, row: 7 });
    expect(eastSpurPath.valid).toBe(false);
    expect(eastSpurPath.primaryReason).toBe('village-path');

    // Interferes with authored villager walking loops outside footpath cells
    const v3RouteOverlap = evaluateBuildingPlacement(map, sim, { col: 9, row: 8 });
    expect(v3RouteOverlap.valid).toBe(false);
    expect(v3RouteOverlap.primaryReason).toBe('villager-route');

    const v1RouteOverlap = evaluateBuildingPlacement(map, sim, { col: 4, row: 8 });
    expect(v1RouteOverlap.valid).toBe(false);
    expect(v1RouteOverlap.primaryReason).toBe('villager-route');

    // Covers the single-capacity stone work position at (14, 2)
    const stoneWorkSpot = evaluateBuildingPlacement(map, sim, { col: 13, row: 2 });
    expect(stoneWorkSpot.valid).toBe(false);
    expect(stoneWorkSpot.primaryReason).toBe('stone-work-position');

    // Covers the single-capacity growing plot at (5, 13)
    const plotOverlap = evaluateBuildingPlacement(map, sim, { col: 5, row: 12 });
    expect(plotOverlap.valid).toBe(false);
    expect(plotOverlap.reasons).toContain('occupied-prop');

    // Covers the single-capacity growing-plot work position at (6, 13)
    const foodWorkSpot = evaluateBuildingPlacement(map, sim, { col: 5, row: 13 });
    expect(foodWorkSpot.valid).toBe(false);
    expect(foodWorkSpot.primaryReason).toBe('food-work-position');

    // Upper-east (9, 2) is open when villagers can route around it, but rejected if it would cut off the stone boulder
    const simWithPlentyStone = createVillageSimulation(map, { initialStone: 9 });
    expect(evaluateBuildingPlacement(map, simWithPlentyStone, { col: 9, row: 2 }).valid).toBe(
      true,
    );
    const placedNorth = placeVillageBuildingAt(map, simWithPlentyStone, { col: 9, row: 0 });
    expect(placedNorth.ok).toBe(true);
    const placedEastGap = placeVillageBuildingAt(
      map,
      placedNorth.state,
      { col: 14, row: 5 },
    );
    expect(placedEastGap.ok).toBe(true);
    const cutsOffStone = evaluateBuildingPlacement(
      map,
      placedEastGap.state,
      { col: 9, row: 2 },
    );
    expect(cutsOffStone.valid).toBe(false);
    expect(cutsOffStone.primaryReason).toBe('cuts-off-stone');
    expect(cutsOffStone.message).toMatch(/block the way to the stone boulder/i);

    // Site adjacent to (6, 13) on lower terrace resolves a non-food work cell instead of (6, 13)
    const simWithStone = createVillageSimulation(map, { initialStone: 3 });
    const nearPlotSite = evaluateBuildingPlacement(map, simWithStone, { col: 5, row: 14 });
    expect(nearPlotSite.valid).toBe(true);
    expect(nearPlotSite.workPosition?.workCell).not.toEqual({ col: 6, row: 13 });
  });

  it('supports entering/exiting placement mode, enforcing stone cost, confirming unfinished sites, and rejecting overlapping buildings', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, { initialStone: 6 });

    // Confirming while inactive fails cleanly
    const inactiveConfirm = confirmCandidatePlacement(map, sim);
    expect(inactiveConfirm.ok).toBe(false);
    expect(inactiveConfirm.evaluation).toBeNull();
    expect(inactiveConfirm.stoneDeducted).toBe(0);

    // Enter placement mode on an invalid site and verify clean cancellation
    sim = {
      ...sim,
      buildingPlacement: enterPlacementMode(sim.buildingPlacement, { col: 7, row: 7 }),
    };
    expect(sim.buildingPlacement.mode.active).toBe(true);
    expect(sim.buildingPlacement.mode.candidateOrigin).toEqual({ col: 7, row: 7 });

    const invalidConfirm = confirmVillageBuildingPlacement(map, sim);
    expect(invalidConfirm.ok).toBe(false);
    expect(invalidConfirm.evaluation?.valid).toBe(false);
    expect(invalidConfirm.state).toBe(sim);
    expect(invalidConfirm.state.resources.stone).toBe(6);
    expect(sim.buildingPlacement.placedBuildings).toHaveLength(0);

    sim = {
      ...sim,
      buildingPlacement: exitPlacementMode(sim.buildingPlacement),
    };
    expect(sim.buildingPlacement.mode.active).toBe(false);
    expect(sim.buildingPlacement.mode.candidateOrigin).toBeNull();

    // Enter placement mode, move candidate to valid site (10, 8), and confirm
    sim = {
      ...sim,
      buildingPlacement: enterPlacementMode(sim.buildingPlacement, { col: 7, row: 7 }),
    };
    sim = {
      ...sim,
      buildingPlacement: setPlacementCandidate(sim.buildingPlacement, {
        col: 10,
        row: 8,
      }),
    };

    const placedOne = confirmVillageBuildingPlacement(map, sim);
    expect(placedOne.ok).toBe(true);
    if (!placedOne.ok) {
      throw new Error('Expected valid placement at (10, 8) to succeed.');
    }

    expect(PLACEHOLDER_BUILDING_SPEC.label).toBe('Highland House (2×2)');
    expect(placedOne.building).toEqual({
      id: 'placeholder-building-1',
      kind: PLACEHOLDER_BUILDING_KIND,
      label: PLACEHOLDER_BUILDING_SPEC.label,
      footprint: { col: 10, row: 8, cols: 2, rows: 2 },
      anchor: { col: 10.5, row: 8.5 },
      blocksMovement: true,
      visualHeight: PLACEHOLDER_BUILDING_SPEC.visualHeight,
      status: 'under-construction',
      stoneCost: CONSTRUCTION_STONE_COST,
      workCell: { col: 11, row: 7 },
      workTargetCell: { col: 11, row: 8 },
      workTicksCompleted: 0,
      workTicksRequired: DEFAULT_CONSTRUCTION_TICKS,
      completedSequence: null,
    });
    expect(placedOne.state.resources.stone).toBe(3);
    expect(placedOne.state.buildingPlacement.mode.active).toBe(false);
    expect(placedOne.state.buildingPlacement.placedBuildings).toHaveLength(1);

    sim = placedOne.state;

    // Footprint lookup hits all 4 covered cells and misses adjacent cells
    expect(
      getPlacedBuildingAtCell(sim.buildingPlacement.placedBuildings, {
        col: 11,
        row: 9,
      })?.id,
    ).toBe('placeholder-building-1');
    expect(
      getPlacedBuildingAtCell(sim.buildingPlacement.placedBuildings, {
        col: 12,
        row: 9,
      }),
    ).toBeNull();

    // Overlapping placement (partial or full) is rejected with 'occupied-building' without deducting stone
    for (const overlapOrigin of [
      { col: 10, row: 8 },
      { col: 11, row: 8 },
      { col: 10, row: 9 },
    ]) {
      const overlapResult = placeBuildingAt(map, sim, overlapOrigin);
      expect(overlapResult.ok).toBe(false);
      expect(overlapResult.stoneDeducted).toBe(0);
      expect(overlapResult.evaluation.primaryReason).toBe('occupied-building');
    }

    // Adjacent open 2x2 site (12, 8) succeeds deterministically and consumes remaining 3 stone
    const placedTwo = placeVillageBuildingAt(map, sim, { col: 12, row: 8 });
    expect(placedTwo.ok).toBe(true);
    if (!placedTwo.ok) {
      throw new Error('Expected adjacent placement at (12, 8) to succeed.');
    }
    expect(placedTwo.building.id).toBe('placeholder-building-2');
    expect(placedTwo.state.resources.stone).toBe(0);
    sim = placedTwo.state;

    // Water-gathering and deterministic tick progression remain unaffected
    const taskAssign = assignGatherWaterTask(map, sim, 'villager-1');
    expect(taskAssign.ok).toBe(true);
    const tickedA = advanceVillageTicks(taskAssign.state, 300);
    const tickedB = advanceVillageTicks(taskAssign.state, 300);
    expect(tickedA).toEqual(tickedB);
    expect(tickedA.resources.water).toBe(1);
    expect(tickedA.buildingPlacement.placedBuildings).toHaveLength(2);
  });
});

