import { describe, expect, it } from 'vitest';
import type { MapSnapshot } from '../game/mapBridge';
import {
  CONSTRUCTION_STONE_COST,
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_TICKS_PER_DAY,
  DEFAULT_VILLAGER_SPECS,
  FIRST_CHAPTER_STEP_ORDER,
  createVillageSimulation,
  deriveFirstChapterProgress,
} from '../sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM } from '../world/iso';
import { DEFAULT_SELECTED_CELL, createSampleMap } from '../world/sampleMap';
import {
  deriveFirstChapterUiState,
  describeFirstChapterTransition,
  describeInitialFirstChapterStatus,
  formatChapterModeLabel,
} from './firstChapterUi';

function makeSnapshot(overrides: Partial<MapSnapshot> = {}): MapSnapshot {
  const map = createSampleMap();
  const baseSim = createVillageSimulation(map);
  return {
    sessionRevision: 0,
    selectedCell: DEFAULT_SELECTED_CELL,
    hoveredCell: null,
    selectedVillagerId: null,
    villagers: DEFAULT_VILLAGER_SPECS.map((spec) => ({
      id: spec.id,
      label: spec.label,
      currentCell: spec.route[0],
      facing: 'east',
      activity: 'walking-route',
      hasActiveTask: false,
      activeTaskKind: null,
      isWaitingForWater: false,
      gatheringProgress: 0,
      assignedWorkCell: null,
      assignedBuildingId: null,
    })),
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
    buildingStoneCost: CONSTRUCTION_STONE_COST,
    rainCisternCompleted: false,
    unfinishedSiteCount: 0,
    completedBuildingCount: 0,
    constructionSites: [],
    placementActive: false,
    placementKind: 'placeholder-structure',
    placementPreview: null,
    placedBuildings: [],
    lastPlacementFeedback: null,
    firstChapter: deriveFirstChapterProgress(baseSim),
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

function makeChapterProgress(
  activeStepIndex: number,
  mode: 'active' | 'skipped' | 'completed' = 'active',
  completedOnDay: number | null = null,
) {
  return {
    mode,
    villagerSelected: activeStepIndex > 0 || mode === 'completed',
    completedOnDay,
    activeStepId:
      mode === 'active' && activeStepIndex < FIRST_CHAPTER_STEP_ORDER.length
        ? FIRST_CHAPTER_STEP_ORDER[activeStepIndex]
        : null,
    completedCount: mode === 'completed' ? 7 : activeStepIndex,
    totalCount: 7,
    steps: FIRST_CHAPTER_STEP_ORDER.map((id, idx) => {
      const completed = mode === 'completed' || idx < activeStepIndex;
      const targetCount = id === 'gather-stone' ? 3 : 1;
      return {
        id,
        completed,
        status: completed
          ? ('completed' as const)
          : mode === 'active' && idx === activeStepIndex
            ? ('active' as const)
            : ('upcoming' as const),
        currentCount: completed ? targetCount : 0,
        targetCount,
      };
    }),
  };
}

describe('firstChapterUi helpers', () => {
  it('derives keyboard-accessible step instructions, waiting-for-water callout, blocked callouts, and failure callouts', () => {
    expect(formatChapterModeLabel('active')).toBe('Active');
    expect(formatChapterModeLabel('skipped')).toBe('Skipped');
    expect(formatChapterModeLabel('completed')).toBe('Complete');

    const initial = makeSnapshot();
    const initialUi = deriveFirstChapterUiState(initial);
    expect(initialUi.sitePhaseBadgeText).toBe('Cycle 1 · First village chapter');
    expect(initialUi.headerBadgeText).toBe('Step 1 of 7');
    expect(initialUi.activeStep?.instruction).toMatch(/V or 1–9/);
    expect(initialUi.calloutTone).toBe('none');
    expect(describeInitialFirstChapterStatus(initial)).toMatch(/Select a villager/i);

    // Goal 4 callout when plot is waiting for water
    const waitingPlot = makeSnapshot({
      firstChapter: makeChapterProgress(3),
      isPlotWaitingForWater: true,
      villagers: DEFAULT_VILLAGER_SPECS.map((spec, idx) => ({
        id: spec.id,
        label: spec.label,
        currentCell: spec.route[0],
        facing: 'west',
        activity: idx === 2 ? 'waiting-for-water' : 'walking-route',
        hasActiveTask: idx === 2,
        activeTaskKind: idx === 2 ? 'tend-plot' : null,
        isWaitingForWater: idx === 2,
        gatheringProgress: 0,
        assignedWorkCell: idx === 2 ? { col: 6, row: 13 } : null,
        assignedBuildingId: null,
      })),
    });
    const waitingPlotUi = deriveFirstChapterUiState(waitingPlot);
    expect(waitingPlotUi.calloutTone).toBe('blocked');
    expect(waitingPlotUi.calloutText).toMatch(/Waiting for water.*Gather water \(G\)/i);

    // Goal 7 instruction mentions crops need water and village drinking (concise)
    const step7Ui = deriveFirstChapterUiState(
      makeSnapshot({ firstChapter: makeChapterProgress(6) }),
    );
    expect(step7Ui.activeStep?.instruction).toMatch(/crops need water/i);
    expect(step7Ui.activeStep?.instruction).toMatch(/drinks 3\/day/i);

    // Goal 7 with a farmer waiting for water says so and never asks to assign a plot worker
    const step7Waiting = makeSnapshot({
      firstChapter: makeChapterProgress(6),
      foodCount: 0,
      isPlotWaitingForWater: true,
      villagers: DEFAULT_VILLAGER_SPECS.map((spec, idx) => ({
        id: spec.id,
        label: spec.label,
        currentCell: spec.route[0],
        facing: 'west',
        activity: idx === 2 ? 'waiting-for-water' : 'walking-route',
        hasActiveTask: idx === 2,
        activeTaskKind: idx === 2 ? 'tend-plot' : null,
        isWaitingForWater: idx === 2,
        gatheringProgress: 0,
        assignedWorkCell: idx === 2 ? { col: 6, row: 13 } : null,
        assignedBuildingId: null,
      })),
    });
    const step7WaitingUi = deriveFirstChapterUiState(step7Waiting);
    expect(step7WaitingUi.calloutTone).toBe('blocked');
    expect(step7WaitingUi.calloutText).toMatch(/Waiting for water.*Gather water \(G\)/i);
    expect(step7WaitingUi.calloutText).not.toMatch(/nobody tending the plot/i);
    expect(step7WaitingUi.calloutText).not.toMatch(/Tend plot/i);
    expect(step7WaitingUi.isShortageCallout).toBe(false);

    // Goal 7 with no plot worker and low food is marked as a shortage callout
    const step7AtRiskUi = deriveFirstChapterUiState(
      makeSnapshot({ firstChapter: makeChapterProgress(6), foodCount: 0 }),
    );
    expect(step7AtRiskUi.calloutTone).toBe('blocked');
    expect(step7AtRiskUi.isShortageCallout).toBe(true);

    // Blocked state: placement step without enough stone
    const placeNeedStone = makeSnapshot({
      stoneCount: 1,
      firstChapter: makeChapterProgress(4),
    });
    const placeBlockedUi = deriveFirstChapterUiState(placeNeedStone);
    expect(placeBlockedUi.headerBadgeTone).toBe('warning');
    expect(placeBlockedUi.headerBadgeText).toContain('Blocked');
    expect(placeBlockedUi.calloutTone).toBe('blocked');
    expect(placeBlockedUi.calloutText).toMatch(/needs 3 stone \(1 \/ 3 available\)/i);

    // Blocked state: invalid placement footprint preview
    const placeInvalidSite = makeSnapshot({
      stoneCount: 3,
      placementActive: true,
      placementPreview: {
        kind: 'placeholder-structure',
        origin: { col: 7, row: 7 },
        footprint: { col: 7, row: 7, cols: 2, rows: 2 },
        anchor: { col: 8, row: 8 },
        valid: false,
        siteValid: false,
        stoneCost: 3,
        availableStone: 3,
        hasEnoughStone: true,
        primaryReason: 'village-path',
        reasons: ['village-path'],
        message: 'Cannot place over the central village path.',
      },
      firstChapter: makeChapterProgress(4),
    });
    const invalidPreviewUi = deriveFirstChapterUiState(placeInvalidSite);
    expect(invalidPreviewUi.calloutTone).toBe('blocked');
    expect(invalidPreviewUi.calloutText).toMatch(/Placement blocked:/i);

    // Failure state: command failure feedback
    const failedTaskUi = deriveFirstChapterUiState(
      makeSnapshot({ firstChapter: makeChapterProgress(1) }),
      { sequence: 1, message: 'Select a villager before assigning a task.' },
    );
    expect(failedTaskUi.headerBadgeTone).toBe('blocked');
    expect(failedTaskUi.calloutTone).toBe('failure');
    expect(failedTaskUi.calloutText).toBe(
      'Action failed: Select a villager before assigning a task.',
    );

    // Failure state: daily upkeep shortage on step 7
    const dayShortage = makeSnapshot({
      day: 2,
      foodCount: 0,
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
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
      firstChapter: makeChapterProgress(6),
    });
    const shortageUi = deriveFirstChapterUiState(dayShortage);
    expect(shortageUi.headerBadgeTone).toBe('blocked');
    expect(shortageUi.calloutTone).toBe('failure');
    expect(shortageUi.isShortageCallout).toBe(true);
    expect(shortageUi.calloutText).toMatch(/Day 2 upkeep fell short by 2 food/i);

    // Skipped and completed sandbox views
    const skipped = makeSnapshot({ firstChapter: makeChapterProgress(2, 'skipped') });
    const skippedUi = deriveFirstChapterUiState(skipped);
    expect(skippedUi.sitePhaseBadgeText).toBe('Cycle 1 · Sandbox play');
    expect(skippedUi.headerBadgeText).toBe('Sandbox play (guide skipped)');
    expect(describeInitialFirstChapterStatus(skipped)).toMatch(/skipped/i);

    const completed = makeSnapshot({
      day: 2,
      firstChapter: makeChapterProgress(7, 'completed', 2),
    });
    const completedUi = deriveFirstChapterUiState(completed);
    expect(completedUi.sitePhaseBadgeText).toBe('Cycle 1 · Chapter complete');
    expect(completedUi.headerBadgeText).toBe('Chapter complete · Sandbox play');
    expect(completedUi.summaryText).toMatch(/completed on Day 2/i);
  });

  it('announces step completion, skip/resume, and sandbox completion without duplicating dawn shortage announcements', () => {
    const step1 = makeSnapshot({ firstChapter: makeChapterProgress(0) });
    const step2 = makeSnapshot({ firstChapter: makeChapterProgress(1) });
    expect(describeFirstChapterTransition(step1, step2)).toEqual({
      tone: 'completed',
      message:
        'Completed: Select a villager. Next goal (2 of 7): Gather water from the well.',
    });

    const skipped = makeSnapshot({ firstChapter: makeChapterProgress(1, 'skipped') });
    expect(describeFirstChapterTransition(step2, skipped)?.tone).toBe('neutral');
    expect(describeFirstChapterTransition(skipped, step2)?.tone).toBe('in-progress');

    const step7Day1 = makeSnapshot({
      day: 1,
      firstChapter: makeChapterProgress(6),
    });
    const step7Day2Short = makeSnapshot({
      day: 2,
      lastDailyUpkeep: {
        day: 2,
        villagersFed: 3,
        required: 3,
        consumed: 2,
        shortage: 1,
        remainingFood: 0,
        waterRequired: 3,
        waterConsumed: 3,
        waterShortage: 0,
        cisternWaterAdded: 0,
        remainingWater: 0,
        arrivedFamilyHouseId: null,
        arrivedVillagerIds: [],
      },
      firstChapter: makeChapterProgress(6),
    });
    // Day cycle panel announces each dawn once, so chapter transition must not duplicate it
    expect(describeFirstChapterTransition(step7Day1, step7Day2Short)).toBeNull();

    const completed = makeSnapshot({
      day: 2,
      firstChapter: makeChapterProgress(7, 'completed', 2),
    });
    const completedTransition = describeFirstChapterTransition(step7Day1, completed);
    expect(completedTransition?.tone).toBe('completed');
    expect(completedTransition?.message).toMatch(/continue freely in sandbox play/i);

    // Session revision change (save load) suppresses false transition announcements
    expect(
      describeFirstChapterTransition(step1, {
        ...completed,
        sessionRevision: 1,
      }),
    ).toBeNull();
  });
});
