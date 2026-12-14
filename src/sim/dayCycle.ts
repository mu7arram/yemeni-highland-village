/**
 * Pure, deterministic day cycle and daily food upkeep rules.
 * Kept independent of React components and Phaser display objects.
 */

/** Default fixed simulation ticks per full village day (1200 * 20 ms = 24.0 s). */
export const DEFAULT_TICKS_PER_DAY = 1200;

/** Minimum ticks per day ensuring each of the 4 phases spans at least one tick. */
export const MIN_TICKS_PER_DAY = 4;

/** Named, deterministic daily food upkeep rule: 1 shared food consumed per villager at each day boundary. */
export const DAILY_FOOD_PER_VILLAGER = 1;

export type DayPhase = 'morning' | 'midday' | 'evening' | 'night';

export const DAY_PHASE_ORDER: readonly DayPhase[] = [
  'morning',
  'midday',
  'evening',
  'night',
];

export interface DailyFoodUpkeepReport {
  /** 1-based day number that began when this upkeep settled (e.g. 2 at Day 1 -> Day 2). */
  readonly day: number;
  readonly required: number;
  readonly consumed: number;
  readonly shortage: number;
  readonly remainingFood: number;
}

export interface DayCycleState {
  readonly day: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly phase: DayPhase;
  readonly foodPerVillagerPerDay: number;
  readonly lastUpkeep: DailyFoodUpkeepReport | null;
}

export interface CreateDayCycleOptions {
  readonly ticksPerDay?: number;
  readonly foodPerVillagerPerDay?: number;
}

export interface DayCycleTickResult {
  readonly dayCycle: DayCycleState;
  readonly remainingFood: number;
  readonly crossedDayBoundary: boolean;
}

/** Resolves the deterministic time-of-day phase for a tick within a day. */
export function getDayPhaseForTick(tickInDay: number, ticksPerDay: number): DayPhase {
  if (!Number.isInteger(ticksPerDay) || ticksPerDay < MIN_TICKS_PER_DAY) {
    throw new Error(
      `ticksPerDay must be an integer >= ${MIN_TICKS_PER_DAY}, got ${ticksPerDay}.`,
    );
  }
  if (!Number.isInteger(tickInDay) || tickInDay < 0 || tickInDay >= ticksPerDay) {
    throw new Error(
      `tickInDay must be an integer in [0, ${ticksPerDay - 1}], got ${tickInDay}.`,
    );
  }

  const scaled = tickInDay * 4;
  if (scaled < ticksPerDay) {
    return 'morning';
  }
  if (scaled < ticksPerDay * 2) {
    return 'midday';
  }
  if (scaled < ticksPerDay * 3) {
    return 'evening';
  }
  return 'night';
}

/** Returns normalized progress within the current day in `[0, 1)`. */
export function getDayProgress(
  dayCycle: Pick<DayCycleState, 'tickInDay' | 'ticksPerDay'>,
): number {
  if (!Number.isInteger(dayCycle.ticksPerDay) || dayCycle.ticksPerDay < MIN_TICKS_PER_DAY) {
    return 0;
  }
  return Math.min(1, Math.max(0, dayCycle.tickInDay / dayCycle.ticksPerDay));
}

/** Computes total daily food required across all villagers for one day boundary. */
export function getDailyFoodRequirement(
  villagerCount: number,
  foodPerVillagerPerDay = DAILY_FOOD_PER_VILLAGER,
): number {
  if (!Number.isInteger(villagerCount) || villagerCount < 0) {
    throw new Error(
      `villagerCount must be a non-negative integer, got ${villagerCount}.`,
    );
  }
  if (!Number.isInteger(foodPerVillagerPerDay) || foodPerVillagerPerDay < 0) {
    throw new Error(
      `foodPerVillagerPerDay must be a non-negative integer, got ${foodPerVillagerPerDay}.`,
    );
  }
  return villagerCount * foodPerVillagerPerDay;
}

/**
 * Settles shared village food upkeep at a day boundary without letting food go negative.
 * Shortage is reported explicitly without health, death, or morale penalties.
 */
export function settleDailyFoodUpkeep(
  availableFood: number,
  villagerCount: number,
  nextDay: number,
  foodPerVillagerPerDay = DAILY_FOOD_PER_VILLAGER,
): DailyFoodUpkeepReport {
  if (!Number.isInteger(availableFood) || availableFood < 0) {
    throw new Error(
      `availableFood must be a non-negative integer, got ${availableFood}.`,
    );
  }
  if (!Number.isInteger(nextDay) || nextDay < 2) {
    throw new Error(`nextDay must be an integer >= 2, got ${nextDay}.`);
  }

  const required = getDailyFoodRequirement(villagerCount, foodPerVillagerPerDay);
  const consumed = Math.min(availableFood, required);
  const shortage = required - consumed;
  const remainingFood = availableFood - consumed;

  return {
    day: nextDay,
    required,
    consumed,
    shortage,
    remainingFood,
  };
}

/** Creates the initial deterministic day-cycle state starting at Day 1, Morning. */
export function createInitialDayCycleState(
  options: CreateDayCycleOptions = {},
): DayCycleState {
  const ticksPerDay = options.ticksPerDay ?? DEFAULT_TICKS_PER_DAY;
  const foodPerVillagerPerDay =
    options.foodPerVillagerPerDay ?? DAILY_FOOD_PER_VILLAGER;

  if (!Number.isInteger(ticksPerDay) || ticksPerDay < MIN_TICKS_PER_DAY) {
    throw new Error(
      `ticksPerDay must be an integer >= ${MIN_TICKS_PER_DAY}, got ${ticksPerDay}.`,
    );
  }
  if (!Number.isInteger(foodPerVillagerPerDay) || foodPerVillagerPerDay < 0) {
    throw new Error(
      `foodPerVillagerPerDay must be a non-negative integer, got ${foodPerVillagerPerDay}.`,
    );
  }

  return {
    day: 1,
    tickInDay: 0,
    ticksPerDay,
    phase: 'morning',
    foodPerVillagerPerDay,
    lastUpkeep: null,
  };
}

/**
 * Advances the day cycle by one fixed simulation tick and settles daily food upkeep
 * exactly once when crossing a day boundary.
 */
export function advanceDayCycleTick(
  dayCycle: DayCycleState,
  availableFood: number,
  villagerCount: number,
): DayCycleTickResult {
  const nextTick = dayCycle.tickInDay + 1;

  if (nextTick < dayCycle.ticksPerDay) {
    return {
      dayCycle: {
        ...dayCycle,
        tickInDay: nextTick,
        phase: getDayPhaseForTick(nextTick, dayCycle.ticksPerDay),
      },
      remainingFood: availableFood,
      crossedDayBoundary: false,
    };
  }

  const nextDay = dayCycle.day + 1;
  const report = settleDailyFoodUpkeep(
    availableFood,
    villagerCount,
    nextDay,
    dayCycle.foodPerVillagerPerDay,
  );

  return {
    dayCycle: {
      ...dayCycle,
      day: nextDay,
      tickInDay: 0,
      phase: 'morning',
      lastUpkeep: report,
    },
    remainingFood: report.remainingFood,
    crossedDayBoundary: true,
  };
}
