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
  resolveConstructionWorkPosition,
  type BuildingConstructionStatus,
  type ConstructionWorkPosition,
} from './construction';

export const PLACEHOLDER_BUILDING_KIND = 'placeholder-structure' as const;

export const PLACEHOLDER_FOOTPRINT_SIZE = { cols: 2, rows: 2 } as const;

export interface PlaceholderBuildingSpec {
  readonly kind: typeof PLACEHOLDER_BUILDING_KIND;
  readonly label: string;
  readonly footprintSize: {
    readonly cols: number;
    readonly rows: number;
  };
  readonly visualHeight: number;
  readonly stoneCost: number;
  readonly workTicksRequired: number;
}

export const PLACEHOLDER_BUILDING_SPEC: PlaceholderBuildingSpec = {
  kind: PLACEHOLDER_BUILDING_KIND,
  label: 'Placeholder Structure (2×2)',
  footprintSize: PLACEHOLDER_FOOTPRINT_SIZE,
  visualHeight: 40,
  stoneCost: CONSTRUCTION_STONE_COST,
  workTicksRequired: DEFAULT_CONSTRUCTION_TICKS,
};

export interface PlacedBuilding {
  readonly id: string;
  readonly kind: typeof PLACEHOLDER_BUILDING_KIND;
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
}

export interface PlacementModeState {
  readonly active: boolean;
  readonly candidateOrigin: GridCell | null;
}

export interface BuildingPlacementState {
  readonly mode: PlacementModeState;
  readonly placedBuildings: readonly PlacedBuilding[];
  readonly nextBuildingNumber: number;
}

export type PlacementRejectionReason =
  | 'out-of-bounds'
  | 'village-well'
  | 'well-work-position'
  | 'stone-work-position'
  | 'food-work-position'
  | 'construction-work-position'
  | 'occupied-building'
  | 'occupied-prop'
  | 'blocked-terrain'
  | 'village-path'
  | 'villager-route'
  | 'no-work-access'
  | 'insufficient-stone';

export interface PlacementCellEvaluation {
  readonly cell: GridCell;
  readonly valid: boolean;
  readonly reason: PlacementRejectionReason | null;
}

export interface PlacementEvaluation {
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
    readonly currentCell: GridCell;
  };
  readonly wellWorkConnectors: readonly { readonly path: readonly GridCell[] }[];
  readonly stoneWorkConnector?: { readonly path: readonly GridCell[] } | null;
  readonly foodWorkConnector?: { readonly path: readonly GridCell[] } | null;
  readonly activeTask: {
    readonly route: readonly GridCell[];
    readonly returnRoute: readonly GridCell[];
    readonly workCell: GridCell;
  } | null;
  readonly returnState: {
    readonly route: readonly GridCell[];
  } | null;
}

export interface PlacementValidationContext {
  readonly wellCell: GridCell;
  readonly wellWorkCells: readonly GridCell[];
  readonly stoneWorkCell?: GridCell;
  readonly foodPlotPropId?: string;
  readonly foodPlotCell?: GridCell;
  readonly foodWorkCell?: GridCell;
  readonly villagers: readonly PlacementRouteParticipant[];
  readonly buildingPlacement: BuildingPlacementState;
  readonly resources?: { readonly stone: number };
  readonly constructionWorkTicksRequired?: number;
}

const REASON_PRIORITY: readonly PlacementRejectionReason[] = [
  'out-of-bounds',
  'village-well',
  'well-work-position',
  'stone-work-position',
  'food-work-position',
  'construction-work-position',
  'occupied-building',
  'occupied-prop',
  'blocked-terrain',
  'village-path',
  'villager-route',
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
): string {
  const coords = `Col ${origin.col}, Row ${origin.row}`;
  switch (reason) {
    case 'out-of-bounds':
      return `Cannot place at ${coords}: 2×2 footprint extends outside the ${map.size.cols}×${map.size.rows} map.`;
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
    },
    placedBuildings: [],
    nextBuildingNumber: 1,
  };
}

/** Builds the authored 2×2 grid footprint anchored at its north-west origin cell. */
export function buildCandidateFootprint(origin: GridCell): Footprint {
  return {
    col: origin.col,
    row: origin.row,
    cols: PLACEHOLDER_FOOTPRINT_SIZE.cols,
    rows: PLACEHOLDER_FOOTPRINT_SIZE.rows,
  };
}

