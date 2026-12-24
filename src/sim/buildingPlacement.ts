import {
  getFootprintAnchor,
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
  type GridPoint,
} from '../world/iso';
import {
  getCellAt,
  getPropAtCell,
  withGrowingPlotAt,
  type SampleMap,
} from '../world/sampleMap';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_CONSTRUCTION_TICKS,
  getPlacedFootprintCellKeys,
  resolveConstructionWorkPosition,
  type BuildingConstructionStatus,
  type ConstructionWorkPosition,
} from './construction';
import {
  collectReachableFromFootpath,
  hasReachableAdjacentCell,
  isWalkableGridCell,
} from './pathfinding';

export const PLACEHOLDER_BUILDING_KIND = 'placeholder-structure' as const;
export const GROWING_FIELD_KIND = 'growing-field' as const;
export const RAIN_CISTERN_KIND = 'rain-cistern' as const;

export type BuildingKind =
  | typeof PLACEHOLDER_BUILDING_KIND
  | typeof GROWING_FIELD_KIND
  | typeof RAIN_CISTERN_KIND;

export const BUILDING_KINDS: readonly BuildingKind[] = [
  PLACEHOLDER_BUILDING_KIND,
  GROWING_FIELD_KIND,
  RAIN_CISTERN_KIND,
];

export const PLACEHOLDER_FOOTPRINT_SIZE = { cols: 2, rows: 2 } as const;

/** Construction duration in fixed ticks for 1×1 buildings (Growing Field and Rain Cistern). */
export const SMALL_BUILDING_CONSTRUCTION_TICKS = 100;

/** Maximum number of extra player-built Growing Fields allowed per village. */
export const MAX_EXTRA_GROWING_FIELDS = 2;

/** Maximum number of player-built Rain Cisterns allowed per village. */
export const MAX_RAIN_CISTERNS = 1;

/** Water added every dawn by a completed Rain Cistern. */
export const RAIN_CISTERN_DAWN_WATER = 6;

export interface BuildingSpec<K extends BuildingKind = BuildingKind> {
  readonly kind: K;
  readonly label: string;
  readonly shortName: string;
  readonly description: string;
  readonly footprintSize: {
    readonly cols: number;
    readonly rows: number;
  };
  readonly visualHeight: number;
  readonly stoneCost: number;
  readonly workTicksRequired: number;
  readonly limit: number | null;
  readonly farmlandOnly: boolean;
}

export type PlaceholderBuildingSpec = BuildingSpec<typeof PLACEHOLDER_BUILDING_KIND>;

export const PLACEHOLDER_BUILDING_SPEC: PlaceholderBuildingSpec = {
  kind: PLACEHOLDER_BUILDING_KIND,
  label: 'Highland House (2×2)',
  shortName: 'Highland House',
  description: 'Room for a family of 2',
  footprintSize: PLACEHOLDER_FOOTPRINT_SIZE,
  visualHeight: 40,
  stoneCost: CONSTRUCTION_STONE_COST,
  workTicksRequired: DEFAULT_CONSTRUCTION_TICKS,
  limit: null,
  farmlandOnly: false,
};

export const GROWING_FIELD_SPEC: BuildingSpec<typeof GROWING_FIELD_KIND> = {
  kind: GROWING_FIELD_KIND,
  label: 'Growing Field (1×1)',
  shortName: 'Growing Field',
  description: 'One more place to grow food',
  footprintSize: { cols: 1, rows: 1 },
  visualHeight: 10,
  stoneCost: 2,
  workTicksRequired: SMALL_BUILDING_CONSTRUCTION_TICKS,
  limit: MAX_EXTRA_GROWING_FIELDS,
  farmlandOnly: true,
};

export const RAIN_CISTERN_SPEC: BuildingSpec<typeof RAIN_CISTERN_KIND> = {
  kind: RAIN_CISTERN_KIND,
  label: 'Rain Cistern (1×1)',
  shortName: 'Rain Cistern',
  description: 'Adds 6 water every dawn',
  footprintSize: { cols: 1, rows: 1 },
  visualHeight: 18,
  stoneCost: 4,
  workTicksRequired: SMALL_BUILDING_CONSTRUCTION_TICKS,
  limit: MAX_RAIN_CISTERNS,
  farmlandOnly: false,
};

