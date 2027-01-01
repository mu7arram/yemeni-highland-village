import { isInBounds, type CardinalDirection, type GridCell, type GridPoint } from '../world/iso';
import { getCellAt, type SampleMap } from '../world/sampleMap';

/** Fixed duration of one simulation tick in milliseconds (50 Hz). */
export const SIMULATION_TICK_MS = 20;

/** Legacy default ticks spent traversing one grid cell prior to save schema v8. */
export const LEGACY_DEFAULT_TICKS_PER_CELL = 35;

/** Default number of fixed ticks spent traversing one grid cell (940 ms at 20 ms/tick). */
export const DEFAULT_TICKS_PER_CELL = 47;

/** Upper bound on per-frame elapsed time so background pauses do not cause large catch-up bursts. */
export const MAX_FRAME_DELTA_MS = 100;

/**
 * Authored loop of walkable footpath and clearing cells around the central village well.
 * Every consecutive step (including wrap-around) is cardinally adjacent and clear of walls/props.
 */
export const DEFAULT_VILLAGER_ROUTE: readonly GridCell[] = [
  { col: 7, row: 5 },
  { col: 8, row: 5 },
  { col: 9, row: 5 },
  { col: 10, row: 5 },
  { col: 10, row: 6 },
  { col: 10, row: 7 },
  { col: 9, row: 7 },
  { col: 8, row: 7 },
  { col: 7, row: 7 },
  { col: 6, row: 7 },
  { col: 5, row: 7 },
  { col: 5, row: 6 },
  { col: 5, row: 5 },
  { col: 6, row: 5 },
];

export interface VillagerState {
  readonly id: string;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly ticksPerCell: number;
  readonly tickCount: number;
  readonly position: GridPoint;
  readonly currentCell: GridCell;
  readonly facing: CardinalDirection;
}

export interface CreateVillagerOptions {
  readonly id?: string;
  readonly route?: readonly GridCell[];
  readonly ticksPerCell?: number;
  readonly allowStationary?: boolean;
  readonly initialFacing?: CardinalDirection;
}

export type RouteValidationIssue =
  | {
      readonly reason: 'empty-route';
      readonly message: string;
    }
  | {
      readonly reason: 'out-of-bounds';
      readonly index: number;
      readonly cell: GridCell;
      readonly message: string;
    }
  | {
      readonly reason: 'blocked-cell';
      readonly index: number;
      readonly cell: GridCell;
      readonly message: string;
    }
  | {
      readonly reason: 'non-adjacent-step';
      readonly fromIndex: number;
      readonly toIndex: number;
      readonly from: GridCell;
      readonly to: GridCell;
      readonly message: string;
    };

export type RouteValidationResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly issue: RouteValidationIssue };

export interface SimulationElapsedStep {
  readonly state: VillagerState;
  readonly accumulatorMs: number;
  readonly ticksAdvanced: number;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

/** Returns the cardinal direction between two cardinally adjacent grid cells. */
export function getCardinalDirectionBetween(
  from: GridCell,
  to: GridCell,
): CardinalDirection {
  const dCol = to.col - from.col;
  const dRow = to.row - from.row;
  if (dCol === 1 && dRow === 0) return 'east';
  if (dCol === -1 && dRow === 0) return 'west';
  if (dCol === 0 && dRow === 1) return 'south';
  if (dCol === 0 && dRow === -1) return 'north';
  throw new Error(
    `Cannot determine cardinal direction from (${from.col}, ${from.row}) to (${to.col}, ${to.row}).`,
  );
}

/** Linearly interpolates a continuous grid point along one grid segment. */
export function interpolateSegmentPosition(
  from: GridCell,
  to: GridCell,
  segmentTick: number,
  ticksPerCell: number,
): GridPoint {
  const progress = segmentTick / ticksPerCell;
  return {
    col: normalizeZero(from.col + (to.col - from.col) * progress),
    row: normalizeZero(from.row + (to.row - from.row) * progress),
  };
}

function roundToCell(position: GridPoint): GridCell {
  return {
    col: normalizeZero(Math.round(position.col)),
    row: normalizeZero(Math.round(position.row)),
  };
}

function validatePathCells(
  map: SampleMap,
  cells: readonly GridCell[],
  label: string,
): RouteValidationResult | null {
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (!isInBounds(cell, map.size)) {
      return {
        valid: false,
        issue: {
          reason: 'out-of-bounds',
          index: i,
          cell,
          message: `${label} cell ${i} (${cell.col}, ${cell.row}) is outside the ${map.size.cols}x${map.size.rows} map.`,
        },
      };
    }

    const mapCell = getCellAt(map, cell);
    if (!mapCell || !mapCell.walkable) {
      return {
        valid: false,
        issue: {
          reason: 'blocked-cell',
          index: i,
          cell,
          message: `${label} cell ${i} (${cell.col}, ${cell.row}) is blocked and not walkable.`,
        },
      };
    }
  }
  return null;
}

