import type { MapSnapshot } from '../game/mapBridge';
import type {
  FirstChapterMode,
  FirstChapterStepId,
  FirstChapterStepStatus,
} from '../sim/firstChapter';

export type ChapterFeedbackTone =
  | 'neutral'
  | 'in-progress'
  | 'blocked'
  | 'failure'
  | 'completed';

export interface ChapterActionFailure {
  readonly sequence: number;
  readonly message: string;
}

export interface FirstChapterStepViewModel {
  readonly id: FirstChapterStepId;
  readonly stepNumber: number;
  readonly title: string;
  readonly instruction: string;
  readonly progressLabel: string;
  readonly status: FirstChapterStepStatus;
  readonly statusIcon: '✓' | '▸' | '○';
}

export interface FirstChapterUiViewModel {
  readonly mode: FirstChapterMode;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly progressPercent: number;
  readonly sitePhaseBadgeText: string;
  readonly headerBadgeTone: 'walkable' | 'warning' | 'blocked' | 'inactive';
  readonly headerBadgeIcon: '✓' | '▸' | '!' | '✕' | '○';
  readonly headerBadgeText: string;
  readonly activeStep: FirstChapterStepViewModel | null;
  readonly calloutTone: 'none' | 'in-progress' | 'blocked' | 'failure';
  readonly calloutIcon: '▸' | '!' | '✕' | '';
  readonly calloutText: string | null;
  readonly isShortageCallout: boolean;
  readonly summaryText: string;
  readonly steps: readonly FirstChapterStepViewModel[];
}

const STEP_TITLES: Record<FirstChapterStepId, string> = {
  'select-villager': 'Select a villager',
  'gather-water': 'Gather water from the well',
  'gather-stone': 'Gather 3 stone for building',
  'harvest-food': 'Tend the growing plot and harvest food',
  'place-building': 'Place a 2×2 building site',
  'complete-building': 'Construct the placed building',
  'daily-food-cycle': 'Reach the next daily food cycle',
};

const CHAPTER_MODE_LABELS: Record<FirstChapterMode, 'Active' | 'Skipped' | 'Complete'> = {
  active: 'Active',
  skipped: 'Skipped',
  completed: 'Complete',
};

const SITE_PHASE_BADGE_LABELS: Record<FirstChapterMode, string> = {
  active: 'Cycle 1 · First village chapter',
  skipped: 'Cycle 1 · Sandbox play',
  completed: 'Cycle 1 · Chapter complete',
};

/** Formats a chapter mode into a concise label for summaries and save readouts. */
export function formatChapterModeLabel(
  mode: FirstChapterMode,
): 'Active' | 'Skipped' | 'Complete' {
  return CHAPTER_MODE_LABELS[mode];
}

/** Formats the top-level site phase badge to reflect active chapter, skipped sandbox, or completion. */
export function formatSitePhaseBadge(mode: FirstChapterMode): string {
  return SITE_PHASE_BADGE_LABELS[mode];
}

function getStepInstruction(
  stepId: FirstChapterStepId,
  snapshot: MapSnapshot,
): string {
  switch (stepId) {
    case 'select-villager':
      return 'Click any villager on the map, choose a card in the Villagers roster, or focus the map and press V or 1–9.';
    case 'gather-water':
      return 'With a villager selected, select Gather water or press G while the map is focused. Gathering repeats until you stop or switch jobs.';
    case 'gather-stone':
      return 'Select a villager and choose Gather stone (or press T on the focused map). One order repeats until you have 3 stone or switch jobs.';
    case 'harvest-food':
      return `Select a villager and choose Tend plot (or press F on the focused map) to harvest food (+${snapshot.foodHarvestYield} food per cycle; uses 1 water each round).`;
    case 'place-building':
      return `Choose Highland House in the build menu (or press B on the focused map), move to a valid open site (arrow keys or pointer), and press Enter or Confirm placement (${snapshot.buildingStoneCost} stone).`;
    case 'complete-building':
      return 'Select any villager and choose Build site (C on the focused map) or Assign builder on the site card to finish construction.';
    case 'daily-food-cycle':
      return `Keep ${snapshot.dailyFoodRequired} food stocked when Day ${snapshot.day} ends (F). Crops need water and the village drinks ${snapshot.dailyWaterRequired}/day (G).`;
  }
}