/** Enters building placement mode with an initial candidate origin cell. */
export function enterPlacementMode(
  state: BuildingPlacementState,
  initialOrigin: GridCell,
): BuildingPlacementState {
  return {
    ...state,
    mode: {
      active: true,
      candidateOrigin: cloneCell(initialOrigin),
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

/** Collects all grid cells reserved by villager loops, connectors, and active task routes. */
export function getVillagerReservedCellKeys(
  villagers: readonly PlacementRouteParticipant[],
): Set<string> {
  const keys = new Set<string>();
  for (const participant of villagers) {
    keys.add(cellKey(participant.villager.currentCell));
    for (const cell of participant.villager.route) {
      keys.add(cellKey(cell));
    }
    for (const connector of participant.wellWorkConnectors) {
      for (const cell of connector.path) {
        keys.add(cellKey(cell));
      }
    }
    if (participant.stoneWorkConnector) {
      for (const cell of participant.stoneWorkConnector.path) {
        keys.add(cellKey(cell));
      }
    }
    if (participant.foodWorkConnector) {
      for (const cell of participant.foodWorkConnector.path) {
        keys.add(cellKey(cell));
      }
    }
    if (participant.activeTask) {
      keys.add(cellKey(participant.activeTask.workCell));
      for (const cell of participant.activeTask.route) {
        keys.add(cellKey(cell));
      }
      for (const cell of participant.activeTask.returnRoute) {
        keys.add(cellKey(cell));
      }
    }
    if (participant.returnState) {
      for (const cell of participant.returnState.route) {
        keys.add(cellKey(cell));
      }
    }
  }
  return keys;
}

/** Evaluates whether the 2×2 placeholder structure can be placed at `origin` and whether stone is available. */
export function evaluateBuildingPlacement(
  map: SampleMap,
  context: PlacementValidationContext,
  origin: GridCell,
): PlacementEvaluation {
  const safeOrigin = cloneCell(origin);
  const footprint = buildCandidateFootprint(safeOrigin);
  const anchor = getFootprintAnchor(footprint);
  const footprintCells = getFootprintCells(footprint);
  const stoneCost = PLACEHOLDER_BUILDING_SPEC.stoneCost;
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
      ),
    };
  }

  const effectiveMap = context.foodPlotCell
    ? withGrowingPlotAt(map, context.foodPlotCell, context.foodPlotPropId)
    : map;

  const wellWorkKeys = new Set(context.wellWorkCells.map(cellKey));
  const stoneWorkKey = context.stoneWorkCell ? cellKey(context.stoneWorkCell) : null;
  const foodWorkKey = context.foodWorkCell ? cellKey(context.foodWorkCell) : null;
  const constructionWorkKeys = new Set<string>();
  for (const existing of context.buildingPlacement.placedBuildings) {
    if (existing.status === 'under-construction') {
      constructionWorkKeys.add(cellKey(existing.workCell));
    }
  }
  const villagerReservedKeys = getVillagerReservedCellKeys(context.villagers);
  const foundReasons = new Set<PlacementRejectionReason>();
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
    } else if (foodWorkKey !== null && key === foodWorkKey) {
      reason = 'food-work-position';
    } else if (constructionWorkKeys.has(key)) {
      reason = 'construction-work-position';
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
    } else if (villagerReservedKeys.has(key)) {
      reason = 'villager-route';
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
    const idleLoopCellKeys = new Set<string>();
    for (const participant of context.villagers) {
      for (const routeCell of participant.villager.route) {
        idleLoopCellKeys.add(cellKey(routeCell));
      }
    }

    workPosition = resolveConstructionWorkPosition(effectiveMap, {
      footprint,
      placedBuildings: context.buildingPlacement.placedBuildings,
      wellCell: context.wellCell,
      wellWorkCells: context.wellWorkCells,
      stoneWorkCell: context.stoneWorkCell,
      foodWorkCell: context.foodWorkCell,
      idleLoopCellKeys,
    });

    if (workPosition === null) {
      foundReasons.add('no-work-access');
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
      ? `Valid 2×2 site at Col ${safeOrigin.col}, Row ${safeOrigin.row} (cost: ${stoneCost} stone).`
      : formatRejectionMessage(
          safeOrigin,
          primaryReason,
          map,
          availableStone,
          stoneCost,
        ),
  };
}

/** Places one 2×2 unfinished construction site at `origin` when valid and stone is available. */
export function placeBuildingAt(
  map: SampleMap,
  context: PlacementValidationContext,
  origin: GridCell,
): PlaceBuildingResult {
  const evaluation = evaluateBuildingPlacement(map, context, origin);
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
    context.constructionWorkTicksRequired ?? PLACEHOLDER_BUILDING_SPEC.workTicksRequired;

  const building: PlacedBuilding = {
    id: `placeholder-building-${context.buildingPlacement.nextBuildingNumber}`,
    kind: PLACEHOLDER_BUILDING_KIND,
    label: PLACEHOLDER_BUILDING_SPEC.label,
    footprint: evaluation.footprint,
    anchor: evaluation.anchor,
    blocksMovement: true,
    visualHeight: PLACEHOLDER_BUILDING_SPEC.visualHeight,
    status: 'under-construction',
    stoneCost: evaluation.stoneCost,
    workCell: cloneCell(evaluation.workPosition.workCell),
    workTargetCell: cloneCell(evaluation.workPosition.targetCell),
    workTicksCompleted: 0,
    workTicksRequired,
  };

  const placementState: BuildingPlacementState = {
    mode: {
      active: false,
      candidateOrigin: null,
    },
    placedBuildings: [...context.buildingPlacement.placedBuildings, building],
    nextBuildingNumber: context.buildingPlacement.nextBuildingNumber + 1,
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

  return placeBuildingAt(map, context, mode.candidateOrigin);
}

