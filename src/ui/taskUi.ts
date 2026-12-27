import type { MapController, MapSnapshot, VillagerSnapshot } from '../game/mapBridge';

export interface TaskKeyboardResult {
  readonly handled: boolean;
  readonly announcement: string | null;
  readonly failed?: boolean;
}

export interface SequentialVillagerTarget {
  readonly nextVillagerId: string | null;
  readonly isIdleTarget: boolean;
  readonly otherIdleCount: number;
}

/**
 * Picks the next villager to switch to from the quick action bar, prioritizing
 * idle villagers in cyclic roster order so players can assign jobs sequentially.
 */
export function deriveSequentialVillagerTarget(
  villagers: readonly VillagerSnapshot[],
  selectedVillagerId: string | null,
): SequentialVillagerTarget {
  if (villagers.length <= 1) {
    return {
      nextVillagerId: null,
      isIdleTarget: false,
      otherIdleCount: 0,
    };
  }

  const currentIndex = selectedVillagerId
    ? villagers.findIndex((item) => item.id === selectedVillagerId)
    : -1;

  const others: VillagerSnapshot[] = [];
  if (currentIndex === -1) {
    others.push(...villagers);
  } else {
    for (let offset = 1; offset < villagers.length; offset += 1) {
      others.push(villagers[(currentIndex + offset) % villagers.length]);
    }
  }

  const otherIdle = others.filter((item) => !item.hasActiveTask);
  if (otherIdle.length > 0) {
    return {
      nextVillagerId: otherIdle[0].id,
      isIdleTarget: true,
      otherIdleCount: otherIdle.length,
    };
  }

  return {
    nextVillagerId: others[0].id,
    isIdleTarget: false,
    otherIdleCount: 0,
  };
}

export const INITIAL_TASK_STATUS_MESSAGE =
  'Select a villager to assign water gathering, stone gathering, growing-plot tending, or construction on a placed site.';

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
      return villager.isStationaryHome ? 'Resting' : 'Walking';
    case 'moving-to-well':
      return 'To well';
    case 'gathering-water':
      return `Water ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'moving-to-stone':
      return 'To boulder';
    case 'gathering-stone':
      return `Stone ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'moving-to-plot':
      return 'To plot';
    case 'waiting-for-water':
      return 'Waiting for water';
    case 'tending-plot':
      return `Food ${Math.round(villager.gatheringProgress * 100)}%`;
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
      return villager.isStationaryHome
        ? `Resting at home (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`
        : `Walking idle route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
    case 'moving-to-well':
      return villager.assignedWorkCell
        ? `Walking to village well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to village well';
    case 'gathering-water': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Gathering water at well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}% (repeating)`
        : `Gathering water at village well · ${percent}% (repeating)`;
    }
    case 'moving-to-stone':
      return villager.assignedWorkCell
        ? `Walking to limestone boulder (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to limestone boulder';
    case 'gathering-stone': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Gathering stone at boulder (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}% (repeating)`
        : `Gathering stone at limestone boulder · ${percent}% (repeating)`;
    }
    case 'moving-to-plot':
      return villager.assignedWorkCell
        ? `Walking to growing plot (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to growing plot';
    case 'waiting-for-water':
      return villager.assignedWorkCell
        ? `Waiting for water at growing plot (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Waiting for water at growing plot';
    case 'tending-plot': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Tending growing plot (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}% (repeating)`
        : `Tending growing plot · ${percent}% (repeating)`;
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
      ? 'Select a villager (click on the map, press V or 1–9, or use the roster) to assign Gather water, Gather stone, Tend plot, or Build site (C).'
      : 'Select a villager (click on the map, press V or 1–9, or use the roster) to assign Gather water, Gather stone, or Tend plot.';
  }

  if (selectedVillager.activeTaskKind === 'construct-building') {
    return `${selectedVillager.label} is assigned to a construction site. Choose Gather water, Gather stone, Tend plot, or Stop working to switch tasks while keeping site progress (no stone refund).`;
  }

  if (selectedVillager.hasActiveTask) {
    if (selectedVillager.activeTaskKind === 'gather-stone') {
      return `${selectedVillager.label} is gathering stone (repeating, +1 stone per round). Choose another job or Stop working to reassign.`;
    }
    if (selectedVillager.activity === 'waiting-for-water') {
      return `${selectedVillager.label} is waiting for water at the growing plot. Assign another villager to Gather water (G) — growing starts automatically when water arrives.`;
    }
    if (selectedVillager.activeTaskKind === 'tend-plot') {
      return `${selectedVillager.label} is tending the growing plot (repeating, +${snapshot.foodHarvestYield} food per cycle, 1 water per round). Choose another job or Stop working to reassign.`;
    }
    return `${selectedVillager.label} is gathering water (repeating, +1 water per round). Choose another job or Stop working to reassign.`;
  }

  if (
    snapshot.availableWellWorkPositions === 0 &&
    snapshot.availableStoneWorkPositions === 0 &&
    snapshot.availableFoodWorkPositions === 0 &&
    openConstructionSites === 0
  ) {
    return `All well, stone, and growing-plot work positions are currently occupied. Try assigning ${selectedVillager.label} again once a spot opens.`;
  }

  if (openConstructionSites > 0) {
    return `Assign Build site (C) to send ${selectedVillager.label} to an open construction site, or choose Gather water (G) / Gather stone (T) / Tend plot (F).`;
  }

  if (snapshot.availableFoodWorkPositions === 0) {
    return `The growing-plot work position is currently occupied. Assign Gather water or Gather stone, or wait until the plot spot opens for ${selectedVillager.label}.`;
  }

  if (snapshot.availableStoneWorkPositions === 0) {
    return `The limestone boulder work position is currently occupied. Assign Gather water or Tend plot, or wait until the stone spot opens for ${selectedVillager.label}.`;
  }

  if (snapshot.availableWellWorkPositions === 0) {
    return `Both well work positions are currently occupied. Assign Gather stone or Tend plot, or wait until a well spot opens for ${selectedVillager.label}.`;
  }

  return `Assign Gather water, Gather stone, or Tend plot to send ${selectedVillager.label} to an open work position.`;
}

