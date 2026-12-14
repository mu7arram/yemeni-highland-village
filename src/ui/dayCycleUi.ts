import type { MapSnapshot } from '../game/mapBridge';
import type { DayPhase } from '../sim/dayCycle';

export interface DayCycleUiState {
  readonly dayLabel: string;
  readonly phaseLabel: string;
  readonly phaseDescription: string;
  readonly dayProgressPercent: number;
  readonly upkeepRuleLabel: string;
  readonly hasActiveShortage: boolean;
  readonly upkeepBadgeTone: 'walkable' | 'warning' | 'inactive';
  readonly upkeepBadgeIcon: '✓' | '!' | '○';
  readonly upkeepBadgeText: 'Upkeep met' | 'Food shortage' | 'Upkeep pending';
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

/** Derives accessible badges, labels, and upkeep status summary for the daily rhythm panel. */
export function deriveDayCycleUiState(snapshot: MapSnapshot): DayCycleUiState {
  const phaseLabel = formatDayPhaseLabel(snapshot.dayPhase);
  const phaseDescription = getDayPhaseDescription(snapshot.dayPhase);
  const dayProgressPercent = Math.round(snapshot.dayProgress * 100);
  const upkeepRuleLabel = `${snapshot.dailyFoodRequired} food / day (${snapshot.foodPerVillagerPerDay} per villager)`;
  const lastUpkeep = snapshot.lastDailyUpkeep;
  const hasActiveShortage = lastUpkeep !== null && lastUpkeep.shortage > 0;

  if (lastUpkeep === null) {
    return {
      dayLabel: `Day ${snapshot.day}`,
      phaseLabel,
      phaseDescription,
      dayProgressPercent,
      upkeepRuleLabel,
      hasActiveShortage: false,
      upkeepBadgeTone: 'inactive',
      upkeepBadgeIcon: '○',
      upkeepBadgeText: 'Upkeep pending',
      summaryText: `Upkeep settles at day end (${snapshot.dailyFoodRequired} food/day). Shared food: ${snapshot.foodCount}.`,
    };
  }

  if (hasActiveShortage) {
    return {
      dayLabel: `Day ${snapshot.day}`,
      phaseLabel,
      phaseDescription,
      dayProgressPercent,
      upkeepRuleLabel,
      hasActiveShortage: true,
      upkeepBadgeTone: 'warning',
      upkeepBadgeIcon: '!',
      upkeepBadgeText: 'Food shortage',
      summaryText: `Day ${lastUpkeep.day} upkeep short by ${lastUpkeep.shortage} food (needed ${lastUpkeep.required}, consumed ${lastUpkeep.consumed}). Shared food: ${snapshot.foodCount}.`,
    };
  }

  return {
    dayLabel: `Day ${snapshot.day}`,
    phaseLabel,
    phaseDescription,
    dayProgressPercent,
    upkeepRuleLabel,
    hasActiveShortage: false,
    upkeepBadgeTone: 'walkable',
    upkeepBadgeIcon: '✓',
    upkeepBadgeText: 'Upkeep met',
    summaryText: `Day ${lastUpkeep.day} upkeep met (consumed ${lastUpkeep.consumed} of ${lastUpkeep.required} food). Shared food: ${snapshot.foodCount}.`,
  };
}

/** Formats the initial or newly loaded live-region status message for the daily rhythm panel. */
export function describeInitialDayCycleStatus(snapshot: MapSnapshot): string {
  const phaseLabel = formatDayPhaseLabel(snapshot.dayPhase);
  const lastUpkeep = snapshot.lastDailyUpkeep;

  if (lastUpkeep === null) {
    return `Day ${snapshot.day} (${phaseLabel}). Daily upkeep uses ${snapshot.dailyFoodRequired} shared food (${snapshot.foodPerVillagerPerDay} per villager) at each day boundary.`;
  }

  if (lastUpkeep.shortage > 0) {
    return `Day ${snapshot.day} (${phaseLabel}). Food shortage on Day ${lastUpkeep.day}: needed ${lastUpkeep.required} food, consumed ${lastUpkeep.consumed} (short by ${lastUpkeep.shortage}); food stock is ${snapshot.foodCount}.`;
  }

  return `Day ${snapshot.day} (${phaseLabel}). Day ${lastUpkeep.day} upkeep met (${lastUpkeep.consumed} food consumed; ${snapshot.foodCount} food in stock).`;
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
    if (lu.shortage > 0) {
      return `Day ${lu.day} started (${phaseLabel}). Food shortage: needed ${lu.required} food, consumed ${lu.consumed} (short by ${lu.shortage}); food stock stays at ${lu.remainingFood}. Assign Tend plot (F) to grow more food.`;
    }
    return `Day ${lu.day} started (${phaseLabel}). Consumed ${lu.consumed} food for village upkeep (${lu.remainingFood} food remaining).`;
  }

  return null;
}