function getStepProgressLabel(
  stepId: FirstChapterStepId,
  completed: boolean,
  currentCount: number,
  targetCount: number,
  snapshot: MapSnapshot,
): string {
  switch (stepId) {
    case 'select-villager':
      return completed ? 'Selected' : '0 / 1';
    case 'gather-water':
      return `${currentCount} / ${targetCount} water`;
    case 'gather-stone':
      return `${currentCount} / ${targetCount} stone`;
    case 'harvest-food':
      return `${currentCount} / ${targetCount} harvest`;
    case 'place-building':
      return `${currentCount} / ${targetCount} site`;
    case 'complete-building':
      return `${currentCount} / ${targetCount} built`;
    case 'daily-food-cycle':
      return completed
        ? 'Upkeep met'
        : `Day ${snapshot.day} (${snapshot.foodCount} / ${snapshot.dailyFoodRequired} food)`;
  }
}

function deriveActiveCallout(
  activeStepId: FirstChapterStepId,
  snapshot: MapSnapshot,
  recentFailure: ChapterActionFailure | null | undefined,
): {
  readonly tone: 'none' | 'in-progress' | 'blocked' | 'failure';
  readonly icon: '▸' | '!' | '✕' | '';
  readonly text: string | null;
  readonly isShortageCallout: boolean;
} {
  // 1. Explicit failure states
  if (
    activeStepId === 'daily-food-cycle' &&
    snapshot.lastDailyUpkeep !== null &&
    snapshot.lastDailyUpkeep.shortage > 0
  ) {
    const lu = snapshot.lastDailyUpkeep;
    return {
      tone: 'failure',
      icon: '✕',
      text: `Day ${lu.day} upkeep fell short by ${lu.shortage} food (needed ${lu.required}, consumed ${lu.consumed}). Assign Tend plot (F) to stock at least ${snapshot.dailyFoodRequired} food before Day ${snapshot.day + 1}.`,
      isShortageCallout: true,
    };
  }

  if (recentFailure) {
    return {
      tone: 'failure',
      icon: '✕',
      text: `Action failed: ${recentFailure.message}`,
      isShortageCallout: false,
    };
  }

  // 2. Live blocked states derived from simulation state
  if (activeStepId === 'gather-water') {
    const hasWaterWorker = snapshot.villagers.some(
      (v) => v.activeTaskKind === 'gather-water',
    );
    if (!hasWaterWorker && snapshot.availableWellWorkPositions === 0) {
      return {
        tone: 'blocked',
        icon: '!',
        text: 'Blocked: Both village well work spots are currently occupied. Wait for a spot to open before assigning Gather water.',
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'gather-stone') {
    const hasStoneWorker = snapshot.villagers.some(
      (v) => v.activeTaskKind === 'gather-stone',
    );
    if (!hasStoneWorker && snapshot.availableStoneWorkPositions === 0) {
      return {
        tone: 'blocked',
        icon: '!',
        text: 'Blocked: The upper limestone boulder work spot is currently occupied. Wait for it to clear before assigning Gather stone.',
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'harvest-food') {
    const waitingWorker = snapshot.villagers.find(
      (v) => v.activity === 'waiting-for-water',
    );
    if (waitingWorker) {
      return {
        tone: 'blocked',
        icon: '!',
        text: `Waiting for water: ${waitingWorker.label} is ready at the plot. Select another villager and press Gather water (G) to start growing.`,
        isShortageCallout: false,
      };
    }
    const hasPlotWorker = snapshot.villagers.some(
      (v) => v.activeTaskKind === 'tend-plot',
    );
    if (!hasPlotWorker && snapshot.availableFoodWorkPositions === 0) {
      return {
        tone: 'blocked',
        icon: '!',
        text: 'Blocked: The growing-plot work spot is currently occupied. Wait for it to clear before assigning Tend plot.',
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'place-building') {
    if (
      snapshot.placementActive &&
      snapshot.placementPreview &&
      !snapshot.placementPreview.siteValid
    ) {
      return {
        tone: 'blocked',
        icon: '!',
        text: `Placement blocked: ${snapshot.placementPreview.message}`,
        isShortageCallout: false,
      };
    }
    if (snapshot.stoneCount < snapshot.buildingStoneCost) {
      return {
        tone: 'blocked',
        icon: '!',
        text: `Blocked: Placing a 2×2 site needs ${snapshot.buildingStoneCost} stone (${snapshot.stoneCount} / ${snapshot.buildingStoneCost} available). Gather stone (T) first.`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'daily-food-cycle') {
    const waitingWorker = snapshot.villagers.find(
      (v) => v.activity === 'waiting-for-water',
    );
    if (waitingWorker) {
      return {
        tone: 'blocked',
        icon: '!',
        text: `Waiting for water: ${waitingWorker.label} is ready at the plot. Select another villager and press Gather water (G) to start growing.`,
        isShortageCallout: false,
      };
    }
    const hasPlotWorker = snapshot.villagers.some(
      (v) =>
        v.activity === 'moving-to-plot' ||
        v.activity === 'tending-plot' ||
        v.activity === 'waiting-for-water',
    );
    if (snapshot.foodCount < snapshot.dailyFoodRequired && !hasPlotWorker) {
      return {
        tone: 'blocked',
        icon: '!',
        text: `At risk of shortfall: Food is ${snapshot.foodCount} / ${snapshot.dailyFoodRequired} with nobody tending the plot. Assign Tend plot (F) before Day ${snapshot.day} ends.`,
        isShortageCallout: true,
      };
    }
  }

  // 3. Live in-progress feedback
  if (activeStepId === 'gather-water') {
    const worker = snapshot.villagers.find(
      (v) => v.activity === 'moving-to-well' || v.activity === 'gathering-water',
    );
    if (worker) {
      const detail =
        worker.activity === 'gathering-water'
          ? `drawing water at the well (${Math.round(worker.gatheringProgress * 100)}%)`
          : 'walking to the village well';
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: ${worker.label} is ${detail}.`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'gather-stone') {
    const worker = snapshot.villagers.find(
      (v) => v.activity === 'moving-to-stone' || v.activity === 'gathering-stone',
    );
    if (worker) {
      const detail =
        worker.activity === 'gathering-stone'
          ? `gathering stone (${Math.round(worker.gatheringProgress * 100)}%)`
          : 'walking to the limestone boulder';
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: ${worker.label} is ${detail} (${snapshot.stoneCount} / ${snapshot.buildingStoneCost} stone stocked).`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'harvest-food') {
    const worker = snapshot.villagers.find(
      (v) => v.activity === 'moving-to-plot' || v.activity === 'tending-plot',
    );
    if (worker) {
      const detail =
        worker.activity === 'tending-plot'
          ? `tending the growing plot (${Math.round(worker.gatheringProgress * 100)}%)`
          : 'walking to the growing plot';
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: ${worker.label} is ${detail}.`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'place-building') {
    if (snapshot.placementActive && snapshot.placementPreview?.valid) {
      const { col, row } = snapshot.placementPreview.origin;
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: Valid ${snapshot.placementPreview.footprint.cols}×${snapshot.placementPreview.footprint.rows} site previewed at Col ${col}, Row ${row}. Press Enter or choose Confirm placement to place it.`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'complete-building') {
    const activeSite = snapshot.constructionSites.find(
      (site) => site.status === 'under-construction' && site.assignedBuilderLabel !== null,
    );
    if (activeSite) {
      const percent = Math.round(activeSite.progress * 100);
      const detail =
        activeSite.builderPhase === 'constructing'
          ? `building (${percent}%)`
          : 'walking to site';
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: ${activeSite.assignedBuilderLabel} is ${detail} at ${activeSite.label}.`,
        isShortageCallout: false,
      };
    }
  }

  if (activeStepId === 'daily-food-cycle') {
    if (snapshot.foodCount >= snapshot.dailyFoodRequired) {
      const dayPercent = Math.round(snapshot.dayProgress * 100);
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `Ready for Day ${snapshot.day + 1} upkeep (${snapshot.foodCount} / ${snapshot.dailyFoodRequired} food stocked · ${dayPercent}% through Day ${snapshot.day}).`,
        isShortageCallout: false,
      };
    }
    const tender = snapshot.villagers.find(
      (v) => v.activity === 'moving-to-plot' || v.activity === 'tending-plot',
    );
    if (tender) {
      return {
        tone: 'in-progress',
        icon: '▸',
        text: `In progress: ${tender.label} is tending the growing plot toward ${snapshot.dailyFoodRequired} shared food (${snapshot.foodCount} / ${snapshot.dailyFoodRequired} stocked).`,
        isShortageCallout: false,
      };
    }
  }

  return {
    tone: 'none',
    icon: '',
    text: null,
    isShortageCallout: false,
  };
}

/** Derives accessible view-model state for the guided first village chapter panel. */
export function deriveFirstChapterUiState(
  snapshot: MapSnapshot,
  recentFailure?: ChapterActionFailure | null,
): FirstChapterUiViewModel {
  const chapter = snapshot.firstChapter;
  const steps: FirstChapterStepViewModel[] = chapter.steps.map((step, index) => ({
    id: step.id,
    stepNumber: index + 1,
    title: STEP_TITLES[step.id],
    instruction: getStepInstruction(step.id, snapshot),
    progressLabel: getStepProgressLabel(
      step.id,
      step.completed,
      step.currentCount,
      step.targetCount,
      snapshot,
    ),
    status: step.status,
    statusIcon:
      step.status === 'completed' ? '✓' : step.status === 'active' ? '▸' : '○',
  }));

  const progressPercent =
    chapter.totalCount > 0
      ? Math.round((chapter.completedCount / chapter.totalCount) * 100)
      : 0;

  if (chapter.mode === 'completed') {
    const daySuffix =
      chapter.completedOnDay !== null ? ` on Day ${chapter.completedOnDay}` : '';
    return {
      mode: 'completed',
      completedCount: chapter.completedCount,
      totalCount: chapter.totalCount,
      progressPercent: 100,
      sitePhaseBadgeText: formatSitePhaseBadge('completed'),
      headerBadgeTone: 'walkable',
      headerBadgeIcon: '✓',
      headerBadgeText: 'Chapter complete · Sandbox play',
      activeStep: null,
      calloutTone: 'none',
      calloutIcon: '',
      calloutText: null,
      isShortageCallout: false,
      summaryText: `First village chapter completed${daySuffix} (${chapter.completedCount} / ${chapter.totalCount} goals). Continue freely in sandbox play — gather resources, tend the growing plot, place and build 2×2 structures, and save locally at any time.`,
      steps,
    };
  }

  if (chapter.mode === 'skipped') {
    return {
      mode: 'skipped',
      completedCount: chapter.completedCount,
      totalCount: chapter.totalCount,
      progressPercent,
      sitePhaseBadgeText: formatSitePhaseBadge('skipped'),
      headerBadgeTone: 'inactive',
      headerBadgeIcon: '○',
      headerBadgeText: 'Sandbox play (guide skipped)',
      activeStep: null,
      calloutTone: 'none',
      calloutIcon: '',
      calloutText: null,
      isShortageCallout: false,
      summaryText: `Guided onboarding skipped (${chapter.completedCount} / ${chapter.totalCount} goals met so far). All village actions and sandbox play are open; choose Resume guide to return to the checklist.`,
      steps,
    };
  }

  const activeStep =
    steps.find((step) => step.id === chapter.activeStepId) ?? steps[0] ?? null;
  const callout = activeStep
    ? deriveActiveCallout(activeStep.id, snapshot, recentFailure)
    : {
        tone: 'none' as const,
        icon: '' as const,
        text: null,
        isShortageCallout: false,
      };

  const stepNumber = activeStep?.stepNumber ?? chapter.totalCount;
  let headerBadgeTone: FirstChapterUiViewModel['headerBadgeTone'] = 'walkable';
  let headerBadgeIcon: FirstChapterUiViewModel['headerBadgeIcon'] = '▸';
  let headerBadgeText = `Step ${stepNumber} of ${chapter.totalCount}`;

  if (callout.tone === 'failure') {
    headerBadgeTone = 'blocked';
    headerBadgeIcon = '✕';
    headerBadgeText = `Step ${stepNumber} of ${chapter.totalCount} · Attention needed`;
  } else if (callout.tone === 'blocked') {
    headerBadgeTone = 'warning';
    headerBadgeIcon = '!';
    headerBadgeText = `Step ${stepNumber} of ${chapter.totalCount} · Blocked`;
  }

  return {
    mode: 'active',
    completedCount: chapter.completedCount,
    totalCount: chapter.totalCount,
    progressPercent,
    sitePhaseBadgeText: formatSitePhaseBadge('active'),
    headerBadgeTone,
    headerBadgeIcon,
    headerBadgeText,
    activeStep,
    calloutTone: callout.tone,
    calloutIcon: callout.icon,
    calloutText: callout.text,
    isShortageCallout: callout.isShortageCallout,
    summaryText: `${chapter.completedCount} of ${chapter.totalCount} onboarding goals complete.`,
    steps,
  };
}

/** Formats the initial or newly loaded live-region status message for the chapter panel. */
export function describeInitialFirstChapterStatus(snapshot: MapSnapshot): string {
  const ui = deriveFirstChapterUiState(snapshot);

  if (ui.mode === 'completed') {
    return ui.summaryText;
  }

  if (ui.mode === 'skipped') {
    return ui.summaryText;
  }

  if (ui.activeStep) {
    return `Guided chapter active (${ui.completedCount} of ${ui.totalCount} goals complete). Current goal: ${ui.activeStep.title}. ${ui.activeStep.instruction}`;
  }

  return 'Guided first village chapter active.';
}

/** Computes discrete live-region chapter transition announcements across snapshot updates. */
export function describeFirstChapterTransition(
  prev: MapSnapshot,
  next: MapSnapshot,
): { readonly tone: ChapterFeedbackTone; readonly message: string } | null {
  if (next.sessionRevision !== prev.sessionRevision) {
    return null;
  }

  const prevChapter = prev.firstChapter;
  const nextChapter = next.firstChapter;

  if (prevChapter.mode !== 'completed' && nextChapter.mode === 'completed') {
    const daySuffix =
      nextChapter.completedOnDay !== null ? ` on Day ${nextChapter.completedOnDay}` : '';
    return {
      tone: 'completed',
      message: `First village chapter complete${daySuffix}! All ${nextChapter.totalCount} goals met — continue freely in sandbox play.`,
    };
  }

  if (prevChapter.mode === 'active' && nextChapter.mode === 'skipped') {
    return {
      tone: 'neutral',
      message:
        'Guided chapter skipped. Sandbox play is open — choose Resume guide anytime to pick up where you left off.',
    };
  }

  if (prevChapter.mode === 'skipped' && nextChapter.mode === 'active') {
    const ui = deriveFirstChapterUiState(next);
    if (ui.activeStep) {
      return {
        tone: 'in-progress',
        message: `Guided chapter resumed (${ui.completedCount} of ${ui.totalCount} complete). Current goal: ${ui.activeStep.title}.`,
      };
    }
    return {
      tone: 'in-progress',
      message: 'Guided chapter resumed.',
    };
  }

  if (
    nextChapter.mode === 'active' &&
    (nextChapter.completedCount > prevChapter.completedCount ||
      nextChapter.activeStepId !== prevChapter.activeStepId)
  ) {
    const ui = deriveFirstChapterUiState(next);
    const newlyCompleted = nextChapter.steps.filter(
      (step, index) => step.completed && !prevChapter.steps[index]?.completed,
    );
    const completedLabel =
      newlyCompleted.length > 0
        ? newlyCompleted.map((s) => STEP_TITLES[s.id]).join(' and ')
        : 'Goal';
    if (ui.activeStep) {
      return {
        tone: 'completed',
        message: `Completed: ${completedLabel}. Next goal (${ui.activeStep.stepNumber} of ${ui.totalCount}): ${ui.activeStep.title}.`,
      };
    }
  }

  return null;
}
