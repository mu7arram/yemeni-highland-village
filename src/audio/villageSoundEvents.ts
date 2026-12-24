import type { MapSnapshot } from '../game/mapBridge';
import type { DayPhase } from '../sim/dayCycle';

export type VillageSoundEvent =
  | 'water-collected'
  | 'stone-collected'
  | 'harvest'
  | 'site-placed'
  | 'house-finished'
  | 'dawn-good'
  | 'dawn-short';

export interface AmbientSoundMix {
  readonly windGain: number;
  readonly cricketGain: number;
}

/** Maximum number of distinct cue sounds allowed to play from a single snapshot step. */
export const MAX_SIMULTANEOUS_SOUND_EVENTS = 2;

const AMBIENT_MIX_BY_PHASE: Record<DayPhase, AmbientSoundMix> = {
  morning: { windGain: 0.75, cricketGain: 0.08 },
  midday: { windGain: 1, cricketGain: 0 },
  evening: { windGain: 0.55, cricketGain: 0.45 },
  night: { windGain: 0.25, cricketGain: 0.9 },
};

/** Returns the target normalized wind and cricket mix for a time-of-day phase. */
export function getAmbientSoundMix(phase: DayPhase): AmbientSoundMix {
  return AMBIENT_MIX_BY_PHASE[phase];
}

/**
 * Compares two consecutive map snapshots and returns prioritized, deduplicated
 * sound events to play. Suppresses events across save loads (`sessionRevision`
 * changes) and caps simultaneous events so overlapping work never piles up.
 */
export function detectVillageSoundEvents(
  prev: MapSnapshot,
  next: MapSnapshot,
): readonly VillageSoundEvent[] {
  if (next.sessionRevision !== prev.sessionRevision) {
    return [];
  }

  const events: VillageSoundEvent[] = [];

  if (next.day > prev.day && next.lastDailyUpkeep !== null) {
    const isShort =
      next.lastDailyUpkeep.shortage > 0 || next.lastDailyUpkeep.waterShortage > 0;
    events.push(isShort ? 'dawn-short' : 'dawn-good');
  }

  if (next.completedBuildingCount > prev.completedBuildingCount) {
    events.push('house-finished');
  }

  if (next.placedBuildings.length > prev.placedBuildings.length) {
    events.push('site-placed');
  }

  if (next.completedFoodTasks > prev.completedFoodTasks) {
    events.push('harvest');
  }

  if (next.completedStoneTasks > prev.completedStoneTasks) {
    events.push('stone-collected');
  }

  if (next.completedWaterTasks > prev.completedWaterTasks) {
    events.push('water-collected');
  }

  return events.slice(0, MAX_SIMULTANEOUS_SOUND_EVENTS);
}
