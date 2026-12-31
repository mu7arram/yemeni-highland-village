import type { MapSnapshot } from '../game/mapBridge';

/**
 * Formats routine resource collection completions as concise delta badges
 * (e.g. `+1 Water`, `+1 Stone`, `+2 Food`) using actual simulation quantities.
 */
export function deriveResourceCollectionToast(
  prev: MapSnapshot,
  next: MapSnapshot,
): string | null {
  if (next.sessionRevision !== prev.sessionRevision) {
    return null;
  }
  if (next.completedBuildingCount > prev.completedBuildingCount) {
    return null;
  }

  const parts: string[] = [];
  if (next.completedWaterTasks > prev.completedWaterTasks) {
    const delta = next.completedWaterTasks - prev.completedWaterTasks;
    parts.push(`+${delta} Water`);
  }
  if (next.completedStoneTasks > prev.completedStoneTasks) {
    const delta = next.completedStoneTasks - prev.completedStoneTasks;
    parts.push(`+${delta} Stone`);
  }
  if (next.completedFoodTasks > prev.completedFoodTasks) {
    const cycles = next.completedFoodTasks - prev.completedFoodTasks;
    const delta = Math.max(1, cycles * next.foodHarvestYield);
    parts.push(`+${delta} Food`);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}

const ROUTINE_TASK_TOAST_PATTERNS: readonly RegExp[] = [
  /^Villager \d+ is walking to /i,
  /^Villager \d+ reached /i,
  /^Villager \d+ is returning to /i,
  /^Villager \d+ stopped working/i,
  /^Villager \d+ is already /i,
  /^Selected Villager \d+/i,
  /^Water gathered!/i,
  /^Stone gathered!/i,
  /^Food harvested!/i,
  /^(Water|Stone|Food).+gathered!/i,
  /^Dawn warning:/i,
];

/**
 * Filters out repetitive routine movement/assignment status strings from visual toasts
 * (while preserving full screen-reader `aria-live` announcements and keeping errors,
 * shortages, completions, family arrivals, chapter milestones, and save feedback).
 */
export function formatVisualToastMessage(message: string): string | null {
  const trimmed = message.trim();
  if (!trimmed) {
    return null;
  }
  if (ROUTINE_TASK_TOAST_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return null;
  }
  return trimmed;
}
