import { GROWING_FIELD_KIND } from './buildingPlacement';
import type { DayCycleState } from './dayCycle';
import type { FirstChapterState } from './firstChapter';

export type SecondChapterMode = 'locked' | 'active' | 'skipped' | 'completed';

export type SecondChapterStepId =
  | 'welcome-first-family'
  | 'finish-second-field'
  | 'reach-nine-and-sustain';

export const SECOND_CHAPTER_STEP_ORDER: readonly SecondChapterStepId[] = [
  'welcome-first-family',
  'finish-second-field',
  'reach-nine-and-sustain',
];

export interface SecondChapterState {
  readonly mode: SecondChapterMode;
  readonly completedOnDay: number | null;
  readonly sustainedNineAtDawn: boolean;
}

export type SecondChapterStepStatus = 'completed' | 'active' | 'upcoming';

export interface SecondChapterStepProgress {
  readonly id: SecondChapterStepId;
  readonly completed: boolean;
  readonly status: SecondChapterStepStatus;
  readonly currentCount: number;
  readonly targetCount: number;
}

export interface SecondChapterProgressSummary {
  readonly mode: SecondChapterMode;
  readonly completedOnDay: number | null;
  readonly sustainedNineAtDawn: boolean;
  readonly activeStepId: SecondChapterStepId | null;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly steps: readonly SecondChapterStepProgress[];
}

export interface SecondChapterEvaluationSource {
  readonly villagers: readonly unknown[];
  readonly arrivedFamilies: readonly unknown[];
  readonly dayCycle: DayCycleState;
  readonly buildingPlacement: {
    readonly placedBuildings: readonly {
      readonly kind: string;
      readonly status: 'under-construction' | 'completed';
    }[];
  };
  readonly firstChapter: FirstChapterState;
  readonly secondChapter: SecondChapterState;
}

/** Creates the initial locked second-chapter state. */
export function createInitialSecondChapterState(): SecondChapterState {
  return {
    mode: 'locked',
    completedOnDay: null,
    sustainedNineAtDawn: false,
  };
}

/** Returns true when the last settled dawn fed and watered all 9 villagers with zero shortage. */
export function didSustainNineAtLastDawn(
  source: Pick<SecondChapterEvaluationSource, 'dayCycle'>,
): boolean {
  const lu = source.dayCycle.lastUpkeep;
  return (
    lu !== null &&
    lu.villagersFed >= 9 &&
    lu.shortage === 0 &&
    lu.waterRequired > 0 &&
    lu.waterShortage === 0
  );
}

/** Counts completed extra Growing Fields built by the player. */
export function countCompletedExtraFields(
  source: Pick<SecondChapterEvaluationSource, 'buildingPlacement'>,
): number {
  return source.buildingPlacement.placedBuildings.filter(
    (building) =>
      building.kind === GROWING_FIELD_KIND && building.status === 'completed',
  ).length;
}

/** Evaluates completion status for each of the 3 goals in "A growing village". */
export function evaluateSecondChapterStepCompletion(
  source: SecondChapterEvaluationSource,
): Record<
  SecondChapterStepId,
  { readonly completed: boolean; readonly currentCount: number; readonly targetCount: number }
> {
  const sustained =
    source.secondChapter.sustainedNineAtDawn || didSustainNineAtLastDawn(source);
  const familyCount = source.arrivedFamilies.length;
  const extraFieldCount = countCompletedExtraFields(source);
  const reachedNine = source.villagers.length >= 9;

  return {
    'welcome-first-family': {
      completed: familyCount >= 1,
      currentCount: Math.min(1, familyCount),
      targetCount: 1,
    },
    'finish-second-field': {
      completed: extraFieldCount >= 1,
      currentCount: Math.min(1, extraFieldCount),
      targetCount: 1,
    },
    'reach-nine-and-sustain': {
      completed: reachedNine && sustained,
      currentCount: sustained ? 9 : Math.min(9, source.villagers.length),
      targetCount: 9,
    },
  };
}

/** Returns true when all 3 goals of "A growing village" are satisfied. */
export function areAllSecondChapterStepsCompleted(
  source: SecondChapterEvaluationSource,
): boolean {
  const evalMap = evaluateSecondChapterStepCompletion(source);
  return SECOND_CHAPTER_STEP_ORDER.every((stepId) => evalMap[stepId].completed);
}