function validateAdjacentStep(
  from: GridCell,
  to: GridCell,
  fromIndex: number,
  toIndex: number,
  label: string,
): RouteValidationResult | null {
  const manhattanDistance = Math.abs(to.col - from.col) + Math.abs(to.row - from.row);
  if (manhattanDistance !== 1) {
    return {
      valid: false,
      issue: {
        reason: 'non-adjacent-step',
        fromIndex,
        toIndex,
        from,
        to,
        message: `${label} step ${fromIndex} -> ${toIndex} from (${from.col}, ${from.row}) to (${to.col}, ${to.row}) must be cardinally adjacent.`,
      },
    };
  }
  return null;
}

/** Validates an open path (1 or more cells) that stays in bounds, walkable, and cardinally contiguous. */
export function validateWalkablePath(
  map: SampleMap,
  path: readonly GridCell[],
): RouteValidationResult {
  if (path.length < 1) {
    return {
      valid: false,
      issue: {
        reason: 'empty-route',
        message: 'Walkable path must contain at least 1 grid cell.',
      },
    };
  }

  const cellIssue = validatePathCells(map, path, 'Path');
  if (cellIssue) return cellIssue;

  for (let i = 0; i < path.length - 1; i += 1) {
    const stepIssue = validateAdjacentStep(path[i], path[i + 1], i, i + 1, 'Path');
    if (stepIssue) return stepIssue;
  }

  return { valid: true };
}

/** Validates that a looping villager route stays in bounds, walkable, and cardinally contiguous. */
export function validateVillagerRoute(
  map: SampleMap,
  route: readonly GridCell[],
  allowStationary = false,
): RouteValidationResult {
  if (allowStationary && route.length === 1) {
    const cellIssue = validatePathCells(map, route, 'Route');
    if (cellIssue) return cellIssue;
    return { valid: true };
  }
  if (route.length < 2) {
    return {
      valid: false,
      issue: {
        reason: 'empty-route',
        message: 'Villager route must contain at least 2 grid cells.',
      },
    };
  }

  const cellIssue = validatePathCells(map, route, 'Route');
  if (cellIssue) return cellIssue;

  for (let i = 0; i < route.length; i += 1) {
    const nextIndex = (i + 1) % route.length;
    const stepIssue = validateAdjacentStep(route[i], route[nextIndex], i, nextIndex, 'Route');
    if (stepIssue) return stepIssue;
  }

  return { valid: true };
}