/** Handles keyboard shortcuts (`G` for water, `T` for stone, `F` for food plot, `C` for build site) when the map is focused. */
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
      failed: !result.ok,
    };
  }

  if (key === 't' || key === 'T') {
    const result = controller.assignGatherStoneTask();
    return {
      handled: true,
      announcement: result.message,
      failed: !result.ok,
    };
  }

  if (key === 'f' || key === 'F') {
    const result = controller.assignTendPlotTask();
    return {
      handled: true,
      announcement: result.message,
      failed: !result.ok,
    };
  }

  if (key === 'c' || key === 'C') {
    const result = controller.assignConstructBuildingTask();
    return {
      handled: true,
      announcement: result.message,
      failed: !result.ok,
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
  const foodHarvestCycles = Math.max(0, next.completedFoodTasks - prev.completedFoodTasks);
  const foodGained = foodHarvestCycles > 0;
  const foodDelta = foodHarvestCycles * next.foodHarvestYield;

  const gainedResourcesCount =
    (waterGained ? 1 : 0) + (stoneGained ? 1 : 0) + (foodGained ? 1 : 0);

  if (gainedResourcesCount > 1) {
    const resourceNames: string[] = [];
    const countPhrases: string[] = [];

    if (waterGained) {
      resourceNames.push('water');
      countPhrases.push(`Water count is now ${next.waterCount}`);
    }
    if (stoneGained) {
      resourceNames.push('stone');
      countPhrases.push(`stone count is now ${next.stoneCount}`);
    }
    if (foodGained) {
      resourceNames.push('food');
      countPhrases.push(`food count is now ${next.foodCount}`);
    }

    const joinedNames =
      resourceNames.length === 2
        ? `${resourceNames[0]} and ${resourceNames[1]}`
        : `${resourceNames.slice(0, -1).join(', ')}, and ${resourceNames[resourceNames.length - 1]}`;
    const capitalizedNames =
      joinedNames.charAt(0).toUpperCase() + joinedNames.slice(1);
    const joinedCounts =
      countPhrases.length === 2
        ? `${countPhrases[0]} and ${countPhrases[1]}`
        : `${countPhrases.slice(0, -1).join(', ')}, and ${countPhrases[countPhrases.length - 1]}`;
    return `${capitalizedNames} gathered! ${joinedCounts}.`;
  }

  if (waterGained) {
    const gatherers = next.villagers.filter(
      (item) => prevById.get(item.id)?.activity === 'gathering-water',
    );
    const who = formatJoinedLabels(gatherers.map((item) => item.label));
    const stillGathering =
      gatherers.length > 0 &&
      gatherers.every((item) => item.activity === 'gathering-water');
    if (stillGathering) {
      const verb = gatherers.length > 1 ? 'continue' : 'continues';
      return `Water gathered! Water count is now ${next.waterCount}. ${who} ${verb} gathering water.`;
    }
    const verb = gatherers.length > 1 ? 'are returning' : 'is returning';
    return `Water gathered! Water count is now ${next.waterCount}. ${who} ${verb} to the village route.`;
  }

  if (stoneGained) {
    const gatherers = next.villagers.filter(
      (item) => prevById.get(item.id)?.activity === 'gathering-stone',
    );
    const who = formatJoinedLabels(gatherers.map((item) => item.label));
    const stillGathering =
      gatherers.length > 0 &&
      gatherers.every((item) => item.activity === 'gathering-stone');
    if (stillGathering) {
      const verb = gatherers.length > 1 ? 'continue' : 'continues';
      return `Stone gathered! Stone count is now ${next.stoneCount}. ${who} ${verb} gathering stone.`;
    }
    const verb = gatherers.length > 1 ? 'are returning' : 'is returning';
    return `Stone gathered! Stone count is now ${next.stoneCount}. ${who} ${verb} to the village route.`;
  }

  if (foodGained) {
    const harvesters = next.villagers.filter(
      (item) => prevById.get(item.id)?.activity === 'tending-plot',
    );
    const who = formatJoinedLabels(harvesters.map((item) => item.label));
    const stillTending =
      harvesters.length > 0 &&
      harvesters.every((item) => item.activity === 'tending-plot');
    if (stillTending) {
      const verb = harvesters.length > 1 ? 'continue' : 'continues';
      return `Food harvested! +${foodDelta} food (Food count is now ${next.foodCount}, harvests: ${next.completedFoodTasks}). ${who} ${verb} tending the growing plot.`;
    }
    const verb = harvesters.length > 1 ? 'are returning' : 'is returning';
    return `Food harvested! +${foodDelta} food (Food count is now ${next.foodCount}, harvests: ${next.completedFoodTasks}). ${who} ${verb} to the village route.`;
  }

  const switchedFromSite = next.villagers.find((item) => {
    const prevVillager = prevById.get(item.id);
    return (
      prevVillager?.activeTaskKind === 'construct-building' &&
      (item.activeTaskKind === 'gather-water' ||
        item.activeTaskKind === 'gather-stone' ||
        item.activeTaskKind === 'tend-plot')
    );
  });
  if (switchedFromSite) {
    const targetText =
      switchedFromSite.activeTaskKind === 'gather-stone'
        ? 'limestone boulder to gather stone'
        : switchedFromSite.activeTaskKind === 'tend-plot'
          ? 'growing plot to tend food'
          : 'village well to gather water';
    return `${switchedFromSite.label} switched to the ${targetText}. Construction site progress is preserved for another builder.`;
  }

  const switchedFromPlot = next.villagers.find((item) => {
    const prevVillager = prevById.get(item.id);
    return (
      prevVillager?.activeTaskKind === 'tend-plot' &&
      (item.activeTaskKind === 'gather-water' ||
        item.activeTaskKind === 'gather-stone' ||
        item.activeTaskKind === 'construct-building')
    );
  });
  if (switchedFromPlot) {
    const targetText =
      switchedFromPlot.activeTaskKind === 'gather-stone'
        ? 'limestone boulder to gather stone'
        : switchedFromPlot.activeTaskKind === 'construct-building'
          ? 'construction site to build'
          : 'village well to gather water';
    return `${switchedFromPlot.label} stopped tending the growing plot and switched to the ${targetText}.`;
  }

  const switchedFromGathering = next.villagers.find((item) => {
    const prevVillager = prevById.get(item.id);
    return (
      (prevVillager?.activeTaskKind === 'gather-water' ||
        prevVillager?.activeTaskKind === 'gather-stone') &&
      item.activeTaskKind !== null &&
      item.activeTaskKind !== prevVillager.activeTaskKind
    );
  });
  if (switchedFromGathering) {
    const prevKind = prevById.get(switchedFromGathering.id)?.activeTaskKind;
    const prevText =
      prevKind === 'gather-stone' ? 'gathering stone' : 'gathering water';
    const targetText =
      switchedFromGathering.activeTaskKind === 'gather-stone'
        ? 'limestone boulder to gather stone'
        : switchedFromGathering.activeTaskKind === 'tend-plot'
          ? 'growing plot to tend food'
          : switchedFromGathering.activeTaskKind === 'construct-building'
            ? 'construction site to build'
            : 'village well to gather water';
    return `${switchedFromGathering.label} stopped ${prevText} and switched to the ${targetText}.`;
  }

  const stoppedJob = next.villagers.find((item) => {
    const prevVillager = prevById.get(item.id);
    return (
      prevVillager?.activeTaskKind !== null &&
      prevVillager?.activeTaskKind !== undefined &&
      item.activeTaskKind === null &&
      (item.activity === 'returning-to-route' || item.activity === 'walking-route')
    );
  });
  if (stoppedJob) {
    const prevKind = prevById.get(stoppedJob.id)?.activeTaskKind;
    if (prevKind === 'tend-plot') {
      return `${stoppedJob.label} stopped tending the growing plot and is returning to the village route.`;
    }
    if (prevKind === 'gather-water') {
      return `${stoppedJob.label} stopped gathering water and is returning to the village route.`;
    }
    if (prevKind === 'gather-stone') {
      return `${stoppedJob.label} stopped gathering stone and is returning to the village route.`;
    }
    if (prevKind === 'construct-building') {
      return `${stoppedJob.label} stopped building and is returning to the village route. Construction progress is preserved.`;
    }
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

  const startedMovingPlot = next.villagers.find(
    (item) =>
      item.activity === 'moving-to-plot' &&
      prevById.get(item.id)?.activity !== 'moving-to-plot',
  );
  if (startedMovingPlot) {
    const spot = startedMovingPlot.assignedWorkCell
      ? ` (Col ${startedMovingPlot.assignedWorkCell.col}, Row ${startedMovingPlot.assignedWorkCell.row})`
      : '';
    return `${startedMovingPlot.label} is walking to the growing plot${spot} to tend it.`;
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

  const startedWaitingForWater = next.villagers.find(
    (item) =>
      item.activity === 'waiting-for-water' &&
      prevById.get(item.id)?.activity !== 'waiting-for-water',
  );
  if (startedWaitingForWater) {
    return `${startedWaitingForWater.label} is waiting for water at the growing plot. Gather water (G) to start growing.`;
  }

  const startedTendingPlot = next.villagers.find(
    (item) =>
      item.activity === 'tending-plot' &&
      prevById.get(item.id)?.activity !== 'tending-plot',
  );
  if (startedTendingPlot) {
    return `${startedTendingPlot.label} reached the growing plot and is tending it.`;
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
          ? `${selected.label} selected. Use Gather water (G), Gather stone (T), Tend plot (F), or Build site (C).`
          : `${selected.label} selected. Use Gather water (G), Gather stone (T), or Tend plot (F).`;
      }
    } else {
      return 'Villager deselected.';
    }
  }

  return null;
}
