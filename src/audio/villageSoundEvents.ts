import type { MapSnapshot } from '../game/mapBridge';
import type { DayPhase } from '../sim/dayCycle';
import type { CueSoundId } from './villageAudioCatalog';

export type VillageSoundEvent =
  | 'water-collected'
  | 'stone-collected'
  | 'harvest'
  | 'site-placed'
  | 'house-finished'
  | 'structure-finished'
  | 'family-arrival'
  | 'dawn-good'
  | 'dawn-short';

export interface AmbientSoundMix {
  readonly windGain: number;
  readonly cricketGain: number;
}

export interface EventCueMapping {
  readonly id: CueSoundId;
  readonly gainScale: number;
}

/** Maximum number of distinct cue sounds allowed to play from a single snapshot step. */
export const MAX_SIMULTANEOUS_SOUND_EVENTS = 2;

const AMBIENT_MIX_BY_PHASE: Record<DayPhase, AmbientSoundMix> = {
  morning: { windGain: 0.72, cricketGain: 0.08 },
  midday: { windGain: 0.95, cricketGain: 0 },
  evening: { windGain: 0.58, cricketGain: 0.45 },
  night: { windGain: 0.28, cricketGain: 0.92 },
};

const CUE_SOUND_BY_EVENT: Readonly<Record<VillageSoundEvent, EventCueMapping>> = {
  'water-collected': { id: 'water-gathered', gainScale: 1 },
  'stone-collected': { id: 'stone-gathered', gainScale: 1 },
  harvest: { id: 'harvest', gainScale: 1 },
  'site-placed': { id: 'site-placed', gainScale: 1 },
  'house-finished': { id: 'building-completed', gainScale: 1 },
  // Finished fields and cisterns use a gentle neutral settle instead of the house door cue.
  'structure-finished': { id: 'site-placed', gainScale: 0.72 },
  'family-arrival': { id: 'family-arrival', gainScale: 1 },
  'dawn-good': { id: 'good-dawn', gainScale: 1 },
  'dawn-short': { id: 'shortage-at-dawn', gainScale: 1 },
};

/** Returns the target normalized wind and cricket mix for a time-of-day phase. */
export function getAmbientSoundMix(phase: DayPhase): AmbientSoundMix {
  return AMBIENT_MIX_BY_PHASE[phase];
}

/** Resolves the exported cue clip and relative gain for a detected game event. */
export function getCueSoundForEvent(event: VillageSoundEvent): EventCueMapping {
  return CUE_SOUND_BY_EVENT[event];
}

/**
 * Returns true only when the simulation shows a villager actively working on a
 * construction site (not walking to a site or idle).
 */
export function hasActiveConstruction(snapshot: MapSnapshot): boolean {
  return snapshot.villagers.some((villager) => villager.activity === 'constructing');
}

/**
 * Compares two consecutive map snapshots and returns prioritized, deduplicated
 * sound events to play. Suppresses events across save loads (`sessionRevision`
 * changes), distinguishes finished houses from finished fields/cisterns, and
 * caps simultaneous events so overlapping work never piles up.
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

  const familyArrived =
    next.arrivedFamilies.length > prev.arrivedFamilies.length ||
    (next.day > prev.day && Boolean(next.lastDailyUpkeep?.arrivedFamilyHouseId));
  if (familyArrived) {
    events.push('family-arrival');
  }

  const prevBuildingById = new Map(
    prev.placedBuildings.map((building) => [building.id, building]),
  );
  let houseCompleted = false;
  let nonHouseStructureCompleted = false;
  for (const building of next.placedBuildings) {
    if (building.status !== 'completed') continue;
    const prevBuilding = prevBuildingById.get(building.id);
    if (prevBuilding?.status === 'completed') continue;
    if (building.kind === 'placeholder-structure') {
      houseCompleted = true;
    } else {
      nonHouseStructureCompleted = true;
    }
  }

  if (houseCompleted) {
    events.push('house-finished');
  } else if (nonHouseStructureCompleted) {
    events.push('structure-finished');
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
