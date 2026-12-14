import {
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
} from '../world/iso';
import { getCellAt, type SampleMap } from '../world/sampleMap';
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

export interface ConstructionConnector {
  readonly workCell: GridCell;
  readonly path: readonly GridCell[];
  readonly routeIndex: number;
}

export interface ConstructionRouteParticipant {
  readonly villager: {
    readonly route: readonly GridCell[];
  };
  readonly wellWorkConnectors: readonly {
    readonly path: readonly GridCell[];
    readonly routeIndex: number;
  }[];
  readonly stoneWorkConnector: {
    readonly path: readonly GridCell[];
    readonly routeIndex: number;
  } | null;
  readonly foodWorkConnector?: {
    readonly path: readonly GridCell[];
    readonly routeIndex: number;
  } | null;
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
  readonly idleLoopCellKeys: ReadonlySet<string>;
}

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function cellsEqual(a: GridCell, b: GridCell): boolean {
  return a.col === b.col && a.row === b.row;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: cell.col, row: cell.row };
}

function dedupeNumbers(values: readonly number[]): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  }
  return result;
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

function getOrderedCorridorRows(targetRow: number): number[] {
  if (targetRow <= 3) {
    return dedupeNumbers([targetRow, 3, 0, 1, 2]);
  }
  if (targetRow === 4) {
    return [3, 5];
  }
  if (targetRow <= 10) {
    return dedupeNumbers([targetRow, 7, 5, 10, 8, 9, 6]);
  }
  if (targetRow === 11) {
    return [10, 12];
  }
  return dedupeNumbers([targetRow, 12, 15, 14, 13]);
}

function appendLinearAxisSteps(
  path: GridCell[],
  targetCol: number,
  targetRow: number,
): void {
  const current = path[path.length - 1];
  let col = current.col;
  let row = current.row;

  while (col !== targetCol) {
    col += col < targetCol ? 1 : -1;
    path.push({ col, row });
  }
  while (row !== targetRow) {
    row += row < targetRow ? 1 : -1;
    path.push({ col, row });
  }
}

function isRouteWalkableAndClear(
  map: SampleMap,
  blockedKeys: ReadonlySet<string>,
  path: readonly GridCell[],
): boolean {
  const validation = validateWalkablePath(map, path);
  if (!validation.valid) {
    return false;
  }
  for (const cell of path) {
    if (blockedKeys.has(cellKey(cell))) {
      return false;
    }
  }
  return true;
}

/**
 * Builds a deterministic axis-aligned corridor route from a cell on the central
 * spine (`col === 7 || col === 8`) to `targetCell`, avoiding blocked cells.
 */
export function buildSpineToCellCorridorRoute(
  map: SampleMap,
  blockedKeys: ReadonlySet<string>,
  spineStart: GridCell,
  targetCell: GridCell,
): GridCell[] | null {
  if (spineStart.col !== SPINE_WEST_COL && spineStart.col !== SPINE_EAST_COL) {
    return null;
  }

  if (cellsEqual(spineStart, targetCell)) {
    const single = [cloneCell(spineStart)];
    return isRouteWalkableAndClear(map, blockedKeys, single) ? single : null;
  }

  const preferredSpineCol =
    targetCell.col <= SPINE_WEST_COL ? SPINE_WEST_COL : SPINE_EAST_COL;
  const otherSpineCol =
    preferredSpineCol === SPINE_WEST_COL ? SPINE_EAST_COL : SPINE_WEST_COL;
  const spineCols = [preferredSpineCol, otherSpineCol];
  const corridorRows = getOrderedCorridorRows(targetCell.row);

  let bestPath: GridCell[] | null = null;

  for (const spineCol of spineCols) {
    for (const corridorRow of corridorRows) {
      const candidate: GridCell[] = [cloneCell(spineStart)];
      appendLinearAxisSteps(candidate, spineCol, spineStart.row);
      appendLinearAxisSteps(candidate, spineCol, corridorRow);
      appendLinearAxisSteps(candidate, targetCell.col, corridorRow);
      appendLinearAxisSteps(candidate, targetCell.col, targetCell.row);

      if (!isRouteWalkableAndClear(map, blockedKeys, candidate)) {
        continue;
      }

      if (bestPath === null || candidate.length < bestPath.length) {
        bestPath = candidate;
      }
    }
  }

  return bestPath;
}

/**
 * Deterministically picks one reachable adjacent work position for a 2×2 site,
 * or returns `null` if no adjacent cell is valid and reachable from the spine.
 */
