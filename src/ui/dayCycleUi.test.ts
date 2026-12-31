import { describe, expect, it } from 'vitest';
import type { MapSnapshot } from '../game/mapBridge';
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
  deriveCompactUpcomingShortageWarning,
  deriveDayCycleUiState,
  deriveUpcomingShortageWarning,
  describeDayCycleTransition,
  describeInitialDayCycleStatus,
  formatDayPhaseLabel,
  getDayPhaseDescription,
  getFoodDaysRemaining,
  getWaterDaysRemaining,
} from './dayCycleUi';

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

describe('dayCycleUi helpers', () => {
  it('formats phase labels, days remaining, pre-dawn warnings, and pending/met/shortage/tired UI states', () => {
    expect(formatDayPhaseLabel('morning')).toBe('Morning');
    expect(formatDayPhaseLabel('midday')).toBe('Midday');
    expect(formatDayPhaseLabel('evening')).toBe('Evening');
    expect(formatDayPhaseLabel('night')).toBe('Night');
    expect(getDayPhaseDescription('night')).toMatch(/twilight/i);

    const day1 = makeSnapshot({ day: 1, dayPhase: 'evening', dayProgress: 0.55 });
    const day1Ui = deriveDayCycleUiState(day1);
    expect(day1Ui.dayLabel).toBe('Day 1');
    expect(day1Ui.phaseLabel).toBe('Evening');
    expect(day1Ui.dayProgressPercent).toBe(55);
    expect(day1Ui.hasActiveShortage).toBe(false);
    expect(day1Ui.upkeepBadgeTone).toBe('inactive');
    expect(day1Ui.upkeepBadgeIcon).toBe('○');
    expect(day1Ui.upkeepBadgeText).toBe('Upkeep pending');
    expect(day1Ui.upcomingShortageWarning).toMatch(/short by 3 food/i);
    expect(getFoodDaysRemaining(day1)).toBe(0);
    expect(getWaterDaysRemaining(day1)).toBeNull();
    expect(describeInitialDayCycleStatus(day1)).toMatch(/Day 1 \(Evening\)/);

    // No pre-dawn warning during morning or midday
    expect(
      deriveUpcomingShortageWarning(
        makeSnapshot({ day: 2, dayPhase: 'morning', isWaterUpkeepActive: true }),
      ),
    ).toBeNull();
    expect(
      deriveUpcomingShortageWarning(
        makeSnapshot({ day: 2, dayPhase: 'midday', isWaterUpkeepActive: true }),
      ),
    ).toBeNull();

    // Evening warning for food, water, and both when drinking is active
    expect(
      deriveUpcomingShortageWarning(
        makeSnapshot({
          day: 2,
          dayPhase: 'evening',
          foodCount: 3,
          waterCount: 1,
          isWaterUpkeepActive: true,
        }),
      ),
    ).toMatch(/short by 2 water/i);
    expect(
      deriveUpcomingShortageWarning(
        makeSnapshot({
          day: 2,
          dayPhase: 'night',
          foodCount: 1,
          waterCount: 2,
          isWaterUpkeepActive: true,
        }),
      ),
    ).toMatch(/short by 2 food and 1 water/i);

    const met = makeSnapshot({
      day: 2,
      dayPhase: 'morning',
      foodCount: 6,
      waterCount: 9,
      isWaterUpkeepActive: true,
      lastDailyUpkeep: {
        day: 2,
        villagersFed: 3,
        required: 3,
        consumed: 3,
        shortage: 0,
        remainingFood: 6,
        waterRequired: 3,
        waterConsumed: 3,
        waterShortage: 0,
        cisternWaterAdded: 0,
        remainingWater: 9,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    const metUi = deriveDayCycleUiState(met);
    expect(metUi.hasActiveShortage).toBe(false);
    expect(metUi.foodDaysRemaining).toBe(2);
    expect(metUi.waterDaysRemaining).toBe(3);
    expect(metUi.upkeepBadgeTone).toBe('walkable');
    expect(metUi.upkeepBadgeIcon).toBe('✓');
    expect(metUi.upkeepBadgeText).toBe('Upkeep met');
    expect(metUi.summaryText).toContain('consumed 3 food and 3 water');
    expect(describeInitialDayCycleStatus(met)).toMatch(/Day 2 upkeep met/i);

    const shortage = makeSnapshot({
      day: 3,
      dayPhase: 'night',
      foodCount: 0,
      waterCount: 1,
      isWaterUpkeepActive: true,
      isTired: true,
      lastDailyUpkeep: {
        day: 3,
        villagersFed: 3,
        required: 3,
        consumed: 1,
        shortage: 2,
        remainingFood: 0,
        waterRequired: 3,
        waterConsumed: 1,
        waterShortage: 2,
        cisternWaterAdded: 0,
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    const shortageUi = deriveDayCycleUiState(shortage);
    expect(shortageUi.hasActiveShortage).toBe(true);
    expect(shortageUi.isTired).toBe(true);
    expect(shortageUi.upkeepBadgeTone).toBe('warning');
    expect(shortageUi.upkeepBadgeIcon).toBe('!');
    expect(shortageUi.upkeepBadgeText).toBe('Food & water shortage');
    expect(shortageUi.summaryText).toMatch(/short by 2 food and 2 water/i);
    expect(shortageUi.summaryText).toMatch(/tired/i);
    expect(describeInitialDayCycleStatus(shortage)).toMatch(/short by 2 food and 2 water/i);
  });

  it('announces day boundaries clearly once and suppresses announcements across sessionRevision changes or intra-day phase shifts', () => {
    const morning = makeSnapshot({ day: 1, dayPhase: 'morning', foodCount: 4 });
    const midday = makeSnapshot({ day: 1, dayPhase: 'midday', foodCount: 4 });
    expect(describeDayCycleTransition(morning, midday)).toBeNull();

    const day2Met = makeSnapshot({
      day: 2,
      dayPhase: 'morning',
      foodCount: 1,
      waterCount: 4,
      isWaterUpkeepActive: true,
      lastDailyUpkeep: {
        day: 2,
        villagersFed: 3,
        required: 3,
        consumed: 3,
        shortage: 0,
        remainingFood: 1,
        waterRequired: 0,
        waterConsumed: 0,
        waterShortage: 0,
        cisternWaterAdded: 0,
        remainingWater: 4,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    expect(describeDayCycleTransition(midday, day2Met)).toBe(
      'Day 2 started (Morning). Consumed 3 food (1 food, 4 water remaining).',
    );

    const day3Shortage = makeSnapshot({
      day: 3,
      dayPhase: 'morning',
      foodCount: 0,
      waterCount: 1,
      isWaterUpkeepActive: true,
      isTired: true,
      lastDailyUpkeep: {
        day: 3,
        villagersFed: 3,
        required: 3,
        consumed: 1,
        shortage: 2,
        remainingFood: 0,
        waterRequired: 3,
        waterConsumed: 1,
        waterShortage: 2,
        cisternWaterAdded: 0,
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    expect(describeDayCycleTransition(day2Met, day3Shortage)).toMatch(
      /Day 3 started \(Morning\). Short by 2 food and 2 water\. Villagers are tired/i,
    );

    const day4Recovery = makeSnapshot({
      day: 4,
      dayPhase: 'morning',
      foodCount: 2,
      waterCount: 2,
      isWaterUpkeepActive: true,
      isTired: false,
      lastDailyUpkeep: {
        day: 4,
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
    });
    expect(describeDayCycleTransition(day3Shortage, day4Recovery)).toMatch(
      /Villagers are rested again/i,
    );

    const loaded = makeSnapshot({
      sessionRevision: 1,
      day: 4,
      dayPhase: 'evening',
      foodCount: 0,
      lastDailyUpkeep: {
        day: 4,
        villagersFed: 3,
        required: 3,
        consumed: 0,
        shortage: 3,
        remainingFood: 0,
        waterRequired: 3,
        waterConsumed: 0,
        waterShortage: 3,
        cisternWaterAdded: 0,
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
    });
    expect(describeDayCycleTransition(day3Shortage, loaded)).toBeNull();

    // Compact dawn warnings omit keyboard shortcut hints while preserving exact quantities
    expect(
      deriveCompactUpcomingShortageWarning(
        makeSnapshot({ dayPhase: 'morning', foodCount: 0, dailyFoodRequired: 3 }),
      ),
    ).toBeNull();
    expect(
      deriveCompactUpcomingShortageWarning(
        makeSnapshot({ dayPhase: 'evening', foodCount: 0, dailyFoodRequired: 3, isWaterUpkeepActive: false }),
      ),
    ).toBe('3 food needed by dawn · Tend plot');
    expect(
      deriveCompactUpcomingShortageWarning(
        makeSnapshot({
          dayPhase: 'night',
          foodCount: 3,
          dailyFoodRequired: 3,
          waterCount: 1,
          dailyWaterRequired: 3,
          isWaterUpkeepActive: true,
        }),
      ),
    ).toBe('2 water needed by dawn · Gather water');
    expect(
      deriveCompactUpcomingShortageWarning(
        makeSnapshot({
          dayPhase: 'evening',
          foodCount: 1,
          dailyFoodRequired: 3,
          waterCount: 0,
          dailyWaterRequired: 3,
          isWaterUpkeepActive: true,
        }),
      ),
    ).toBe('2 food & 3 water needed by dawn · Tend plot & Gather water');

    // Evening pre-dawn warning is announced once when it first appears, not again when amounts change
    const middayLow = makeSnapshot({ day: 5, dayPhase: 'midday', foodCount: 0 });
    const eveningShort3 = makeSnapshot({ day: 5, dayPhase: 'evening', foodCount: 0 });
    const eveningShort1 = makeSnapshot({ day: 5, dayPhase: 'evening', foodCount: 2 });
    const nightShort1 = makeSnapshot({ day: 5, dayPhase: 'night', foodCount: 2 });
    expect(describeDayCycleTransition(middayLow, eveningShort3)).toMatch(
      /Dawn warning: Day 6 will be short by 3 food/i,
    );
    expect(describeDayCycleTransition(eveningShort3, eveningShort1)).toBeNull();
    expect(describeDayCycleTransition(eveningShort1, nightShort1)).toBeNull();
  });
});