export const BUILDING_SPECS: Record<BuildingKind, BuildingSpec> = {
  [PLACEHOLDER_BUILDING_KIND]: PLACEHOLDER_BUILDING_SPEC,
  [GROWING_FIELD_KIND]: GROWING_FIELD_SPEC,
  [RAIN_CISTERN_KIND]: RAIN_CISTERN_SPEC,
};

export interface PlacedBuilding {
  readonly id: string;
  readonly kind: BuildingKind;
  readonly label: string;
  readonly footprint: Footprint;
  readonly anchor: GridPoint;
  readonly blocksMovement: true;
  readonly visualHeight: number;
  readonly status: BuildingConstructionStatus;
  readonly stoneCost: number;
  readonly workCell: GridCell;
  readonly workTargetCell: GridCell;
  readonly workTicksCompleted: number;
  readonly workTicksRequired: number;
  readonly completedSequence: number | null;
}

export interface PlacementModeState {
  readonly active: boolean;
  readonly candidateOrigin: GridCell | null;
  readonly selectedKind: BuildingKind;
}

export interface BuildingPlacementState {
  readonly mode: PlacementModeState;
  readonly placedBuildings: readonly PlacedBuilding[];
  readonly nextBuildingNumber: number;
  readonly nextCompletedSequence: number;
}

export type PlacementRejectionReason =
  | 'out-of-bounds'
  | 'building-limit-reached'
  | 'wrong-terrain-for-field'
  | 'village-well'
  | 'well-work-position'
  | 'stone-work-position'
  | 'food-work-position'
  | 'construction-work-position'
  | 'home-spot'
  | 'occupied-building'
  | 'occupied-prop'
  | 'blocked-terrain'
  | 'village-path'
  | 'villager-route'
  | 'villager-occupied'
  | 'cuts-off-well'
  | 'cuts-off-stone'
  | 'cuts-off-field'
  | 'cuts-off-construction-site'
  | 'cuts-off-building'
  | 'cuts-off-home-spot'
  | 'cuts-off-idle-route'
  | 'cuts-off-villager'
  | 'no-reachable-side'
  | 'no-work-access'
  | 'insufficient-stone';

export interface PlacementCellEvaluation {
  readonly cell: GridCell;
  readonly valid: boolean;
  readonly reason: PlacementRejectionReason | null;
}

export interface PlacementEvaluation {
  readonly kind: BuildingKind;
  readonly origin: GridCell;
  readonly footprint: Footprint;
  readonly anchor: GridPoint;
  readonly valid: boolean;
  readonly siteValid: boolean;
  readonly stoneCost: number;
  readonly availableStone: number;
  readonly hasEnoughStone: boolean;
  readonly workPosition: ConstructionWorkPosition | null;
  readonly cells: readonly PlacementCellEvaluation[];
  readonly reasons: readonly PlacementRejectionReason[];
  readonly primaryReason: PlacementRejectionReason | null;
  readonly message: string;
}

export type PlaceBuildingResult =
  | {
      readonly ok: true;
      readonly placementState: BuildingPlacementState;
      readonly building: PlacedBuilding;
      readonly evaluation: PlacementEvaluation;
      readonly stoneDeducted: number;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly placementState: BuildingPlacementState;
      readonly building: null;
      readonly evaluation: PlacementEvaluation;
      readonly stoneDeducted: 0;
      readonly message: string;
    };

export type ConfirmPlacementResult =
  | PlaceBuildingResult
  | {
      readonly ok: false;
      readonly placementState: BuildingPlacementState;
      readonly building: null;
      readonly evaluation: null;
      readonly stoneDeducted: 0;
      readonly message: string;
    };

