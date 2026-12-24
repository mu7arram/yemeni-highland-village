import { describe, expect, it } from 'vitest';
import type { Footprint, GridCell } from '../world/iso';
import { createSampleMap, getCellAt } from '../world/sampleMap';
import {
  GROWING_FIELD_KIND,
  RAIN_CISTERN_KIND,
  evaluateBuildingPlacement,
  getPlacedBuildingAtCell,
  type BuildingKind,
  type PlacedBuilding,
} from './buildingPlacement';
import { validateWalkablePathWithoutBuildings } from './construction';
import {
  ROUTE_DIRECTION_ORDER,
  collectBlockedFootprintCellKeys,
  collectReachableFromFootpath,
  findShortestReturnToLoop,
  findShortestWalkableRoute,
  hasReachableAdjacentCell,
  isWalkableGridCell,
} from './pathfinding';
import { validateWalkablePath } from './villagerMovement';
import {
  serializeVillageSimulation,
  validateAndHydrateVillageSave,
} from './villageSave';
import {
  advanceVillageTick,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildShortestRouteToWorkCell,
  createVillageSimulation,
  getVillagerById,
  placeVillageBuildingAt,
  stopVillagerTask,
  type VillageSimulationState,
} from './waterGathering';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function checkVillageInvariants(
  map: ReturnType<typeof createSampleMap>,
  state: VillageSimulationState,
  contextLabel: string,
  issues: string[],
  cachedTopology?: {
    buildingCount: number;
    blockedKeys: Set<string>;
    reachableKeys: Set<string>;
    footprints: Footprint[];
  },
): void {
  if (state.resources.water < 0) issues.push(`${contextLabel} negative water: ${state.resources.water}`);
  if (state.resources.stone < 0) issues.push(`${contextLabel} negative stone: ${state.resources.stone}`);
  if (state.resources.food < 0) issues.push(`${contextLabel} negative food: ${state.resources.food}`);

  const placedBuildings = state.buildingPlacement.placedBuildings;
  let footprints: Footprint[];
  let blockedKeys: Set<string>;
  let reachableKeys: Set<string>;

  if (cachedTopology && cachedTopology.buildingCount === placedBuildings.length) {
    footprints = cachedTopology.footprints;
    blockedKeys = cachedTopology.blockedKeys;
    reachableKeys = cachedTopology.reachableKeys;
  } else {
    footprints = placedBuildings.map((b) => b.footprint);
    blockedKeys = collectBlockedFootprintCellKeys(footprints);
    reachableKeys = collectReachableFromFootpath(map, {
      blockedCellKeys: blockedKeys,
    });
    if (cachedTopology) {
      cachedTopology.buildingCount = placedBuildings.length;
      cachedTopology.footprints = footprints;
      cachedTopology.blockedKeys = blockedKeys;
      cachedTopology.reachableKeys = reachableKeys;
    }
  }

  for (const wellWorkCell of state.wellWorkCells) {
    if (!reachableKeys.has(cellKey(wellWorkCell))) {
      issues.push(`${contextLabel} well spot (${wellWorkCell.col},${wellWorkCell.row}) cut off`);
    }
  }
  if (!reachableKeys.has(cellKey(state.stoneWorkCell))) {
    issues.push(`${contextLabel} stone spot cut off`);
  }
  if (!reachableKeys.has(cellKey(state.foodWorkCell))) {
    issues.push(`${contextLabel} food spot cut off`);
  }

  const activeSiteWorkKeys = new Set<string>();
  for (const building of placedBuildings) {
    if (!hasReachableAdjacentCell(map, building.footprint, reachableKeys, blockedKeys)) {
      issues.push(`${contextLabel} building ${building.id} has no reachable side`);
    }

    if (building.status === 'under-construction') {
      const workKey = cellKey(building.workCell);
      if (!reachableKeys.has(workKey)) {
        issues.push(`${contextLabel} unfinished site ${building.id} workCell cut off`);
      }
      if (activeSiteWorkKeys.has(workKey)) {
        issues.push(`${contextLabel} unfinished site ${building.id} duplicate workCell ${workKey}`);
      }
      activeSiteWorkKeys.add(workKey);
    } else if (building.kind === GROWING_FIELD_KIND) {
      const workKey = cellKey(building.workCell);
      if (!reachableKeys.has(workKey)) {
        issues.push(`${contextLabel} completed field ${building.id} workCell cut off`);
      }
    }
  }

  const claimedTaskWorkKeys = new Set<string>();
  for (const entry of state.villagers) {
    const { currentCell } = entry.villager;
    if (!isWalkableGridCell(map, currentCell, blockedKeys)) {
      issues.push(`${contextLabel} ${entry.id} currentCell (${currentCell.col},${currentCell.row}) not walkable`);
    }
    if (getPlacedBuildingAtCell(placedBuildings, currentCell) !== null) {
      issues.push(`${contextLabel} ${entry.id} inside placed building at (${currentCell.col},${currentCell.row})`);
    }
    if (!reachableKeys.has(cellKey(currentCell))) {
      issues.push(`${contextLabel} ${entry.id} disconnected from footpath`);
    }

    for (const loopCell of entry.villager.route) {
      if (!reachableKeys.has(cellKey(loopCell))) {
        issues.push(`${contextLabel} ${entry.id} idle loop cell disconnected`);
      }
    }

    if (entry.activeTask) {
      const workKey = cellKey(entry.activeTask.workCell);
      if (claimedTaskWorkKeys.has(workKey)) {
        issues.push(`${contextLabel} shared work spot ${workKey}`);
      }
      claimedTaskWorkKeys.add(workKey);

      const taskCheck = validateWalkablePathWithoutBuildings(
        map,
        footprints,
        entry.activeTask.route,
      );
      if (!taskCheck.valid) {
        issues.push(`${contextLabel} ${entry.id} task route invalid: ${taskCheck.issue.message}`);
      }
      const retCheck = validateWalkablePathWithoutBuildings(
        map,
        footprints,
        entry.activeTask.returnRoute,
      );
      if (!retCheck.valid) {
        issues.push(`${contextLabel} ${entry.id} task returnRoute invalid: ${retCheck.issue.message}`);
      }
    }

    if (entry.returnState) {
      const retCheck = validateWalkablePathWithoutBuildings(
        map,
        footprints,
        entry.returnState.route,
      );
      if (!retCheck.valid) {
        issues.push(`${contextLabel} ${entry.id} returnState route invalid: ${retCheck.issue.message}`);
      }
    }
  }
}

