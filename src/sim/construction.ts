import {
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
} from '../world/iso';
import { getCellAt, type SampleMap } from '../world/sampleMap';
import {
  collectReachableFromFootpath,
  findShortestWalkableRoute,
} from './pathfinding';
import {
  validateWalkablePath,
  type RouteValidationResult,
} from './villagerMovement';

/** Fixed stone cost required to place one 2×2 placeholder construction site. */
export const CONSTRUCTION_STONE_COST = 3;

/** Fixed simulation ticks spent constructing one 2×2 site (150 * 20 ms = 3.0 s). */
export const DEFAULT_CONSTRUCTION_TICKS = 150;

/** North-south central footpath spine columns on the 16×16 sample map. */
export const SPINE_WEST_COL = 7;
export const SPINE_EAST_COL = 8;

export type BuildingConstructionStatus = 'under-construction' | 'completed';

export interface ConstructionWorkPosition {
  readonly workCell: GridCell;
  readonly targetCell: GridCell;
}

export interface ResolveConstructionWorkPositionOptions {
  readonly footprint: Footprint;
  readonly placedBuildings: readonly {
    readonly id?: string;
    readonly status?: BuildingConstructionStatus;
    readonly footprint: Footprint;
    readonly workCell?: GridCell;
  }[];
  readonly wellCell: GridCell;
  readonly wellWorkCells: readonly GridCell[];
  readonly stoneWorkCell?: GridCell;
  readonly foodWorkCell?: GridCell;
  readonly extraExcludedWorkCells?: readonly GridCell[];
  readonly idleLoopCellKeys: ReadonlySet<string>;
  readonly reachableCellKeys?: ReadonlySet<string>;
}

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: cell.col, row: cell.row };
}

/** Collects all grid cell keys covered by placed building footprints. */
export function getPlacedFootprintCellKeys(
  footprints: readonly Footprint[],
): Set<string> {
  const keys = new Set<string>();
  for (const footprint of footprints) {
    for (const cell of getFootprintCells(footprint)) {
      keys.add(cellKey(cell));
    }
  }
  return keys;
}

/**
 * Validates an open walkable path that stays in bounds, walkable, cardinally
 * contiguous, and clear of any placed building footprints.
 */
export function validateWalkablePathWithoutBuildings(
  map: SampleMap,
  placedFootprints: readonly Footprint[],
  path: readonly GridCell[],
): RouteValidationResult {
  const baseValidation = validateWalkablePath(map, path);
  if (!baseValidation.valid) {
    return baseValidation;
  }

  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  for (let i = 0; i < path.length; i += 1) {
    const cell = path[i];
    if (blockedKeys.has(cellKey(cell))) {
      return {
        valid: false,
        issue: {
          reason: 'blocked-cell',
          index: i,
          cell,
          message: `Path cell ${i} (${cell.col}, ${cell.row}) overlaps a placed structure footprint.`,
        },
      };
    }
  }

  return { valid: true };
}

/** Returns all cardinally adjacent (workCell, targetCell) pairs around a footprint in canonical order. */
export function getCandidateConstructionWorkPositions(
  footprint: Footprint,
): ConstructionWorkPosition[] {
  const candidates: ConstructionWorkPosition[] = [];
  const { col, row, cols, rows } = footprint;

  // North edge (west to east)
  for (let dc = 0; dc < cols; dc += 1) {
    candidates.push({
      workCell: { col: col + dc, row: row - 1 },
      targetCell: { col: col + dc, row },
    });
  }

  // West edge (north to south)
  for (let dr = 0; dr < rows; dr += 1) {
    candidates.push({
      workCell: { col: col - 1, row: row + dr },
      targetCell: { col, row: row + dr },
    });
  }

  // South edge (west to east)
  for (let dc = 0; dc < cols; dc += 1) {
    candidates.push({
      workCell: { col: col + dc, row: row + rows },
      targetCell: { col: col + dc, row: row + rows - 1 },
    });
  }

  // East edge (north to south)
  for (let dr = 0; dr < rows; dr += 1) {
    candidates.push({
      workCell: { col: col + cols, row: row + dr },
      targetCell: { col: col + cols - 1, row: row + dr },
    });
  }

  return candidates;
}