export interface PlacementRouteParticipant {
  readonly villager: {
    readonly route: readonly GridCell[];
    readonly routeIndex?: number;
    readonly segmentTick?: number;
    readonly currentCell: GridCell;
  };
  readonly activeTask: {
    readonly route: readonly GridCell[];
    readonly routeIndex?: number;
    readonly segmentTick?: number;
    readonly returnRoute: readonly GridCell[];
    readonly workCell: GridCell;
  } | null;
  readonly returnState: {
    readonly route: readonly GridCell[];
    readonly routeIndex?: number;
    readonly segmentTick?: number;
  } | null;
}

export interface PlacementValidationContext {
  readonly wellCell: GridCell;
  readonly wellWorkCells: readonly GridCell[];
  readonly stoneWorkCell?: GridCell;
  readonly foodPlotPropId?: string;
  readonly foodPlotCell?: GridCell;
  readonly foodWorkCell?: GridCell;
  readonly extraFieldWorkCells?: readonly GridCell[];
  readonly extraFieldFootprints?: readonly Footprint[];
  readonly homeCells?: readonly GridCell[];
  readonly villagers: readonly PlacementRouteParticipant[];
  readonly buildingPlacement: BuildingPlacementState;
  readonly resources?: { readonly stone: number };
  readonly constructionWorkTicksRequired?: number;
}

const REASON_PRIORITY: readonly PlacementRejectionReason[] = [
  'out-of-bounds',
  'building-limit-reached',
  'wrong-terrain-for-field',
  'village-well',
  'well-work-position',
  'stone-work-position',
  'food-work-position',
  'construction-work-position',
  'home-spot',
  'occupied-building',
  'occupied-prop',
  'blocked-terrain',
  'village-path',
  'villager-route',
  'villager-occupied',
  'cuts-off-well',
  'cuts-off-stone',
  'cuts-off-field',
  'cuts-off-construction-site',
  'cuts-off-building',
  'cuts-off-home-spot',
  'cuts-off-idle-route',
  'cuts-off-villager',
  'no-reachable-side',
  'no-work-access',
  'insufficient-stone',
];

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: cell.col, row: cell.row };
}

function formatRejectionMessage(
  origin: GridCell,
  reason: PlacementRejectionReason,
  map: SampleMap,
  availableStone: number,
  stoneCost: number,
  kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
): string {
  const coords = `Col ${origin.col}, Row ${origin.row}`;
  const spec = BUILDING_SPECS[kind];
  const sizeLabel = `${spec.footprintSize.cols}×${spec.footprintSize.rows}`;
  switch (reason) {
    case 'out-of-bounds':
      return `Cannot place at ${coords}: ${sizeLabel} footprint extends outside the ${map.size.cols}×${map.size.rows} map.`;
    case 'building-limit-reached':
      return `Cannot place ${spec.shortName}: you already have the maximum of ${spec.limit}.`;
    case 'wrong-terrain-for-field':
      return `Cannot place at ${coords}: growing fields can only be placed on terraced farmland (rows 12 to 15).`;
    case 'village-well':
      return `Cannot place at ${coords}: interferes with the village well.`;
    case 'well-work-position':
      return `Cannot place at ${coords}: blocks a village well work position.`;
    case 'stone-work-position':
      return `Cannot place at ${coords}: blocks the stone-gathering work position.`;
    case 'food-work-position':
      return `Cannot place at ${coords}: blocks the growing-plot work position.`;
    case 'construction-work-position':
      return `Cannot place at ${coords}: blocks an active construction site work position.`;
    case 'home-spot':
      return `Cannot place at ${coords}: blocks a house's home spot.`;
    case 'occupied-building':
      return `Cannot place at ${coords}: overlaps an already placed structure.`;
    case 'occupied-prop':
      return `Cannot place at ${coords}: overlaps an existing village structure or obstacle.`;
    case 'blocked-terrain':
      return `Cannot place at ${coords}: overlaps blocked terrace wall or non-walkable ground.`;
    case 'village-path':
      return `Cannot place at ${coords}: interferes with the existing village footpath.`;
    case 'villager-route':
      return `Cannot place at ${coords}: interferes with an active villager walking route.`;
    case 'villager-occupied':
      return `Cannot place at ${coords}: a villager is currently walking or working here.`;
    case 'cuts-off-well':
      return `Cannot place at ${coords}: this would block the way to the well.`;
    case 'cuts-off-stone':
      return `Cannot place at ${coords}: this would block the way to the stone boulder.`;
    case 'cuts-off-field':
      return `Cannot place at ${coords}: this would block the way to the growing field.`;
    case 'cuts-off-construction-site':
      return `Cannot place at ${coords}: this would block the way to an unfinished construction site.`;
    case 'cuts-off-building':
      return `Cannot place at ${coords}: this would shut in an existing building with no reachable side.`;
    case 'cuts-off-home-spot':
      return `Cannot place at ${coords}: this would block the way to a house's home spot.`;
    case 'cuts-off-idle-route':
      return `Cannot place at ${coords}: this would block a villager's idle route from the footpath.`;
    case 'cuts-off-villager':
      return `Cannot place at ${coords}: this would cut off a villager from the footpath.`;
    case 'no-reachable-side':
      return `Cannot place at ${coords}: villagers could not reach any side of this building.`;
    case 'no-work-access':
      return `Cannot place at ${coords}: no reachable adjacent construction work position is available.`;
    case 'insufficient-stone': {
      const needed = Math.max(0, stoneCost - availableStone);
      return `Cannot place at ${coords}: requires ${stoneCost} stone (${availableStone} available, need ${needed} more).`;
    }
  }
}