/** Derives the UI progress summary for "A growing village". */
export function deriveSecondChapterProgress(
  source: SecondChapterEvaluationSource,
): SecondChapterProgressSummary {
  const evalMap = evaluateSecondChapterStepCompletion(source);
  const activeStepId =
    source.secondChapter.mode === 'active'
      ? (SECOND_CHAPTER_STEP_ORDER.find((stepId) => !evalMap[stepId].completed) ?? null)
      : null;

  let completedCount = 0;
  const steps: SecondChapterStepProgress[] = SECOND_CHAPTER_STEP_ORDER.map((stepId) => {
    const stepEval = evalMap[stepId];
    if (stepEval.completed) {
      completedCount += 1;
    }
    const status: SecondChapterStepStatus = stepEval.completed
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
    mode: source.secondChapter.mode,
    completedOnDay: source.secondChapter.completedOnDay,
    sustainedNineAtDawn:
      source.secondChapter.sustainedNineAtDawn || didSustainNineAtLastDawn(source),
    activeStepId,
    completedCount,
    totalCount: SECOND_CHAPTER_STEP_ORDER.length,
    steps,
  };
}

/** Synchronizes second-chapter unlock, sticky dawn milestone, and completion state. */
export function syncSecondChapterState(
  source: SecondChapterEvaluationSource,
): SecondChapterState {
  const sustainedNineAtDawn =
    source.secondChapter.sustainedNineAtDawn || didSustainNineAtLastDawn(source);

  if (source.firstChapter.mode !== 'completed') {
    if (
      source.secondChapter.mode === 'locked' &&
      source.secondChapter.sustainedNineAtDawn === sustainedNineAtDawn
    ) {
      return source.secondChapter;
    }
    return {
      mode: 'locked',
      completedOnDay: null,
      sustainedNineAtDawn,
    };
  }

  const baseMode: SecondChapterMode =
    source.secondChapter.mode === 'locked' ? 'active' : source.secondChapter.mode;

  const evalSource: SecondChapterEvaluationSource = {
    ...source,
    secondChapter: {
      ...source.secondChapter,
      mode: baseMode,
      sustainedNineAtDawn,
    },
  };

  if (baseMode === 'completed') {
    if (
      source.secondChapter.mode === 'completed' &&
      source.secondChapter.sustainedNineAtDawn === sustainedNineAtDawn
    ) {
      return source.secondChapter;
    }
    return {
      mode: 'completed',
      completedOnDay: source.secondChapter.completedOnDay ?? source.dayCycle.day,
      sustainedNineAtDawn,
    };
  }

  if (baseMode === 'skipped') {
    if (
      source.secondChapter.mode === 'skipped' &&
      source.secondChapter.sustainedNineAtDawn === sustainedNineAtDawn
    ) {
      return source.secondChapter;
    }
    return {
      mode: 'skipped',
      completedOnDay: null,
      sustainedNineAtDawn,
    };
  }

  if (areAllSecondChapterStepsCompleted(evalSource)) {
    return {
      mode: 'completed',
      completedOnDay: source.dayCycle.day,
      sustainedNineAtDawn,
    };
  }

  if (
    source.secondChapter.mode === baseMode &&
    source.secondChapter.completedOnDay === null &&
    source.secondChapter.sustainedNineAtDawn === sustainedNineAtDawn
  ) {
    return source.secondChapter;
  }

  return {
    mode: baseMode,
    completedOnDay: null,
    sustainedNineAtDawn,
  };
}

/** Derives an initial second-chapter state when migrating older saves (v1–v6) to v7. */
export function deriveMigratedSecondChapterState(
  source: Omit<SecondChapterEvaluationSource, 'secondChapter'>,
): SecondChapterState {
  const sustainedNineAtDawn = didSustainNineAtLastDawn(source);
  if (source.firstChapter.mode !== 'completed') {
    return {
      mode: 'locked',
      completedOnDay: null,
      sustainedNineAtDawn,
    };
  }
  return syncSecondChapterState({
    ...source,
    secondChapter: {
      mode: 'active',
      completedOnDay: null,
      sustainedNineAtDawn,
    },
  });
}
