import type { MapSnapshot } from '../game/mapBridge';
import type { DailyFoodUpkeepReport, DayPhase } from '../sim/dayCycle';

export interface DayCycleUiState {
  readonly dayLabel: string;
  readonly phaseLabel: string;
  readonly phaseDescription: string;
  readonly dayProgressPercent: number;
  readonly upkeepRuleLabel: string;
  readonly hasActiveShortage: boolean;
  readonly isTired: boolean;
  readonly foodDaysRemaining: number;
  readonly waterDaysRemaining: number | null;
  readonly upcomingShortageWarning: string | null;
  readonly compactUpcomingShortageWarning: string | null;
  readonly upkeepBadgeTone: 'walkable' | 'warning' | 'inactive';
  readonly upkeepBadgeIcon: '✓' | '!' | '○';
  readonly upkeepBadgeText:
    | 'Upkeep met'
    | 'Food shortage'
    | 'Water shortage'
    | 'Food & water shortage'
    | 'Upkeep pending';
  readonly summaryText: string;
}

const DAY_PHASE_LABELS: Record<DayPhase, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  night: 'Night',
};

const DAY_PHASE_DESCRIPTIONS: Record<DayPhase, string> = {
  morning: 'Warm early light',
  midday: 'Clear highland sun',
  evening: 'Warm late-afternoon light',
  night: 'Restrained twilight',
};

/** Formats a day-cycle phase identifier into a player-facing label. */
export function formatDayPhaseLabel(phase: DayPhase): string {
  return DAY_PHASE_LABELS[phase];
}

/** Returns a brief, calm description for the current time-of-day phase. */
export function getDayPhaseDescription(phase: DayPhase): string {
  return DAY_PHASE_DESCRIPTIONS[phase];
}

/** Returns whole days current food stock will cover at the daily upkeep rate. */
export function getFoodDaysRemaining(snapshot: MapSnapshot): number {
  if (snapshot.dailyFoodRequired <= 0) {
    return 0;
  }
  return Math.floor(snapshot.foodCount / snapshot.dailyFoodRequired);
}

/** Returns whole days current water stock will cover, or null while drinking water is not yet active. */
export function getWaterDaysRemaining(snapshot: MapSnapshot): number | null {
  if (!snapshot.isWaterUpkeepActive || snapshot.dailyWaterRequired <= 0) {
    return null;
  }
  return Math.floor(snapshot.waterCount / snapshot.dailyWaterRequired);
}

function formatShortageDetail(report: DailyFoodUpkeepReport): {
  readonly missingText: string;
  readonly actionText: string;
  readonly badgeText:
    | 'Food shortage'
    | 'Water shortage'
    | 'Food & water shortage'
    | 'Upkeep met';
} {
  const shortFood = report.shortage > 0;
  const shortWater = report.waterShortage > 0;

  if (shortFood && shortWater) {
    return {
      missingText: `${report.shortage} food and ${report.waterShortage} water`,
      actionText: 'Assign Gather water (G) and Tend plot (F) before the next dawn.',
      badgeText: 'Food & water shortage',
    };
  }
  if (shortWater) {
    return {
      missingText: `${report.waterShortage} water`,
      actionText: 'Assign Gather water (G) before the next dawn.',
      badgeText: 'Water shortage',
    };
  }
  if (shortFood) {
    return {
      missingText: `${report.shortage} food`,
      actionText: 'Assign Tend plot (F) before the next dawn.',
      badgeText: 'Food shortage',
    };
  }
  return {
    missingText: '',
    actionText: '',
    badgeText: 'Upkeep met',
  };
}

/** Builds the evening/night pre-dawn warning naming what will be short and by how much. */
export function deriveUpcomingShortageWarning(snapshot: MapSnapshot): string | null {
  if (snapshot.dayPhase !== 'evening' && snapshot.dayPhase !== 'night') {
    return null;
  }

  const foodGap = Math.max(0, snapshot.dailyFoodRequired - snapshot.foodCount);
  const waterGap = snapshot.isWaterUpkeepActive
    ? Math.max(0, snapshot.dailyWaterRequired - snapshot.waterCount)
    : 0;

  if (foodGap === 0 && waterGap === 0) {
    return null;
  }

  const nextDay = snapshot.day + 1;
  if (foodGap > 0 && waterGap > 0) {
    return `Dawn warning: Day ${nextDay} will be short by ${foodGap} food and ${waterGap} water. Assign Tend plot (F) and Gather water (G).`;
  }
  if (waterGap > 0) {
    return `Dawn warning: Day ${nextDay} will be short by ${waterGap} water. Assign Gather water (G).`;
  }
  return `Dawn warning: Day ${nextDay} will be short by ${foodGap} food. Assign Tend plot (F).`;
}

