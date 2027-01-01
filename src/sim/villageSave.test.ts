import { describe, expect, it } from 'vitest';
import { createSampleMap, withGrowingPlotAt, withoutMapProp } from '../world/sampleMap';
import { placeBuildingAt, evaluateBuildingPlacement } from './buildingPlacement';
import { findShortestWalkableRoute } from './pathfinding';
import { validateWalkablePath } from './villagerMovement';
import {
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_WORK_CELL,
  FOOD_PLOT_PROP_ID,
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  getVillagerById,
  isFoodPlotAdjacentWorkCell,
  placeVillageBuildingAt,
  recordFirstChapterVillagerSelection,
  skipFirstChapter,
  stopTendPlotTask,
  stopVillagerTask,
  type VillageSimulationState,
} from './waterGathering';
import {
  VILLAGE_SAVE_MAP_ID,
  VILLAGE_SAVE_SCHEMA_VERSION,
  serializeVillageSimulation,
  summarizeVillageSave,
  validateAndHydrateVillageSave,
} from './villageSave';

function stripWorkSubTick<
  T extends { readonly workSubTick?: 0 | 1; readonly homeCell?: unknown },
>(villagers: readonly T[]): Omit<T, 'workSubTick' | 'homeCell'>[] {
  return villagers.map(({ workSubTick: _sub, homeCell: _home, ...rest }) => {
    void _sub;
    void _home;
    return rest;
  });
}

function stripV7Fields(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const copy = { ...payload };
  delete copy.nextCompletedSequence;
  delete copy.arrivedFamilies;
  delete copy.fieldStates;
  delete copy.secondChapter;
  return copy;
}

function toLegacyDayCycle(dayCycle: {
  readonly day: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly lastUpkeep: {
    readonly day: number;
    readonly required: number;
    readonly consumed: number;
    readonly shortage: number;
    readonly remainingFood: number;
  } | null;
}): Record<string, unknown> {
  return {
    day: dayCycle.day,
    tickInDay: dayCycle.tickInDay,
    ticksPerDay: dayCycle.ticksPerDay,
    lastUpkeep: dayCycle.lastUpkeep
      ? {
          day: dayCycle.lastUpkeep.day,
          required: dayCycle.lastUpkeep.required,
          consumed: dayCycle.lastUpkeep.consumed,
          shortage: dayCycle.lastUpkeep.shortage,
          remainingFood: dayCycle.lastUpkeep.remainingFood,
        }
      : null,
  };
}