function assertVillageInvariants(
  map: ReturnType<typeof createSampleMap>,
  state: VillageSimulationState,
  contextLabel: string,
): void {
  const issues: string[] = [];
  checkVillageInvariants(map, state, contextLabel, issues);
  expect(issues).toEqual([]);
}

describe('shared deterministic route finder and Part 1 navigation rules', () => {
  it('finds shortest cardinal routes avoiding walls, props, and finished/unfinished buildings with fixed tie-breaking', () => {
    const map = createSampleMap();
    expect(ROUTE_DIRECTION_ORDER).toEqual(['north', 'east', 'south', 'west']);

    // Same start and goal returns 1-cell route; blocked endpoints return null
    expect(findShortestWalkableRoute(map, { col: 7, row: 7 }, { col: 7, row: 7 })).toEqual([
      { col: 7, row: 7 },
    ]);
    expect(findShortestWalkableRoute(map, { col: 6, row: 6 }, { col: 7, row: 7 })).toBeNull();
    expect(findShortestWalkableRoute(map, { col: 7, row: 7 }, { col: 3, row: 4 })).toBeNull();

    // Tie-breaking on an open 2x2 square (7,7) -> (8,8): north isn't toward (8,8),
    // east (8,7) is explored before south (7,8), so route goes (7,7) -> (8,7) -> (8,8)
    const tieBroken = findShortestWalkableRoute(
      map,
      { col: 7, row: 7 },
      { col: 8, row: 8 },
    );
    expect(tieBroken).toEqual([
      { col: 7, row: 7 },
      { col: 8, row: 7 },
      { col: 8, row: 8 },
    ]);

    // Tie-breaking going north-west on open ground (10,3) -> (9,2):
    // north (10,2) is explored before west (9,3), so route goes (10,3) -> (10,2) -> (9,2)
    const northFirst = findShortestWalkableRoute(
      map,
      { col: 10, row: 3 },
      { col: 9, row: 2 },
    );
    expect(northFirst).toEqual([
      { col: 10, row: 3 },
      { col: 10, row: 2 },
      { col: 9, row: 2 },
    ]);

    // Avoids unfinished and finished buildings deterministically
    const baseRoute = findShortestWalkableRoute(
      map,
      { col: 8, row: 3 },
      { col: 14, row: 2 },
    );
    expect(baseRoute).not.toBeNull();
    expect(baseRoute).toHaveLength(8); // Manhattan distance 6 + 1 = 7 steps -> 8 cells

    const blockedFootprint: Footprint = { col: 9, row: 2, cols: 2, rows: 2 };
    const detourA = findShortestWalkableRoute(
      map,
      { col: 8, row: 3 },
      { col: 14, row: 2 },
      { blockedFootprints: [blockedFootprint] },
    );
    const detourB = findShortestWalkableRoute(
      map,
      { col: 8, row: 3 },
      { col: 14, row: 2 },
      { blockedFootprints: [blockedFootprint] },
    );
    expect(detourA).not.toBeNull();
    expect(detourA).toEqual(detourB);
    expect(
      validateWalkablePathWithoutBuildings(map, [blockedFootprint], detourA!),
    ).toEqual({ valid: true });
  });

  it('reaches every open work spot from every reachable cell on the map without crossing blocked ground or jumping', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, {
      initialStone: 9,
      ticksPerCell: 4,
    });

    // Place construction sites across upper, middle, and lower terraces
    for (const origin of [
      { col: 0, row: 0 },
      { col: 13, row: 8 },
      { col: 12, row: 12 },
    ]) {
      const placed = placeVillageBuildingAt(map, sim, origin);
      expect(placed.ok).toBe(true);
      sim = placed.state;
    }

    const footprints = sim.buildingPlacement.placedBuildings.map((b) => b.footprint);
    const blockedKeys = collectBlockedFootprintCellKeys(footprints);
    const reachableKeys = collectReachableFromFootpath(map, {
      blockedCellKeys: blockedKeys,
    });

    const openWorkTargets: GridCell[] = [
      ...sim.wellWorkCells,
      sim.stoneWorkCell,
      sim.foodWorkCell,
      ...sim.buildingPlacement.placedBuildings.map((b) => b.workCell),
    ];

    for (const key of reachableKeys) {
      const [colText, rowText] = key.split(',');
      const startCell: GridCell = { col: Number(colText), row: Number(rowText) };
      expect(getCellAt(map, startCell)?.walkable).toBe(true);

      // Move villager-1 synthetically onto startCell and verify every open work spot is reachable
      const baseEntry = sim.villagers[0];
      const syntheticVillager = {
        ...baseEntry,
        activity: 'returning-to-route' as const,
        activeTask: null,
        returnState: {
          route: [
            startCell,
            findShortestReturnToLoop(map, startCell, baseEntry.villager.route, {
              blockedCellKeys: blockedKeys,
            })!.route[1] ?? baseEntry.villager.route[0],
          ],
          routeIndex: 0,
          segmentTick: 0,
          resumeRouteIndex: 0,
          fromWorkCell: startCell,
          taskKind: 'gather-water' as const,
        },
        villager: {
          ...baseEntry.villager,
          position: startCell,
          currentCell: startCell,
        },
      };

      for (const workCell of openWorkTargets) {
        const built = buildShortestRouteToWorkCell(
          map,
          syntheticVillager,
          workCell,
          footprints,
        );
        expect(built, `from (${startCell.col},${startCell.row}) to (${workCell.col},${workCell.row})`).not.toBeNull();
        expect(built!.route[0]).toEqual(startCell);
        expect(built!.route[built!.route.length - 1]).toEqual(workCell);
        expect(
          validateWalkablePathWithoutBuildings(map, footprints, built!.route),
        ).toEqual({ valid: true });
      }
    }
  });

  it('refuses placements that cut off work spots, sites, buildings, fields, home spots, idle loops, or villagers with clear reasons', () => {
    const map = createSampleMap();
    const base = createVillageSimulation(map, { initialStone: 30 });

    // 1. Cut off well work spot (custom single well spot behind a narrow gap)
    const customWellMap = {
      ...map,
      cells: map.cells.map((cell) =>
        cell.col === 15 && cell.row === 0 ? { ...cell, walkable: true } : cell,
      ),
    };
    const wellContext = {
      ...base,
      wellCell: { col: 14, row: 1 },
      wellWorkCells: [{ col: 14, row: 2 }],
      stoneWorkCell: { col: 6, row: 7 },
    };
    const w1 = placeVillageBuildingAt(customWellMap, wellContext, { col: 9, row: 0 });
    expect(w1.ok).toBe(true);
    const w2 = placeVillageBuildingAt(customWellMap, w1.state, { col: 14, row: 5 });
    expect(w2.ok).toBe(true);
    const cutWell = evaluateBuildingPlacement(customWellMap, w2.state, {
      col: 9,
      row: 2,
    });
    expect(cutWell.valid).toBe(false);
    expect(cutWell.primaryReason).toBe('cuts-off-well');
    expect(cutWell.message).toMatch(/this would block the way to the well/i);

    // 2. Cut off field work spot (relocated upper-east field)
    const fieldContext = {
      ...base,
      foodPlotCell: { col: 15, row: 2 },
      foodWorkCell: { col: 15, row: 3 },
      stoneWorkCell: { col: 6, row: 5 },
    };
    const f1 = placeVillageBuildingAt(map, fieldContext, { col: 9, row: 0 });
    expect(f1.ok).toBe(true);
    const f2 = placeVillageBuildingAt(map, f1.state, { col: 14, row: 5 });
    expect(f2.ok).toBe(true);
    const cutField = evaluateBuildingPlacement(map, f2.state, { col: 9, row: 2 });
    expect(cutField.valid).toBe(false);
    expect(cutField.primaryReason).toBe('cuts-off-field');
    expect(cutField.message).toMatch(/this would block the way to the growing field/i);

    // 3. Cut off unfinished construction site in upper-west pocket
    let siteSim = placeVillageBuildingAt(map, base, { col: 0, row: 0 }).state;
    siteSim = placeVillageBuildingAt(map, siteSim, { col: 0, row: 5 }).state;
    siteSim = placeVillageBuildingAt(map, siteSim, { col: 5, row: 0 }).state;
    const cutUnfinished = evaluateBuildingPlacement(map, siteSim, { col: 5, row: 2 });
    expect(cutUnfinished.valid).toBe(false);
    expect(cutUnfinished.primaryReason).toBe('cuts-off-construction-site');
    expect(cutUnfinished.message).toMatch(
      /this would block the way to an unfinished construction site/i,
    );

    // 4. Cut off completed building so no side is reachable
    const completedUpperWest: PlacedBuilding = {
      ...siteSim.buildingPlacement.placedBuildings[0],
      status: 'completed',
      workTicksCompleted:
        siteSim.buildingPlacement.placedBuildings[0].workTicksRequired,
    };
    const completedPocketSim: VillageSimulationState = {
      ...siteSim,
      completedBuildings: 1,
      buildingPlacement: {
        ...siteSim.buildingPlacement,
        placedBuildings: [
          completedUpperWest,
          ...siteSim.buildingPlacement.placedBuildings.slice(1),
        ],
      },
    };
    const cutBuilding = evaluateBuildingPlacement(map, completedPocketSim, {
      col: 5,
      row: 2,
    });
    expect(cutBuilding.valid).toBe(false);
    expect(cutBuilding.primaryReason).toBe('cuts-off-building');
    expect(cutBuilding.message).toMatch(/shut in an existing building/i);

    // 5. Cut off home spot (Part 2 readiness)
    let emptyPocketPrep = placeVillageBuildingAt(map, base, { col: 0, row: 5 }).state;
    emptyPocketPrep = placeVillageBuildingAt(map, emptyPocketPrep, {
      col: 5,
      row: 0,
    }).state;
    const cutHome = evaluateBuildingPlacement(
      map,
      { ...emptyPocketPrep, homeCells: [{ col: 2, row: 1 }] },
      { col: 5, row: 2 },
    );
    expect(cutHome.valid).toBe(false);
    expect(cutHome.primaryReason).toBe('cuts-off-home-spot');
    expect(cutHome.message).toMatch(/block the way to a house's home spot/i);

    // 6. Cut off a walking villager inside upper-west pocket
    let villagerInPocket = placeVillageBuildingAt(map, base, { col: 0, row: 0 }).state;
    villagerInPocket = assignConstructBuildingTask(
      map,
      villagerInPocket,
      'villager-1',
      'placeholder-building-1',
    ).state;
    while (
      getVillagerById(villagerInPocket, 'villager-1')!.villager.currentCell.col !== 2 ||
      getVillagerById(villagerInPocket, 'villager-1')!.villager.currentCell.row >= 4
    ) {
      villagerInPocket = advanceVillageTick(villagerInPocket);
    }
    // Complete building and stop villager while still on upper-west terrace, then remove building for clean villager-only test
    villagerInPocket = stopVillagerTask(villagerInPocket, 'villager-1', map).state;
    const v1Cell = getVillagerById(villagerInPocket, 'villager-1')!.villager.currentCell;
    expect(v1Cell.row).toBeLessThan(4);
    const villagerOnlySim: VillageSimulationState = {
      ...emptyPocketPrep,
      villagers: villagerInPocket.villagers,
    };
    const cutVillager = evaluateBuildingPlacement(map, villagerOnlySim, {
      col: 5,
      row: 2,
    });
    expect(cutVillager.valid).toBe(false);
    expect(cutVillager.primaryReason).toBe('cuts-off-villager');
    expect(cutVillager.message).toMatch(/cut off a villager from the footpath/i);

    // 7. New building placed inside an already sealed empty pocket has no reachable side
    const sealedEmptyPocket = placeVillageBuildingAt(map, emptyPocketPrep, {
      col: 5,
      row: 2,
    });
    expect(sealedEmptyPocket.ok).toBe(true);
    const noReachableSide = evaluateBuildingPlacement(
      map,
      sealedEmptyPocket.state,
      { col: 0, row: 0 },
    );
    expect(noReachableSide.valid).toBe(false);
    expect(noReachableSide.primaryReason).toBe('no-reachable-side');
    expect(noReachableSide.message).toMatch(
      /villagers could not reach any side of this building/i,
    );
  });

  it('protects and reroutes walking villagers when placing a building mid-walk without leaving anyone inside or stuck', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, {
      initialStone: 9,
      ticksPerCell: 4,
      stoneWorkTicksRequired: 8,
    });

    // Send Villager 2 to gather stone at (14, 2)
    const assigned = assignGatherStoneTask(map, sim, 'villager-2');
    expect(assigned.ok).toBe(true);
    sim = assigned.state;

    // Advance until Villager 2 is mid-segment stepping onto (9, 3) or (10, 3)
    let guard = 0;
    while (guard < 80) {
      const v2 = getVillagerById(sim, 'villager-2')!;
      const task = v2.activeTask!;
      const from = task.route[task.routeIndex];
      const to = task.route[task.routeIndex + 1];
      if (
        task.segmentTick > 0 &&
        ((from.col === 9 && from.row === 3) || (to?.col === 9 && to?.row === 3))
      ) {
        break;
      }
      sim = advanceVillageTick(sim);
      guard += 1;
    }
    const v2MidOnSite = getVillagerById(sim, 'villager-2')!;
    expect(v2MidOnSite.activeTask!.segmentTick).toBeGreaterThan(0);

    // Trying to place (9, 2) right on top of Villager 2's active segment is refused!
    const blockedByWalker = placeVillageBuildingAt(map, sim, { col: 9, row: 2 });
    expect(blockedByWalker.ok).toBe(false);
    expect(blockedByWalker.evaluation?.primaryReason).toBe('villager-occupied');

    // Now start fresh, advance only 6 ticks so Villager 2 is mid-segment near (8, 5)/(8, 4),
    // and place (9, 2) ahead of Villager 2's planned stone route!
    let rerouteSim = assignGatherStoneTask(
      map,
      createVillageSimulation(map, {
        initialStone: 9,
        ticksPerCell: 4,
        stoneWorkTicksRequired: 8,
      }),
      'villager-2',
    ).state;
    rerouteSim = advanceVillageTicks(rerouteSim, 6);
    const beforePos = getVillagerById(rerouteSim, 'villager-2')!.villager.position;

    const placedAhead = placeVillageBuildingAt(map, rerouteSim, { col: 9, row: 2 });
    expect(placedAhead.ok).toBe(true);
    rerouteSim = placedAhead.state;

    const afterV2 = getVillagerById(rerouteSim, 'villager-2')!;
    expect(
      Math.abs(afterV2.villager.position.col - beforePos.col) +
        Math.abs(afterV2.villager.position.row - beforePos.row),
    ).toBeLessThanOrEqual(1e-9);
    assertVillageInvariants(map, rerouteSim, 'after mid-walk placement');

    // Step tick-by-tick until stone is gathered and verify Villager 2 never crosses (9,2)-(10,3) or jumps
    let prevPos = afterV2.villager.position;
    for (let t = 0; t < 80; t += 1) {
      rerouteSim = advanceVillageTick(rerouteSim);
      const v2 = getVillagerById(rerouteSim, 'villager-2')!;
      const stepDist =
        Math.abs(v2.villager.position.col - prevPos.col) +
        Math.abs(v2.villager.position.row - prevPos.row);
      expect(stepDist).toBeLessThanOrEqual(0.25 + 1e-9);
      assertVillageInvariants(map, rerouteSim, `reroute tick ${t}`);
      prevPos = v2.villager.position;
    }
    expect(rerouteSim.resources.stone).toBeGreaterThan(6);
  });

  it(
    'fills the map with buildings in 150 random orders without ever cutting off a building, work spot, or villager',
    () => {
      const map = createSampleMap();
      const allCandidateOrigins: GridCell[] = [];
      for (let row = 0; row < map.size.rows - 1; row += 1) {
        for (let col = 0; col < map.size.cols - 1; col += 1) {
          allCandidateOrigins.push({ col, row });
        }
      }

      const rng = createSeededRng(20261224);
      const issues: string[] = [];
      const minPlaced = { value: Infinity };

      for (let trial = 0; trial < 150; trial += 1) {
        let sim = createVillageSimulation(map, { initialStone: 300, ticksPerCell: 3 });
        const order = shuffleInPlace([...allCandidateOrigins], rng);

        for (const origin of order) {
          const placed = placeVillageBuildingAt(map, sim, origin);
          if (!placed.ok) {
            continue;
          }
          sim = placed.state;

          // Randomly mark half of placed sites completed as the village fills up
          // so completed buildings' historical workCells are also tested against being shut in!
          if (rng() < 0.55) {
            const lastIdx = sim.buildingPlacement.placedBuildings.length - 1;
            sim = {
              ...sim,
              completedBuildings: sim.completedBuildings + 1,
              buildingPlacement: {
                ...sim.buildingPlacement,
                placedBuildings: sim.buildingPlacement.placedBuildings.map((b, idx) =>
                  idx === lastIdx
                    ? {
                        ...b,
                        status: 'completed' as const,
                        workTicksCompleted: b.workTicksRequired,
                      }
                    : b,
                ),
              },
            };
          }

          checkVillageInvariants(map, sim, `fill trial ${trial}`, issues);
          if (issues.length > 0) break;
        }

        if (sim.buildingPlacement.placedBuildings.length < minPlaced.value) {
          minPlaced.value = sim.buildingPlacement.placedBuildings.length;
        }
        if (issues.length > 0) break;
      }

      expect(issues).toEqual([]);
      expect(minPlaced.value).toBeGreaterThanOrEqual(14);
    },
    30_000,
  );

  it(
    'runs repeatable random placement + job switches + ticks + save/load continuations with zero jumps, overlaps, or drift',
    () => {
      const map = createSampleMap();
      const allCandidateOrigins: GridCell[] = [];
      for (let row = 0; row < map.size.rows; row += 1) {
        for (let col = 0; col < map.size.cols; col += 1) {
          allCandidateOrigins.push({ col, row });
        }
      }

      const simOptions = {
        ticksPerCell: 4,
        workTicksRequired: 8,
        stoneWorkTicksRequired: 10,
        foodWorkTicksRequired: 12,
        constructionWorkTicksRequired: 14,
        ticksPerDay: 80,
        initialWater: 6,
        initialStone: 40,
        initialFood: 6,
      };

      const buildingKindPool: readonly BuildingKind[] = [
        'placeholder-structure',
        GROWING_FIELD_KIND,
        RAIN_CISTERN_KIND,
      ];

      const rng = createSeededRng(47001);
      const issues: string[] = [];

      for (let run = 0; run < 25; run += 1) {
        let sim = createVillageSimulation(map, simOptions);
        const placementPool = shuffleInPlace([...allCandidateOrigins], rng);
        let poolCursor = 0;
        const topologyCache = {
          buildingCount: -1,
          footprints: [] as Footprint[],
          blockedKeys: new Set<string>(),
          reachableKeys: new Set<string>(),
        };

        for (let step = 0; step < 90; step += 1) {
          // 1. Randomly assign or switch jobs or stop a villager
          const villagerId =
            sim.villagers[Math.floor(rng() * sim.villagers.length)].id;
          const actionRoll = Math.floor(rng() * 5);
          const beforePositions = new Map(
            sim.villagers.map((v) => [v.id, v.villager.position]),
          );

          if (actionRoll === 0) {
            const res = assignGatherWaterTask(map, sim, villagerId);
            if (res.ok) sim = res.state;
          } else if (actionRoll === 1) {
            const res = assignGatherStoneTask(map, sim, villagerId);
            if (res.ok) sim = res.state;
          } else if (actionRoll === 2) {
            const res = assignTendPlotTask(map, sim, villagerId);
            if (res.ok) sim = res.state;
          } else if (actionRoll === 3) {
            const res = assignConstructBuildingTask(map, sim, villagerId);
            if (res.ok) sim = res.state;
          } else {
            const res = stopVillagerTask(sim, villagerId, map);
            if (res.ok) sim = res.state;
          }

          for (const v of sim.villagers) {
            const prev = beforePositions.get(v.id)!;
            const jump =
              Math.abs(v.villager.position.col - prev.col) +
              Math.abs(v.villager.position.row - prev.row);
            if (jump > 1e-9) {
              issues.push(`run ${run} step ${step} job switch jump: ${jump}`);
            }
          }

          // 2. Periodically try placing a random building (houses, Growing Fields, Rain Cistern)
          if (step % 3 === 0 && sim.resources.stone >= 2) {
            const preferredKind =
              buildingKindPool[Math.floor(rng() * buildingKindPool.length)];
            for (let tries = 0; tries < 16 && poolCursor < placementPool.length; tries += 1) {
              const candidate = placementPool[poolCursor];
              poolCursor += 1;
              const kindToTry =
                tries % 3 === 0
                  ? preferredKind
                  : buildingKindPool[tries % buildingKindPool.length];
              const posBeforePlace = new Map(
                sim.villagers.map((v) => [v.id, v.villager.position]),
              );
              const placed = placeVillageBuildingAt(map, sim, candidate, kindToTry);
              if (placed.ok) {
                sim = placed.state;
                for (const v of sim.villagers) {
                  const prev = posBeforePlace.get(v.id)!;
                  const jump =
                    Math.abs(v.villager.position.col - prev.col) +
                    Math.abs(v.villager.position.row - prev.row);
                  if (jump > 1e-9) {
                    issues.push(
                      `run ${run} step ${step} placement reroute jump (${kindToTry}): ${jump}`,
                    );
                  }
                }
                break;
              }
            }
          }

          checkVillageInvariants(
            map,
            sim,
            `run ${run} step ${step} pre-tick`,
            issues,
            topologyCache,
          );

          // 3. Periodically verify saving, loading, and continuing gives the exact same village as never saving
          if (step % 15 === 7) {
            const saved = JSON.parse(
              JSON.stringify(
                serializeVillageSimulation(map, sim, '2026-12-24T12:00:00.000Z'),
              ),
            ) as unknown;
            const loaded = validateAndHydrateVillageSave(map, saved, simOptions);
            if (!loaded.ok) {
              issues.push(`run ${run} step ${step} save/load failed: ${loaded.message}`);
            } else {
              expect(loaded.state).toEqual(sim);
              const continuedFromLoad = advanceVillageTicks(loaded.state, 10);
              const continuedDirect = advanceVillageTicks(sim, 10);
              expect(continuedFromLoad).toEqual(continuedDirect);
            }
          }

          // 4. Advance 1 to 5 ticks, checking smooth motion at every single tick
          const ticksToRun = 1 + Math.floor(rng() * 5);
          for (let t = 0; t < ticksToRun; t += 1) {
            const prevPositions = new Map(
              sim.villagers.map((v) => [v.id, v.villager.position]),
            );
            sim = advanceVillageTick(sim);
            for (const v of sim.villagers) {
              const prev = prevPositions.get(v.id)!;
              const delta =
                Math.abs(v.villager.position.col - prev.col) +
                Math.abs(v.villager.position.row - prev.row);
              if (delta > 1 / simOptions.ticksPerCell + 1e-9) {
                issues.push(`run ${run} step ${step} tick ${t} jump: ${delta}`);
              }
            }
            checkVillageInvariants(
              map,
              sim,
              `run ${run} step ${step} tick ${t}`,
              issues,
              topologyCache,
            );
          }
          if (issues.length > 0) break;
        }
        if (issues.length > 0) break;
      }

      expect(issues).toEqual([]);
    },
    30_000,
  );

  it('validates all generated routes are walkable paths', () => {
    const map = createSampleMap();
    const route = findShortestWalkableRoute(
      map,
      { col: 4, row: 5 },
      { col: 14, row: 2 },
    );
    expect(route).not.toBeNull();
    expect(validateWalkablePath(map, route!)).toEqual({ valid: true });
  });
});