/**
 * Builds a concise pre-dawn warning for compact/touch HUD presentation,
 * preserving exact shortage quantities and recommended actions without keyboard hints.
 */
export function deriveCompactUpcomingShortageWarning(snapshot: MapSnapshot): string | null {
  if (snapshot.dayPhase !== 'evening' && snapshot.dayPhase !== 'night') {
    return null;
  }

  const foodGap = Math.max(0, snapshot.dailyFoodRequired - snapshot.foodCount);
  const waterGap = snapshot.isWaterUpkeepActive
    ? Math.max(0, snapshot.dailyWaterRequired - snapshot.waterCount)
    : 0;

  if (foodGap === 0 && waterGap === 0) {
    return null;
  }

  if (foodGap > 0 && waterGap > 0) {
    return `${foodGap} food & ${waterGap} water needed by dawn · Tend plot & Gather water`;
  }
  if (waterGap > 0) {
    return `${waterGap} water needed by dawn · Gather water`;
  }
  return `${foodGap} food needed by dawn · Tend plot`;
}

/** Derives accessible badges, labels, and upkeep status summary for the daily rhythm panel. */
export function deriveDayCycleUiState(snapshot: MapSnapshot): DayCycleUiState {
  const phaseLabel = formatDayPhaseLabel(snapshot.dayPhase);
  const phaseDescription = getDayPhaseDescription(snapshot.dayPhase);
  const dayProgressPercent = Math.round(snapshot.dayProgress * 100);
  const foodDaysRemaining = getFoodDaysRemaining(snapshot);
  const waterDaysRemaining = getWaterDaysRemaining(snapshot);
  const upcomingShortageWarning = deriveUpcomingShortageWarning(snapshot);
  const compactUpcomingShortageWarning = deriveCompactUpcomingShortageWarning(snapshot);
  const upkeepRuleLabel = snapshot.isWaterUpkeepActive
    ? `${snapshot.dailyFoodRequired} food + ${snapshot.dailyWaterRequired} water / day`
    : `${snapshot.dailyFoodRequired} food / day (drinking starts after goals 1–6)`;
  const lastUpkeep = snapshot.lastDailyUpkeep;
  const hasActiveShortage =
    lastUpkeep !== null && (lastUpkeep.shortage > 0 || lastUpkeep.waterShortage > 0);

  if (lastUpkeep === null) {
    return {
      dayLabel: `Day ${snapshot.day}`,
      phaseLabel,
      phaseDescription,
      dayProgressPercent,
      upkeepRuleLabel,
      hasActiveShortage: false,
      isTired: false,
      foodDaysRemaining,
      waterDaysRemaining,
      upcomingShortageWarning,
      compactUpcomingShortageWarning,
      upkeepBadgeTone: 'inactive',
      upkeepBadgeIcon: '○',
      upkeepBadgeText: 'Upkeep pending',
      summaryText: snapshot.isWaterUpkeepActive
        ? `Dawn uses ${snapshot.dailyFoodRequired} food and ${snapshot.dailyWaterRequired} water. Food: ${snapshot.foodCount} · Water: ${snapshot.waterCount}.`
        : `Dawn uses ${snapshot.dailyFoodRequired} food (drinking starts after goals 1–6). Shared food: ${snapshot.foodCount}.`,
    };
  }

  if (hasActiveShortage) {
    const detail = formatShortageDetail(lastUpkeep);
    const tiredClause = snapshot.isTired
      ? ' Villagers are tired (work takes twice as long until a good dawn).'
      : '';
    return {
      dayLabel: `Day ${snapshot.day}`,
      phaseLabel,
      phaseDescription,
      dayProgressPercent,
      upkeepRuleLabel,
      hasActiveShortage: true,
      isTired: snapshot.isTired,
      foodDaysRemaining,
      waterDaysRemaining,
      upcomingShortageWarning,
      compactUpcomingShortageWarning,
      upkeepBadgeTone: 'warning',
      upkeepBadgeIcon: '!',
      upkeepBadgeText: detail.badgeText,
      summaryText: `Day ${lastUpkeep.day} dawn was short by ${detail.missingText}.${tiredClause} ${detail.actionText}`,
    };
  }

  const consumedText =
    lastUpkeep.waterRequired > 0
      ? `${lastUpkeep.consumed} food and ${lastUpkeep.waterConsumed} water`
      : `${lastUpkeep.consumed} of ${lastUpkeep.required} food`;

  return {
    dayLabel: `Day ${snapshot.day}`,
    phaseLabel,
    phaseDescription,
    dayProgressPercent,
    upkeepRuleLabel,
    hasActiveShortage: false,
    isTired: snapshot.isTired,
    foodDaysRemaining,
    waterDaysRemaining,
    upcomingShortageWarning,
    compactUpcomingShortageWarning,
    upkeepBadgeTone: 'walkable',
    upkeepBadgeIcon: '✓',
    upkeepBadgeText: 'Upkeep met',
    summaryText: `Day ${lastUpkeep.day} upkeep met (consumed ${consumedText}). Food: ${snapshot.foodCount} · Water: ${snapshot.waterCount}.`,
  };
}