/**
 * Deterministically picks one reachable adjacent work position for a construction site,
 * or returns `null` if no adjacent cell is free and reachable from the village footpath.
 */
export function resolveConstructionWorkPosition(
  map: SampleMap,
  options: ResolveConstructionWorkPositionOptions,
): ConstructionWorkPosition | null {
  const blockedKeys = getPlacedFootprintCellKeys([
    ...options.placedBuildings.map((item) => item.footprint),
    options.footprint,
  ]);

  const reachableKeys =
    options.reachableCellKeys ??
    collectReachableFromFootpath(map, { blockedCellKeys: blockedKeys });

  const excludedKeys = new Set<string>(blockedKeys);
  excludedKeys.add(cellKey(options.wellCell));
  for (const cell of options.wellWorkCells) {
    excludedKeys.add(cellKey(cell));
  }
  if (options.stoneWorkCell) {
    excludedKeys.add(cellKey(options.stoneWorkCell));
  }
  if (options.foodWorkCell) {
    excludedKeys.add(cellKey(options.foodWorkCell));
  }
  if (options.extraExcludedWorkCells) {
    for (const cell of options.extraExcludedWorkCells) {
      excludedKeys.add(cellKey(cell));
    }
  }
  for (const building of options.placedBuildings) {
    if (building.status === 'under-construction' && building.workCell) {
      excludedKeys.add(cellKey(building.workCell));
    }
  }

  const spineAnchors: readonly GridCell[] = [
    { col: SPINE_WEST_COL, row: 7 },
    { col: SPINE_EAST_COL, row: 7 },
  ];

  interface RankedCandidate {
    readonly position: ConstructionWorkPosition;
    readonly outsideIdleLoop: boolean;
    readonly isPathTerrain: boolean;
    readonly spineRouteLength: number;
    readonly canonicalOrder: number;
  }

  const candidates = getCandidateConstructionWorkPositions(options.footprint);
  const ranked: RankedCandidate[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const { workCell } = candidate;
    if (!isInBounds(workCell, map.size)) continue;
    const mapCell = getCellAt(map, workCell);
    if (!mapCell || !mapCell.walkable) continue;
    const workKey = cellKey(workCell);
    if (excludedKeys.has(workKey)) continue;
    if (!reachableKeys.has(workKey)) continue;

    let minRouteLen = Infinity;
    for (const anchor of spineAnchors) {
      const route = findShortestWalkableRoute(map, anchor, workCell, {
        blockedCellKeys: blockedKeys,
      });
      if (route && route.length < minRouteLen) {
        minRouteLen = route.length;
      }
    }

    ranked.push({
      position: {
        workCell: cloneCell(candidate.workCell),
        targetCell: cloneCell(candidate.targetCell),
      },
      outsideIdleLoop: !options.idleLoopCellKeys.has(workKey),
      isPathTerrain: mapCell.terrain === 'path',
      spineRouteLength: minRouteLen,
      canonicalOrder: i,
    });
  }

  if (ranked.length === 0) {
    return null;
  }

  ranked.sort((a, b) => {
    if (a.outsideIdleLoop !== b.outsideIdleLoop) {
      return a.outsideIdleLoop ? -1 : 1;
    }
    if (a.isPathTerrain !== b.isPathTerrain) {
      return a.isPathTerrain ? -1 : 1;
    }
    if (a.spineRouteLength !== b.spineRouteLength) {
      return a.spineRouteLength - b.spineRouteLength;
    }
    return a.canonicalOrder - b.canonicalOrder;
  });

  return ranked[0].position;
}
