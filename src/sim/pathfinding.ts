import {
  getFootprintCells,
  isInBounds,
  stepCell,
  type CardinalDirection,
  type Footprint,
  type GridCell,
} from '../world/iso';
import { getCellAt, type SampleMap } from '../world/sampleMap';

/**
 * Fixed cardinal neighbor order used across all route-finding and reachability
 * queries so identical village layouts always produce the same shortest route.
 */
export const ROUTE_DIRECTION_ORDER: readonly CardinalDirection[] = [
  'north',
  'east',
  'south',
  'west',
];

export interface PathfindingOptions {
  readonly blockedFootprints?: readonly Footprint[];
  readonly blockedCellKeys?: ReadonlySet<string>;
}

export interface ReturnToLoopPlan {
  readonly route: GridCell[];
  readonly resumeRouteIndex: number;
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

/** Builds a lookup set of blocked cell keys from building or obstacle footprints. */
export function collectBlockedFootprintCellKeys(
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

function resolveBlockedKeys(
  options?: PathfindingOptions,
): ReadonlySet<string> | null {
  if (!options) {
    return null;
  }
  if (options.blockedCellKeys && options.blockedFootprints) {
    if (options.blockedFootprints.length === 0) {
      return options.blockedCellKeys;
    }
    const merged = new Set<string>(options.blockedCellKeys);
    for (const footprint of options.blockedFootprints) {
      for (const cell of getFootprintCells(footprint)) {
        merged.add(cellKey(cell));
      }
    }
    return merged;
  }
  if (options.blockedCellKeys) {
    return options.blockedCellKeys;
  }
  if (options.blockedFootprints && options.blockedFootprints.length > 0) {
    return collectBlockedFootprintCellKeys(options.blockedFootprints);
  }
  return null;
}

/**
 * Checks whether a cell is within map bounds, walkable on the map (clear of
 * terrace walls and blocking props), and not covered by any blocked footprint.
 */
export function isWalkableGridCell(
  map: SampleMap,
  cell: GridCell,
  blockedCellKeys?: ReadonlySet<string> | null,
): boolean {
  if (!isInBounds(cell, map.size)) {
    return false;
  }
  const mapCell = getCellAt(map, cell);
  if (!mapCell || !mapCell.walkable) {
    return false;
  }
  if (blockedCellKeys && blockedCellKeys.has(cellKey(cell))) {
    return false;
  }
  return true;
}

function buildBfsTree(
  map: SampleMap,
  start: GridCell,
  blockedKeys: ReadonlySet<string> | null,
  stopAtGoal?: GridCell,
): Int16Array | null {
  if (!isWalkableGridCell(map, start, blockedKeys)) {
    return null;
  }
  if (stopAtGoal && !isWalkableGridCell(map, stopAtGoal, blockedKeys)) {
    return null;
  }

  const { cols, rows } = map.size;
  const totalCells = cols * rows;
  const parent = new Int16Array(totalCells);
  parent.fill(-1);

  const startIdx = start.row * cols + start.col;
  const goalIdx = stopAtGoal ? stopAtGoal.row * cols + stopAtGoal.col : -1;
  parent[startIdx] = startIdx;

  if (startIdx === goalIdx) {
    return parent;
  }

  const queue = new Int16Array(totalCells);
  let head = 0;
  let tail = 0;
  queue[tail] = startIdx;
  tail += 1;

  while (head < tail) {
    const currentIdx = queue[head];
    head += 1;
    const currentCell: GridCell = {
      col: currentIdx % cols,
      row: Math.floor(currentIdx / cols),
    };

    for (const direction of ROUTE_DIRECTION_ORDER) {
      const neighbor = stepCell(currentCell, direction);
      if (!isWalkableGridCell(map, neighbor, blockedKeys)) {
        continue;
      }
      const neighborIdx = neighbor.row * cols + neighbor.col;
      if (parent[neighborIdx] !== -1) {
        continue;
      }
      parent[neighborIdx] = currentIdx;
      if (neighborIdx === goalIdx) {
        return parent;
      }
      queue[tail] = neighborIdx;
      tail += 1;
    }
  }

  return parent;
}

function reconstructPathFromTree(
  parent: Int16Array,
  cols: number,
  startIdx: number,
  goalIdx: number,
): GridCell[] | null {
  if (goalIdx < 0 || goalIdx >= parent.length || parent[goalIdx] === -1) {
    return null;
  }

  const reversed: GridCell[] = [];
  let cursor = goalIdx;
  while (true) {
    reversed.push({
      col: cursor % cols,
      row: Math.floor(cursor / cols),
    });
    if (cursor === startIdx) {
      break;
    }
    cursor = parent[cursor];
    if (cursor < 0) {
      return null;
    }
  }

  reversed.reverse();
  return reversed;
}

/**
 * Finds the deterministic shortest walkable route in the four cardinal grid
 * directions from `start` to `goal`, avoiding walls, blocking props, and
 * placed buildings (including unfinished construction sites).
 *
 * Returns `[start]` when `start` equals `goal` and is walkable, or `null` if
 * either endpoint is blocked or no walkable route exists.
 */
export function findShortestWalkableRoute(
  map: SampleMap,
  start: GridCell,
  goal: GridCell,
  options?: PathfindingOptions,
): GridCell[] | null {
  const blockedKeys = resolveBlockedKeys(options);
  if (!isWalkableGridCell(map, start, blockedKeys)) {
    return null;
  }
  if (!isWalkableGridCell(map, goal, blockedKeys)) {
    return null;
  }
  if (cellsEqual(start, goal)) {
    return [cloneCell(start)];
  }

  const parent = buildBfsTree(map, start, blockedKeys, goal);
  if (!parent) {
    return null;
  }

  const { cols } = map.size;
  const startIdx = start.row * cols + start.col;
  const goalIdx = goal.row * cols + goal.col;
  return reconstructPathFromTree(parent, cols, startIdx, goalIdx);
}

/**
 * Finds the deterministic shortest walkable route from `fromCell` back to the
 * nearest reachable cell on `idleRoute`, breaking ties by `idleRoute` index.
 */
export function findShortestReturnToLoop(
  map: SampleMap,
  fromCell: GridCell,
  idleRoute: readonly GridCell[],
  options?: PathfindingOptions,
): ReturnToLoopPlan | null {
  if (idleRoute.length === 0) {
    return null;
  }

  const blockedKeys = resolveBlockedKeys(options);
  const parent = buildBfsTree(map, fromCell, blockedKeys);
  if (!parent) {
    return null;
  }

  const { cols } = map.size;
  const startIdx = fromCell.row * cols + fromCell.col;
  let bestPlan: ReturnToLoopPlan | null = null;

  for (let i = 0; i < idleRoute.length; i += 1) {
    const target = idleRoute[i];
    if (!isInBounds(target, map.size)) {
      continue;
    }
    const targetIdx = target.row * cols + target.col;
    const candidatePath = reconstructPathFromTree(parent, cols, startIdx, targetIdx);
    if (!candidatePath) {
      continue;
    }
    if (!bestPlan || candidatePath.length < bestPlan.route.length) {
      bestPlan = {
        route: candidatePath,
        resumeRouteIndex: i,
      };
    }
  }

  return bestPlan;
}

/** Lists all walkable village footpath (`terrain === 'path'`) cells not covered by blocked keys. */
export function collectWalkableFootpathCells(
  map: SampleMap,
  blockedCellKeys?: ReadonlySet<string> | null,
): GridCell[] {
  const seeds: GridCell[] = [];
  for (const cell of map.cells) {
    if (
      cell.terrain === 'path' &&
      cell.walkable &&
      (!blockedCellKeys || !blockedCellKeys.has(cellKey(cell)))
    ) {
      seeds.push({ col: cell.col, row: cell.row });
    }
  }
  return seeds;
}

/**
 * Flood-fills all walkable cells reachable in cardinal steps from `seeds`,
 * returning their `"col,row"` keys.
 */
export function collectReachableWalkableCellKeys(
  map: SampleMap,
  seeds: readonly GridCell[],
  options?: PathfindingOptions,
): Set<string> {
  const blockedKeys = resolveBlockedKeys(options);
  const { cols, rows } = map.size;
  const visited = new Uint8Array(cols * rows);
  const queue = new Int16Array(cols * rows);
  let head = 0;
  let tail = 0;
  const reachable = new Set<string>();

  for (const seed of seeds) {
    if (!isWalkableGridCell(map, seed, blockedKeys)) {
      continue;
    }
    const idx = seed.row * cols + seed.col;
    if (visited[idx] === 1) {
      continue;
    }
    visited[idx] = 1;
    queue[tail] = idx;
    tail += 1;
    reachable.add(cellKey(seed));
  }

  while (head < tail) {
    const currentIdx = queue[head];
    head += 1;
    const currentCell: GridCell = {
      col: currentIdx % cols,
      row: Math.floor(currentIdx / cols),
    };

    for (const direction of ROUTE_DIRECTION_ORDER) {
      const neighbor = stepCell(currentCell, direction);
      if (!isWalkableGridCell(map, neighbor, blockedKeys)) {
        continue;
      }
      const neighborIdx = neighbor.row * cols + neighbor.col;
      if (visited[neighborIdx] === 1) {
        continue;
      }
      visited[neighborIdx] = 1;
      queue[tail] = neighborIdx;
      tail += 1;
      reachable.add(cellKey(neighbor));
    }
  }

  return reachable;
}

/**
 * Flood-fills all walkable cells connected to the village footpath (`terrain === 'path'`).
 */
export function collectReachableFromFootpath(
  map: SampleMap,
  options?: PathfindingOptions,
): Set<string> {
  const blockedKeys = resolveBlockedKeys(options);
  const seeds = collectWalkableFootpathCells(map, blockedKeys);
  return collectReachableWalkableCellKeys(map, seeds, {
    blockedCellKeys: blockedKeys ?? undefined,
  });
}

/**
 * Checks whether a rectangular footprint has at least one cardinally adjacent
 * walkable cell in `reachableCellKeys`.
 */
export function hasReachableAdjacentCell(
  map: SampleMap,
  footprint: Footprint,
  reachableCellKeys: ReadonlySet<string>,
  blockedCellKeys?: ReadonlySet<string> | null,
): boolean {
  const { col, row, cols, rows } = footprint;

  for (let dc = 0; dc < cols; dc += 1) {
    const north: GridCell = { col: col + dc, row: row - 1 };
    if (
      isWalkableGridCell(map, north, blockedCellKeys) &&
      reachableCellKeys.has(cellKey(north))
    ) {
      return true;
    }
    const south: GridCell = { col: col + dc, row: row + rows };
    if (
      isWalkableGridCell(map, south, blockedCellKeys) &&
      reachableCellKeys.has(cellKey(south))
    ) {
      return true;
    }
  }

  for (let dr = 0; dr < rows; dr += 1) {
    const west: GridCell = { col: col - 1, row: row + dr };
    if (
      isWalkableGridCell(map, west, blockedCellKeys) &&
      reachableCellKeys.has(cellKey(west))
    ) {
      return true;
    }
    const east: GridCell = { col: col + cols, row: row + dr };
    if (
      isWalkableGridCell(map, east, blockedCellKeys) &&
      reachableCellKeys.has(cellKey(east))
    ) {
      return true;
    }
  }

  return false;
}
