import { CONSTRUCTION_STONE_COST } from './construction';
import type { DayCycleState } from './dayCycle';

export type FirstChapterMode = 'active' | 'skipped' | 'completed';

export type FirstChapterStepId =
  | 'select-villager'
  | 'gather-water'
  | 'gather-stone'
  | 'harvest-food'
  | 'place-building'
  | 'complete-building'
  | 'daily-food-cycle';

export const FIRST_CHAPTER_STEP_ORDER: readonly FirstChapterStepId[] = [
  'select-villager',
  'gather-water',
  'gather-stone',
  'harvest-food',
  'place-building',
  'complete-building',
  'daily-food-cycle',
];

export const FIRST_CHAPTER_WATER_TARGET = 1;
export const FIRST_CHAPTER_STONE_TARGET = CONSTRUCTION_STONE_COST;
export const FIRST_CHAPTER_FOOD_HARVEST_TARGET = 1;
export const FIRST_CHAPTER_PLACED_BUILDING_TARGET = 1;
export const FIRST_CHAPTER_COMPLETED_BUILDING_TARGET = 1;

export interface FirstChapterState {
  readonly mode: FirstChapterMode;
  readonly villagerSelected: boolean;
  readonly completedOnDay: number | null;
}

export type FirstChapterStepStatus = 'completed' | 'active' | 'upcoming';

export interface FirstChapterStepProgress {
  readonly id: FirstChapterStepId;
  readonly completed: boolean;
  readonly status: FirstChapterStepStatus;
  readonly currentCount: number;
  readonly targetCount: number;
}

export interface FirstChapterProgressSummary {
  readonly mode: FirstChapterMode;
  readonly villagerSelected: boolean;
  readonly completedOnDay: number | null;
  readonly activeStepId: FirstChapterStepId | null;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly steps: readonly FirstChapterStepProgress[];
}

export interface FirstChapterEvaluationSource {
  readonly villagers: readonly {
    readonly activeTask: { readonly kind: string } | null;
    readonly returnState: unknown | null;
  }[];
  readonly resources: {
    readonly water: number;
    readonly stone: number;
    readonly food: number;
  };
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly dayCycle: DayCycleState;
  readonly buildingPlacement: {
    readonly placedBuildings: readonly {
      readonly status: 'under-construction' | 'completed';
    }[];
  };
  readonly firstChapter: FirstChapterState;
}

export interface FirstChapterStepEvaluation {
  readonly completed: boolean;
  readonly currentCount: number;
  readonly targetCount: number;
}

export type FirstChapterStepEvaluationMap = Record<
  FirstChapterStepId,
  FirstChapterStepEvaluation
>;

export interface CreateFirstChapterOptions {
  readonly mode?: 'active' | 'skipped';
  readonly villagerSelected?: boolean;
}

/** Creates the initial persisted onboarding chapter state. */
export function createInitialFirstChapterState(
  options: CreateFirstChapterOptions = {},
): FirstChapterState {
  return {
    mode: options.mode ?? 'active',
    villagerSelected: options.villagerSelected ?? false,
    completedOnDay: null,
  };
}

/**
 * Returns true once the player has explicitly selected a villager or triggered
 * any villager/building simulation outcome that proves villager interaction.
 */
export function hasObservedVillagerInteraction(
  source: FirstChapterEvaluationSource,
): boolean {
  if (source.firstChapter.villagerSelected) {
    return true;
  }
  if (
    source.completedWaterTasks > 0 ||
    source.completedStoneTasks > 0 ||
    source.completedFoodTasks > 0 ||
    source.completedBuildings > 0 ||
    source.buildingPlacement.placedBuildings.length > 0
  ) {
    return true;
  }
  return source.villagers.some(
    (entry) => entry.activeTask !== null || entry.returnState !== null,
  );
}

