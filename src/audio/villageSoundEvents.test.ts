import { describe, expect, it } from 'vitest';
import type { MapSnapshot } from '../game/mapBridge';
import type { PlacedBuilding } from '../sim/buildingPlacement';
import {
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_TICKS_PER_DAY,
  FIRST_CHAPTER_STEP_ORDER,
} from '../sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM } from '../world/iso';
import { DEFAULT_SELECTED_CELL } from '../world/sampleMap';
import {
  MAX_SIMULTANEOUS_SOUND_EVENTS,
  detectVillageSoundEvents,
  getAmbientSoundMix,
  getCueSoundForEvent,
  hasActiveConstruction,
} from './villageSoundEvents';

function makeBuilding(overrides: Partial<PlacedBuilding> = {}): PlacedBuilding {
  return {
    id: 'placeholder-building-1',
    kind: 'placeholder-structure',
    label: 'Highland House (2×2)',
    footprint: { col: 10, row: 8, cols: 2, rows: 2 },
    anchor: { col: 11, row: 9 },
    blocksMovement: true,
    visualHeight: 36,
    status: 'under-construction',
    stoneCost: 3,
    workCell: { col: 11, row: 7 },
    workTargetCell: { col: 11, row: 8 },
    workTicksCompleted: 0,
    workTicksRequired: 150,
    completedSequence: null,
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<MapSnapshot> = {}): MapSnapshot {
  return {
    sessionRevision: 0,
    selectedCell: DEFAULT_SELECTED_CELL,
    hoveredCell: null,
    selectedVillagerId: null,
    villagers: [],
    waterCount: 0,
    completedWaterTasks: 0,
    availableWellWorkPositions: 2,
    totalWellWorkPositions: 2,
    stoneCount: 0,
    completedStoneTasks: 0,
    availableStoneWorkPositions: 1,
    totalStoneWorkPositions: 1,
    foodCount: 0,
    completedFoodTasks: 0,
    availableFoodWorkPositions: 1,
    totalFoodWorkPositions: 1,
    foodPlotCell: DEFAULT_FOOD_PLOT_CELL,
    foodWorkCell: DEFAULT_FOOD_WORK_CELL,
    foodHarvestYield: DEFAULT_FOOD_HARVEST_YIELD,
    day: 1,
    dayPhase: 'morning',
    dayProgress: 0,
    tickInDay: 0,
    ticksPerDay: DEFAULT_TICKS_PER_DAY,
    dailyFoodRequired: 3,
    foodPerVillagerPerDay: DAILY_FOOD_PER_VILLAGER,
    dailyWaterRequired: 3,
    waterPerVillagerPerDay: DAILY_WATER_PER_VILLAGER,
    isWaterUpkeepActive: false,
    isTired: false,
    isPlotWaitingForWater: false,
    lastDailyUpkeep: null,
    arrivedFamilies: [],
    familyStatus: {
      arrivedFamilyCount: 0,
      maxFamilies: 3,
      completedPlayerHouseCount: 0,
      noMoreFamiliesWaiting: false,
      waitingHouseId: null,
      waitingHouseCount: 0,
      nextVillagerCount: 5,
      foodTargetForNextFamily: 0,
      waterTargetForNextFamily: 0,
      missingFood: 0,
      missingWater: 0,
      goalsReadyForFamilies: false,
      statusMessage: null,
    },
    buildingStoneCost: 3,
    rainCisternCompleted: false,
    unfinishedSiteCount: 0,
    completedBuildingCount: 0,
    constructionSites: [],
    placementActive: false,
    placementKind: 'placeholder-structure',
    placementPreview: null,
    placedBuildings: [],
    lastPlacementFeedback: null,
    firstChapter: {
      mode: 'active',
      villagerSelected: false,
      completedOnDay: null,
      activeStepId: FIRST_CHAPTER_STEP_ORDER[0],
      completedCount: 0,
      totalCount: FIRST_CHAPTER_STEP_ORDER.length,
      steps: FIRST_CHAPTER_STEP_ORDER.map((id, idx) => ({
        id,
        completed: false,
        status: idx === 0 ? ('active' as const) : ('upcoming' as const),
        currentCount: 0,
        targetCount: id === 'gather-stone' ? 3 : 1,
      })),
    },
    secondChapter: {
      mode: 'locked',
      completedOnDay: null,
      sustainedNineAtDawn: false,
      activeStepId: null,
      completedCount: 0,
      totalCount: 3,
      steps: [],
    },
    zoom: 0.75,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    viewportWidth: 960,
    viewportHeight: 540,
    ...overrides,
  };
}

describe('villageSoundEvents', () => {
  it('detects gathering, harvest, site placement, dawn, and family-arrival cues', () => {
    const base = makeSnapshot();

    expect(detectVillageSoundEvents(base, base)).toEqual([]);
    expect(
      detectVillageSoundEvents(base, makeSnapshot({ completedWaterTasks: 1 })),
    ).toEqual(['water-collected']);
    expect(
      detectVillageSoundEvents(base, makeSnapshot({ completedStoneTasks: 1 })),
    ).toEqual(['stone-collected']);
    expect(
      detectVillageSoundEvents(base, makeSnapshot({ completedFoodTasks: 1 })),
    ).toEqual(['harvest']);
    expect(
      detectVillageSoundEvents(
        base,
        makeSnapshot({ placedBuildings: [makeBuilding()] }),
      ),
    ).toEqual(['site-placed']);

    expect(
      detectVillageSoundEvents(
        base,
        makeSnapshot({
          day: 2,
          lastDailyUpkeep: {
            day: 2,
            villagersFed: 3,
            required: 3,
            consumed: 3,
            shortage: 0,
            remainingFood: 2,
            waterRequired: 3,
            waterConsumed: 3,
            waterShortage: 0,
            cisternWaterAdded: 0,
            remainingWater: 2,
            arrivedFamilyHouseId: null,
            arrivedVillagerIds: [],
          },
        }),
      ),
    ).toEqual(['dawn-good']);

    expect(
      detectVillageSoundEvents(
        base,
        makeSnapshot({
          day: 2,
          lastDailyUpkeep: {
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
          },
        }),
      ),
    ).toEqual(['dawn-short']);

    // Family arrival on a good dawn emits both dawn-good and family-arrival.
    expect(
      detectVillageSoundEvents(
        base,
        makeSnapshot({
          day: 3,
          arrivedFamilies: [
            {
              houseId: 'placeholder-building-1',
              villagerIds: ['villager-4', 'villager-5'],
              arrivedOnDay: 3,
            },
          ],
          lastDailyUpkeep: {
            day: 3,
            villagersFed: 3,
            required: 3,
            consumed: 3,
            shortage: 0,
            remainingFood: 5,
            waterRequired: 3,
            waterConsumed: 3,
            waterShortage: 0,
            cisternWaterAdded: 0,
            remainingWater: 5,
            arrivedFamilyHouseId: 'placeholder-building-1',
            arrivedVillagerIds: ['villager-4', 'villager-5'],
          },
        }),
      ),
    ).toEqual(['dawn-good', 'family-arrival']);
  });

  it('distinguishes finished houses from finished growing fields and rain cisterns', () => {
    const houseSite = makeBuilding({
      id: 'house-1',
      kind: 'placeholder-structure',
      status: 'under-construction',
    });
    const fieldSite = makeBuilding({
      id: 'field-1',
      kind: 'growing-field',
      label: 'Growing Field (1×1)',
      footprint: { col: 10, row: 13, cols: 1, rows: 1 },
      status: 'under-construction',
    });
    const cisternSite = makeBuilding({
      id: 'cistern-1',
      kind: 'rain-cistern',
      label: 'Rain Cistern (1×1)',
      footprint: { col: 9, row: 9, cols: 1, rows: 1 },
      status: 'under-construction',
    });

    expect(
      detectVillageSoundEvents(
        makeSnapshot({ placedBuildings: [houseSite], completedBuildingCount: 0 }),
        makeSnapshot({
          placedBuildings: [
            { ...houseSite, status: 'completed', completedSequence: 1 },
          ],
          completedBuildingCount: 1,
        }),
      ),
    ).toEqual(['house-finished']);

    expect(
      detectVillageSoundEvents(
        makeSnapshot({ placedBuildings: [fieldSite], completedBuildingCount: 0 }),
        makeSnapshot({
          placedBuildings: [
            { ...fieldSite, status: 'completed', completedSequence: 1 },
          ],
          completedBuildingCount: 1,
        }),
      ),
    ).toEqual(['structure-finished']);

    expect(
      detectVillageSoundEvents(
        makeSnapshot({ placedBuildings: [cisternSite], completedBuildingCount: 0 }),
        makeSnapshot({
          placedBuildings: [
            { ...cisternSite, status: 'completed', completedSequence: 1 },
          ],
          completedBuildingCount: 1,
        }),
      ),
    ).toEqual(['structure-finished']);

    // House uses the door cue; field/cistern use a gentler neutral settle cue.
    expect(getCueSoundForEvent('house-finished').id).toBe('building-completed');
    expect(getCueSoundForEvent('structure-finished').id).toBe('site-placed');
    expect(getCueSoundForEvent('structure-finished').gainScale).toBeLessThan(1);
  });

  it('suppresses old events across save loads and caps simultaneous events', () => {
    const base = makeSnapshot();

    // Save load (sessionRevision change) plays no burst of old events.
    expect(
      detectVillageSoundEvents(
        base,
        makeSnapshot({
          sessionRevision: 1,
          completedWaterTasks: 10,
          completedStoneTasks: 10,
          completedFoodTasks: 10,
          completedBuildingCount: 3,
          arrivedFamilies: [
            {
              houseId: 'house-1',
              villagerIds: ['villager-4', 'villager-5'],
              arrivedOnDay: 3,
            },
          ],
          placedBuildings: [
            makeBuilding({ id: 'house-1', status: 'completed', completedSequence: 1 }),
          ],
          day: 5,
          lastDailyUpkeep: {
            day: 5,
            villagersFed: 5,
            required: 5,
            consumed: 0,
            shortage: 5,
            remainingFood: 0,
            waterRequired: 5,
            waterConsumed: 0,
            waterShortage: 5,
            cisternWaterAdded: 0,
            remainingWater: 0,
            arrivedFamilyHouseId: null,
            arrivedVillagerIds: [],
          },
        }),
      ),
    ).toEqual([]);

    const busy = makeSnapshot({
      day: 2,
      placedBuildings: [
        makeBuilding({ id: 'house-1', status: 'completed', completedSequence: 1 }),
      ],
      completedBuildingCount: 1,
      completedFoodTasks: 1,
      completedStoneTasks: 1,
      completedWaterTasks: 1,
      lastDailyUpkeep: {
        day: 2,
        villagersFed: 3,
        required: 3,
        consumed: 3,
        shortage: 0,
        remainingFood: 0,
        waterRequired: 3,
        waterConsumed: 3,
        waterShortage: 0,
        cisternWaterAdded: 0,
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    const events = detectVillageSoundEvents(base, busy);
    expect(events).toHaveLength(MAX_SIMULTANEOUS_SOUND_EVENTS);
    expect(events).toEqual(['dawn-good', 'house-finished']);
  });

  it('detects active construction only while a villager is constructing', () => {
    const baseVillager = {
      id: 'villager-1',
      label: 'Villager 1',
      currentCell: { col: 11, row: 7 },
      facing: 'south' as const,
      hasActiveTask: true,
      activeTaskKind: 'construct-building' as const,
      isWaitingForWater: false,
      gatheringProgress: 0.25,
      assignedWorkCell: { col: 11, row: 7 },
      assignedBuildingId: 'house-1',
    };

    expect(
      hasActiveConstruction(
        makeSnapshot({
          villagers: [{ ...baseVillager, activity: 'moving-to-site' }],
        }),
      ),
    ).toBe(false);

    expect(
      hasActiveConstruction(
        makeSnapshot({
          villagers: [{ ...baseVillager, activity: 'gathering-water' }],
        }),
      ),
    ).toBe(false);

    expect(
      hasActiveConstruction(
        makeSnapshot({
          villagers: [{ ...baseVillager, activity: 'constructing' }],
        }),
      ),
    ).toBe(true);
  });

  it('computes day/night ambient crossfade mix with calm wind and crickets', () => {
    expect(getAmbientSoundMix('midday').windGain).toBeGreaterThan(
      getAmbientSoundMix('night').windGain,
    );
    expect(getAmbientSoundMix('night').cricketGain).toBeGreaterThan(
      getAmbientSoundMix('midday').cricketGain,
    );
    expect(getAmbientSoundMix('midday').cricketGain).toBe(0);
  });
});
