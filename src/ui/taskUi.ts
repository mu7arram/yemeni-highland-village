import type { MapController, MapSnapshot, VillagerSnapshot } from '../game/mapBridge';

export interface TaskKeyboardResult {
  readonly handled: boolean;
  readonly announcement: string | null;
}

export const INITIAL_TASK_STATUS_MESSAGE =
  'Select Villager 1, Villager 2, or Villager 3 to assign water gathering, stone gathering, or construction on a placed site.';

function formatJoinedLabels(labels: readonly string[]): string {
  if (labels.length === 0) return 'Villager';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

/** Formats a compact status label for one villager card in the roster. */
export function formatShortActivity(villager: VillagerSnapshot): string {
  switch (villager.activity) {
    case 'walking-route':
      return 'Walking';
    case 'moving-to-well':
      return 'To well';
    case 'gathering-water':
      return `Water ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'moving-to-stone':
      return 'To boulder';
    case 'gathering-stone':
      return `Stone ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'moving-to-site':
      return 'To site';
    case 'constructing':
      return `Building ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'returning-to-route':
      return 'Returning';
  }
}

/** Formats the full status description for the currently selected villager. */
export function formatActivityLabel(villager: VillagerSnapshot): string {
  switch (villager.activity) {
    case 'walking-route':
      return `Walking idle route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
    case 'moving-to-well':
      return villager.assignedWorkCell
        ? `Walking to village well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to village well';
    case 'gathering-water': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Gathering water at well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}%`
        : `Gathering water at village well · ${percent}%`;
    }
    case 'moving-to-stone':
      return villager.assignedWorkCell
        ? `Walking to limestone boulder (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to limestone boulder';
    case 'gathering-stone': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Gathering stone at boulder (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}%`
        : `Gathering stone at limestone boulder · ${percent}%`;
    }
    case 'moving-to-site':
      return villager.assignedWorkCell
        ? `Walking to construction site (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to construction site';
    case 'constructing': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Constructing site (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}%`
        : `Constructing site · ${percent}%`;
    }
    case 'returning-to-route':
      return `Returning to idle route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
  }
}

/** Derives contextual task guidance for the villager controls panel. */
export function deriveVillagerTaskHint(
  snapshot: MapSnapshot,
  selectedVillager: VillagerSnapshot | null,
): string {
  const openConstructionSites = snapshot.constructionSites.filter(
    (site) => site.status === 'under-construction' && site.assignedBuilderId === null,
  ).length;

  if (!selectedVillager) {
    return snapshot.unfinishedSiteCount > 0
      ? 'Select Villager 1, Villager 2, or Villager 3 (click on the map, press V or 1–3, or use the roster) to assign Gather water, Gather stone, or Build site (C).'
      : 'Select Villager 1, Villager 2, or Villager 3 (click on the map, press V or 1–3, or use the roster) to assign Gather water or Gather stone.';
  }

  if (selectedVillager.activeTaskKind === 'construct-building') {
    return `${selectedVillager.label} is assigned to a construction site. Choose Gather water or Gather stone to switch tasks while keeping site progress (no stone refund).`;
  }

  if (selectedVillager.hasActiveTask) {
    return selectedVillager.activeTaskKind === 'gather-stone'
      ? `${selectedVillager.label} already has an active stone-gathering task.`
      : `${selectedVillager.label} already has an active water-gathering task.`;
  }

  if (
    snapshot.availableWellWorkPositions === 0 &&
    snapshot.availableStoneWorkPositions === 0 &&
    openConstructionSites === 0
  ) {
    return `All well and stone work positions are currently occupied. Try assigning ${selectedVillager.label} again once a spot opens.`;
  }

  if (openConstructionSites > 0) {
    return `Assign Build site (C) to send ${selectedVillager.label} to an open construction site, or choose Gather water (G) / Gather stone (T).`;
  }

  if (snapshot.availableStoneWorkPositions === 0) {
    return `The limestone boulder work position is currently occupied. Assign Gather water or wait until the stone spot opens for ${selectedVillager.label}.`;
  }

  if (snapshot.availableWellWorkPositions === 0) {
    return `Both well work positions are currently occupied. Assign Gather stone or wait until a well spot opens for ${selectedVillager.label}.`;
  }

  return `Assign Gather water or Gather stone to send ${selectedVillager.label} to an open work position.`;
}

/** Handles keyboard shortcuts (`G` for water, `T` for stone, `C` for build site) when the map is focused. */
export function handleTaskKeyboardCommand(
  key: string,
  hasModifier: boolean,
  controller: MapController,
): TaskKeyboardResult {
  if (hasModifier) {
    return {
      handled: false,
      announcement: null,
    };
  }

  if (key === 'g' || key === 'G') {
    const result = controller.assignGatherWaterTask();
    return {
      handled: true,
      announcement: result.message,
    };
  }

  if (key === 't' || key === 'T') {
    const result = controller.assignGatherStoneTask();
    return {
      handled: true,
      announcement: result.message,
    };
  }

  if (key === 'c' || key === 'C') {
    const result = controller.assignConstructBuildingTask();
    return {
      handled: true,
      announcement: result.message,
    };
  }

  return {
    handled: false,
    announcement: null,
  };
}

/** Computes discrete live-region status updates across villager task snapshot transitions. */
export function describeTaskTransition(
  prev: MapSnapshot,
  next: MapSnapshot,
): string | null {
  if (next.sessionRevision !== prev.sessionRevision) {
    return null;
  }

  const prevById = new Map(prev.villagers.map((item) => [item.id, item]));
  const prevSitesById = new Map(prev.constructionSites.map((item) => [item.id, item]));

  if (next.completedBuildingCount > prev.completedBuildingCount) {
    const completedSite = next.constructionSites.find(
      (site) =>
        site.status === 'completed' &&
        prevSitesById.get(site.id)?.status !== 'completed',
    );
    if (completedSite) {
      return `Construction complete! ${completedSite.label} at Col ${completedSite.origin.col}, Row ${completedSite.origin.row} is finished.`;
    }
    return `Construction complete! Completed structures: ${next.completedBuildingCount}.`;
  }

  const waterGained = next.waterCount > prev.waterCount;
  const stoneGained = next.stoneCount > prev.stoneCount;

  if (waterGained && stoneGained) {
    const waterLabels = next.villagers
      .filter(
        (item) =>
          prevById.get(item.id)?.activity === 'gathering-water' &&
          item.activity !== 'gathering-water',
      )
      .map((item) => item.label);
    const stoneLabels = next.villagers
      .filter(
        (item) =>
          prevById.get(item.id)?.activity === 'gathering-stone' &&
          item.activity !== 'gathering-stone',
      )
      .map((item) => item.label);
    const who = formatJoinedLabels([...waterLabels, ...stoneLabels]);
    return `Water and stone gathered! Water count is now ${next.waterCount} and stone count is now ${next.stoneCount}. ${who} are returning to their village routes.`;
  }

  if (waterGained) {
    const completedLabels = next.villagers
      .filter(
        (item) =>
          prevById.get(item.id)?.activity === 'gathering-water' &&
          item.activity !== 'gathering-water',
      )
      .map((item) => item.label);
    const who = formatJoinedLabels(completedLabels);
    const verb = completedLabels.length > 1 ? 'are returning' : 'is returning';
    return `Water gathered! Water count is now ${next.waterCount}. ${who} ${verb} to the village route.`;
  }

  if (stoneGained) {
    const completedLabels = next.villagers
      .filter(
        (item) =>
          prevById.get(item.id)?.activity === 'gathering-stone' &&
          item.activity !== 'gathering-stone',
      )
      .map((item) => item.label);
    const who = formatJoinedLabels(completedLabels);
    const verb = completedLabels.length > 1 ? 'are returning' : 'is returning';
    return `Stone gathered! Stone count is now ${next.stoneCount}. ${who} ${verb} to the village route.`;
  }

  const switchedFromSite = next.villagers.find((item) => {
    const prevVillager = prevById.get(item.id);
    return (
      prevVillager?.activeTaskKind === 'construct-building' &&
      (item.activeTaskKind === 'gather-water' || item.activeTaskKind === 'gather-stone')
    );
  });
  if (switchedFromSite) {
    const targetText =
      switchedFromSite.activeTaskKind === 'gather-stone'
        ? 'limestone boulder to gather stone'
        : 'village well to gather water';
    return `${switchedFromSite.label} switched to the ${targetText}. Construction site progress is preserved for another builder.`;
  }

  const startedMovingWell = next.villagers.find(
    (item) =>
      item.activity === 'moving-to-well' &&
      prevById.get(item.id)?.activity !== 'moving-to-well',
  );
  if (startedMovingWell) {
    const spot = startedMovingWell.assignedWorkCell
      ? ` (Col ${startedMovingWell.assignedWorkCell.col}, Row ${startedMovingWell.assignedWorkCell.row})`
      : '';
    return `${startedMovingWell.label} is walking to the village well${spot} to gather water.`;
  }

  const startedMovingStone = next.villagers.find(
    (item) =>
      item.activity === 'moving-to-stone' &&
      prevById.get(item.id)?.activity !== 'moving-to-stone',
  );
  if (startedMovingStone) {
    const spot = startedMovingStone.assignedWorkCell
      ? ` (Col ${startedMovingStone.assignedWorkCell.col}, Row ${startedMovingStone.assignedWorkCell.row})`
      : '';
    return `${startedMovingStone.label} is walking to the limestone boulder${spot} to gather stone.`;
  }

  const startedMovingSite = next.villagers.find(
    (item) =>
      item.activity === 'moving-to-site' &&
      prevById.get(item.id)?.activity !== 'moving-to-site',
  );
  if (startedMovingSite) {
    const spot = startedMovingSite.assignedWorkCell
      ? ` (Col ${startedMovingSite.assignedWorkCell.col}, Row ${startedMovingSite.assignedWorkCell.row})`
      : '';
    return `${startedMovingSite.label} is walking to the construction site${spot}.`;
  }

  const startedGatheringWater = next.villagers.find(
    (item) =>
      item.activity === 'gathering-water' &&
      prevById.get(item.id)?.activity !== 'gathering-water',
  );
  if (startedGatheringWater) {
    return `${startedGatheringWater.label} reached the well and is gathering water.`;
  }

  const startedGatheringStone = next.villagers.find(
    (item) =>
      item.activity === 'gathering-stone' &&
      prevById.get(item.id)?.activity !== 'gathering-stone',
  );
  if (startedGatheringStone) {
    return `${startedGatheringStone.label} reached the limestone boulder and is gathering stone.`;
  }

  const startedConstructing = next.villagers.find(
    (item) =>
      item.activity === 'constructing' &&
      prevById.get(item.id)?.activity !== 'constructing',
  );
  if (startedConstructing) {
    return `${startedConstructing.label} reached the construction site and is building.`;
  }

  if (next.selectedVillagerId !== prev.selectedVillagerId) {
    if (next.selectedVillagerId !== null) {
      const selected = next.villagers.find(
        (item) => item.id === next.selectedVillagerId,
      );
      if (selected) {
        return next.unfinishedSiteCount > 0
          ? `${selected.label} selected. Use Gather water (G), Gather stone (T), or Build site (C).`
          : `${selected.label} selected. Use Gather water (G) or Gather stone (T).`;
      }
    } else {
      return 'Villager deselected.';
    }
  }

  return null;
}