export function resolveConstructionWorkPosition(
  map: SampleMap,
  options: ResolveConstructionWorkPositionOptions,
): ConstructionWorkPosition | null {
  const blockedKeys = getPlacedFootprintCellKeys([
    ...options.placedBuildings.map((item) => item.footprint),
    options.footprint,
  ]);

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

    let minRouteLen = Infinity;
    for (const anchor of spineAnchors) {
      const route = buildSpineToCellCorridorRoute(map, blockedKeys, anchor, workCell);
      if (route && route.length < minRouteLen) {
        minRouteLen = route.length;
      }
    }

    if (!Number.isFinite(minRouteLen)) continue;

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

/**
 * Builds a deterministic validated connector from a villager's idle loop to a
 * construction work position, avoiding all placed building footprints.
 */
export function buildVillagerConnectorToWorkCell(
  map: SampleMap,
  blockedKeys: ReadonlySet<string>,
  participant: ConstructionRouteParticipant,
  workCell: GridCell,
): ConstructionConnector | null {
  const candidates: ConstructionConnector[] = [];

  const considerCandidate = (routeIndex: number, path: readonly GridCell[]) => {
    if (path.length < 1) return;
    if (!cellsEqual(path[path.length - 1], workCell)) return;
    if (!isRouteWalkableAndClear(map, blockedKeys, path)) return;
    candidates.push({
      workCell: cloneCell(workCell),
      path: path.map(cloneCell),
      routeIndex,
    });
  };

  // 1. Direct on-loop or 1-step adjacent work cells
  for (let i = 0; i < participant.villager.route.length; i += 1) {
    const loopCell = participant.villager.route[i];
    if (cellsEqual(loopCell, workCell)) {
      considerCandidate(i, [loopCell]);
    } else if (
      Math.abs(loopCell.col - workCell.col) + Math.abs(loopCell.row - workCell.row) ===
      1
    ) {
      considerCandidate(i, [loopCell, workCell]);
    }
  }

  // 2. Spine entries from idle loop, well connectors, and stone connector
  interface SpineEntry {
    readonly routeIndex: number;
    readonly prefixPath: readonly GridCell[];
  }

  const spineEntries: SpineEntry[] = [];
  const seenSpineKeys = new Set<string>();

  const addSpineEntry = (routeIndex: number, prefixPath: readonly GridCell[]) => {
    if (prefixPath.length < 1) return;
    const end = prefixPath[prefixPath.length - 1];
    if (end.col !== SPINE_WEST_COL && end.col !== SPINE_EAST_COL) return;
    if (!isRouteWalkableAndClear(map, blockedKeys, prefixPath)) return;
    const key = `${routeIndex}:${prefixPath.map(cellKey).join('>')}`;
    if (seenSpineKeys.has(key)) return;
    seenSpineKeys.add(key);
    spineEntries.push({
      routeIndex,
      prefixPath: prefixPath.map(cloneCell),
    });
  };

  for (let i = 0; i < participant.villager.route.length; i += 1) {
    const cell = participant.villager.route[i];
    if (cell.col === SPINE_WEST_COL || cell.col === SPINE_EAST_COL) {
      addSpineEntry(i, [cell]);
    }
  }

  const baseConnectors: {
    readonly path: readonly GridCell[];
    readonly routeIndex: number;
  }[] = [...participant.wellWorkConnectors];
  if (participant.stoneWorkConnector) {
    baseConnectors.push(participant.stoneWorkConnector);
  }
  if (participant.foodWorkConnector) {
    baseConnectors.push(participant.foodWorkConnector);
  }

  for (const connector of baseConnectors) {
    for (let k = 0; k < connector.path.length; k += 1) {
      const cell = connector.path[k];
      if (cell.col === SPINE_WEST_COL || cell.col === SPINE_EAST_COL) {
        addSpineEntry(connector.routeIndex, connector.path.slice(0, k + 1));
      }
    }

    const tail = connector.path[connector.path.length - 1];
    if (tail && tail.col !== SPINE_WEST_COL && tail.col !== SPINE_EAST_COL) {
      for (const spineCol of [SPINE_WEST_COL, SPINE_EAST_COL]) {
        if (Math.abs(tail.col - spineCol) === 1) {
          addSpineEntry(connector.routeIndex, [
            ...connector.path,
            { col: spineCol, row: tail.row },
          ]);
        }
      }
    }
  }

  for (const spineEntry of spineEntries) {
    const spineStart = spineEntry.prefixPath[spineEntry.prefixPath.length - 1];
    const corridor = buildSpineToCellCorridorRoute(map, blockedKeys, spineStart, workCell);
    if (!corridor) continue;
    const fullPath = [...spineEntry.prefixPath, ...corridor.slice(1)];
    considerCandidate(spineEntry.routeIndex, fullPath);
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (a.path.length !== b.path.length) {
      return a.path.length - b.path.length;
    }
    return a.routeIndex - b.routeIndex;
  });

  return candidates[0];
}