/** Derives objective completion and progress counts strictly from simulation state. */
export function evaluateFirstChapterStepCompletion(
  source: FirstChapterEvaluationSource,
): FirstChapterStepEvaluationMap {
  if (source.firstChapter.mode === 'completed') {
    return {
      'select-villager': { completed: true, currentCount: 1, targetCount: 1 },
      'gather-water': {
        completed: true,
        currentCount: FIRST_CHAPTER_WATER_TARGET,
        targetCount: FIRST_CHAPTER_WATER_TARGET,
      },
      'gather-stone': {
        completed: true,
        currentCount: FIRST_CHAPTER_STONE_TARGET,
        targetCount: FIRST_CHAPTER_STONE_TARGET,
      },
      'harvest-food': {
        completed: true,
        currentCount: FIRST_CHAPTER_FOOD_HARVEST_TARGET,
        targetCount: FIRST_CHAPTER_FOOD_HARVEST_TARGET,
      },
      'place-building': {
        completed: true,
        currentCount: FIRST_CHAPTER_PLACED_BUILDING_TARGET,
        targetCount: FIRST_CHAPTER_PLACED_BUILDING_TARGET,
      },
      'complete-building': {
        completed: true,
        currentCount: FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
        targetCount: FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
      },
      'daily-food-cycle': { completed: true, currentCount: 1, targetCount: 1 },
    };
  }

  const villagerSelected = hasObservedVillagerInteraction(source);
  const waterCount = Math.min(FIRST_CHAPTER_WATER_TARGET, source.completedWaterTasks);
  const effectiveStone =
    source.buildingPlacement.placedBuildings.length > 0
      ? FIRST_CHAPTER_STONE_TARGET
      : Math.max(source.completedStoneTasks, source.resources.stone);
  const stoneCount = Math.min(FIRST_CHAPTER_STONE_TARGET, effectiveStone);
  const foodHarvestCount = Math.min(
    FIRST_CHAPTER_FOOD_HARVEST_TARGET,
    source.completedFoodTasks,
  );
  const placedCount = Math.min(
    FIRST_CHAPTER_PLACED_BUILDING_TARGET,
    source.buildingPlacement.placedBuildings.length,
  );
  const completedBuildingCount = Math.min(
    FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
    source.completedBuildings,
  );
  const dailyFoodCycleMet =
    source.dayCycle.day >= 2 &&
    source.dayCycle.lastUpkeep !== null &&
    source.dayCycle.lastUpkeep.shortage === 0;

  return {
    'select-villager': {
      completed: villagerSelected,
      currentCount: villagerSelected ? 1 : 0,
      targetCount: 1,
    },
    'gather-water': {
      completed: source.completedWaterTasks >= FIRST_CHAPTER_WATER_TARGET,
      currentCount: waterCount,
      targetCount: FIRST_CHAPTER_WATER_TARGET,
    },
    'gather-stone': {
      completed: effectiveStone >= FIRST_CHAPTER_STONE_TARGET,
      currentCount: stoneCount,
      targetCount: FIRST_CHAPTER_STONE_TARGET,
    },
    'harvest-food': {
      completed: source.completedFoodTasks >= FIRST_CHAPTER_FOOD_HARVEST_TARGET,
      currentCount: foodHarvestCount,
      targetCount: FIRST_CHAPTER_FOOD_HARVEST_TARGET,
    },
    'place-building': {
      completed:
        source.buildingPlacement.placedBuildings.length >=
        FIRST_CHAPTER_PLACED_BUILDING_TARGET,
      currentCount: placedCount,
      targetCount: FIRST_CHAPTER_PLACED_BUILDING_TARGET,
    },
    'complete-building': {
      completed:
        source.completedBuildings >= FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
      currentCount: completedBuildingCount,
      targetCount: FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
    },
    'daily-food-cycle': {
      completed: dailyFoodCycleMet,
      currentCount: dailyFoodCycleMet ? 1 : 0,
      targetCount: 1,
    },
  };
}

/** Returns true when every step in the guided first chapter is satisfied. */
export function areAllFirstChapterStepsCompleted(
  source: FirstChapterEvaluationSource,
): boolean {
  const evaluation = evaluateFirstChapterStepCompletion(source);
  return FIRST_CHAPTER_STEP_ORDER.every((stepId) => evaluation[stepId].completed);
}

/** Derives the full UI/snapshot progress summary for the guided first chapter. */
export function deriveFirstChapterProgress(
  source: FirstChapterEvaluationSource,
): FirstChapterProgressSummary {
  const evaluation = evaluateFirstChapterStepCompletion(source);
  const activeStepId =
    source.firstChapter.mode === 'active'
      ? (FIRST_CHAPTER_STEP_ORDER.find((stepId) => !evaluation[stepId].completed) ??
        null)
      : null;

  let completedCount = 0;
  const steps: FirstChapterStepProgress[] = FIRST_CHAPTER_STEP_ORDER.map((stepId) => {
    const stepEval = evaluation[stepId];
    if (stepEval.completed) {
      completedCount += 1;
    }
    const status: FirstChapterStepStatus = stepEval.completed
      ? 'completed'
      : stepId === activeStepId
        ? 'active'
        : 'upcoming';

    return {
      id: stepId,
      completed: stepEval.completed,
      status,
      currentCount: stepEval.currentCount,
      targetCount: stepEval.targetCount,
    };
  });

  return {
    mode: source.firstChapter.mode,
    villagerSelected:
      source.firstChapter.mode === 'completed' ||
      hasObservedVillagerInteraction(source),
    completedOnDay: source.firstChapter.completedOnDay,
    activeStepId,
    completedCount,
    totalCount: FIRST_CHAPTER_STEP_ORDER.length,
    steps,
  };
}

/**
 * Synchronizes persisted chapter state against observed simulation outcomes,
 * transitioning an active chapter to `completed` once all steps are met.
 */
export function syncFirstChapterState(
  source: FirstChapterEvaluationSource,
): FirstChapterState {
  if (source.firstChapter.mode === 'completed') {
    if (source.firstChapter.villagerSelected) {
      return source.firstChapter;
    }
    return {
      ...source.firstChapter,
      villagerSelected: true,
    };
  }

  const villagerSelected =
    source.firstChapter.villagerSelected || hasObservedVillagerInteraction(source);

  const updatedSource: FirstChapterEvaluationSource =
    villagerSelected === source.firstChapter.villagerSelected
      ? source
      : {
          ...source,
          firstChapter: {
            ...source.firstChapter,
            villagerSelected,
          },
        };

  if (
    updatedSource.firstChapter.mode === 'active' &&
    areAllFirstChapterStepsCompleted(updatedSource)
  ) {
    return {
      mode: 'completed',
      villagerSelected: true,
      completedOnDay: source.dayCycle.day,
    };
  }

  if (villagerSelected !== source.firstChapter.villagerSelected) {
    return {
      ...source.firstChapter,
      villagerSelected,
    };
  }

  return source.firstChapter;
}

/**
 * Derives an initial chapter state when migrating legacy saves (v1–v3)
 * based on the village progress already present in the save.
 */
export function deriveMigratedFirstChapterState(
  source: Omit<FirstChapterEvaluationSource, 'firstChapter'>,
): FirstChapterState {
  return syncFirstChapterState({
    ...source,
    firstChapter: createInitialFirstChapterState(),
  });
}