describe('villageSave schema serialization, validation, and hydration', () => {
  it('round-trips resources, villagers, active tasks, unfinished site progress, and completed structures deterministically', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 3,
      workTicksRequired: 40,
      stoneWorkTicksRequired: 4,
      constructionWorkTicksRequired: 120,
      initialWater: 2,
      initialStone: 8,
    };

    let state = createVillageSimulation(map, options);

    // Place building #1 at (10, 8) and complete it with villager-2
    const placed1 = placeVillageBuildingAt(map, state, { col: 10, row: 8 });
    expect(placed1.ok).toBe(true);
    state = placed1.state;
    const assignSite1 = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    );
    expect(assignSite1.ok).toBe(true);
    state = assignSite1.state;

    for (let tick = 0; tick < 200; tick += 1) {
      state = advanceVillageTicks(state, 1);
      if (
        state.completedBuildings === 1 &&
        state.villagers.find((v) => v.id === 'villager-2')?.activity === 'walking-route'
      ) {
        break;
      }
    }
    expect(state.completedBuildings).toBe(1);

    // Place unfinished site #2 at (1, 1) and assign villager-1 to construct (120 ticks)
    const placed2 = placeVillageBuildingAt(map, state, { col: 1, row: 1 });
    expect(placed2.ok).toBe(true);
    state = placed2.state;
    const assignSite2 = assignConstructBuildingTask(
      map,
      state,
      'villager-1',
      'placeholder-building-2',
    );
    expect(assignSite2.ok).toBe(true);
    state = assignSite2.state;

    // Assign villager-3 to gather stone; wait for villager-1 to start constructing and villager-3 to start returning
    const assignStone = assignGatherStoneTask(map, state, 'villager-3');
    expect(assignStone.ok).toBe(true);
    state = assignStone.state;

    let safety = 0;
    while (
      state.villagers.find((v) => v.id === 'villager-1')?.activity !== 'constructing' &&
      safety < 120
    ) {
      state = advanceVillageTicks(state, 1);
      safety += 1;
    }
    state = stopVillagerTask(state, 'villager-3').state;

    // Now assign villager-2 to gather water and advance until villager-2 is gathering-water
    const assignWater = assignGatherWaterTask(map, state, 'villager-2');
    expect(assignWater.ok).toBe(true);
    state = assignWater.state;

    safety = 0;
    while (
      state.villagers.find((v) => v.id === 'villager-2')?.activity !==
        'gathering-water' &&
      safety < 40
    ) {
      state = advanceVillageTicks(state, 1);
      safety += 1;
    }
    state = advanceVillageTicks(state, 2);

    expect(state.buildingPlacement.placedBuildings[1].workTicksCompleted).toBeGreaterThan(0);
    expect(state.buildingPlacement.placedBuildings[1].workTicksCompleted).toBeLessThan(
      state.buildingPlacement.placedBuildings[1].workTicksRequired,
    );

    expect(state.villagers.find((v) => v.id === 'villager-1')?.activity).toBe('constructing');
    expect(state.villagers.find((v) => v.id === 'villager-2')?.activity).toBe(
      'gathering-water',
    );
    expect(state.villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'returning-to-route',
    );

    const serialized = serializeVillageSimulation(
      map,
      state,
      '2026-12-13T17:15:00.000Z',
    );
    const jsonRoundTrip: unknown = JSON.parse(JSON.stringify(serialized));
    const hydrated = validateAndHydrateVillageSave(map, jsonRoundTrip, options);

    expect(hydrated.ok).toBe(true);
    if (!hydrated.ok) return;

    expect(hydrated.state).toEqual(state);

    const summary = summarizeVillageSave(hydrated.save);
    expect(summary).toEqual({
      schemaVersion: VILLAGE_SAVE_SCHEMA_VERSION,
      savedAt: '2026-12-13T17:15:00.000Z',
      water: state.resources.water,
      stone: state.resources.stone,
      food: state.resources.food,
      villagerCount: state.villagers.length,
      day: state.dayCycle.day,
      dayPhase: state.dayCycle.phase,
      isTired: false,
      chapterMode: state.firstChapter.mode,
      unfinishedSiteCount: 1,
      completedBuildingCount: 1,
    });

    // Advancing original vs hydrated simulation produces bit-for-bit identical trajectories
    const advancedOriginal = advanceVillageTicks(state, 90);
    const advancedHydrated = advanceVillageTicks(hydrated.state, 90);
    expect(advancedHydrated).toEqual(advancedOriginal);
  });

  it('round-trips moving-to-well, moving-to-stone, gathering-stone, moving-to-site, and mid-segment walking-route', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 4,
      workTicksRequired: 5,
      stoneWorkTicksRequired: 5,
      constructionWorkTicksRequired: 5,
      initialStone: 3,
    };

    let state = createVillageSimulation(map, options);
    const placed = placeVillageBuildingAt(map, state, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    state = placed.state;

    state = assignGatherWaterTask(map, state, 'villager-1').state;
    state = assignGatherStoneTask(map, state, 'villager-2').state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-3',
      'placeholder-building-1',
    ).state;

    // Advance 2 ticks so all three are mid-segment moving toward their targets
    state = advanceVillageTicks(state, 2);

    const movingSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, state, '2026-12-13T17:20:00.000Z')),
    ) as unknown;
    const hydratedMoving = validateAndHydrateVillageSave(map, movingSave, options);
    expect(hydratedMoving.ok).toBe(true);
    if (!hydratedMoving.ok) return;
    expect(hydratedMoving.state).toEqual(state);
    expect(advanceVillageTicks(hydratedMoving.state, 60)).toEqual(
      advanceVillageTicks(state, 60),
    );

    // Also verify gathering-stone and idle walking-route mid-segment
    let stoneState = createVillageSimulation(map, options);
    stoneState = assignGatherStoneTask(map, stoneState, 'villager-2').state;
    let safety = 0;
    while (
      stoneState.villagers.find((v) => v.id === 'villager-2')?.activity !==
        'gathering-stone' &&
      safety < 120
    ) {
      stoneState = advanceVillageTicks(stoneState, 1);
      safety += 1;
    }
    stoneState = advanceVillageTicks(stoneState, 2);
    expect(stoneState.villagers.find((v) => v.id === 'villager-1')?.activity).toBe(
      'walking-route',
    );
    expect(stoneState.villagers.find((v) => v.id === 'villager-1')?.villager.segmentTick).toBeGreaterThan(
      0,
    );

    const stoneRoundTrip = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(map, stoneState, '2026-12-13T17:21:00.000Z'),
      ),
    ) as unknown;
    const hydratedStone = validateAndHydrateVillageSave(map, stoneRoundTrip, options);
    expect(hydratedStone.ok).toBe(true);
    if (!hydratedStone.ok) return;
    expect(hydratedStone.state).toEqual(stoneState);
  });

  it('allows a completed building whose historical workCell is covered by a later placed building', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      constructionWorkTicksRequired: 2,
      initialStone: 6,
    };

    let state = createVillageSimulation(map, options);
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    const firstBuilding = state.buildingPlacement.placedBuildings[0];
    // First building at (10, 8) resolves workCell at (11, 7) or (12, 8) or (10, 7) depending on ranking;
    // verify its historical workCell does not block hydration even if another completed building exists nearby.
    state = assignConstructBuildingTask(map, state, 'villager-2', firstBuilding.id).state;
    for (let tick = 0; tick < 40; tick += 1) {
      state = advanceVillageTicks(state, 1);
      if (state.completedBuildings === 1) break;
    }

    const save = serializeVillageSimulation(map, state, '2026-12-13T17:25:00.000Z');
    // Place a second completed building whose footprint overlaps the first building's historical workCell
    const coveringOrigin =
      firstBuilding.workCell.col >= 12
        ? { col: 12, row: 8 }
        : { col: 10, row: 1 };
    const placedSecond = placeVillageBuildingAt(map, state, coveringOrigin);
    if (placedSecond.ok) {
      const saveTwo = serializeVillageSimulation(
        map,
        placedSecond.state,
        '2026-12-13T17:26:00.000Z',
      );
      const hydratedTwo = validateAndHydrateVillageSave(map, saveTwo, options);
      expect(hydratedTwo.ok).toBe(true);
    }

    // Explicitly craft a valid save where completed #1 has workCell (12, 8) and building #2 occupies (12, 8) 2x2
    const crafted = {
      ...save,
      completedBuildings: 2,
      nextBuildingNumber: 3,
      nextCompletedSequence: 3,
      placedBuildings: [
        {
          id: 'placeholder-building-1',
          kind: 'placeholder-structure' as const,
          footprint: { col: 10, row: 8, cols: 2, rows: 2 },
          status: 'completed' as const,
          stoneCost: 3,
          workCell: { col: 12, row: 8 },
          workTargetCell: { col: 11, row: 8 },
          workTicksCompleted: 2,
          workTicksRequired: 2,
          completedSequence: 1,
        },
        {
          id: 'placeholder-building-2',
          kind: 'placeholder-structure' as const,
          footprint: { col: 12, row: 8, cols: 2, rows: 2 },
          status: 'completed' as const,
          stoneCost: 3,
          workCell: { col: 14, row: 8 },
          workTargetCell: { col: 13, row: 8 },
          workTicksCompleted: 2,
          workTicksRequired: 2,
          completedSequence: 2,
        },
      ],
    };

    const hydrated = validateAndHydrateVillageSave(map, crafted, options);
    expect(hydrated.ok).toBe(true);
  });

  it('rejects malformed payloads, unsupported schema versions, and inconsistent state safely', () => {
    const map = createSampleMap();
    const baseState = createVillageSimulation(map, { initialStone: 6 });
    const withSite = placeVillageBuildingAt(map, baseState, { col: 10, row: 8 }).state;
    const validSave = serializeVillageSimulation(
      map,
      withSite,
      '2026-12-13T17:30:00.000Z',
    );

    const invalidCases: Array<{
      readonly label: string;
      readonly payload: unknown;
      readonly expectedCode: string;
    }> = [
      { label: 'null root', payload: null, expectedCode: 'invalid-root' },
      { label: 'array root', payload: [], expectedCode: 'invalid-root' },
      {
        label: 'unsupported version 9',
        payload: { ...validSave, schemaVersion: 9 },
        expectedCode: 'unsupported-version',
      },
      {
        label: 'string schema version',
        payload: { ...validSave, schemaVersion: '1' },
        expectedCode: 'unsupported-version',
      },
      {
        label: 'wrong mapId',
        payload: { ...validSave, mapId: 'other-map' },
        expectedCode: 'incompatible-map',
      },
      {
        label: 'wrong mapSize',
        payload: { ...validSave, mapSize: { cols: 8, rows: 8 } },
        expectedCode: 'incompatible-map',
      },
      {
        label: 'invalid timestamp',
        payload: { ...validSave, savedAt: 'not-a-date' },
        expectedCode: 'invalid-timestamp',
      },
      {
        label: 'negative stone',
        payload: { ...validSave, resources: { water: 0, stone: -1, food: 0 } },
        expectedCode: 'invalid-resources',
      },
      {
        label: 'negative food',
        payload: { ...validSave, resources: { water: 0, stone: 0, food: -1 } },
        expectedCode: 'invalid-resources',
      },
      {
        label: 'mismatched completedBuildings counter',
        payload: { ...validSave, completedBuildings: 1 },
        expectedCode: 'inconsistent-state',
      },
      {
        label: 'colliding nextBuildingNumber',
        payload: { ...validSave, nextBuildingNumber: 1 },
        expectedCode: 'inconsistent-state',
      },
      {
        label: 'building overlapping villager route',
        payload: {
          ...validSave,
          placedBuildings: [
            {
              ...validSave.placedBuildings[0],
              footprint: { col: 4, row: 5, cols: 2, rows: 2 },
              workCell: { col: 3, row: 5 },
              workTargetCell: { col: 4, row: 5 },
            },
          ],
        },
        expectedCode: 'invalid-buildings',
      },
      {
        label: 'under-construction workTicksCompleted >= required',
        payload: {
          ...validSave,
          placedBuildings: [
            {
              ...validSave.placedBuildings[0],
              workTicksCompleted: validSave.placedBuildings[0].workTicksRequired,
            },
          ],
        },
        expectedCode: 'inconsistent-state',
      },
      {
        label: 'missing villager',
        payload: {
          ...validSave,
          villagers: validSave.villagers.slice(0, 2),
        },
        expectedCode: 'invalid-villagers',
      },
      {
        label: 'unknown villager id',
        payload: {
          ...validSave,
          villagers: [
            ...validSave.villagers.slice(0, 2),
            { ...validSave.villagers[2], id: 'villager-99' },
          ],
        },
        expectedCode: 'invalid-villagers',
      },
      {
        label: 'activity walking-route with non-null activeTask',
        payload: {
          ...validSave,
          villagers: [
            {
              ...validSave.villagers[0],
              activity: 'walking-route',
              activeTask: {
                kind: 'gather-water',
                targetPropId: 'village-well',
                targetCell: { col: 6, row: 6 },
                workCell: { col: 6, row: 7 },
                route: [{ col: 6, row: 7 }],
                routeIndex: 0,
                segmentTick: 0,
                phase: 'gathering',
                workTicksElapsed: 0,
                workTicksRequired: 10,
                returnRoute: [{ col: 6, row: 7 }],
                resumeRouteIndex: 0,
              },
            },
            validSave.villagers[1],
            validSave.villagers[2],
          ],
        },
        expectedCode: 'inconsistent-state',
      },
      {
        label: 'duplicate well work cell across two villagers',
        payload: {
          ...validSave,
          villagers: [
            {
              ...validSave.villagers[0],
              activity: 'gathering-water',
              activeTask: {
                kind: 'gather-water',
                targetPropId: 'village-well',
                targetCell: { col: 6, row: 6 },
                workCell: { col: 6, row: 7 },
                route: [
                  { col: 5, row: 7 },
                  { col: 6, row: 7 },
                ],
                routeIndex: 1,
                segmentTick: 0,
                phase: 'gathering',
                workTicksElapsed: 1,
                workTicksRequired: 100,
                returnRoute: [
                  { col: 6, row: 7 },
                  { col: 5, row: 7 },
                ],
                resumeRouteIndex: 3,
              },
            },
            {
              ...validSave.villagers[1],
              activity: 'gathering-water',
              activeTask: {
                kind: 'gather-water',
                targetPropId: 'village-well',
                targetCell: { col: 6, row: 6 },
                workCell: { col: 6, row: 7 },
                route: [
                  { col: 8, row: 7 },
                  { col: 7, row: 7 },
                  { col: 6, row: 7 },
                ],
                routeIndex: 2,
                segmentTick: 0,
                phase: 'gathering',
                workTicksElapsed: 2,
                workTicksRequired: 100,
                returnRoute: [
                  { col: 6, row: 7 },
                  { col: 7, row: 7 },
                  { col: 8, row: 7 },
                ],
                resumeRouteIndex: 4,
              },
            },
            validSave.villagers[2],
          ],
        },
        expectedCode: 'inconsistent-state',
      },
      {
        label: 'construction task referencing missing site',
        payload: {
          ...validSave,
          villagers: [
            {
              ...validSave.villagers[0],
              activity: 'moving-to-site',
              activeTask: {
                kind: 'construct-building',
                buildingId: 'placeholder-building-999',
                targetCell: { col: 10, row: 8 },
                workCell: { col: 11, row: 7 },
                route: [
                  { col: 5, row: 5 },
                  { col: 6, row: 5 },
                  { col: 7, row: 5 },
                  { col: 7, row: 7 },
                ],
                routeIndex: 0,
                segmentTick: 0,
                connectorStartIndexInRoute: 0,
                phase: 'moving-to-site',
                returnRoute: [{ col: 11, row: 7 }, { col: 10, row: 7 }],
                resumeRouteIndex: 0,
              },
            },
            validSave.villagers[1],
            validSave.villagers[2],
          ],
        },
        expectedCode: 'inconsistent-state',
      },
    ];

    for (const testCase of invalidCases) {
      const result = validateAndHydrateVillageSave(map, testCase.payload);
      expect(result.ok, testCase.label).toBe(false);
      if (!result.ok) {
        expect(result.code, testCase.label).toBe(testCase.expectedCode);
        expect(result.message.length, testCase.label).toBeGreaterThan(0);
      }
    }

    // Sanity check: validSave still hydrates cleanly
    expect(validSave.mapId).toBe(VILLAGE_SAVE_MAP_ID);
    expect(validateAndHydrateVillageSave(map, validSave).ok).toBe(true);
  });

  it('round-trips food stock, moving-to-plot, active tending progress, and tend-plot return state', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      foodWorkTicksRequired: 10,
      initialFood: 4,
      initialWater: 5,
    };

    let state = createVillageSimulation(map, options);
    state = assignTendPlotTask(map, state, 'villager-3').state;
    // Step 1 tick so villager-3 is moving-to-plot mid-segment
    state = advanceVillageTicks(state, 1);
    const movingSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, state, '2026-12-14T06:00:00.000Z')),
    ) as unknown;
    const hydratedMoving = validateAndHydrateVillageSave(map, movingSave, options);
    expect(hydratedMoving.ok).toBe(true);
    if (!hydratedMoving.ok) return;
    expect(hydratedMoving.migratedFromVersion).toBeNull();
    expect(hydratedMoving.state).toEqual(state);

    // Advance until villager-3 reaches (6, 13) and completes 6 of 10 tending ticks
    let safety = 0;
    while (
      state.villagers.find((v) => v.id === 'villager-3')?.activity !== 'tending-plot' &&
      safety < 40
    ) {
      state = advanceVillageTicks(state, 1);
      safety += 1;
    }
    state = advanceVillageTicks(state, 6);
    expect(state.resources.food).toBe(4);
    expect(state.villagers.find((v) => v.id === 'villager-3')?.activity).toBe('tending-plot');

    const tendingSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, state, '2026-12-14T06:01:00.000Z')),
    ) as unknown;
    const hydratedTending = validateAndHydrateVillageSave(map, tendingSave, options);
    expect(hydratedTending.ok).toBe(true);
    if (!hydratedTending.ok) return;
    expect(hydratedTending.state).toEqual(state);

    // Advancing remaining 4 tending ticks harvests +2 food deterministically and continues tending at 0%
    const afterHarvest = advanceVillageTicks(hydratedTending.state, 4);
    expect(afterHarvest.resources.food).toBe(6);
    expect(afterHarvest.completedFoodTasks).toBe(1);
    expect(afterHarvest.villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'tending-plot',
    );
    expect(afterHarvest.villagers.find((v) => v.id === 'villager-3')?.activeTask).toMatchObject({
      kind: 'tend-plot',
      phase: 'tending',
      workTicksElapsed: 0,
    });

    // Stopping tending enters returning-to-route and round-trips cleanly
    const stopped = stopTendPlotTask(afterHarvest, 'villager-3');
    expect(stopped.ok).toBe(true);
    if (!stopped.ok) return;
    expect(stopped.state.villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'returning-to-route',
    );
    expect(stopped.state.villagers.find((v) => v.id === 'villager-3')?.returnState?.taskKind).toBe(
      'tend-plot',
    );

    const returningSave = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(map, stopped.state, '2026-12-14T06:02:00.000Z'),
      ),
    ) as unknown;
    const hydratedReturning = validateAndHydrateVillageSave(map, returningSave, options);
    expect(hydratedReturning.ok).toBe(true);
    if (!hydratedReturning.ok) return;
    expect(hydratedReturning.state).toEqual(stopped.state);
    expect(advanceVillageTicks(hydratedReturning.state, 20)).toEqual(
      advanceVillageTicks(stopped.state, 20),
    );
  });

  it('migrates version 1 saves preserving resources, buildings, construction, and villager tasks while initializing food to 0', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 35,
      workTicksRequired: 40,
      stoneWorkTicksRequired: 4,
      constructionWorkTicksRequired: 120,
      initialWater: 2,
      initialStone: 8,
    };

    let state = createVillageSimulation(map, options);
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    for (let i = 0; i < 600; i += 1) {
      state = advanceVillageTicks(state, 1);
      if (
        state.completedBuildings === 1 &&
        state.villagers.find((v) => v.id === 'villager-2')?.activity === 'walking-route'
      ) {
        break;
      }
    }
    state = placeVillageBuildingAt(map, state, { col: 1, row: 1 }).state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-1',
      'placeholder-building-2',
    ).state;
    state = assignGatherStoneTask(map, state, 'villager-3').state;
    for (let i = 0; i < 300; i += 1) {
      state = advanceVillageTicks(state, 1);
      if (state.villagers.find((v) => v.id === 'villager-1')?.activity === 'constructing') {
        break;
      }
    }
    state = advanceVillageTicks(state, 5);
    state = assignGatherWaterTask(map, state, 'villager-2').state;
    state = advanceVillageTicks(state, 3);

    const v3Payload = serializeVillageSimulation(map, state, '2026-12-13T17:15:00.000Z');
    const legacyV1Payload: Record<string, unknown> = {
      schemaVersion: 1,
      savedAt: v3Payload.savedAt,
      mapId: v3Payload.mapId,
      mapSize: v3Payload.mapSize,
      resources: {
        water: v3Payload.resources.water,
        stone: v3Payload.resources.stone,
      },
      completedWaterTasks: v3Payload.completedWaterTasks,
      completedStoneTasks: v3Payload.completedStoneTasks,
      completedBuildings: v3Payload.completedBuildings,
      nextBuildingNumber: v3Payload.nextBuildingNumber,
      placedBuildings: v3Payload.placedBuildings,
      villagers: stripWorkSubTick(v3Payload.villagers),
    };

    const migrated = validateAndHydrateVillageSave(map, legacyV1Payload, options);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.migratedFromVersion).toBe(1);
    expect(migrated.save.schemaVersion).toBe(8);
    expect(migrated.state.firstChapter.mode).toBe('active');
    expect(migrated.state.firstChapter.villagerSelected).toBe(true);
    expect(migrated.state.resources).toEqual({
      water: v3Payload.resources.water,
      stone: v3Payload.resources.stone,
      food: 0,
    });
    expect(migrated.state.completedFoodTasks).toBe(0);
    expect(migrated.state.dayCycle.day).toBe(1);
    expect(migrated.state.dayCycle.phase).toBe('morning');
    expect(migrated.state.dayCycle.lastUpkeep).toBeNull();
    expect(migrated.state.completedWaterTasks).toBe(v3Payload.completedWaterTasks);
    expect(migrated.state.completedStoneTasks).toBe(v3Payload.completedStoneTasks);
    expect(migrated.state.completedBuildings).toBe(1);
    expect(migrated.state.buildingPlacement.placedBuildings).toEqual(
      state.buildingPlacement.placedBuildings,
    );
    expect(migrated.state.villagers).toEqual(state.villagers);

    // Rejects v1 save claiming v2-only food fields or tending activities
    const badV1FoodField = {
      ...legacyV1Payload,
      resources: { water: 1, stone: 1, food: 3 },
    };
    expect(validateAndHydrateVillageSave(map, badV1FoodField)).toMatchObject({
      ok: false,
      code: 'invalid-resources',
    });

    const badV1Tending = {
      ...legacyV1Payload,
      villagers: [
        { ...v3Payload.villagers[0], activity: 'tending-plot' },
        v3Payload.villagers[1],
        v3Payload.villagers[2],
      ],
    };
    expect(validateAndHydrateVillageSave(map, badV1Tending)).toMatchObject({
      ok: false,
      code: 'invalid-villagers',
    });

    // Rejects duplicate food work spot occupancy across two villagers in v3
    const duplicatePlotSave = {
      ...v3Payload,
      villagers: [
        {
          ...v3Payload.villagers[0],
          activity: 'tending-plot',
          activeTask: {
            kind: 'tend-plot',
            targetPropId: 'growing-plot',
            targetCell: { col: 5, row: 13 },
            workCell: { col: 6, row: 13 },
            route: [
              { col: 7, row: 13 },
              { col: 6, row: 13 },
            ],
            routeIndex: 1,
            segmentTick: 0,
            phase: 'tending',
            workTicksElapsed: 1,
            workTicksRequired: 10,
            returnRoute: [
              { col: 6, row: 13 },
              { col: 7, row: 13 },
            ],
            resumeRouteIndex: 3,
          },
          returnState: null,
        },
        {
          ...v3Payload.villagers[1],
          activity: 'moving-to-plot',
          activeTask: {
            kind: 'tend-plot',
            targetPropId: 'growing-plot',
            targetCell: { col: 5, row: 13 },
            workCell: { col: 6, row: 13 },
            route: [
              { col: 7, row: 13 },
              { col: 6, row: 13 },
            ],
            routeIndex: 0,
            segmentTick: 0,
            phase: 'moving-to-plot',
            workTicksElapsed: 0,
            workTicksRequired: 10,
            returnRoute: [
              { col: 6, row: 13 },
              { col: 7, row: 13 },
            ],
            resumeRouteIndex: 4,
          },
          returnState: null,
        },
        {
          ...v3Payload.villagers[2],
          activity: 'walking-route',
          activeTask: null,
          returnState: null,
        },
      ],
    };
    expect(validateAndHydrateVillageSave(map, duplicatePlotSave)).toMatchObject({
      ok: false,
      code: 'inconsistent-state',
    });
  });

  it('migrates version 1 saves whose valid buildings overlap (5, 13) or (6, 13), relocating the growing plot and round-tripping stably as v2', () => {
    const map = createSampleMap();
    const v1Map = withoutMapProp(map, FOOD_PLOT_PROP_ID);
    const options = {
      ticksPerCell: 35,
      workTicksRequired: 4,
      stoneWorkTicksRequired: 4,
      foodWorkTicksRequired: 10,
      constructionWorkTicksRequired: 20,
      initialWater: 3,
      initialStone: 9,
    };

    // Build a valid v1 village where a completed 2x2 structure at (5, 12) covers both (5, 13) and (6, 13)
    const baseSim = createVillageSimulation(map, options);
    const v1PlacementContext = {
      ...baseSim,
      foodWorkCell: { col: 15, row: 3 },
      villagers: baseSim.villagers.map((entry) => ({
        ...entry,
        foodWorkConnector: null,
      })),
    };
    const site512 = placeBuildingAt(v1Map, v1PlacementContext, { col: 5, row: 12 });
    expect(site512.ok).toBe(true);
    if (!site512.ok) return;

    let v1Sim: VillageSimulationState = {
      ...baseSim,
      resources: {
        water: 3,
        stone: 6,
        food: 0,
      },
      completedWaterTasks: 3,
      completedBuildings: 1,
      buildingPlacement: {
        ...site512.placementState,
        placedBuildings: [
          {
            ...site512.building,
            status: 'completed' as const,
            workTicksCompleted: site512.building.workTicksRequired,
          },
        ],
      },
    };

    const site11 = placeBuildingAt(v1Map, v1Sim, { col: 1, row: 1 });
    expect(site11.ok).toBe(true);
    if (!site11.ok) return;
    v1Sim = {
      ...v1Sim,
      resources: { ...v1Sim.resources, stone: 3 },
      buildingPlacement: site11.placementState,
    };

    v1Sim = assignConstructBuildingTask(
      v1Map,
      v1Sim,
      'villager-1',
      site11.building.id,
    ).state;
    v1Sim = assignGatherWaterTask(v1Map, v1Sim, 'villager-2').state;
    v1Sim = assignGatherStoneTask(v1Map, v1Sim, 'villager-3').state;
    v1Sim = advanceVillageTicks(v1Sim, 5);

    const serializedV1Source = serializeVillageSimulation(
      map,
      v1Sim,
      '2026-12-13T18:30:00.000Z',
    );
    const v1Payload = {
      schemaVersion: 1,
      savedAt: serializedV1Source.savedAt,
      mapId: serializedV1Source.mapId,
      mapSize: serializedV1Source.mapSize,
      resources: {
        water: serializedV1Source.resources.water,
        stone: serializedV1Source.resources.stone,
      },
      completedWaterTasks: serializedV1Source.completedWaterTasks,
      completedStoneTasks: serializedV1Source.completedStoneTasks,
      completedBuildings: serializedV1Source.completedBuildings,
      nextBuildingNumber: serializedV1Source.nextBuildingNumber,
      placedBuildings: serializedV1Source.placedBuildings,
      villagers: stripWorkSubTick(serializedV1Source.villagers),
    };

    const migrated = validateAndHydrateVillageSave(map, v1Payload, options);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.migratedFromVersion).toBe(1);
    expect(migrated.state.resources).toEqual({ water: 3, stone: 3, food: 0 });
    expect(migrated.state.completedBuildings).toBe(1);
    expect(migrated.state.buildingPlacement.placedBuildings).toEqual(
      v1Sim.buildingPlacement.placedBuildings.map((b) =>
        b.status === 'completed'
          ? { ...b, completedSequence: 1 }
          : b,
      ),
    );
    expect(migrated.state.foodPlotCell).toEqual({ col: 10, row: 13 });
    expect(migrated.state.foodWorkCell).toEqual({ col: 9, row: 13 });
    expect(migrated.save.foodPlot).toEqual({
      cell: { col: 10, row: 13 },
      workCell: { col: 9, row: 13 },
    });

    // Preserves villager progress & routes verbatim while keeping relocated plot reachable
    const relocatedMap = withGrowingPlotAt(map, migrated.state.foodPlotCell);
    const migratedFootprints = migrated.state.buildingPlacement.placedBuildings.map(
      (b) => b.footprint,
    );
    for (const v of migrated.state.villagers) {
      const orig = getVillagerById(v1Sim, v.id)!;
      expect(v.activity).toBe(orig.activity);
      expect(v.activeTask).toEqual(orig.activeTask);
      expect(v.villager).toEqual(orig.villager);
      const plotRoute = findShortestWalkableRoute(
        relocatedMap,
        v.villager.route[0],
        migrated.state.foodWorkCell,
        { blockedFootprints: migratedFootprints },
      );
      expect(plotRoute).not.toBeNull();
      expect(validateWalkablePath(relocatedMap, plotRoute!)).toEqual({ valid: true });
    }

    // Subsequent v2 save/load round-trip preserves exact migrated state and plot placement
    const v2SavedOnce = serializeVillageSimulation(
      map,
      migrated.state,
      '2026-12-14T09:00:00.000Z',
    );
    const v2Reloaded = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(v2SavedOnce)) as unknown,
      options,
    );
    expect(v2Reloaded.ok).toBe(true);
    if (!v2Reloaded.ok) return;
    expect(v2Reloaded.migratedFromVersion).toBeNull();
    expect(v2Reloaded.state).toEqual(migrated.state);

    // New placement overlaps with the relocated plot/work cell are rejected
    expect(
      evaluateBuildingPlacement(map, v2Reloaded.state, { col: 9, row: 13 }).reasons,
    ).toContain('food-work-position');
    expect(
      evaluateBuildingPlacement(map, v2Reloaded.state, { col: 10, row: 12 }).reasons,
    ).toContain('occupied-prop');

    // Finish active tasks, switch villager-3 to tend the relocated plot mid-way, save, reload, and harvest +2 food
    let progressed = advanceVillageTicks(v2Reloaded.state, 600);
    expect(getVillagerById(progressed, 'villager-3')?.activity).toBe('gathering-stone');
    expect(progressed.completedBuildings).toBe(2);

    const assignedFood = assignTendPlotTask(map, progressed, 'villager-3');
    expect(assignedFood.ok).toBe(true);
    if (!assignedFood.ok) return;
    progressed = assignedFood.state;
    for (let i = 0; i < 800; i += 1) {
      progressed = advanceVillageTicks(progressed, 1);
      const v3 = getVillagerById(progressed, 'villager-3')!;
      if (
        v3.activity === 'tending-plot' &&
        v3.activeTask?.kind === 'tend-plot' &&
        v3.activeTask.workTicksElapsed === 5
      ) {
        break;
      }
    }
    expect(getVillagerById(progressed, 'villager-3')?.activity).toBe('tending-plot');

    const midTendV2 = serializeVillageSimulation(
      map,
      progressed,
      '2026-12-14T09:05:00.000Z',
    );
    const midTendReloaded = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(midTendV2)) as unknown,
      options,
    );
    expect(midTendReloaded.ok).toBe(true);
    if (!midTendReloaded.ok) return;
    expect(midTendReloaded.state).toEqual(progressed);

    const harvested = advanceVillageTicks(midTendReloaded.state, 5);
    expect(harvested.resources.food).toBe(DEFAULT_FOOD_HARVEST_YIELD);
    expect(harvested.completedFoodTasks).toBe(1);
  });

  it('falls back to upper-east (15, 2) when lower-terrace candidates are all blocked in a v1 save', () => {
    const map = createSampleMap();
    const v1Map = withoutMapProp(map, FOOD_PLOT_PROP_ID);
    const options = {
      ticksPerCell: 2,
      foodWorkTicksRequired: 6,
      initialStone: 3,
    };

    const seed = createVillageSimulation(map, options);
    const v1ContextBase = {
      ...seed,
      foodWorkCell: { col: 15, row: 3 },
      villagers: seed.villagers.map((entry) => ({
        ...entry,
        foodWorkConnector: null,
      })),
    };

    let placementState = v1ContextBase.buildingPlacement;
    for (const origin of [
      { col: 5, row: 12 },
      { col: 9, row: 12 },
      { col: 9, row: 14 },
    ]) {
      const placed = placeBuildingAt(
        v1Map,
        { ...v1ContextBase, buildingPlacement: placementState },
        origin,
      );
      expect(placed.ok).toBe(true);
      if (!placed.ok) return;
      placementState = {
        ...placed.placementState,
        placedBuildings: placed.placementState.placedBuildings.map((b) => ({
          ...b,
          status: 'completed' as const,
          workTicksCompleted: b.workTicksRequired,
        })),
      };
    }

    const v2Base = serializeVillageSimulation(map, {
      ...seed,
      completedBuildings: 3,
      buildingPlacement: placementState,
    });
    const packedV1 = {
      schemaVersion: 1,
      savedAt: '2026-12-13T18:45:00.000Z',
      mapId: VILLAGE_SAVE_MAP_ID,
      mapSize: v2Base.mapSize,
      resources: { water: 0, stone: 6 },
      completedWaterTasks: 0,
      completedStoneTasks: 6,
      completedBuildings: 3,
      nextBuildingNumber: placementState.nextBuildingNumber,
      placedBuildings: v2Base.placedBuildings,
      villagers: stripWorkSubTick(v2Base.villagers),
    };

    const migrated = validateAndHydrateVillageSave(map, packedV1, options);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.state.foodPlotCell).toEqual({ col: 15, row: 2 });
    expect(migrated.state.foodWorkCell).toEqual({ col: 15, row: 3 });

    const roundTrip = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(serializeVillageSimulation(map, migrated.state))) as unknown,
      options,
    );
    expect(roundTrip.ok).toBe(true);
    if (!roundTrip.ok) return;
    expect(roundTrip.state).toEqual(migrated.state);

    const assigned = assignTendPlotTask(
      map,
      { ...roundTrip.state, resources: { ...roundTrip.state.resources, water: 5 } },
      'villager-2',
    );
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    const finished = advanceVillageTicks(assigned.state, 60);
    expect(finished.completedFoodTasks).toBeGreaterThanOrEqual(1);
    expect(finished.resources.food).toBe(
      finished.completedFoodTasks * DEFAULT_FOOD_HARVEST_YIELD,
    );
  });

  it('preserves a v1 construction site and builder targeting (5, 13) or (6, 13)', () => {
    const map = createSampleMap();
    const v1Map = withoutMapProp(map, FOOD_PLOT_PROP_ID);
    const options = {
      ticksPerCell: 2,
      constructionWorkTicksRequired: 20,
      initialStone: 3,
    };

    const base = createVillageSimulation(map, options);
    // Block East/South edges so only a v1 work cell on row 13 is used, or represent an unfinished v1 site whose workCell is (5, 13)
    const v1Site = {
      id: 'placeholder-building-1',
      kind: 'placeholder-structure' as const,
      footprint: { col: 5, row: 14, cols: 2, rows: 2 },
      status: 'under-construction' as const,
      stoneCost: 3,
      workCell: { col: 5, row: 13 },
      workTargetCell: { col: 5, row: 14 },
      workTicksCompleted: 4,
      workTicksRequired: options.constructionWorkTicksRequired,
    };
    const v1Save = {
      schemaVersion: 1,
      savedAt: '2026-12-13T18:50:00.000Z',
      mapId: VILLAGE_SAVE_MAP_ID,
      mapSize: map.size,
      resources: { water: 0, stone: 0 },
      completedWaterTasks: 0,
      completedStoneTasks: 0,
      completedBuildings: 0,
      nextBuildingNumber: 2,
      placedBuildings: [v1Site],
      villagers: base.villagers.map((entry) =>
        entry.id === 'villager-3'
          ? {
              id: entry.id,
              routeIndex: 1,
              segmentTick: 0,
              tickCount: 20,
              activity: 'constructing' as const,
              activeTask: {
                kind: 'construct-building' as const,
                buildingId: 'placeholder-building-1',
                targetCell: { col: 5, row: 14 },
                workCell: { col: 5, row: 13 },
                route: [
                  { col: 7, row: 10 },
                  { col: 7, row: 11 },
                  { col: 7, row: 12 },
                  { col: 7, row: 13 },
                  { col: 6, row: 13 },
                  { col: 5, row: 13 },
                ],
                routeIndex: 5,
                segmentTick: 0,
                connectorStartIndexInRoute: 0,
                phase: 'constructing' as const,
                returnRoute: [
                  { col: 5, row: 13 },
                  { col: 6, row: 13 },
                  { col: 7, row: 13 },
                  { col: 7, row: 12 },
                  { col: 7, row: 11 },
                  { col: 7, row: 10 },
                ],
                resumeRouteIndex: 1,
              },
              returnState: null,
            }
          : {
              id: entry.id,
              routeIndex: entry.villager.routeIndex,
              segmentTick: entry.villager.segmentTick,
              tickCount: entry.villager.tickCount,
              activity: entry.activity,
              activeTask: null,
              returnState: null,
            },
      ),
    };

    const migrated = validateAndHydrateVillageSave(map, v1Save, options);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.state.buildingPlacement.placedBuildings[0].workCell).toEqual({
      col: 5,
      row: 13,
    });
    expect(migrated.state.buildingPlacement.placedBuildings[0].workTicksCompleted).toBe(4);
    expect(getVillagerById(migrated.state, 'villager-3')?.activity).toBe('constructing');
    expect(migrated.state.foodPlotCell).toEqual({ col: 10, row: 13 });
    expect(migrated.state.foodWorkCell).toEqual({ col: 9, row: 13 });

    const v2RoundTrip = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(serializeVillageSimulation(map, migrated.state))) as unknown,
      options,
    );
    expect(v2RoundTrip.ok).toBe(true);
    if (!v2RoundTrip.ok) return;
    expect(v2RoundTrip.state).toEqual(migrated.state);

    const built = advanceVillageTicks(v2RoundTrip.state, 80);
    expect(built.completedBuildings).toBe(1);
    void v1Map;
  });

  it('migrates every valid v1 buildable 2x2 origin without data loss and round-trips stably as v2', () => {
    const map = createSampleMap();
    const v1Map = withoutMapProp(map, FOOD_PLOT_PROP_ID);
    const base = createVillageSimulation(map, { initialStone: 3 });
    const v1Context = {
      ...base,
      foodWorkCell: { col: 15, row: 3 },
      villagers: base.villagers.map((entry) => ({
        ...entry,
        foodWorkConnector: null,
      })),
    };

    let validV1OriginsCount = 0;
    for (let row = 0; row < map.size.rows - 1; row += 1) {
      for (let col = 0; col < map.size.cols - 1; col += 1) {
        const placed = placeBuildingAt(v1Map, v1Context, { col, row });
        if (!placed.ok) continue;
        validV1OriginsCount += 1;

        const v1Payload = {
          schemaVersion: 1,
          savedAt: '2026-12-13T18:55:00.000Z',
          mapId: VILLAGE_SAVE_MAP_ID,
          mapSize: map.size,
          resources: { water: 1, stone: 2 },
          completedWaterTasks: 1,
          completedStoneTasks: 2,
          completedBuildings: 0,
          nextBuildingNumber: placed.placementState.nextBuildingNumber,
          placedBuildings: [
            {
              id: placed.building.id,
              kind: placed.building.kind,
              footprint: placed.building.footprint,
              status: placed.building.status,
              stoneCost: placed.building.stoneCost,
              workCell: placed.building.workCell,
              workTargetCell: placed.building.workTargetCell,
              workTicksCompleted: 0,
              workTicksRequired: placed.building.workTicksRequired,
            },
          ],
          villagers: base.villagers.map((entry) => ({
            id: entry.id,
            routeIndex: entry.villager.routeIndex,
            segmentTick: entry.villager.segmentTick,
            tickCount: entry.villager.tickCount,
            activity: entry.activity,
            activeTask: null,
            returnState: null,
          })),
        };

        const migrated = validateAndHydrateVillageSave(map, v1Payload);
        expect(migrated.ok).toBe(true);
        if (!migrated.ok) continue;

        const effectiveMap = withGrowingPlotAt(map, migrated.state.foodPlotCell);
        expect(
          isFoodPlotAdjacentWorkCell(
            effectiveMap,
            migrated.state.foodPlotCell,
            migrated.state.foodWorkCell,
          ),
        ).toBe(true);
        for (const villager of migrated.state.villagers) {
          const plotRoute = findShortestWalkableRoute(
            effectiveMap,
            villager.villager.route[0],
            migrated.state.foodWorkCell,
            {
              blockedFootprints: migrated.state.buildingPlacement.placedBuildings.map(
                (b) => b.footprint,
              ),
            },
          );
          expect(plotRoute).not.toBeNull();
          expect(validateWalkablePath(effectiveMap, plotRoute!)).toEqual({
            valid: true,
          });
        }

        const roundTrip = validateAndHydrateVillageSave(
          map,
          JSON.parse(
            JSON.stringify(serializeVillageSimulation(map, migrated.state)),
          ) as unknown,
        );
        expect(roundTrip.ok).toBe(true);
        if (!roundTrip.ok) continue;
        expect(roundTrip.state).toEqual(migrated.state);
      }
    }

    expect(validV1OriginsCount).toBe(68);
  });

  it('rejects invalid foodPlot metadata in v1 and v2 saves', () => {
    const map = createSampleMap();
    const base = createVillageSimulation(map, { initialStone: 3 });
    const placed = placeVillageBuildingAt(map, base, { col: 9, row: 12 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;

    const v2Save = serializeVillageSimulation(map, placed.state);
    const v1WithFoodPlot = {
      schemaVersion: 1,
      savedAt: v2Save.savedAt,
      mapId: v2Save.mapId,
      mapSize: v2Save.mapSize,
      resources: { water: 0, stone: 0 },
      completedWaterTasks: 0,
      completedStoneTasks: 0,
      completedBuildings: 0,
      nextBuildingNumber: v2Save.nextBuildingNumber,
      foodPlot: { cell: { col: 15, row: 2 }, workCell: { col: 15, row: 3 } },
      placedBuildings: [],
      villagers: stripWorkSubTick(v2Save.villagers),
    };
    expect(validateAndHydrateVillageSave(map, v1WithFoodPlot)).toMatchObject({
      ok: false,
      code: 'inconsistent-state',
    });

    expect(
      validateAndHydrateVillageSave(map, {
        ...v2Save,
        foodPlot: { cell: { col: 7, row: 13 }, workCell: { col: 6, row: 13 } },
      }),
    ).toMatchObject({
      ok: false,
      code: 'inconsistent-state',
    });

    expect(
      validateAndHydrateVillageSave(map, {
        ...v2Save,
        foodPlot: { cell: { col: 15, row: 2 }, workCell: { col: 15, row: 1 } },
        placedBuildings: v2Save.placedBuildings,
      }).ok,
    ).toBe(true);

    expect(
      validateAndHydrateVillageSave(map, {
        ...v2Save,
        foodPlot: { cell: { col: 10, row: 12 }, workCell: { col: 9, row: 12 } },
      }),
    ).toMatchObject({
      ok: false,
      code: 'invalid-buildings',
    });

    // Keeps unused import satisfied if needed
    expect(DEFAULT_FOOD_WORK_CELL).toEqual({ col: 6, row: 13 });
  });

  it('round-trips dayCycle state across phases and upkeep shortage/met reports, migrates v2 saves to v3, and validates dayCycle invariants', () => {
    const map = createSampleMap();
    const options = {
      ticksPerDay: 20,
      ticksPerCell: 35,
      foodWorkTicksRequired: 6,
      initialFood: 5,
    };

    // Advance into Day 2 Evening (upkeep met: 5 - 3 = 2)
    let state = createVillageSimulation(map, { ...options, initialWater: 10 });
    state = assignTendPlotTask(map, state, 'villager-3').state;
    state = advanceVillageTicks(state, 31); // Day 2, tickInDay = 11 (evening)
    expect(state.dayCycle.day).toBe(2);
    expect(state.dayCycle.phase).toBe('evening');
    expect(state.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 3,
      shortage: 0,
      remainingFood: state.dayCycle.lastUpkeep!.remainingFood,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: state.dayCycle.lastUpkeep!.remainingWater,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });

    const v3Saved = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, state, '2026-12-14T11:00:00.000Z')),
    ) as unknown;
    const v3Hydrated = validateAndHydrateVillageSave(map, v3Saved, options);
    expect(v3Hydrated.ok).toBe(true);
    if (!v3Hydrated.ok) return;
    expect(v3Hydrated.migratedFromVersion).toBeNull();
    expect(v3Hydrated.state).toEqual(state);
    expect(advanceVillageTicks(v3Hydrated.state, 15)).toEqual(
      advanceVillageTicks(state, 15),
    );

    // Round-trip shortage state (Day 2 with food: 0, shortage: 2)
    let shortageState = createVillageSimulation(map, {
      ticksPerDay: 8,
      initialFood: 1,
    });
    shortageState = advanceVillageTicks(shortageState, 11); // Day 2, tickInDay = 3 (midday)
    expect(shortageState.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 3,
      consumed: 1,
      shortage: 2,
      remainingFood: 0,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 0,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });
    const shortageHydrated = validateAndHydrateVillageSave(
      map,
      JSON.parse(
        JSON.stringify(serializeVillageSimulation(map, shortageState)),
      ) as unknown,
      { ticksPerDay: 8 },
    );
    expect(shortageHydrated.ok).toBe(true);
    if (!shortageHydrated.ok) return;
    expect(shortageHydrated.state).toEqual(shortageState);

    // Also round-trip stopTendPlotTask while moving-to-plot
    let midWalkTend = createVillageSimulation(map, { ticksPerCell: 4 });
    midWalkTend = assignTendPlotTask(map, midWalkTend, 'villager-3').state;
    midWalkTend = advanceVillageTicks(midWalkTend, 5);
    const stoppedMidWalk = stopTendPlotTask(midWalkTend, 'villager-3');
    expect(stoppedMidWalk.ok).toBe(true);
    if (!stoppedMidWalk.ok) return;
    const midWalkHydrated = validateAndHydrateVillageSave(
      map,
      JSON.parse(
        JSON.stringify(serializeVillageSimulation(map, stoppedMidWalk.state)),
      ) as unknown,
      { ticksPerCell: 4 },
    );
    expect(midWalkHydrated.ok).toBe(true);
    if (!midWalkHydrated.ok) return;
    expect(midWalkHydrated.state).toEqual(stoppedMidWalk.state);

    // Migrate a schema v2 save preserving food, completedFoodTasks, relocated foodPlot, and active tending progress
    const v3Template = serializeVillageSimulation(map, state, '2026-12-14T11:05:00.000Z');
    const legacyV2Payload: Record<string, unknown> = {
      schemaVersion: 2,
      savedAt: v3Template.savedAt,
      mapId: v3Template.mapId,
      mapSize: v3Template.mapSize,
      resources: v3Template.resources,
      completedWaterTasks: v3Template.completedWaterTasks,
      completedStoneTasks: v3Template.completedStoneTasks,
      completedFoodTasks: v3Template.completedFoodTasks,
      completedBuildings: v3Template.completedBuildings,
      nextBuildingNumber: v3Template.nextBuildingNumber,
      placedBuildings: v3Template.placedBuildings,
      villagers: stripWorkSubTick(v3Template.villagers),
    };
    const migratedV2 = validateAndHydrateVillageSave(map, legacyV2Payload, options);
    expect(migratedV2.ok).toBe(true);
    if (!migratedV2.ok) return;
    expect(migratedV2.migratedFromVersion).toBe(2);
    expect(migratedV2.save.schemaVersion).toBe(8);
    expect(migratedV2.state.resources).toEqual(v3Template.resources);
    expect(migratedV2.state.completedFoodTasks).toBe(v3Template.completedFoodTasks);
    expect(migratedV2.state.villagers).toEqual(state.villagers);
    expect(migratedV2.state.dayCycle).toEqual({
      day: 1,
      tickInDay: 0,
      ticksPerDay: options.ticksPerDay,
      phase: 'morning',
      foodPerVillagerPerDay: 1,
      waterPerVillagerPerDay: 1,
      isTired: false,
      lastUpkeep: null,
    });

    // Reject invalid dayCycle payloads
    const invalidDayCycleCases: Array<{ label: string; payload: unknown }> = [
      {
        label: 'day 0',
        payload: {
          ...v3Template,
          dayCycle: { ...v3Template.dayCycle, day: 0, lastUpkeep: null },
        },
      },
      {
        label: 'tickInDay >= ticksPerDay',
        payload: {
          ...v3Template,
          dayCycle: {
            ...v3Template.dayCycle,
            tickInDay: v3Template.dayCycle.ticksPerDay,
          },
        },
      },
      {
        label: 'ticksPerDay < 4',
        payload: {
          ...v3Template,
          dayCycle: { day: 1, tickInDay: 0, ticksPerDay: 3, lastUpkeep: null },
        },
      },
      {
        label: 'Day 1 with non-null lastUpkeep',
        payload: {
          ...v3Template,
          dayCycle: {
            day: 1,
            tickInDay: 0,
            ticksPerDay: 20,
            lastUpkeep: { day: 1, required: 3, consumed: 3, shortage: 0, remainingFood: 0 },
          },
        },
      },
      {
        label: 'Day 2 with null lastUpkeep',
        payload: {
          ...v3Template,
          dayCycle: { day: 2, tickInDay: 0, ticksPerDay: 20, lastUpkeep: null },
        },
      },
      {
        label: 'consumed + shortage !== required',
        payload: {
          ...v3Template,
          dayCycle: {
            day: 2,
            tickInDay: 0,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 3, consumed: 1, shortage: 1, remainingFood: 0 },
          },
        },
      },
      {
        label: 'lastUpkeep.required inconsistent with villager count',
        payload: {
          ...v3Template,
          resources: { ...v3Template.resources, food: 5 },
          dayCycle: {
            day: 2,
            tickInDay: 5,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 100, consumed: 100, shortage: 0, remainingFood: 5 },
          },
        },
      },
      {
        label: 'lastUpkeep.consumed exceeds expectedDailyRequired',
        payload: {
          ...v3Template,
          resources: { ...v3Template.resources, food: 5 },
          dayCycle: {
            day: 2,
            tickInDay: 5,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 3, consumed: 4, shortage: 0, remainingFood: 5 },
          },
        },
      },
      {
        label: 'lastUpkeep.shortage > 0 with non-zero remainingFood',
        payload: {
          ...v3Template,
          resources: { ...v3Template.resources, food: 1 },
          dayCycle: {
            day: 2,
            tickInDay: 5,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 3, consumed: 1, shortage: 2, remainingFood: 1 },
          },
        },
      },
      {
        label: 'resources.food less than lastUpkeep.remainingFood',
        payload: {
          ...v3Template,
          resources: { ...v3Template.resources, food: 2 },
          dayCycle: {
            day: 2,
            tickInDay: 5,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 3, consumed: 3, shortage: 0, remainingFood: 5 },
          },
        },
      },
      {
        label: 'tickInDay === 0 with resources.food !== lastUpkeep.remainingFood',
        payload: {
          ...v3Template,
          resources: { ...v3Template.resources, food: 4 },
          dayCycle: {
            day: 2,
            tickInDay: 0,
            ticksPerDay: 20,
            lastUpkeep: { day: 2, required: 3, consumed: 3, shortage: 0, remainingFood: 2 },
          },
        },
      },
      {
        label: 'v2 save with dayCycle present',
        payload: {
          ...legacyV2Payload,
          dayCycle: v3Template.dayCycle,
        },
      },
    ];

    for (const bad of invalidDayCycleCases) {
      const res = validateAndHydrateVillageSave(map, bad.payload, options);
      expect(res.ok, bad.label).toBe(false);
      if (!res.ok) {
        expect(res.code, bad.label).toBe('invalid-day-cycle');
      }
    }

    // Validate against custom foodPerVillagerPerDay option (3 villagers * 2 = 6)
    const customRateOptions = {
      ticksPerDay: 20,
      foodPerVillagerPerDay: 2,
      initialFood: 8,
    };
    const customRateDay2 = advanceVillageTicks(
      createVillageSimulation(map, customRateOptions),
      20,
    );
    expect(customRateDay2.dayCycle.day).toBe(2);
    expect(customRateDay2.dayCycle.tickInDay).toBe(0);
    expect(customRateDay2.dayCycle.lastUpkeep).toEqual({
      day: 2,
      villagersFed: 3,
      required: 6,
      consumed: 6,
      shortage: 0,
      remainingFood: 2,
      waterRequired: 0,
      waterConsumed: 0,
      waterShortage: 0,
      cisternWaterAdded: 0,
      remainingWater: 0,
      arrivedFamilyHouseId: null,
      arrivedVillagerIds: [],
    });
    const customRateSaved = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, customRateDay2)),
    ) as Record<string, unknown>;
    const customRateHydrated = validateAndHydrateVillageSave(
      map,
      customRateSaved,
      customRateOptions,
    );
    expect(customRateHydrated.ok).toBe(true);
    if (customRateHydrated.ok) {
      expect(customRateHydrated.state).toEqual(customRateDay2);
    }

    const mismatchedCustomRate = {
      ...customRateSaved,
      dayCycle: {
        ...(customRateSaved.dayCycle as Record<string, unknown>),
        lastUpkeep: {
          day: 2,
          required: 3,
          consumed: 3,
          shortage: 0,
          remainingFood: 2,
        },
      },
    };
    const mismatchedCustomRes = validateAndHydrateVillageSave(
      map,
      mismatchedCustomRate,
      customRateOptions,
    );
    expect(mismatchedCustomRes.ok).toBe(false);
    if (!mismatchedCustomRes.ok) {
      expect(mismatchedCustomRes.code).toBe('invalid-day-cycle');
    }
  });

  it('round-trips schema v4 chapter states (active, skipped, completed), migrates v3 saves, and rejects invalid chapter payloads', () => {
    const map = createSampleMap();
    const options = {
      ticksPerCell: 2,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 140,
    };

    // 1. Active mid-chapter with villagerSelected persisted
    const selectedState = recordFirstChapterVillagerSelection(
      createVillageSimulation(map, options),
      'villager-1',
    );
    const selectedSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, selectedState)),
    ) as unknown;
    const hydratedSelected = validateAndHydrateVillageSave(map, selectedSave, options);
    expect(hydratedSelected.ok).toBe(true);
    if (!hydratedSelected.ok) return;
    expect(hydratedSelected.migratedFromVersion).toBeNull();
    expect(hydratedSelected.state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: null,
    });
    expect(summarizeVillageSave(hydratedSelected.save).chapterMode).toBe('active');

    // 2. Skipped preference preserved across round-trip
    const skippedState = skipFirstChapter(selectedState);
    const skippedSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, skippedState)),
    ) as unknown;
    const hydratedSkipped = validateAndHydrateVillageSave(map, skippedSave, options);
    expect(hydratedSkipped.ok).toBe(true);
    if (!hydratedSkipped.ok) return;
    expect(hydratedSkipped.state.firstChapter).toEqual({
      mode: 'skipped',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: null,
    });
    expect(summarizeVillageSave(hydratedSkipped.save).chapterMode).toBe('skipped');

    // 3. Completed chapter round-trip, including later sandbox day with food shortage
    let sim = createVillageSimulation(map, { ...options, initialStone: 3 });
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = placeVillageBuildingAt(map, sim, { col: 10, row: 8 }).state;
    sim = assignConstructBuildingTask(
      map,
      sim,
      'villager-2',
      'placeholder-building-1',
    ).state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;
    for (let i = 0; i < 140; i += 1) {
      sim = advanceVillageTicks(sim, 1);
    }
    expect(sim.dayCycle.day).toBe(2);
    expect(sim.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });

    // Advance into Day 3 with a food shortage in sandbox play
    sim = stopTendPlotTask(sim, 'villager-3').state;
    sim = { ...sim, resources: { ...sim.resources, food: 0 } };
    sim = advanceVillageTicks(sim, options.ticksPerDay);
    expect(sim.dayCycle.day).toBe(3);
    expect(sim.dayCycle.lastUpkeep?.shortage).toBe(3);
    expect(sim.firstChapter.mode).toBe('completed');
    expect(sim.firstChapter.completedOnDay).toBe(2);

    const completedV5 = serializeVillageSimulation(map, sim, '2026-12-15T01:00:00.000Z');
    const hydratedCompleted = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(completedV5)),
      options,
    );
    expect(hydratedCompleted.ok).toBe(true);
    if (!hydratedCompleted.ok) return;
    expect(hydratedCompleted.state).toEqual(sim);
    expect(summarizeVillageSave(hydratedCompleted.save).chapterMode).toBe('completed');

    // 3b. Active save during goal 7 preserves prerequisitesMetOnDay across v5 round-trip
    let goal7Sim = createVillageSimulation(map, { ...options, initialStone: 3, initialFood: 3 });
    goal7Sim = advanceVillageTicks(goal7Sim, goal7Sim.dayCycle.ticksPerDay - goal7Sim.dayCycle.tickInDay);
    goal7Sim = assignGatherWaterTask(map, goal7Sim, 'villager-1').state;
    goal7Sim = placeVillageBuildingAt(map, goal7Sim, { col: 10, row: 8 }).state;
    goal7Sim = assignConstructBuildingTask(map, goal7Sim, 'villager-2', 'placeholder-building-1').state;
    goal7Sim = assignTendPlotTask(map, goal7Sim, 'villager-3').state;
    for (let i = 0; i < 80 && (goal7Sim.completedWaterTasks < 1 || goal7Sim.completedFoodTasks < 1 || goal7Sim.completedBuildings < 1); i += 1) {
      goal7Sim = advanceVillageTicks(goal7Sim, 1);
    }
    goal7Sim = stopTendPlotTask(goal7Sim, 'villager-3').state;
    expect(goal7Sim.dayCycle.day).toBe(2);
    expect(goal7Sim.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });
    const goal7V5 = serializeVillageSimulation(map, goal7Sim, '2026-12-24T01:00:00.000Z');
    const hydratedGoal7 = validateAndHydrateVillageSave(
      map,
      JSON.parse(JSON.stringify(goal7V5)),
      options,
    );
    expect(hydratedGoal7.ok).toBe(true);
    if (!hydratedGoal7.ok) return;
    expect(hydratedGoal7.state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });

    // 4. Schema v4/v5 -> v7 migrations
    const legacyV4Completed = stripV7Fields({
      ...completedV5,
      schemaVersion: 4,
      dayCycle: toLegacyDayCycle(completedV5.dayCycle),
      villagers: stripWorkSubTick(completedV5.villagers),
      firstChapter: {
        mode: 'completed',
        villagerSelected: true,
        completedOnDay: 2,
      },
    });
    const migratedV4Completed = validateAndHydrateVillageSave(
      map,
      legacyV4Completed,
      options,
    );
    expect(migratedV4Completed.ok).toBe(true);
    if (!migratedV4Completed.ok) return;
    expect(migratedV4Completed.migratedFromVersion).toBe(4);
    expect(migratedV4Completed.save.schemaVersion).toBe(8);
    expect(migratedV4Completed.state.dayCycle.isTired).toBe(false);
    expect(migratedV4Completed.state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });

    const legacyV4Goal7 = stripV7Fields({
      ...goal7V5,
      schemaVersion: 4,
      dayCycle: toLegacyDayCycle(goal7V5.dayCycle),
      villagers: stripWorkSubTick(goal7V5.villagers),
      firstChapter: {
        mode: 'active',
        villagerSelected: true,
        completedOnDay: null,
      },
    });
    const migratedV4Goal7 = validateAndHydrateVillageSave(map, legacyV4Goal7, options);
    expect(migratedV4Goal7.ok).toBe(true);
    if (!migratedV4Goal7.ok) return;
    expect(migratedV4Goal7.migratedFromVersion).toBe(4);
    expect(migratedV4Goal7.save.schemaVersion).toBe(8);
    expect(migratedV4Goal7.state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 2,
    });

    // 4b. Schema v3 -> v7 migrations (shortage day uses current day; clean day stays completed)
    const legacyV3Shortage: Record<string, unknown> = stripV7Fields({
      ...completedV5,
      schemaVersion: 3,
      dayCycle: toLegacyDayCycle(completedV5.dayCycle),
      villagers: stripWorkSubTick(completedV5.villagers),
    });
    delete legacyV3Shortage.firstChapter;
    const migratedV3Shortage = validateAndHydrateVillageSave(
      map,
      legacyV3Shortage,
      options,
    );
    expect(migratedV3Shortage.ok).toBe(true);
    if (!migratedV3Shortage.ok) return;
    expect(migratedV3Shortage.migratedFromVersion).toBe(3);
    expect(migratedV3Shortage.save.schemaVersion).toBe(8);
    expect(migratedV3Shortage.state.firstChapter).toEqual({
      mode: 'active',
      villagerSelected: true,
      completedOnDay: null,
      prerequisitesMetOnDay: 3,
    });

    // Mature Day 2 clean-upkeep v3 save migrates directly to completed
    let cleanDay2 = createVillageSimulation(map, {
      ...options,
      initialStone: 3,
      initialWater: 10,
    });
    cleanDay2 = assignGatherWaterTask(map, cleanDay2, 'villager-1').state;
    cleanDay2 = placeVillageBuildingAt(map, cleanDay2, { col: 10, row: 8 }).state;
    cleanDay2 = assignConstructBuildingTask(
      map,
      cleanDay2,
      'villager-2',
      'placeholder-building-1',
    ).state;
    cleanDay2 = assignTendPlotTask(map, cleanDay2, 'villager-3').state;
    for (let i = 0; i < 139; i += 1) {
      cleanDay2 = advanceVillageTicks(cleanDay2, 1);
    }
    // Keep Day 2 meal clean (3/3) without triggering a family arrival so v3 stays at 3 villagers
    cleanDay2 = {
      ...cleanDay2,
      resources: { ...cleanDay2.resources, food: 3, water: 3 },
    };
    cleanDay2 = advanceVillageTicks(cleanDay2, 1);
    const serializedClean = serializeVillageSimulation(map, cleanDay2);
    const v3CleanPayload: Record<string, unknown> = stripV7Fields({
      ...serializedClean,
      schemaVersion: 3,
      dayCycle: toLegacyDayCycle(serializedClean.dayCycle),
      villagers: stripWorkSubTick(serializedClean.villagers),
    });
    delete v3CleanPayload.firstChapter;
    const migratedV3Clean = validateAndHydrateVillageSave(
      map,
      v3CleanPayload,
      options,
    );
    expect(migratedV3Clean.ok, migratedV3Clean.ok ? '' : migratedV3Clean.message).toBe(
      true,
    );
    if (!migratedV3Clean.ok) return;
    expect(migratedV3Clean.migratedFromVersion).toBe(3);
    expect(migratedV3Clean.state.firstChapter).toEqual({
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: 2,
      prerequisitesMetOnDay: 1,
    });

    // 5. Reject malformed or inconsistent firstChapter payloads
    const invalidChapterCases: Array<{ label: string; payload: unknown }> = [
      {
        label: 'missing firstChapter on v5',
        payload: (() => {
          const copy = { ...completedV5 } as Record<string, unknown>;
          delete copy.firstChapter;
          return copy;
        })(),
      },
      {
        label: 'invalid chapter mode',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'paused',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'non-boolean villagerSelected',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'skipped',
            villagerSelected: 'yes',
            completedOnDay: null,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'active with non-null completedOnDay',
        payload: {
          ...(selectedSave as Record<string, unknown>),
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: 2,
            prerequisitesMetOnDay: null,
          },
        },
      },
      {
        label: 'completed on Day 1',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'completed',
            villagerSelected: true,
            completedOnDay: 1,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'completedOnDay exceeds current day',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'completed',
            villagerSelected: true,
            completedOnDay: 9,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'completed without completedBuildings',
        payload: {
          ...serializeVillageSimulation(map, createVillageSimulation(map, options)),
          dayCycle: {
            day: 2,
            tickInDay: 0,
            ticksPerDay: options.ticksPerDay,
            isTired: false,
            lastUpkeep: {
              day: 2,
              villagersFed: 3,
              required: 3,
              consumed: 3,
              shortage: 0,
              remainingFood: 0,
              waterRequired: 0,
              waterConsumed: 0,
              waterShortage: 0,
              cisternWaterAdded: 0,
              remainingWater: 0,
              arrivedFamilyHouseId: null,
              arrivedVillagerIds: [],
            },
          },
          firstChapter: {
            mode: 'completed',
            villagerSelected: true,
            completedOnDay: 2,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'completed on shortage day',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'completed',
            villagerSelected: true,
            completedOnDay: 3,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'villagerSelected false despite observed task/building progress',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'skipped',
            villagerSelected: false,
            completedOnDay: null,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'active when all 7 goals are already met',
        payload: {
          ...serializeVillageSimulation(map, cleanDay2),
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'v5 with invalid non-integer prerequisitesMetOnDay',
        payload: {
          ...goal7V5,
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: 1.5,
          },
        },
      },
      {
        label: 'v5 with prerequisitesMetOnDay exceeding current day',
        payload: {
          ...goal7V5,
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: 9,
          },
        },
      },
      {
        label: 'v5 with null prerequisitesMetOnDay when goals 1 to 6 are met',
        payload: {
          ...goal7V5,
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: null,
          },
        },
      },
      {
        label: 'v5 with non-null prerequisitesMetOnDay when goals 1 to 6 are unfinished',
        payload: {
          ...(selectedSave as Record<string, unknown>),
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
            prerequisitesMetOnDay: 1,
          },
        },
      },
      {
        label: 'v5 completed with prerequisitesMetOnDay >= completedOnDay',
        payload: {
          ...completedV5,
          firstChapter: {
            mode: 'completed',
            villagerSelected: true,
            completedOnDay: 2,
            prerequisitesMetOnDay: 2,
          },
        },
      },
      {
        label: 'v5 missing prerequisitesMetOnDay',
        payload: {
          ...goal7V5,
          firstChapter: {
            mode: 'active',
            villagerSelected: true,
            completedOnDay: null,
          },
        },
      },
      {
        label: 'legacy v4 with unexpected prerequisitesMetOnDay',
        payload: {
          ...legacyV4Goal7,
          firstChapter: {
            ...(legacyV4Goal7.firstChapter as Record<string, unknown>),
            prerequisitesMetOnDay: 2,
          },
        },
      },
      {
        label: 'legacy v3 with unexpected firstChapter',
        payload: {
          ...v3CleanPayload,
          firstChapter: completedV5.firstChapter,
        },
      },
    ];

    for (const bad of invalidChapterCases) {
      const res = validateAndHydrateVillageSave(map, bad.payload, options);
      expect(res.ok, bad.label).toBe(false);
      if (!res.ok) {
        expect(res.code, bad.label).toBe('invalid-chapter');
      }
    }
  });

  it('round-trips v6 tired + workSubTick + waiting-for-water states, migrates v5 140-tick tend round cleanly, and rejects invalid v6 fields', () => {
    const map = createSampleMap();

    // 1. Tired + workSubTick: 1 + waiting-for-water round-trip (authentic Day 3 short dawn after completed Day 2)
    let tiredSim = createVillageSimulation(map, {
      ticksPerCell: 2,
      workTicksRequired: 20,
      foodWorkTicksRequired: 20,
      constructionWorkTicksRequired: 4,
      ticksPerDay: 200,
      initialWater: 10,
      initialFood: 10,
    });
    tiredSim = assignGatherWaterTask(map, tiredSim, 'villager-1').state;
    tiredSim = placeVillageBuildingAt(
      map,
      { ...tiredSim, resources: { ...tiredSim.resources, stone: 3 } },
      { col: 10, row: 8 },
    ).state;
    tiredSim = assignConstructBuildingTask(
      map,
      tiredSim,
      'villager-2',
      'placeholder-building-1',
    ).state;
    tiredSim = assignTendPlotTask(map, tiredSim, 'villager-3').state;
    for (let i = 0; i < 200; i += 1) {
      tiredSim = advanceVillageTicks(tiredSim, 1);
    }
    expect(tiredSim.dayCycle.day).toBe(2);
    expect(tiredSim.firstChapter.mode).toBe('completed');
    expect(tiredSim.dayCycle.isTired).toBe(false);

    // Stop tasks, drain stock, and cross Day 2 -> Day 3 dawn -> authentically tired
    tiredSim = stopVillagerTask(tiredSim, 'villager-1').state;
    tiredSim = stopVillagerTask(tiredSim, 'villager-3').state;
    tiredSim = { ...tiredSim, resources: { ...tiredSim.resources, water: 0, food: 0 } };
    tiredSim = advanceVillageTicks(tiredSim, 200);
    expect(tiredSim.dayCycle.day).toBe(3);
    expect(tiredSim.dayCycle.isTired).toBe(true);

    tiredSim = assignGatherStoneTask(map, tiredSim, 'villager-2').state;
    tiredSim = assignTendPlotTask(map, tiredSim, 'villager-3').state;
    // Advance until villager-2 is gathering-stone with workSubTick === 1 and villager-3 is waiting-for-water
    let guard = 0;
    while (
      (getVillagerById(tiredSim, 'villager-2')?.workSubTick !== 1 ||
        getVillagerById(tiredSim, 'villager-3')?.activity !== 'waiting-for-water') &&
      guard < 80
    ) {
      tiredSim = advanceVillageTicks(tiredSim, 1);
      guard += 1;
    }
    expect(getVillagerById(tiredSim, 'villager-2')?.workSubTick).toBe(1);
    expect(getVillagerById(tiredSim, 'villager-3')?.activity).toBe('waiting-for-water');

    const tiredV6 = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, tiredSim, '2026-12-24T06:00:00.000Z')),
    ) as Record<string, unknown>;
    const hydratedTired = validateAndHydrateVillageSave(map, tiredV6, {
      ticksPerCell: 2,
      workTicksRequired: 20,
      foodWorkTicksRequired: 20,
      constructionWorkTicksRequired: 4,
      ticksPerDay: 200,
    });
    expect(hydratedTired.ok).toBe(true);
    if (!hydratedTired.ok) return;
    expect(hydratedTired.state).toEqual(tiredSim);
    expect(summarizeVillageSave(hydratedTired.save).isTired).toBe(true);
    expect(advanceVillageTicks(hydratedTired.state, 30)).toEqual(
      advanceVillageTicks(tiredSim, 30),
    );

    // 2. Older v5 save with in-progress 140-tick tend round finishes at 140, then next round uses 300
    let legacyTend = createVillageSimulation(map, {
      ticksPerCell: 2,
      foodWorkTicksRequired: 140,
      initialWater: 2,
    });
    legacyTend = assignTendPlotTask(map, legacyTend, 'villager-3').state;
    legacyTend = advanceVillageTicks(legacyTend, 10 + 135);
    const v6Base = serializeVillageSimulation(map, legacyTend, '2026-12-24T06:05:00.000Z');
    const v5Save: Record<string, unknown> = stripV7Fields({
      ...v6Base,
      schemaVersion: 5,
      dayCycle: toLegacyDayCycle(v6Base.dayCycle),
      villagers: stripWorkSubTick(v6Base.villagers),
    });
    const migratedV5 = validateAndHydrateVillageSave(map, v5Save);
    expect(migratedV5.ok).toBe(true);
    if (!migratedV5.ok) return;
    expect(migratedV5.migratedFromVersion).toBe(5);
    expect(migratedV5.state.dayCycle.isTired).toBe(false);
    // Remaining 5 ticks complete the old 140-tick round
    const afterOldRound = advanceVillageTicks(migratedV5.state, 5);
    expect(afterOldRound.completedFoodTasks).toBe(1);
    // Next round automatically uses the new 300-tick default duration
    const nextRoundTask = getVillagerById(afterOldRound, 'villager-3')?.activeTask;
    expect(nextRoundTask?.kind).toBe('tend-plot');
    if (nextRoundTask?.kind === 'tend-plot') {
      expect(nextRoundTask.workTicksRequired).toBe(300);
    }

    // 3. Reject invalid v6 fields
    const day1Save = serializeVillageSimulation(map, createVillageSimulation(map));
    const invalidV6Cases: Array<{ readonly label: string; readonly payload: unknown }> = [
      {
        label: 'non-boolean isTired',
        payload: { ...tiredV6, dayCycle: { ...(tiredV6.dayCycle as object), isTired: 'yes' } },
      },
      {
        label: 'isTired true on Day 1',
        payload: { ...day1Save, dayCycle: { ...day1Save.dayCycle, isTired: true } },
      },
      {
        label: 'isTired false when water upkeep had shortage',
        payload: { ...tiredV6, dayCycle: { ...(tiredV6.dayCycle as object), isTired: false } },
      },
      {
        label: 'workSubTick: 1 when not tired',
        payload: {
          ...day1Save,
          villagers: day1Save.villagers.map((v, i) =>
            i === 0 ? { ...v, workSubTick: 1 } : v,
          ),
        },
      },
      {
        label: 'invalid workSubTick: 2',
        payload: {
          ...day1Save,
          villagers: day1Save.villagers.map((v, i) =>
            i === 0 ? { ...v, workSubTick: 2 } : v,
          ),
        },
      },
      {
        label: 'waiting-for-water with workTicksElapsed > 0',
        payload: {
          ...tiredV6,
          villagers: (tiredV6.villagers as Array<Record<string, unknown>>).map((v) =>
            v.id === 'villager-3'
              ? {
                  ...v,
                  activeTask: { ...(v.activeTask as object), workTicksElapsed: 3 },
                }
              : v,
          ),
        },
      },
      {
        label: 'mismatched waterConsumed + waterShortage',
        payload: {
          ...tiredV6,
          dayCycle: {
            ...(tiredV6.dayCycle as object),
            lastUpkeep: {
              ...((tiredV6.dayCycle as Record<string, unknown>).lastUpkeep as object),
              waterConsumed: 1,
              waterShortage: 1,
            },
          },
        },
      },
    ];

    for (const bad of invalidV6Cases) {
      const res = validateAndHydrateVillageSave(map, bad.payload);
      expect(res.ok, bad.label).toBe(false);
    }
  });

  it('loads a v6 save made while villagers were walking on old non-shortest routes without jumping or crossing blocked ground', () => {
    const map = createSampleMap();
    const sim = createVillageSimulation(map, { ticksPerCell: 2, workTicksRequired: 20 });
    const v6 = stripV7Fields(
      JSON.parse(
        JSON.stringify(serializeVillageSimulation(map, sim, '2026-12-24T06:10:00.000Z')),
      ) as Record<string, unknown>,
    ) as {
      villagers: Array<Record<string, unknown>>;
      [key: string]: unknown;
    };
    v6.schemaVersion = 6;
    v6.villagers = stripWorkSubTick(
      v6.villagers as Array<{ workSubTick?: 0 | 1; homeCell?: unknown }>,
    ).map((v) => ({ ...v, workSubTick: 0 })) as Array<Record<string, unknown>>;

    // Replace villager-1's route to well work spot (6, 7) with an old longer walkable detour
    // (starting at idle routeIndex 0 -> (4, 5); shortest is 5 cells, this detour is 7 cells).
    v6.firstChapter = {
      ...(v6.firstChapter as Record<string, unknown>),
      villagerSelected: true,
    };
    const detourToWell = [
      { col: 4, row: 5 },
      { col: 5, row: 5 },
      { col: 5, row: 6 },
      { col: 5, row: 7 },
      { col: 5, row: 8 },
      { col: 6, row: 8 },
      { col: 6, row: 7 },
    ];
    const detourReturnFromWell = [...detourToWell].reverse();

    v6.villagers = v6.villagers.map((v) => {
      if (v.id === 'villager-1') {
        return {
          ...v,
          routeIndex: 0,
          segmentTick: 0,
          tickCount: 5,
          activity: 'moving-to-well',
          activeTask: {
            kind: 'gather-water',
            targetPropId: 'village-well',
            targetCell: { col: 6, row: 6 },
            workCell: { col: 6, row: 7 },
            route: detourToWell,
            routeIndex: 2, // mid-walk at (5,6) -> (5,7)
            segmentTick: 1,
            phase: 'moving-to-well',
            workTicksElapsed: 0,
            workTicksRequired: 20,
            returnRoute: detourReturnFromWell,
            resumeRouteIndex: 0,
          },
          returnState: null,
        };
      }
      if (v.id === 'villager-2') {
        // Old longer walkable detour returning from stone boulder (14, 2) back to (10, 5) via row 3 -> col 8
        const detourReturnFromStone = [
          { col: 14, row: 2 },
          { col: 14, row: 3 },
          { col: 13, row: 3 },
          { col: 12, row: 3 },
          { col: 11, row: 3 },
          { col: 10, row: 3 },
          { col: 9, row: 3 },
          { col: 8, row: 3 },
          { col: 8, row: 4 },
          { col: 8, row: 5 },
          { col: 9, row: 5 },
          { col: 10, row: 5 },
        ];
        return {
          ...v,
          routeIndex: 0,
          segmentTick: 0,
          tickCount: 9,
          activity: 'returning-to-route',
          activeTask: null,
          returnState: {
            route: detourReturnFromStone,
            routeIndex: 4, // mid-walk at (11,3) -> (10,3)
            segmentTick: 1,
            resumeRouteIndex: 0,
            fromWorkCell: { col: 14, row: 2 },
            taskKind: 'gather-stone',
          },
        };
      }
      return v;
    });

    const loaded = validateAndHydrateVillageSave(map, v6, {
      ticksPerCell: 2,
      workTicksRequired: 20,
    });
    expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
    if (!loaded.ok) return;

    // Advance tick by tick and confirm no jumps (> 1 cell/step) and all cells remain walkable
    let cur = loaded.state;
    const prevPositions = new Map(
      cur.villagers.map((entry) => [entry.id, { ...entry.villager.position }]),
    );
    for (let i = 0; i < 60; i += 1) {
      cur = advanceVillageTicks(cur, 1);
      for (const entry of cur.villagers) {
        const prev = prevPositions.get(entry.id)!;
        const delta =
          Math.abs(entry.villager.position.col - prev.col) +
          Math.abs(entry.villager.position.row - prev.row);
        expect(delta).toBeLessThanOrEqual(0.5001);
        const cell = entry.villager.currentCell;
        expect(validateWalkablePath(map, [cell])).toEqual({ valid: true });
        prevPositions.set(entry.id, { ...entry.villager.position });
      }
    }
    expect(getVillagerById(cur, 'villager-1')?.activity).toBe('gathering-water');
    expect(getVillagerById(cur, 'villager-2')?.activity).toBe('walking-route');
  });

  it('loads a v6 save containing a Highland House that is already shut in on all sides', () => {
    const map = createSampleMap();
    const base = stripV7Fields(
      serializeVillageSimulation(
        map,
        createVillageSimulation(map, { initialStone: 0 }),
        '2026-12-24T06:15:00.000Z',
      ) as unknown as Record<string, unknown>,
    );
    const completedHouse = (
      id: string,
      col: number,
      row: number,
      workCell: { col: number; row: number },
      workTargetCell: { col: number; row: number },
    ) => ({
      id,
      kind: 'placeholder-structure' as const,
      footprint: { col, row, cols: 2, rows: 2 },
      status: 'completed' as const,
      stoneCost: 3,
      workCell,
      workTargetCell,
      workTicksCompleted: 150,
      workTicksRequired: 150,
    });

    // (12, 14) is enclosed on North by (12, 12), West by (10, 14), East by (14, 14), South by map edge
    const v6WithShutInHouse = {
      ...base,
      schemaVersion: 6,
      villagers: stripWorkSubTick(
        (base.villagers as Array<{ workSubTick?: 0 | 1; homeCell?: unknown }>),
      ).map((v) => ({ ...v, workSubTick: 0 })),
      firstChapter: {
        ...(base.firstChapter as Record<string, unknown>),
        villagerSelected: true,
      },
      completedBuildings: 4,
      nextBuildingNumber: 5,
      placedBuildings: [
        completedHouse(
          'placeholder-building-1',
          12,
          14,
          { col: 12, row: 13 },
          { col: 12, row: 14 },
        ),
        completedHouse(
          'placeholder-building-2',
          12,
          12,
          { col: 11, row: 12 },
          { col: 12, row: 12 },
        ),
        completedHouse(
          'placeholder-building-3',
          10,
          14,
          { col: 9, row: 14 },
          { col: 10, row: 14 },
        ),
        completedHouse(
          'placeholder-building-4',
          14,
          14,
          { col: 14, row: 13 },
          { col: 14, row: 14 },
        ),
      ],
    };

    const loaded = validateAndHydrateVillageSave(map, v6WithShutInHouse);
    expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.buildingPlacement.placedBuildings).toHaveLength(4);
    expect(loaded.state.completedBuildings).toBe(4);
    expect(
      loaded.state.buildingPlacement.placedBuildings.some(
        (b) => b.id === 'placeholder-building-1' && b.status === 'completed',
      ),
    ).toBe(true);
  });

  it('never repeats or loses a family when saving and reloading immediately before or after arrival', () => {
    const map = createSampleMap();
    const opts = {
      ticksPerCell: 1,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 200,
    };
    let sim = createVillageSimulation(map, {
      ...opts,
      initialStone: 6,
      initialFood: 10,
      initialWater: 10,
    });
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = assignGatherStoneTask(map, sim, 'villager-2').state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;
    sim = advanceVillageTicks(sim, 40, map);
    sim = stopVillagerTask(sim, 'villager-1', map).state;
    sim = stopVillagerTask(sim, 'villager-2', map).state;
    sim = stopVillagerTask(sim, 'villager-3', map).state;
    sim = placeVillageBuildingAt(map, sim, { col: 10, row: 8 }).state;
    sim = assignConstructBuildingTask(
      map,
      sim,
      'villager-2',
      'placeholder-building-1',
    ).state;
    sim = advanceVillageTicks(sim, 30, map);
    sim = {
      ...sim,
      resources: { water: 10, stone: 3, food: 10 },
    };
    sim = advanceVillageTicks(sim, 200 - sim.dayCycle.tickInDay - 1, map);
    expect(sim.villagers).toHaveLength(3);

    // Save 1 tick before dawn family arrival
    const beforeSave = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, sim, '2026-12-24T07:00:00.000Z')),
    ) as unknown;
    const beforeHydrated = validateAndHydrateVillageSave(map, beforeSave, opts);
    expect(beforeHydrated.ok).toBe(true);
    if (!beforeHydrated.ok) return;

    const afterDirect = advanceVillageTicks(sim, 1, map);
    const afterLoaded = advanceVillageTicks(beforeHydrated.state, 1, map);
    expect(afterDirect.villagers).toHaveLength(5);
    expect(afterLoaded).toEqual(afterDirect);

    // Save immediately after arrival, reload, and advance more ticks -> still 5 villagers, no repeat arrival
    const afterSave = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(map, afterDirect, '2026-12-24T07:01:00.000Z'),
      ),
    ) as unknown;
    const afterHydrated = validateAndHydrateVillageSave(map, afterSave, opts);
    expect(afterHydrated.ok).toBe(true);
    if (!afterHydrated.ok) return;
    expect(afterHydrated.state).toEqual(afterDirect);
    const nextDayDirect = advanceVillageTicks(afterDirect, 250, map);
    const nextDayLoaded = advanceVillageTicks(afterHydrated.state, 250, map);
    expect(nextDayLoaded).toEqual(nextDayDirect);
    expect(nextDayLoaded.villagers).toHaveLength(5);
    expect(nextDayLoaded.arrivedFamilies).toHaveLength(1);
  });

  it('migrates real v6 saves (new village and finished first chapter) and rejects corrupt v7 data safely', () => {
    const map = createSampleMap();

    // 1. Real v6 new village
    const freshV7 = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(
          map,
          createVillageSimulation(map),
          '2026-12-24T09:10:00.000Z',
        ),
      ),
    ) as Record<string, unknown>;
    const freshV6 = stripV7Fields({
      ...freshV7,
      schemaVersion: 6,
      villagers: (freshV7.villagers as Array<Record<string, unknown>>).map(
        ({ homeCell: _home, ...rest }) => {
          void _home;
          return rest;
        },
      ),
    });
    const hydratedFresh = validateAndHydrateVillageSave(map, freshV6);
    expect(hydratedFresh.ok, hydratedFresh.ok ? '' : hydratedFresh.message).toBe(true);
    if (!hydratedFresh.ok) return;
    expect(hydratedFresh.migratedFromVersion).toBe(6);
    expect(hydratedFresh.save.schemaVersion).toBe(8);
    expect(hydratedFresh.state.secondChapter.mode).toBe('locked');
    expect(hydratedFresh.state.villagers).toHaveLength(3);

    // 2. Real v6 finished first chapter -> unlocks second chapter ("A growing village")
    const opts = {
      ticksPerCell: 1,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 200,
    };
    let doneSim = createVillageSimulation(map, {
      ...opts,
      initialStone: 3,
      initialFood: 3,
      initialWater: 3,
    });
    doneSim = assignGatherWaterTask(map, doneSim, 'villager-1').state;
    doneSim = assignTendPlotTask(map, doneSim, 'villager-3').state;
    doneSim = advanceVillageTicks(doneSim, 30, map);
    doneSim = stopVillagerTask(doneSim, 'villager-1', map).state;
    doneSim = stopVillagerTask(doneSim, 'villager-3', map).state;
    doneSim = placeVillageBuildingAt(map, doneSim, { col: 10, row: 8 }).state;
    doneSim = assignConstructBuildingTask(
      map,
      doneSim,
      'villager-2',
      'placeholder-building-1',
    ).state;
    doneSim = advanceVillageTicks(doneSim, 30, map);
    doneSim = { ...doneSim, resources: { stone: 0, food: 3, water: 3 } };
    doneSim = advanceVillageTicks(doneSim, 200 - doneSim.dayCycle.tickInDay, map);
    expect(doneSim.firstChapter.mode).toBe('completed');
    expect(doneSim.villagers).toHaveLength(3);

    const doneV7 = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(map, doneSim, '2026-12-24T09:12:00.000Z'),
      ),
    ) as Record<string, unknown>;
    const doneDayCycle = doneV7.dayCycle as Record<string, unknown>;
    const doneUpkeep = doneDayCycle.lastUpkeep as Record<string, unknown>;
    const doneV6 = stripV7Fields({
      ...doneV7,
      schemaVersion: 6,
      dayCycle: {
        day: doneDayCycle.day,
        tickInDay: doneDayCycle.tickInDay,
        ticksPerDay: doneDayCycle.ticksPerDay,
        isTired: doneDayCycle.isTired,
        lastUpkeep: {
          day: doneUpkeep.day,
          required: doneUpkeep.required,
          consumed: doneUpkeep.consumed,
          shortage: doneUpkeep.shortage,
          remainingFood: doneUpkeep.remainingFood,
          waterRequired: doneUpkeep.waterRequired,
          waterConsumed: doneUpkeep.waterConsumed,
          waterShortage: doneUpkeep.waterShortage,
          remainingWater: doneUpkeep.remainingWater,
        },
      },
      placedBuildings: (doneV7.placedBuildings as Array<Record<string, unknown>>).map(
        ({ completedSequence: _seq, ...rest }) => {
          void _seq;
          return rest;
        },
      ),
      villagers: (doneV7.villagers as Array<Record<string, unknown>>).map(
        ({ homeCell: _home, ...rest }) => {
          void _home;
          return rest;
        },
      ),
    });
    const hydratedDone = validateAndHydrateVillageSave(map, doneV6, opts);
    expect(hydratedDone.ok, hydratedDone.ok ? '' : hydratedDone.message).toBe(true);
    if (!hydratedDone.ok) return;
    expect(hydratedDone.migratedFromVersion).toBe(6);
    expect(hydratedDone.state.firstChapter.mode).toBe('completed');
    expect(hydratedDone.state.secondChapter.mode).toBe('active');
    expect(hydratedDone.state.buildingPlacement.placedBuildings[0].completedSequence).toBe(
      1,
    );

    // 3. Corrupt v7 payloads are rejected safely
    const corruptCases: Array<{ label: string; payload: unknown }> = [
      {
        label: 'invalid fieldStates entry',
        payload: {
          ...freshV7,
          fieldStates: { 'growing-plot': { watered: false, workTicksElapsed: 5 } },
        },
      },
      {
        label: 'unknown fieldStates key',
        payload: {
          ...freshV7,
          fieldStates: { 'missing-field': { watered: true, workTicksElapsed: 1 } },
        },
      },
      {
        label: 'invalid secondChapter mode',
        payload: {
          ...freshV7,
          secondChapter: {
            mode: 'bogus',
            completedOnDay: null,
            sustainedNineAtDawn: false,
          },
        },
      },
      {
        label: 'arrivedFamilies referencing missing house',
        payload: {
          ...freshV7,
          arrivedFamilies: [
            {
              houseId: 'does-not-exist',
              villagerIds: ['villager-4', 'villager-5'],
              arrivedOnDay: 2,
            },
          ],
        },
      },
    ];
    for (const bad of corruptCases) {
      expect(validateAndHydrateVillageSave(map, bad.payload).ok, bad.label).toBe(false);
    }
  });

  function buildRealNineVillagerSave() {
    const map = createSampleMap();
    const opts = {
      ticksPerCell: 1,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 200,
    };
    let sim = createVillageSimulation(map, {
      ...opts,
      initialStone: 20,
      initialFood: 50,
      initialWater: 50,
    });
    // Complete goals 1–6 (water, stone, food, build 3 Highland Houses)
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = assignGatherStoneTask(map, sim, 'villager-2').state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;
    sim = advanceVillageTicks(sim, 40, map);
    sim = stopVillagerTask(sim, 'villager-1', map).state;
    sim = stopVillagerTask(sim, 'villager-2', map).state;
    sim = stopVillagerTask(sim, 'villager-3', map).state;

    for (const origin of [
      { col: 10, row: 8 },
      { col: 1, row: 1 },
      { col: 1, row: 8 },
    ]) {
      const placed = placeVillageBuildingAt(map, sim, origin);
      expect(placed.ok, placed.ok ? '' : placed.message).toBe(true);
      if (!placed.ok) throw new Error(placed.message);
      sim = placed.state;
      const latestId =
        sim.buildingPlacement.placedBuildings[
          sim.buildingPlacement.placedBuildings.length - 1
        ].id;
      const assigned = assignConstructBuildingTask(map, sim, 'villager-2', latestId);
      expect(assigned.ok, assigned.ok ? '' : assigned.message).toBe(true);
      if (!assigned.ok) throw new Error(assigned.message);
      sim = assigned.state;
      for (let i = 0; i < 60; i += 1) {
        sim = advanceVillageTicks(sim, 1, map);
        const site = sim.buildingPlacement.placedBuildings.find((b) => b.id === latestId);
        if (site?.status === 'completed') break;
      }
    }

    // Advance 3 dawns with plenty of food/water so all 3 families arrive on distinct days
    for (let d = 0; d < 3; d += 1) {
      sim = { ...sim, resources: { stone: 10, food: 50, water: 50 } };
      sim = advanceVillageTicks(sim, opts.ticksPerDay, map);
    }

    expect(sim.villagers).toHaveLength(9);
    expect(sim.arrivedFamilies).toHaveLength(3);
    const save = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, sim, '2026-12-24T12:00:00.000Z')),
    ) as ReturnType<typeof serializeVillageSimulation>;
    return { map, opts, sim, save };
  }

  it('loads a real version 7 save with 9 villagers', () => {
    const { map, opts, sim, save } = buildRealNineVillagerSave();
    const loaded = validateAndHydrateVillageSave(map, save, opts);
    expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.migratedFromVersion).toBeNull();
    expect(loaded.state.villagers).toHaveLength(9);
    expect(loaded.state.arrivedFamilies).toEqual(sim.arrivedFamilies);
    expect(loaded.state).toEqual(sim);
  });

  it('refuses a version 7 save when a family houseId is an unfinished site or non-house building', () => {
    const { map, opts, save } = buildRealNineVillagerSave();

    // Unfinished Highland House site
    const unfinishedSitePayload = JSON.parse(JSON.stringify(save)) as typeof save;
    const house1 = unfinishedSitePayload.placedBuildings.find(
      (b) => b.id === unfinishedSitePayload.arrivedFamilies[0].houseId,
    )!;
    const unfinished = {
      ...unfinishedSitePayload,
      completedBuildings: unfinishedSitePayload.completedBuildings - 1,
      placedBuildings: unfinishedSitePayload.placedBuildings.map((b) =>
        b.id === house1.id
          ? {
              ...b,
              status: 'under-construction' as const,
              workTicksCompleted: 0,
              completedSequence: null,
            }
          : b,
      ),
    };
    const unfinishedRes = validateAndHydrateVillageSave(map, unfinished, opts);
    expect(unfinishedRes.ok).toBe(false);
    if (!unfinishedRes.ok) {
      expect(unfinishedRes.message).toMatch(/completed Highland House/i);
      expect(unfinishedRes.message).toMatch(/unchanged/i);
    }

    // Non-house building (completed Growing Field)
    const fieldPayload = JSON.parse(JSON.stringify(save)) as typeof save;
    const fieldBuilding = {
      id: 'growing-field-4',
      kind: 'growing-field' as const,
      footprint: { col: 10, row: 13, cols: 1, rows: 1 },
      status: 'completed' as const,
      stoneCost: 2,
      workCell: { col: 9, row: 13 },
      workTargetCell: { col: 10, row: 13 },
      workTicksCompleted: 100,
      workTicksRequired: 100,
      completedSequence: 4,
    };
    const withFieldAsHouse = {
      ...fieldPayload,
      completedBuildings: fieldPayload.completedBuildings + 1,
      nextBuildingNumber: fieldPayload.nextBuildingNumber + 1,
      nextCompletedSequence: fieldPayload.nextCompletedSequence + 1,
      placedBuildings: [...fieldPayload.placedBuildings, fieldBuilding],
      arrivedFamilies: fieldPayload.arrivedFamilies.map((f, idx) =>
        idx === 0 ? { ...f, houseId: fieldBuilding.id } : f,
      ),
    };
    const fieldRes = validateAndHydrateVillageSave(map, withFieldAsHouse, opts);
    expect(fieldRes.ok).toBe(false);
    if (!fieldRes.ok) {
      expect(fieldRes.message).toMatch(/completed Highland House/i);
      expect(fieldRes.message).toMatch(/unchanged/i);
    }
  });

  it('refuses a version 7 save when families are out of order or use wrong villager ids', () => {
    const { map, opts, save } = buildRealNineVillagerSave();

    // Swap first two families' villager id pairs (out of arrival order)
    const outOfOrder = JSON.parse(JSON.stringify(save)) as typeof save;
    const f0Ids = outOfOrder.arrivedFamilies[0].villagerIds;
    const f1Ids = outOfOrder.arrivedFamilies[1].villagerIds;
    const swapped = {
      ...outOfOrder,
      arrivedFamilies: [
        { ...outOfOrder.arrivedFamilies[0], villagerIds: f1Ids },
        { ...outOfOrder.arrivedFamilies[1], villagerIds: f0Ids },
        outOfOrder.arrivedFamilies[2],
      ],
    };
    const swappedRes = validateAndHydrateVillageSave(map, swapped, opts);
    expect(swappedRes.ok).toBe(false);
    if (!swappedRes.ok) {
      expect(swappedRes.message).toMatch(/villager-4.*villager-5/i);
      expect(swappedRes.message).toMatch(/unchanged/i);
    }

    // Wrong villager id (villager-10 instead of villager-9)
    const wrongId = JSON.parse(JSON.stringify(save)) as typeof save;
    const renamed = {
      ...wrongId,
      arrivedFamilies: wrongId.arrivedFamilies.map((f, idx) =>
        idx === 2 ? { ...f, villagerIds: ['villager-8', 'villager-10'] as [string, string] } : f,
      ),
      villagers: wrongId.villagers.map((v) =>
        v.id === 'villager-9' ? { ...v, id: 'villager-10' } : v,
      ),
    };
    const wrongIdRes = validateAndHydrateVillageSave(map, renamed, opts);
    expect(wrongIdRes.ok).toBe(false);
    if (!wrongIdRes.ok) {
      expect(wrongIdRes.message).toMatch(/villager-8.*villager-9/i);
      expect(wrongIdRes.message).toMatch(/unchanged/i);
    }
  });

  it('refuses a version 7 save when arrivedOnDay is in the future or not strictly increasing', () => {
    const { map, opts, save } = buildRealNineVillagerSave();

    // Future arrival day (> current day)
    const futureDay = JSON.parse(JSON.stringify(save)) as typeof save;
    const withFuture = {
      ...futureDay,
      arrivedFamilies: futureDay.arrivedFamilies.map((f, idx) =>
        idx === 2 ? { ...f, arrivedOnDay: futureDay.dayCycle.day + 1 } : f,
      ),
    };
    const futureRes = validateAndHydrateVillageSave(map, withFuture, opts);
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.message).toMatch(/cannot be later than current day/i);
      expect(futureRes.message).toMatch(/unchanged/i);
    }

    // Same arrival day as previous family
    const sameDay = JSON.parse(JSON.stringify(save)) as typeof save;
    const withSameDay = {
      ...sameDay,
      arrivedFamilies: sameDay.arrivedFamilies.map((f, idx) =>
        idx === 1 ? { ...f, arrivedOnDay: sameDay.arrivedFamilies[0].arrivedOnDay } : f,
      ),
    };
    const sameDayRes = validateAndHydrateVillageSave(map, withSameDay, opts);
    expect(sameDayRes.ok).toBe(false);
    if (!sameDayRes.ok) {
      expect(sameDayRes.message).toMatch(/later day than the previous family/i);
      expect(sameDayRes.message).toMatch(/unchanged/i);
    }
  });

  it('refuses a version 7 save when two new villagers share the same home cell', () => {
    const { map, opts, save } = buildRealNineVillagerSave();
    const sharedHome = JSON.parse(JSON.stringify(save)) as typeof save;
    const v4 = sharedHome.villagers.find((v) => v.id === 'villager-4')!;
    const v4Home = v4.homeCell!;
    const withSharedHome = {
      ...sharedHome,
      villagers: sharedHome.villagers.map((v) =>
        v.id === 'villager-5' ? { ...v, homeCell: { ...v4Home } } : v,
      ),
    };
    const sharedRes = validateAndHydrateVillageSave(map, withSharedHome, opts);
    expect(sharedRes.ok).toBe(false);
    if (!sharedRes.ok) {
      expect(sharedRes.message).toMatch(/already used by another new villager/i);
      expect(sharedRes.message).toMatch(/unchanged/i);
    }
  });

  it('migrates v7 saves from legacy 35 ticks/cell to v8 at 47 ticks/cell within half a tick rounding error and without drift', () => {
    const map = createSampleMap();
    const legacyOpts = { ticksPerCell: 35 };

    // 1. Idle moving snapshots at 0, 17, 34 of 35
    for (const [legacyTick, expectedNewTick] of [
      [0, 0],
      [17, Math.round((17 * 47) / 35)], // 23
      [34, Math.round((34 * 47) / 35)], // 46
    ] as const) {
      const legacySim = advanceVillageTicks(
        createVillageSimulation(map, legacyOpts),
        legacyTick,
        map,
      );
      const v7Payload = {
        ...serializeVillageSimulation(map, legacySim, '2027-01-01T10:30:00.000Z'),
        schemaVersion: 7 as const,
      };
      const migrated = validateAndHydrateVillageSave(map, v7Payload);
      expect(migrated.ok, migrated.ok ? '' : migrated.message).toBe(true);
      if (!migrated.ok) return;

      expect(migrated.migratedFromVersion).toBe(7);
      expect(migrated.save.schemaVersion).toBe(8);
      for (let i = 0; i < legacySim.villagers.length; i += 1) {
        const oldV = legacySim.villagers[i];
        const newV = migrated.state.villagers[i];
        expect(newV.villager.ticksPerCell).toBe(47);
        expect(newV.villager.segmentTick).toBe(expectedNewTick);
        expect(newV.villager.routeIndex).toBe(oldV.villager.routeIndex);
        expect(newV.villager.facing).toBe(oldV.villager.facing);
        expect(newV.villager.tickCount).toBe(oldV.villager.tickCount);
        const posDelta =
          Math.abs(newV.villager.position.col - oldV.villager.position.col) +
          Math.abs(newV.villager.position.row - oldV.villager.position.row);
        expect(posDelta).toBeLessThanOrEqual(0.5 / 47 + 1e-9);
      }

      // Reloading the migrated v8 save must NOT rescale again
      const reloaded = validateAndHydrateVillageSave(
        map,
        JSON.parse(JSON.stringify(migrated.save)) as unknown,
      );
      expect(reloaded.ok).toBe(true);
      if (!reloaded.ok) return;
      expect(reloaded.migratedFromVersion).toBeNull();
      expect(reloaded.state).toEqual(migrated.state);
      const thirdSave = serializeVillageSimulation(
        map,
        reloaded.state,
        '2027-01-01T10:31:00.000Z',
      );
      expect(thirdSave.villagers.map((v) => v.segmentTick)).toEqual(
        migrated.save.villagers.map((v) => v.segmentTick),
      );
    }

    // 2. Active task travel (with nonzero paused idle-loop segmentTick) + returning-to-route
    let taskSim = advanceVillageTicks(
      createVillageSimulation(map, { ...legacyOpts, initialWater: 4, initialStone: 5, initialFood: 3 }),
      14,
      map,
    );
    taskSim = assignGatherWaterTask(map, taskSim, 'villager-1').state;
    taskSim = assignGatherStoneTask(map, taskSim, 'villager-2').state;
    taskSim = assignTendPlotTask(map, taskSim, 'villager-3').state;
    taskSim = advanceVillageTicks(taskSim, 35 * 3 + 10, map);
    taskSim = stopVillagerTask(taskSim, 'villager-3', map).state;
    taskSim = advanceVillageTicks(taskSim, 17, map);

    const v7TaskSave = {
      ...serializeVillageSimulation(map, taskSim, '2027-01-01T10:30:00.000Z'),
      schemaVersion: 7 as const,
    };
    const migratedTask = validateAndHydrateVillageSave(map, v7TaskSave);
    expect(migratedTask.ok, migratedTask.ok ? '' : migratedTask.message).toBe(true);
    if (!migratedTask.ok) return;

    expect(migratedTask.state.resources).toEqual(taskSim.resources);
    expect(migratedTask.state.dayCycle.tickInDay).toBe(taskSim.dayCycle.tickInDay);
    expect(migratedTask.state.firstChapter).toEqual(taskSim.firstChapter);

    const v2Old = getVillagerById(taskSim, 'villager-2')!;
    const v2New = getVillagerById(migratedTask.state, 'villager-2')!;
    expect(v2New.villager.ticksPerCell).toBe(47);
    expect(v2New.villager.segmentTick).toBe(
      Math.round((v2Old.villager.segmentTick * 47) / 35),
    );
    expect(v2New.activeTask?.segmentTick).toBe(
      Math.round((v2Old.activeTask!.segmentTick * 47) / 35),
    );
    expect(
      Math.abs(v2New.villager.position.col - v2Old.villager.position.col) +
        Math.abs(v2New.villager.position.row - v2Old.villager.position.row),
    ).toBeLessThanOrEqual(0.5 / 47 + 1e-9);

    const v3Old = getVillagerById(taskSim, 'villager-3')!;
    const v3New = getVillagerById(migratedTask.state, 'villager-3')!;
    expect(v3New.activity).toBe('returning-to-route');
    expect(v3New.villager.segmentTick).toBe(
      Math.round((v3Old.villager.segmentTick * 47) / 35),
    );
    expect(v3New.returnState?.segmentTick).toBe(
      Math.round((v3Old.returnState!.segmentTick * 47) / 35),
    );
    expect(
      Math.abs(v3New.villager.position.col - v3Old.villager.position.col) +
        Math.abs(v3New.villager.position.row - v3Old.villager.position.row),
    ).toBeLessThanOrEqual(0.5 / 47 + 1e-9);

    // Mid-trip reassignment after migration uses 47 t/cell cleanly
    const reassigned = assignGatherWaterTask(map, migratedTask.state, 'villager-3');
    expect(reassigned.ok).toBe(true);
    if (!reassigned.ok) return;
    expect(getVillagerById(reassigned.state, 'villager-3')?.villager.ticksPerCell).toBe(47);

    // 3. Boundary validation: reject legacy 35/35, accept v8 46/47 without rescaling, reject v8 47/47 & v9
    const baseV7 = {
      ...serializeVillageSimulation(map, createVillageSimulation(map, legacyOpts), '2027-01-01T10:30:00.000Z'),
      schemaVersion: 7 as const,
    };
    const invalidV7 = {
      ...baseV7,
      villagers: baseV7.villagers.map((v, i) => (i === 0 ? { ...v, segmentTick: 35 } : v)),
    };
    expect(validateAndHydrateVillageSave(map, invalidV7).ok).toBe(false);

    const baseV8 = serializeVillageSimulation(map, createVillageSimulation(map), '2027-01-01T10:30:00.000Z');
    const validV8At46 = {
      ...baseV8,
      villagers: baseV8.villagers.map((v, i) => (i === 0 ? { ...v, segmentTick: 46 } : v)),
    };
    const loaded46 = validateAndHydrateVillageSave(map, validV8At46);
    expect(loaded46.ok).toBe(true);
    if (loaded46.ok) {
      expect(loaded46.migratedFromVersion).toBeNull();
      expect(loaded46.state.villagers[0].villager.segmentTick).toBe(46);
      expect(loaded46.state.villagers[0].villager.ticksPerCell).toBe(47);
    }

    const invalidV8At47 = {
      ...baseV8,
      villagers: baseV8.villagers.map((v, i) => (i === 0 ? { ...v, segmentTick: 47 } : v)),
    };
    expect(validateAndHydrateVillageSave(map, invalidV8At47).ok).toBe(false);

    expect(
      validateAndHydrateVillageSave(map, { ...baseV8, schemaVersion: 9 }).ok,
    ).toBe(false);
  });

  it('migrates arrived families and stationary workers cleanly to 47 ticks/cell while preserving work counters', () => {
    const map = createSampleMap();
    const legacyOpts = {
      ticksPerCell: 35,
      initialWater: 20,
      initialStone: 20,
      initialFood: 20,
    };
    let sim = createVillageSimulation(map, legacyOpts);
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;
    sim = advanceVillageTicks(sim, 35 * 14 + 30, map);
    sim = placeVillageBuildingAt(map, sim, { col: 10, row: 8 }).state;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', 'placeholder-building-1').state;
    for (let i = 0; i < 1000; i += 1) {
      sim = advanceVillageTicks(sim, 1, map);
      if (sim.completedBuildings >= 1 && sim.arrivedFamilies.length >= 1) break;
    }
    expect(sim.villagers.length).toBe(5);
    expect(sim.villagers[3].villager.ticksPerCell).toBe(35);

    // Pause villager-1 stationary while gathering water with partial elapsed ticks
    const v7 = {
      ...serializeVillageSimulation(map, sim, '2027-01-01T10:30:00.000Z'),
      schemaVersion: 7 as const,
    };
    const migrated = validateAndHydrateVillageSave(map, v7);
    expect(migrated.ok, migrated.ok ? '' : migrated.message).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.migratedFromVersion).toBe(7);
    expect(migrated.save.schemaVersion).toBe(8);
    expect(migrated.state.villagers).toHaveLength(5);
    for (const v of migrated.state.villagers) {
      expect(v.villager.ticksPerCell).toBe(47);
    }
    expect(migrated.state.completedBuildings).toBe(sim.completedBuildings);
    expect(migrated.state.completedWaterTasks).toBe(sim.completedWaterTasks);
    expect(migrated.state.resources).toEqual(sim.resources);
    expect(migrated.state.dayCycle).toEqual(sim.dayCycle);
    const oldV1 = getVillagerById(sim, 'villager-1')!;
    const newV1 = getVillagerById(migrated.state, 'villager-1')!;
    expect(newV1.activeTask?.kind === 'gather-water' && oldV1.activeTask?.kind === 'gather-water').toBe(true);
    if (newV1.activeTask?.kind === 'gather-water' && oldV1.activeTask?.kind === 'gather-water') {
      expect(newV1.activeTask.workTicksElapsed).toBe(oldV1.activeTask.workTicksElapsed);
      expect(newV1.activeTask.workTicksRequired).toBe(oldV1.activeTask.workTicksRequired);
    }
  });

  it('migrates v7 saves from legacy 35 ticks/cell even when options specify a custom target pace', () => {
    const map = createSampleMap();
    const legacySim = advanceVillageTicks(
      createVillageSimulation(map, { ticksPerCell: 35 }),
      34,
      map,
    );
    expect(legacySim.villagers.every((v) => v.villager.segmentTick === 34)).toBe(true);

    const v7Payload = {
      ...serializeVillageSimulation(map, legacySim, '2027-01-01T10:30:00.000Z'),
      schemaVersion: 7 as const,
    };

    const idleCases: Array<{
      readonly label: string;
      readonly options: { readonly ticksPerCell?: number };
      readonly expectedSegmentTick: number;
      readonly expectedTicksPerCell: number;
    }> = [
      {
        label: 'omitted target defaults to 47',
        options: {},
        expectedSegmentTick: 46,
        expectedTicksPerCell: 47,
      },
      {
        label: 'explicit 47 target',
        options: { ticksPerCell: 47 },
        expectedSegmentTick: 46,
        expectedTicksPerCell: 47,
      },
      {
        label: 'explicit custom 2 target',
        options: { ticksPerCell: 2 },
        expectedSegmentTick: 1,
        expectedTicksPerCell: 2,
      },
      {
        label: 'explicit 35 target preserves tick',
        options: { ticksPerCell: 35 },
        expectedSegmentTick: 34,
        expectedTicksPerCell: 35,
      },
    ];

    for (const testCase of idleCases) {
      const hydrated = validateAndHydrateVillageSave(map, v7Payload, testCase.options);
      expect(hydrated.ok, `${testCase.label}: ${hydrated.ok ? '' : hydrated.message}`).toBe(
        true,
      );
      if (!hydrated.ok) continue;

      expect(hydrated.migratedFromVersion, testCase.label).toBe(7);
      expect(hydrated.save.schemaVersion, testCase.label).toBe(8);
      for (const v of hydrated.state.villagers) {
        expect(v.villager.ticksPerCell, testCase.label).toBe(testCase.expectedTicksPerCell);
        expect(v.villager.segmentTick, testCase.label).toBe(testCase.expectedSegmentTick);
      }

      // v8 save/reload at the same target pace must not rescale or drift
      const reloaded = validateAndHydrateVillageSave(
        map,
        JSON.parse(JSON.stringify(hydrated.save)) as unknown,
        testCase.options,
      );
      expect(reloaded.ok, testCase.label).toBe(true);
      if (!reloaded.ok) continue;
      expect(reloaded.migratedFromVersion, testCase.label).toBeNull();
      expect(reloaded.state, testCase.label).toEqual(hydrated.state);
    }

    // Reject v7 segmentTick === 35 even when explicit target is 47
    const invalidV7At35 = {
      ...v7Payload,
      villagers: v7Payload.villagers.map((v, i) => (i === 0 ? { ...v, segmentTick: 35 } : v)),
    };
    const rejected = validateAndHydrateVillageSave(map, invalidV7At35, { ticksPerCell: 47 });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.code).toBe('invalid-villagers');
    }

    // Custom-target task travel and return routes from a genuine 35-tick v7 simulation
    let taskSim = advanceVillageTicks(
      createVillageSimulation(map, {
        ticksPerCell: 35,
        initialWater: 4,
        initialStone: 5,
        initialFood: 3,
      }),
      34,
      map,
    );
    taskSim = assignGatherStoneTask(map, taskSim, 'villager-2').state;
    taskSim = assignTendPlotTask(map, taskSim, 'villager-3').state;
    taskSim = advanceVillageTicks(taskSim, 35 * 2 + 34, map);
    taskSim = stopVillagerTask(taskSim, 'villager-3', map).state;
    taskSim = advanceVillageTicks(taskSim, 34, map);

    const v2Old = getVillagerById(taskSim, 'villager-2')!;
    const v3Old = getVillagerById(taskSim, 'villager-3')!;
    expect(v2Old.activity).toBe('moving-to-stone');
    expect(v2Old.activeTask?.segmentTick).toBeGreaterThan(0);
    expect(v3Old.activity).toBe('returning-to-route');
    expect(v3Old.returnState?.segmentTick).toBeGreaterThan(0);

    const v7TaskPayload = {
      ...serializeVillageSimulation(map, taskSim, '2027-01-01T10:35:00.000Z'),
      schemaVersion: 7 as const,
    };

    for (const targetTicksPerCell of [47, 2, 35] as const) {
      const migratedTask = validateAndHydrateVillageSave(map, v7TaskPayload, {
        ticksPerCell: targetTicksPerCell,
      });
      expect(
        migratedTask.ok,
        `target=${targetTicksPerCell}: ${migratedTask.ok ? '' : migratedTask.message}`,
      ).toBe(true);
      if (!migratedTask.ok) continue;

      const v2New = getVillagerById(migratedTask.state, 'villager-2')!;
      const v3New = getVillagerById(migratedTask.state, 'villager-3')!;
      const expectedTick = (oldTick: number): number =>
        Math.min(
          targetTicksPerCell - 1,
          Math.max(0, Math.round((oldTick * targetTicksPerCell) / 35)),
        );

      expect(v2New.villager.ticksPerCell).toBe(targetTicksPerCell);
      expect(v2New.villager.segmentTick).toBe(expectedTick(v2Old.villager.segmentTick));
      expect(v2New.activeTask?.segmentTick).toBe(expectedTick(v2Old.activeTask!.segmentTick));
      expect(v3New.villager.ticksPerCell).toBe(targetTicksPerCell);
      expect(v3New.villager.segmentTick).toBe(expectedTick(v3Old.villager.segmentTick));
      expect(v3New.returnState?.segmentTick).toBe(
        expectedTick(v3Old.returnState!.segmentTick),
      );

      // v8 reload at the same target pace does not rescale or drift
      const reloadedTask = validateAndHydrateVillageSave(
        map,
        JSON.parse(JSON.stringify(migratedTask.save)) as unknown,
        { ticksPerCell: targetTicksPerCell },
      );
      expect(reloadedTask.ok).toBe(true);
      if (!reloadedTask.ok) continue;
      expect(reloadedTask.migratedFromVersion).toBeNull();
      expect(reloadedTask.state).toEqual(migratedTask.state);
    }
  });
});