/** Creates the initial deterministic state for one villager on a validated walkable route. */
export function createVillagerState(
  map: SampleMap,
  options: CreateVillagerOptions = {},
): VillagerState {
  const id = options.id ?? 'villager-1';
  const rawRoute = options.route ?? DEFAULT_VILLAGER_ROUTE;
  const ticksPerCell = options.ticksPerCell ?? DEFAULT_TICKS_PER_CELL;

  if (!Number.isInteger(ticksPerCell) || ticksPerCell < 1) {
    throw new Error(`ticksPerCell must be a positive integer, got ${ticksPerCell}.`);
  }

  const validation = validateVillagerRoute(
    map,
    rawRoute,
    options.allowStationary ?? false,
  );
  if (!validation.valid) {
    throw new Error(validation.issue.message);
  }

  const route = rawRoute.map((cell) => ({ col: cell.col, row: cell.row }));
  const startCell = route[0];
  if (route.length === 1) {
    return {
      id,
      route,
      routeIndex: 0,
      segmentTick: 0,
      ticksPerCell,
      tickCount: 0,
      position: { col: startCell.col, row: startCell.row },
      currentCell: { col: startCell.col, row: startCell.row },
      facing: options.initialFacing ?? 'south',
    };
  }
  const nextCell = route[1];

  return {
    id,
    route,
    routeIndex: 0,
    segmentTick: 0,
    ticksPerCell,
    tickCount: 0,
    position: { col: startCell.col, row: startCell.row },
    currentCell: { col: startCell.col, row: startCell.row },
    facing: getCardinalDirectionBetween(startCell, nextCell),
  };
}

/** Advances villager movement by exactly one deterministic fixed simulation tick. */
export function advanceVillagerTick(state: VillagerState): VillagerState {
  if (state.route.length === 1) {
    const home = state.route[0];
    return {
      id: state.id,
      route: state.route,
      routeIndex: 0,
      segmentTick: 0,
      ticksPerCell: state.ticksPerCell,
      tickCount: state.tickCount + 1,
      position: { col: home.col, row: home.row },
      currentCell: { col: home.col, row: home.row },
      facing: state.facing,
    };
  }

  let nextRouteIndex = state.routeIndex;
  let nextSegmentTick = state.segmentTick + 1;

  if (nextSegmentTick >= state.ticksPerCell) {
    nextRouteIndex = (state.routeIndex + 1) % state.route.length;
    nextSegmentTick = 0;
  }

  const from = state.route[nextRouteIndex];
  const to = state.route[(nextRouteIndex + 1) % state.route.length];
  const position = interpolateSegmentPosition(from, to, nextSegmentTick, state.ticksPerCell);

  return {
    id: state.id,
    route: state.route,
    routeIndex: nextRouteIndex,
    segmentTick: nextSegmentTick,
    ticksPerCell: state.ticksPerCell,
    tickCount: state.tickCount + 1,
    position,
    currentCell: roundToCell(position),
    facing: getCardinalDirectionBetween(from, to),
  };
}

/** Advances villager movement by a non-negative integer number of fixed ticks. */
export function advanceVillagerTicks(
  state: VillagerState,
  ticks: number,
): VillagerState {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new Error(`Expected a non-negative integer tick count, got ${ticks}.`);
  }

  let next = state;
  for (let i = 0; i < ticks; i += 1) {
    next = advanceVillagerTick(next);
  }
  return next;
}

/**
 * Accumulates bounded elapsed frame time into fixed-size simulation ticks.
 * Keeps simulation deterministic and prevents large catch-up spikes after pauses.
 */
export function advanceSimulationElapsed(
  accumulatorMs: number,
  deltaMs: number,
  state: VillagerState,
  tickMs = SIMULATION_TICK_MS,
  maxDeltaMs = MAX_FRAME_DELTA_MS,
): SimulationElapsedStep {
  if (!Number.isFinite(tickMs) || tickMs <= 0) {
    throw new Error(`tickMs must be a positive finite number, got ${tickMs}.`);
  }

  const safeDelta = Number.isFinite(deltaMs) ? Math.min(Math.max(0, deltaMs), maxDeltaMs) : 0;
  let remainingMs = Math.max(0, accumulatorMs) + safeDelta;
  let nextState = state;
  let ticksAdvanced = 0;

  while (remainingMs >= tickMs) {
    nextState = advanceVillagerTick(nextState);
    remainingMs -= tickMs;
    ticksAdvanced += 1;
  }

  return {
    state: nextState,
    accumulatorMs: normalizeZero(remainingMs),
    ticksAdvanced,
  };
}
