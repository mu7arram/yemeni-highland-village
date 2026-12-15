import { describe, expect, it } from 'vitest';
import type { MapSnapshot } from '../game/mapBridge';
import {
  DAILY_FOOD_PER_VILLAGER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_TICKS_PER_DAY,
  FIRST_CHAPTER_STEP_ORDER,
} from '../sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM } from '../world/iso';
import { DEFAULT_SELECTED_CELL } from '../world/sampleMap';
import {
  deriveDayCycleUiState,
  describeDayCycleTransition,
  describeInitialDayCycleStatus,
  formatDayPhaseLabel,
  getDayPhaseDescription,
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
    lastDailyUpkeep: null,
    buildingStoneCost: 3,
    unfinishedSiteCount: 0,
    completedBuildingCount: 0,
    constructionSites: [],
    placementActive: false,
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
    zoom: 0.75,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    viewportWidth: 960,
    viewportHeight: 540,
    ...overrides,
  };
}

describe('dayCycleUi helpers', () => {
  it('formats phase labels, descriptions, and derives pending, met, and shortage UI states', () => {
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
    expect(day1Ui.upkeepRuleLabel).toBe('3 food / day (1 per villager)');
    expect(describeInitialDayCycleStatus(day1)).toMatch(/Day 1 \(Evening\)/);

    const met = makeSnapshot({
      day: 2,
      dayPhase: 'morning',
      foodCount: 2,
      lastDailyUpkeep: {
        day: 2,
        required: 3,
        consumed: 3,
        shortage: 0,
        remainingFood: 2,
      },
    });
    const metUi = deriveDayCycleUiState(met);
    expect(metUi.hasActiveShortage).toBe(false);
    expect(metUi.upkeepBadgeTone).toBe('walkable');
    expect(metUi.upkeepBadgeIcon).toBe('✓');
    expect(metUi.upkeepBadgeText).toBe('Upkeep met');
    expect(metUi.summaryText).toContain('consumed 3 of 3 food');
    expect(describeInitialDayCycleStatus(met)).toMatch(/Day 2 upkeep met/i);

    const shortage = makeSnapshot({
      day: 3,
      dayPhase: 'night',
      foodCount: 0,
      lastDailyUpkeep: {
        day: 3,
        required: 3,
        consumed: 1,
        shortage: 2,
        remainingFood: 0,
      },
    });
    const shortageUi = deriveDayCycleUiState(shortage);
    expect(shortageUi.hasActiveShortage).toBe(true);
    expect(shortageUi.upkeepBadgeTone).toBe('warning');
    expect(shortageUi.upkeepBadgeIcon).toBe('!');
    expect(shortageUi.upkeepBadgeText).toBe('Food shortage');
    expect(shortageUi.summaryText).toContain('short by 2 food');
    expect(describeInitialDayCycleStatus(shortage)).toMatch(/Food shortage on Day 3/i);
  });

  it('announces day boundaries clearly and suppresses announcements across sessionRevision changes or intra-day phase shifts', () => {
    const morning = makeSnapshot({ day: 1, dayPhase: 'morning', foodCount: 4 });
    const midday = makeSnapshot({ day: 1, dayPhase: 'midday', foodCount: 4 });
    expect(describeDayCycleTransition(morning, midday)).toBeNull();

    const day2Met = makeSnapshot({
      day: 2,
      dayPhase: 'morning',
      foodCount: 1,
      lastDailyUpkeep: {
        day: 2,
        required: 3,
        consumed: 3,
        shortage: 0,
        remainingFood: 1,
      },
    });
    expect(describeDayCycleTransition(midday, day2Met)).toBe(
      'Day 2 started (Morning). Consumed 3 food for village upkeep (1 food remaining).',
    );

    const day3Shortage = makeSnapshot({
      day: 3,
      dayPhase: 'morning',
      foodCount: 0,
      lastDailyUpkeep: {
        day: 3,
        required: 3,
        consumed: 1,
        shortage: 2,
        remainingFood: 0,
      },
    });
    expect(describeDayCycleTransition(day2Met, day3Shortage)).toBe(
      'Day 3 started (Morning). Food shortage: needed 3 food, consumed 1 (short by 2); food stock stays at 0. Assign Tend plot (F) to grow more food.',
    );

    const loaded = makeSnapshot({
      sessionRevision: 1,
      day: 4,
      dayPhase: 'evening',
      foodCount: 0,
      lastDailyUpkeep: {
        day: 4,
        required: 3,
        consumed: 0,
        shortage: 3,
        remainingFood: 0,
      },
    });
    expect(describeDayCycleTransition(day3Shortage, loaded)).toBeNull();
  });
});