/** Formats the initial or newly loaded live-region status message for the daily rhythm panel. */
export function describeInitialDayCycleStatus(snapshot: MapSnapshot): string {
  const phaseLabel = formatDayPhaseLabel(snapshot.dayPhase);
  const lastUpkeep = snapshot.lastDailyUpkeep;

  if (lastUpkeep === null) {
    return `Day ${snapshot.day} (${phaseLabel}). Daily upkeep uses ${snapshot.dailyFoodRequired} shared food (${snapshot.foodPerVillagerPerDay} per villager) at dawn; crops use 1 water per growing round.`;
  }

  if (lastUpkeep.shortage > 0 || lastUpkeep.waterShortage > 0) {
    const detail = formatShortageDetail(lastUpkeep);
    const tiredClause = snapshot.isTired
      ? ' Villagers are tired and work takes twice as long until a good dawn.'
      : '';
    return `Day ${snapshot.day} (${phaseLabel}). Day ${lastUpkeep.day} dawn was short by ${detail.missingText}.${tiredClause} ${detail.actionText}`;
  }

  const consumedText =
    lastUpkeep.waterRequired > 0
      ? `${lastUpkeep.consumed} food and ${lastUpkeep.waterConsumed} water`
      : `${lastUpkeep.consumed} food`;
  return `Day ${snapshot.day} (${phaseLabel}). Day ${lastUpkeep.day} upkeep met (${consumedText} consumed; food: ${snapshot.foodCount}, water: ${snapshot.waterCount}).`;
}

/** Computes discrete live-region day-boundary announcements across simulation snapshot transitions. */
export function describeDayCycleTransition(
  prev: MapSnapshot,
  next: MapSnapshot,
): string | null {
  if (next.sessionRevision !== prev.sessionRevision) {
    return null;
  }

  if (next.day > prev.day && next.lastDailyUpkeep !== null) {
    const lu = next.lastDailyUpkeep;
    const phaseLabel = formatDayPhaseLabel(next.dayPhase);
    if (lu.shortage > 0 || lu.waterShortage > 0) {
      const detail = formatShortageDetail(lu);
      const tiredClause = next.isTired
        ? ' Villagers are tired — gathering, growing, and building take twice as long until the next good dawn.'
        : '';
      return `Day ${lu.day} started (${phaseLabel}). Short by ${detail.missingText}.${tiredClause} ${detail.actionText}`;
    }
    const recoveryClause = prev.isTired && !next.isTired ? ' Villagers are rested again.' : '';
    const cisternClause =
      lu.cisternWaterAdded > 0
        ? ` Rain Cistern added +${lu.cisternWaterAdded} water.`
        : '';
    const familyClause =
      lu.arrivedVillagerIds.length > 0
        ? ` A new family moved in! Welcome ${lu.arrivedVillagerIds.length === 2 ? '2 new villagers' : `${lu.arrivedVillagerIds.length} new villagers`} (village population: ${next.villagers.length}).`
        : '';
    const consumedText =
      lu.waterRequired > 0
        ? `${lu.consumed} food and ${lu.waterConsumed} water`
        : `${lu.consumed} food`;
    return `Day ${lu.day} started (${phaseLabel}). Consumed ${consumedText} (${lu.remainingFood} food, ${next.waterCount} water remaining).${cisternClause}${familyClause}${recoveryClause}`;
  }

  const prevWarning = deriveUpcomingShortageWarning(prev);
  const nextWarning = deriveUpcomingShortageWarning(next);
  if (prevWarning === null && nextWarning !== null) {
    return nextWarning;
  }

  return null;
}
