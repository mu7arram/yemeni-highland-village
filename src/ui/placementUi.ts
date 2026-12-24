import type { MapController, MapSnapshot } from '../game/mapBridge';
import {
  BUILDING_SPECS,
  getPlacedBuildingAtCell,
  type PlacedBuilding,
} from '../sim/buildingPlacement';
import type { GridCell } from '../world/iso';
import {
  describeCell,
  withGrowingPlotAt,
  type CellInspection,
  type SampleMap,
} from '../world/sampleMap';

export interface PlacementUiState {
  readonly badgeTone: 'inactive' | 'valid' | 'invalid' | 'insufficient-stone';
  readonly badgeIcon: '○' | '✓' | '✕' | '!';
  readonly badgeText: string;
  readonly stoneCostLabel: string;
  readonly hasEnoughStone: boolean;
  readonly candidateSummary: string;
  readonly canConfirm: boolean;
  readonly liveAnnouncement: string;
}

export interface PlacementKeyboardResult {
  readonly handled: boolean;
  readonly announcement: string | null;
  readonly failed?: boolean;
}

export interface CellInspectionWithBuildings extends CellInspection {
  readonly placedBuilding: PlacedBuilding | null;
}

export const PLACEMENT_IDLE_MESSAGE =
  'Placement mode is off. Choose a building below (Highland House, Growing Field, or Rain Cistern) or press B when the map is focused to preview a site.';

export const PLACEMENT_ENTER_MESSAGE =
  'Placement mode active. Choose an open site with the pointer or arrow keys, then click or press Enter to place the construction site.';

export const PLACEMENT_EXIT_MESSAGE = 'Exited building placement mode.';

/** Derives accessible status badges, summaries, and controls state from a map snapshot. */
export function derivePlacementUiState(snapshot: MapSnapshot): PlacementUiState {
  const preview = snapshot.placementPreview;
  const activeSpec = BUILDING_SPECS[preview?.kind ?? snapshot.placementKind];
  const cost = preview?.stoneCost ?? activeSpec.stoneCost;
  const available = preview?.availableStone ?? snapshot.stoneCount;
  const hasEnoughStone = preview ? preview.hasEnoughStone : available >= cost;
  const stoneCostLabel = hasEnoughStone
    ? `Cost: ${cost} stone (${available} available)`
    : `Cost: ${cost} stone (${available} / ${cost} available)`;

  if (!snapshot.placementActive || preview === null) {
    const liveAnnouncement =
      snapshot.lastPlacementFeedback?.message ?? PLACEMENT_IDLE_MESSAGE;
    return {
      badgeTone: 'inactive',
      badgeIcon: '○',
      badgeText: 'Inactive',
      stoneCostLabel,
      hasEnoughStone,
      candidateSummary: `Choose a building below · In progress: ${snapshot.unfinishedSiteCount} · Built: ${snapshot.completedBuildingCount}`,
      canConfirm: false,
      liveAnnouncement,
    };
  }

  const endCol = preview.footprint.col + preview.footprint.cols - 1;
  const endRow = preview.footprint.row + preview.footprint.rows - 1;
  const sizeLabel = `${preview.footprint.cols}×${preview.footprint.rows}`;
  const candidateSummary =
    preview.footprint.cols === 1 && preview.footprint.rows === 1
      ? `${activeSpec.shortName}: Col ${preview.footprint.col}, Row ${preview.footprint.row} (${sizeLabel})`
      : `${activeSpec.shortName}: Col ${preview.footprint.col}–${endCol}, Row ${preview.footprint.row}–${endRow} (${sizeLabel} footprint)`;

  if (preview.valid) {
    return {
      badgeTone: 'valid',
      badgeIcon: '✓',
      badgeText: `Valid ${sizeLabel} site`,
      stoneCostLabel,
      hasEnoughStone: true,
      candidateSummary,
      canConfirm: true,
      liveAnnouncement: preview.message,
    };
  }

  if (preview.siteValid && !preview.hasEnoughStone) {
    return {
      badgeTone: 'insufficient-stone',
      badgeIcon: '!',
      badgeText: `Needs ${cost} stone`,
      stoneCostLabel,
      hasEnoughStone: false,
      candidateSummary,
      canConfirm: false,
      liveAnnouncement: preview.message,
    };
  }

  return {
    badgeTone: 'invalid',
    badgeIcon: '✕',
    badgeText: 'Invalid site',
    stoneCostLabel,
    hasEnoughStone,
    candidateSummary,
    canConfirm: false,
    liveAnnouncement: preview.message,
  };
}

/** Handles keyboard shortcuts scoped to building placement on the focused map region. */
export function handlePlacementKeyboardCommand(
  key: string,
  shiftKey: boolean,
  snapshot: MapSnapshot,
  controller: MapController,
): PlacementKeyboardResult {
  if ((key === 'b' || key === 'B') && !shiftKey) {
    if (snapshot.placementActive) {
      controller.exitPlacementMode();
      return {
        handled: true,
        announcement: PLACEMENT_EXIT_MESSAGE,
      };
    }
    controller.enterPlacementMode();
    return {
      handled: true,
      announcement: PLACEMENT_ENTER_MESSAGE,
    };
  }

  if (key === 'Escape' && snapshot.placementActive) {
    controller.exitPlacementMode();
    return {
      handled: true,
      announcement: PLACEMENT_EXIT_MESSAGE,
    };
  }

  if ((key === 'Enter' || key === ' ') && snapshot.placementActive) {
    const result = controller.confirmPlacement();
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

/** Combines static map cell inspection with any dynamically relocated growing plot and placed structures. */
export function inspectCellWithPlacedBuildings(
  map: SampleMap,
  placedBuildings: readonly PlacedBuilding[],
  cell: GridCell,
  foodPlotCell?: GridCell,
): CellInspectionWithBuildings | null {
  const effectiveMap = foodPlotCell ? withGrowingPlotAt(map, foodPlotCell) : map;
  const inspection = describeCell(effectiveMap, cell);
  if (!inspection) {
    return null;
  }
  const placedBuilding = getPlacedBuildingAtCell(placedBuildings, cell);
  if (!placedBuilding) {
    return {
      ...inspection,
      placedBuilding: null,
    };
  }
  return {
    ...inspection,
    walkable: false,
    placedBuilding,
  };
}

