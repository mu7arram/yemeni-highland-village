import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  placeVillageBuildingAt,
} from './waterGathering';
import {
  VILLAGE_SAVE_MAP_ID,
  VILLAGE_SAVE_SCHEMA_VERSION,
  serializeVillageSimulation,
  summarizeVillageSave,
  validateAndHydrateVillageSave,
} from './villageSave';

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
      (state.villagers.find((v) => v.id === 'villager-1')?.activity !== 'constructing' ||
        state.villagers.find((v) => v.id === 'villager-3')?.activity !==
          'returning-to-route') &&
      safety < 120
    ) {
      state = advanceVillageTicks(state, 1);
      safety += 1;
    }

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
        label: 'unsupported version 3',
        payload: { ...validSave, schemaVersion: 3 },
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

    // Advancing remaining 4 tending ticks harvests +2 food deterministically
    const afterHarvest = advanceVillageTicks(hydratedTending.state, 4);
    expect(afterHarvest.resources.food).toBe(6);
    expect(afterHarvest.completedFoodTasks).toBe(1);
    expect(afterHarvest.villagers.find((v) => v.id === 'villager-3')?.activity).toBe(
      'returning-to-route',
    );
    expect(afterHarvest.villagers.find((v) => v.id === 'villager-3')?.returnState?.taskKind).toBe(
      'tend-plot',
    );

    const returningSave = JSON.parse(
      JSON.stringify(
        serializeVillageSimulation(map, afterHarvest, '2026-12-14T06:02:00.000Z'),
      ),
    ) as unknown;
    const hydratedReturning = validateAndHydrateVillageSave(map, returningSave, options);
    expect(hydratedReturning.ok).toBe(true);
    if (!hydratedReturning.ok) return;
    expect(hydratedReturning.state).toEqual(afterHarvest);
    expect(advanceVillageTicks(hydratedReturning.state, 20)).toEqual(
      advanceVillageTicks(afterHarvest, 20),
    );
  });

  it('migrates version 1 saves preserving resources, buildings, construction, and villager tasks while initializing food to 0', () => {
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
    state = placeVillageBuildingAt(map, state, { col: 10, row: 8 }).state;
    state = assignConstructBuildingTask(
      map,
      state,
      'villager-2',
      'placeholder-building-1',
    ).state;
    for (let i = 0; i < 200; i += 1) {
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
    for (let i = 0; i < 60; i += 1) {
      state = advanceVillageTicks(state, 1);
      if (state.villagers.find((v) => v.id === 'villager-1')?.activity === 'constructing') {
        break;
      }
    }
    state = advanceVillageTicks(state, 5);
    state = assignGatherWaterTask(map, state, 'villager-2').state;
    state = advanceVillageTicks(state, 3);

    const v2Payload = serializeVillageSimulation(map, state, '2026-12-13T17:15:00.000Z');
    const legacyV1Payload: Record<string, unknown> = {
      schemaVersion: 1,
      savedAt: v2Payload.savedAt,
      mapId: v2Payload.mapId,
      mapSize: v2Payload.mapSize,
      resources: {
        water: v2Payload.resources.water,
        stone: v2Payload.resources.stone,
      },
      completedWaterTasks: v2Payload.completedWaterTasks,
      completedStoneTasks: v2Payload.completedStoneTasks,
      completedBuildings: v2Payload.completedBuildings,
      nextBuildingNumber: v2Payload.nextBuildingNumber,
      placedBuildings: v2Payload.placedBuildings,
      villagers: v2Payload.villagers,
    };

    const migrated = validateAndHydrateVillageSave(map, legacyV1Payload, options);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;

    expect(migrated.migratedFromVersion).toBe(1);
    expect(migrated.save.schemaVersion).toBe(2);
    expect(migrated.state.resources).toEqual({
      water: v2Payload.resources.water,
      stone: v2Payload.resources.stone,
      food: 0,
    });
    expect(migrated.state.completedFoodTasks).toBe(0);
    expect(migrated.state.completedWaterTasks).toBe(v2Payload.completedWaterTasks);
    expect(migrated.state.completedStoneTasks).toBe(v2Payload.completedStoneTasks);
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
        { ...v2Payload.villagers[0], activity: 'tending-plot' },
        v2Payload.villagers[1],
        v2Payload.villagers[2],
      ],
    };
    expect(validateAndHydrateVillageSave(map, badV1Tending)).toMatchObject({
      ok: false,
      code: 'invalid-villagers',
    });

    // Rejects duplicate food work spot occupancy across two villagers in v2
    const duplicatePlotSave = {
      ...v2Payload,
      villagers: [
        {
          ...v2Payload.villagers[0],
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
          ...v2Payload.villagers[1],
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
          ...v2Payload.villagers[2],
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
});