/** Creates the initial serializable building placement state. */
export function createInitialBuildingPlacementState(): BuildingPlacementState {
  return {
    mode: {
      active: false,
      candidateOrigin: null,
      selectedKind: PLACEHOLDER_BUILDING_KIND,
    },
    placedBuildings: [],
    nextBuildingNumber: 1,
    nextCompletedSequence: 1,
  };
}

/** Builds the grid footprint anchored at its north-west origin cell for the given building kind. */
export function buildCandidateFootprint(
  origin: GridCell,
  kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
): Footprint {
  const spec = BUILDING_SPECS[kind];
  return {
    col: origin.col,
    row: origin.row,
    cols: spec.footprintSize.cols,
    rows: spec.footprintSize.rows,
  };
}

/** Enters building placement mode with an initial candidate origin cell and building kind. */
export function enterPlacementMode(
  state: BuildingPlacementState,
  initialOrigin: GridCell,
  kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
): BuildingPlacementState {
  return {
    ...state,
    mode: {
      active: true,
      candidateOrigin: cloneCell(initialOrigin),
      selectedKind: kind,
    },
  };
}

/** Exits building placement mode and clears any active candidate origin. */
export function exitPlacementMode(
  state: BuildingPlacementState,
): BuildingPlacementState {
  if (!state.mode.active && state.mode.candidateOrigin === null) {
    return state;
  }
  return {
    ...state,
    mode: {
      active: false,
      candidateOrigin: null,
      selectedKind: state.mode.selectedKind,
    },
  };
}

/** Updates the active placement candidate origin while placement mode is active. */
export function setPlacementCandidate(
  state: BuildingPlacementState,
  origin: GridCell | null,
): BuildingPlacementState {
  if (!state.mode.active) {
    return state;
  }
  return {
    ...state,
    mode: {
      active: true,
      candidateOrigin: origin ? cloneCell(origin) : null,
      selectedKind: state.mode.selectedKind,
    },
  };
}

/** Finds any placed building whose footprint covers the given integer cell. */
export function getPlacedBuildingAtCell(
  placedBuildings: readonly PlacedBuilding[],
  cell: GridCell,
): PlacedBuilding | null {
  for (const building of placedBuildings) {
    const { col, row, cols, rows } = building.footprint;
    if (
      cell.col >= col &&
      cell.col < col + cols &&
      cell.row >= row &&
      cell.row < row + rows
    ) {
      return building;
    }
  }
  return null;
}

/** Collects all grid cell keys belonging to villager idle loops. */
export function getVillagerIdleLoopCellKeys(
  villagers: readonly PlacementRouteParticipant[],
): Set<string> {
  const keys = new Set<string>();
  for (const participant of villagers) {
    for (const cell of participant.villager.route) {
      keys.add(cellKey(cell));
    }
  }
  return keys;
}

