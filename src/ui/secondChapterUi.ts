import type { MapSnapshot } from '../game/mapBridge';
import type {
  SecondChapterStepId,
  SecondChapterStepStatus,
} from '../sim/secondChapter';

export interface SecondChapterStepViewModel {
  readonly id: SecondChapterStepId;
  readonly stepNumber: number;
  readonly title: string;
  readonly instruction: string;
  readonly progressLabel: string;
  readonly status: SecondChapterStepStatus;
  readonly statusIcon: '✓' | '▸' | '○';
}

export interface SecondChapterUiViewModel {
  readonly visible: boolean;
  readonly mode: 'locked' | 'active' | 'skipped' | 'completed';
  readonly completedCount: number;
  readonly totalCount: number;
  readonly progressPercent: number;
  readonly headerBadgeText: string;
  readonly activeStep: SecondChapterStepViewModel | null;
  readonly summaryText: string;
  readonly steps: readonly SecondChapterStepViewModel[];
}

const STEP_TITLES: Record<SecondChapterStepId, string> = {
  'welcome-first-family': 'Welcome your first family.',
  'finish-second-field': 'Finish a second field.',
  'reach-nine-and-sustain':
    'Reach 9 villagers and have one dawn with enough food and water for all 9.',
};

function getStepInstruction(
  stepId: SecondChapterStepId,
  snapshot: MapSnapshot,
): string {
  switch (stepId) {
    case 'welcome-first-family':
      return snapshot.familyStatus.statusMessage
        ? snapshot.familyStatus.statusMessage
        : 'Keep a finished Highland House and enough food and water after dawn for the next family (5 food and 5 water remaining for the first family).';
    case 'finish-second-field':
      return 'Choose Growing Field (2 stone) in the build menu, place it on terraced farmland (rows 12 to 15), and assign a builder to finish it.';
    case 'reach-nine-and-sustain':
      return snapshot.villagers.length < 9
        ? `Build up to 3 Highland Houses and keep enough food and water for each arriving family (${snapshot.villagers.length} / 9 villagers). A Rain Cistern (4 stone) adds 6 water every dawn.`
        : 'Keep at least 9 food and 9 water stocked at dawn so all 9 villagers eat and drink with no shortage.';
  }
}

function getStepProgressLabel(
  stepId: SecondChapterStepId,
  completed: boolean,
  currentCount: number,
  targetCount: number,
): string {
  switch (stepId) {
    case 'welcome-first-family':
      return `${currentCount} / ${targetCount} family`;
    case 'finish-second-field':
      return `${currentCount} / ${targetCount} field`;
    case 'reach-nine-and-sustain':
      return completed ? 'Sustained' : `${currentCount} / ${targetCount} villagers`;
  }
}

/** Derives the UI view-model for the second chapter ("A growing village"). */
export function deriveSecondChapterUiState(
  snapshot: MapSnapshot,
): SecondChapterUiViewModel {
  const sc = snapshot.secondChapter;
  const visible = sc.mode !== 'locked';
  const steps: SecondChapterStepViewModel[] = sc.steps.map((step, index) => ({
    id: step.id,
    stepNumber: index + 1,
    title: STEP_TITLES[step.id],
    instruction: getStepInstruction(step.id, snapshot),
    progressLabel: getStepProgressLabel(
      step.id,
      step.completed,
      step.currentCount,
      step.targetCount,
    ),
    status: step.status,
    statusIcon: step.completed ? '✓' : step.status === 'active' ? '▸' : '○',
  }));
  const activeStep = steps.find((step) => step.id === sc.activeStepId) ?? null;
  const progressPercent = Math.round((sc.completedCount / sc.totalCount) * 100);

  if (sc.mode === 'completed') {
    return {
      visible,
      mode: sc.mode,
      completedCount: sc.completedCount,
      totalCount: sc.totalCount,
      progressPercent: 100,
      headerBadgeText: 'Chapter complete',
      activeStep: null,
      summaryText:
        sc.completedOnDay !== null
          ? `A growing village completed on Day ${sc.completedOnDay}. All 9 villagers are settled.`
          : 'A growing village completed. All 9 villagers are settled.',
      steps,
    };
  }

  if (sc.mode === 'skipped') {
    return {
      visible,
      mode: sc.mode,
      completedCount: sc.completedCount,
      totalCount: sc.totalCount,
      progressPercent,
      headerBadgeText: 'Guide skipped',
      activeStep: null,
      summaryText:
        'Second chapter guide skipped. Play freely or resume anytime — goals still count in the background.',
      steps,
    };
  }

  return {
    visible,
    mode: sc.mode,
    completedCount: sc.completedCount,
    totalCount: sc.totalCount,
    progressPercent,
    headerBadgeText: `Goal ${Math.min(sc.completedCount + 1, sc.totalCount)} of ${sc.totalCount}`,
    activeStep,
    summaryText: activeStep
      ? activeStep.instruction
      : 'Keep growing your village.',
    steps,
  };
}