/**
 * Collects all grid cell keys currently occupied by villagers, including both
 * endpoints of any in-progress mid-segment step so a newly placed building can
 * never cover or clip a walking villager.
 */
export function getVillagerOccupiedCellKeys(
  villagers: readonly PlacementRouteParticipant[],
): Set<string> {
  const keys = new Set<string>();
  for (const participant of villagers) {
    keys.add(cellKey(participant.villager.currentCell));

    if (participant.activeTask !== null) {
      const task = participant.activeTask;
      if (task.routeIndex !== undefined) {
        const from = task.route[task.routeIndex];
        if (from) {
          keys.add(cellKey(from));
        }
        if ((task.segmentTick ?? 0) > 0) {
          const to = task.route[task.routeIndex + 1];
          if (to) {
            keys.add(cellKey(to));
          }
        }
      }
    } else if (participant.returnState !== null) {
      const ret = participant.returnState;
      if (ret.routeIndex !== undefined) {
        const from = ret.route[ret.routeIndex];
        if (from) {
          keys.add(cellKey(from));
        }
        if ((ret.segmentTick ?? 0) > 0) {
          const to = ret.route[ret.routeIndex + 1];
          if (to) {
            keys.add(cellKey(to));
          }
        }
      }
    } else if (
      participant.villager.routeIndex !== undefined &&
      participant.villager.route.length > 0
    ) {
      const idx = participant.villager.routeIndex;
      const from = participant.villager.route[idx];
      if (from) {
        keys.add(cellKey(from));
      }
      if ((participant.villager.segmentTick ?? 0) > 0) {
        const to =
          participant.villager.route[(idx + 1) % participant.villager.route.length];
        if (to) {
          keys.add(cellKey(to));
        }
      }
    }
  }
  return keys;
}

/** Collects all grid cells directly protected for villager idle loops and live positions. */
export function getVillagerReservedCellKeys(
  villagers: readonly PlacementRouteParticipant[],
): Set<string> {
  const keys = getVillagerIdleLoopCellKeys(villagers);
  for (const occupiedKey of getVillagerOccupiedCellKeys(villagers)) {
    keys.add(occupiedKey);
  }
  return keys;
}

/** Evaluates whether a building of `kind` can be placed at `origin` and whether stone is available. */
export function evaluateBuildingPlacement(
  map: SampleMap,
  context: PlacementValidationContext,
  origin: GridCell,
  kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
): PlacementEvaluation {
  const spec = BUILDING_SPECS[kind];
  const safeOrigin = cloneCell(origin);
  const footprint = buildCandidateFootprint(safeOrigin, kind);
  const anchor = getFootprintAnchor(footprint);
  const footprintCells = getFootprintCells(footprint);
  const stoneCost = spec.stoneCost;
  const availableStone = Math.max(0, context.resources?.stone ?? 0);
  const hasEnoughStone = availableStone >= stoneCost;

  if (!Number.isInteger(safeOrigin.col) || !Number.isInteger(safeOrigin.row)) {
    const cells: PlacementCellEvaluation[] = footprintCells.map((cell) => ({
      cell,
      valid: false,
      reason: 'out-of-bounds',
    }));
    const reasons: PlacementRejectionReason[] = hasEnoughStone
      ? ['out-of-bounds']
      : ['out-of-bounds', 'insufficient-stone'];
    return {
      kind,
      origin: safeOrigin,
      footprint,
      anchor,
      valid: false,
      siteValid: false,
      stoneCost,
      availableStone,
      hasEnoughStone,
      workPosition: null,
      cells,
      reasons,
      primaryReason: 'out-of-bounds',
      message: formatRejectionMessage(
        safeOrigin,
        'out-of-bounds',
        map,
        availableStone,
        stoneCost,
        kind,
      ),
    };
  }

  const effectiveMap = context.foodPlotCell
    ? withGrowingPlotAt(map, context.foodPlotCell, context.foodPlotPropId)
    : map;

  const wellWorkKeys = new Set(context.wellWorkCells.map(cellKey));
  const stoneWorkKey = context.stoneWorkCell ? cellKey(context.stoneWorkCell) : null;
  const foodWorkKeys = new Set<string>();
  if (context.foodWorkCell) {
    foodWorkKeys.add(cellKey(context.foodWorkCell));
  }
  if (context.extraFieldWorkCells) {
    for (const cell of context.extraFieldWorkCells) {
      foodWorkKeys.add(cellKey(cell));
    }
  }
  const homeKeys = new Set<string>(
    context.homeCells ? context.homeCells.map(cellKey) : [],
  );

  const constructionWorkKeys = new Set<string>();
  for (const existing of context.buildingPlacement.placedBuildings) {
    if (existing.status === 'under-construction') {
      constructionWorkKeys.add(cellKey(existing.workCell));
    }
  }

  const idleLoopCellKeys = getVillagerIdleLoopCellKeys(context.villagers);
  const occupiedVillagerCellKeys = getVillagerOccupiedCellKeys(context.villagers);

  const foundReasons = new Set<PlacementRejectionReason>();
  if (spec.limit !== null) {
    const existingCount = context.buildingPlacement.placedBuildings.filter(
      (b) => b.kind === kind,
    ).length;
    if (existingCount >= spec.limit) {
      foundReasons.add('building-limit-reached');
    }
  }
  const cellEvaluations: PlacementCellEvaluation[] = [];

  for (const cell of footprintCells) {
    let reason: PlacementRejectionReason | null = null;
    const key = cellKey(cell);
    const prop = isInBounds(cell, effectiveMap.size)
      ? getPropAtCell(effectiveMap, cell)
      : null;
    const mapCell = isInBounds(cell, effectiveMap.size)
      ? getCellAt(effectiveMap, cell)
      : null;

    if (!isInBounds(cell, effectiveMap.size)) {
      reason = 'out-of-bounds';
    } else if (
      (cell.col === context.wellCell.col && cell.row === context.wellCell.row) ||
      prop?.kind === 'well'
    ) {
      reason = 'village-well';
    } else if (wellWorkKeys.has(key)) {
      reason = 'well-work-position';
    } else if (stoneWorkKey !== null && key === stoneWorkKey) {
      reason = 'stone-work-position';
    } else if (foodWorkKeys.has(key)) {
      reason = 'food-work-position';
    } else if (constructionWorkKeys.has(key)) {
      reason = 'construction-work-position';
    } else if (homeKeys.has(key)) {
      reason = 'home-spot';
    } else if (
      getPlacedBuildingAtCell(context.buildingPlacement.placedBuildings, cell) !== null
    ) {
      reason = 'occupied-building';
    } else if (prop !== null) {
      reason = 'occupied-prop';
    } else if (!mapCell || !mapCell.walkable || mapCell.terrain === 'terrace-wall') {
      reason = 'blocked-terrain';
    } else if (mapCell.terrain === 'path') {
      reason = 'village-path';
    } else if (
      spec.farmlandOnly &&
      (mapCell.terrain !== 'terrace-soil' || cell.row < 12 || cell.row > 15)
    ) {
      reason = 'wrong-terrain-for-field';
    } else if (idleLoopCellKeys.has(key)) {
      reason = 'villager-route';
    } else if (occupiedVillagerCellKeys.has(key)) {
      reason = 'villager-occupied';
    }

    if (reason !== null) {
      foundReasons.add(reason);
    }

    cellEvaluations.push({
      cell,
      valid: reason === null,
      reason,
    });
  }

  let workPosition: ConstructionWorkPosition | null = null;
  if (foundReasons.size === 0) {
    const existingPlacedFootprints = context.buildingPlacement.placedBuildings.map(
      (item) => item.footprint,
    );
    const blockedKeysBefore = getPlacedFootprintCellKeys(existingPlacedFootprints);
    const blockedKeysAfter = getPlacedFootprintCellKeys([
      ...existingPlacedFootprints,
      footprint,
    ]);
    const reachableKeys = collectReachableFromFootpath(effectiveMap, {
      blockedCellKeys: blockedKeysAfter,
    });

    for (const wellWorkCell of context.wellWorkCells) {
      if (
        isWalkableGridCell(effectiveMap, wellWorkCell, blockedKeysBefore) &&
        !reachableKeys.has(cellKey(wellWorkCell))
      ) {
        foundReasons.add('cuts-off-well');
        break;
      }
    }

    if (
      context.stoneWorkCell &&
      isWalkableGridCell(effectiveMap, context.stoneWorkCell, blockedKeysBefore) &&
      !reachableKeys.has(cellKey(context.stoneWorkCell))
    ) {
      foundReasons.add('cuts-off-stone');
    }

    if (
      context.foodWorkCell &&
      isWalkableGridCell(effectiveMap, context.foodWorkCell, blockedKeysBefore) &&
      !reachableKeys.has(cellKey(context.foodWorkCell))
    ) {
      foundReasons.add('cuts-off-field');
    }
    if (!foundReasons.has('cuts-off-field') && context.extraFieldWorkCells) {
      for (const fieldWorkCell of context.extraFieldWorkCells) {
        if (
          isWalkableGridCell(effectiveMap, fieldWorkCell, blockedKeysBefore) &&
          !reachableKeys.has(cellKey(fieldWorkCell))
        ) {
          foundReasons.add('cuts-off-field');
          break;
        }
      }
    }
    if (!foundReasons.has('cuts-off-field') && context.extraFieldFootprints) {
      for (const fieldFootprint of context.extraFieldFootprints) {
        if (
          !hasReachableAdjacentCell(
            effectiveMap,
            fieldFootprint,
            reachableKeys,
            blockedKeysAfter,
          )
        ) {
          foundReasons.add('cuts-off-field');
          break;
        }
      }
    }

    for (const existing of context.buildingPlacement.placedBuildings) {
      if (
        existing.status === 'under-construction' &&
        !reachableKeys.has(cellKey(existing.workCell))
      ) {
        foundReasons.add('cuts-off-construction-site');
        break;
      }
    }

    for (const existing of context.buildingPlacement.placedBuildings) {
      if (
        !hasReachableAdjacentCell(
          effectiveMap,
          existing.footprint,
          reachableKeys,
          blockedKeysAfter,
        )
      ) {
        foundReasons.add('cuts-off-building');
        break;
      }
    }
    if (!foundReasons.has('cuts-off-building')) {
      for (const prop of effectiveMap.props) {
        if (
          prop.kind === 'stone-house' &&
          !hasReachableAdjacentCell(
            effectiveMap,
            prop.footprint,
            reachableKeys,
            blockedKeysAfter,
          )
        ) {
          foundReasons.add('cuts-off-building');
          break;
        }
      }
    }

    if (context.homeCells) {
      for (const homeCell of context.homeCells) {
        if (
          isWalkableGridCell(effectiveMap, homeCell, blockedKeysBefore) &&
          !reachableKeys.has(cellKey(homeCell))
        ) {
          foundReasons.add('cuts-off-home-spot');
          break;
        }
      }
    }

    for (const loopKey of idleLoopCellKeys) {
      if (!reachableKeys.has(loopKey)) {
        foundReasons.add('cuts-off-idle-route');
        break;
      }
    }

    for (const villagerKey of occupiedVillagerCellKeys) {
      if (!reachableKeys.has(villagerKey)) {
        foundReasons.add('cuts-off-villager');
        break;
      }
    }

    if (
      !hasReachableAdjacentCell(
        effectiveMap,
        footprint,
        reachableKeys,
        blockedKeysAfter,
      )
    ) {
      foundReasons.add('no-reachable-side');
    }

    if (foundReasons.size === 0) {
      workPosition = resolveConstructionWorkPosition(effectiveMap, {
        footprint,
        placedBuildings: context.buildingPlacement.placedBuildings,
        wellCell: context.wellCell,
        wellWorkCells: context.wellWorkCells,
        stoneWorkCell: context.stoneWorkCell,
        foodWorkCell: context.foodWorkCell,
        extraExcludedWorkCells: [
          ...(context.extraFieldWorkCells ?? []),
          ...(context.homeCells ?? []),
        ],
        idleLoopCellKeys,
        reachableCellKeys: reachableKeys,
      });

      if (workPosition === null) {
        foundReasons.add('no-work-access');
      }
    }
  }

  const siteValid = foundReasons.size === 0;
  if (!hasEnoughStone) {
    foundReasons.add('insufficient-stone');
  }

  const reasons = REASON_PRIORITY.filter((reason) => foundReasons.has(reason));
  const primaryReason = reasons[0] ?? null;
  const valid = primaryReason === null;

  return {
    kind,
    origin: safeOrigin,
    footprint,
    anchor,
    valid,
    siteValid,
    stoneCost,
    availableStone,
    hasEnoughStone,
    workPosition,
    cells: cellEvaluations,
    reasons,
    primaryReason,
    message: valid
      ? `Valid ${spec.footprintSize.cols}×${spec.footprintSize.rows} site for ${spec.shortName} at Col ${safeOrigin.col}, Row ${safeOrigin.row} (cost: ${stoneCost} stone).`
      : formatRejectionMessage(
          safeOrigin,
          primaryReason,
          map,
          availableStone,
          stoneCost,
          kind,
        ),
  };
}

/** Places one unfinished construction site of `kind` at `origin` when valid and stone is available. */
export function placeBuildingAt(
  map: SampleMap,
  context: PlacementValidationContext,
  origin: GridCell,
  kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
): PlaceBuildingResult {
  const spec = BUILDING_SPECS[kind];
  const evaluation = evaluateBuildingPlacement(map, context, origin, kind);
  if (!evaluation.valid || evaluation.workPosition === null) {
    return {
      ok: false,
      placementState: context.buildingPlacement,
      building: null,
      evaluation,
      stoneDeducted: 0,
      message: evaluation.message,
    };
  }

  const workTicksRequired =
    kind === PLACEHOLDER_BUILDING_KIND
      ? (context.constructionWorkTicksRequired ?? spec.workTicksRequired)
      : spec.workTicksRequired;

  const idPrefix =
    kind === GROWING_FIELD_KIND
      ? 'growing-field'
      : kind === RAIN_CISTERN_KIND
        ? 'rain-cistern'
        : 'placeholder-building';

  const building: PlacedBuilding = {
    id: `${idPrefix}-${context.buildingPlacement.nextBuildingNumber}`,
    kind,
    label: spec.label,
    footprint: evaluation.footprint,
    anchor: evaluation.anchor,
    blocksMovement: true,
    visualHeight: spec.visualHeight,
    status: 'under-construction',
    stoneCost: evaluation.stoneCost,
    workCell: cloneCell(evaluation.workPosition.workCell),
    workTargetCell: cloneCell(evaluation.workPosition.targetCell),
    workTicksCompleted: 0,
    workTicksRequired,
    completedSequence: null,
  };

  const placementState: BuildingPlacementState = {
    mode: {
      active: false,
      candidateOrigin: null,
      selectedKind: context.buildingPlacement.mode.selectedKind,
    },
    placedBuildings: [...context.buildingPlacement.placedBuildings, building],
    nextBuildingNumber: context.buildingPlacement.nextBuildingNumber + 1,
    nextCompletedSequence: context.buildingPlacement.nextCompletedSequence,
  };

  return {
    ok: true,
    placementState,
    building,
    evaluation,
    stoneDeducted: evaluation.stoneCost,
    message: `Placed construction site for ${building.label} at Col ${evaluation.origin.col}, Row ${evaluation.origin.row} (−${evaluation.stoneCost} stone). Assign a villager to build.`,
  };
}

/** Confirms placement at the active candidate origin cell, if placement mode is active. */
export function confirmCandidatePlacement(
  map: SampleMap,
  context: PlacementValidationContext,
): ConfirmPlacementResult {
  const { mode } = context.buildingPlacement;
  if (!mode.active || mode.candidateOrigin === null) {
    return {
      ok: false,
      placementState: context.buildingPlacement,
      building: null,
      evaluation: null,
      stoneDeducted: 0,
      message: 'Enter placement mode and choose a candidate tile before placing.',
    };
  }

  return placeBuildingAt(map, context, mode.candidateOrigin, mode.selectedKind);
}
