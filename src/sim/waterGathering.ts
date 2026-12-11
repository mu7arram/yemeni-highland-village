import {
  isInBounds,
  type CardinalDirection,
  type GridCell,
  type GridPoint,
} from '../world/iso';
import { getCellAt, type MapProp, type SampleMap } from '../world/sampleMap';
import {
  MAX_FRAME_DELTA_MS,
  SIMULATION_TICK_MS,
  advanceVillagerTick,
  createVillagerState,
  getCardinalDirectionBetween,
  interpolateSegmentPosition,
  validateWalkablePath,
  type CreateVillagerOptions,
  type VillagerState,
} from './villagerMovement';

/** Identifier of the central village well prop on the sample map. */
export const WELL_PROP_ID = 'village-well';

/** Walkable footpath cell directly south of the village well, already on the default route. */
export const DEFAULT_WELL_WORK_CELL: GridCell = { col: 6, row: 7 };

/** Fixed simulation ticks spent drawing water at the well (100 * 20 ms = 2.0 s). */
export const DEFAULT_WATER_GATHER_TICKS = 100;

export type VillagerActivity = 'walking-route' | 'moving-to-well' | 'gathering-water';

export type GatherWaterTaskPhase = 'moving-to-well' | 'gathering';

export interface GatherWaterTask {
  readonly kind: 'gather-water';
  readonly targetPropId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly phase: GatherWaterTaskPhase;
  readonly workTicksElapsed: number;
  readonly workTicksRequired: number;
}

export interface VillageResources {
  readonly water: number;
}

export interface VillageSimulationState {
  readonly villager: VillagerState;
  readonly activity: VillagerActivity;
  readonly activeTask: GatherWaterTask | null;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly wellPropId: string;
  readonly wellCell: GridCell;
  readonly wellWorkCell: GridCell;
  readonly wellWorkRouteIndex: number;
  readonly workTicksRequired: number;
}

export interface CreateVillageSimulationOptions {
  readonly villager?: CreateVillagerOptions;
  readonly wellPropId?: string;
  readonly wellWorkCell?: GridCell;
  readonly workTicksRequired?: number;
}

export type TaskAssignmentFailureReason =
  | 'task-already-active'
  | 'well-not-found'
  | 'invalid-work-cell'
  | 'invalid-work-route';

export type AssignTaskResult =
  | { readonly ok: true; readonly state: VillageSimulationState }
  | {
      readonly ok: false;
      readonly state: VillageSimulationState;
      readonly reason: TaskAssignmentFailureReason;
      readonly message: string;
    };

export interface VillageElapsedStep {
  readonly state: VillageSimulationState;
  readonly accumulatorMs: number;
  readonly ticksAdvanced: number;
}

export interface BuiltWorkRoute {
  readonly route: readonly GridCell[];
  readonly segmentTick: number;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function roundToCell(position: GridPoint): GridCell {
  return {
    col: normalizeZero(Math.round(position.col)),
    row: normalizeZero(Math.round(position.row)),
  };
}

function cellsEqual(a: GridCell, b: GridCell): boolean {
  return a.col === b.col && a.row === b.row;
}

function sliceForward(
  route: readonly GridCell[],
  startIndex: number,
  endIndex: number,
): GridCell[] {
  const result: GridCell[] = [];
  const length = route.length;
  let index = startIndex;
  for (let step = 0; step < length; step += 1) {
    const cell = route[index];
    result.push({ col: cell.col, row: cell.row });
    if (index === endIndex) break;
    index = (index + 1) % length;
  }
  return result;
}

function sliceBackward(
  route: readonly GridCell[],
  startIndex: number,
  endIndex: number,
): GridCell[] {
  const result: GridCell[] = [];
  const length = route.length;
  let index = startIndex;
  for (let step = 0; step < length; step += 1) {
    const cell = route[index];
    result.push({ col: cell.col, row: cell.row });
    if (index === endIndex) break;
    index = (index - 1 + length) % length;
  }
  return result;
}

/** Finds the well prop on the map matching the given identifier and `kind === 'well'`. */
export function findWellProp(
  map: SampleMap,
  wellPropId = WELL_PROP_ID,
): MapProp | null {
  for (const prop of map.props) {
    if (prop.id === wellPropId && prop.kind === 'well') {
      return prop;
    }
  }
  return null;
}

/** Checks that a work cell is in bounds, walkable, and cardinally adjacent to the well cell. */
export function isWellAdjacentWorkCell(
  map: SampleMap,
  wellCell: GridCell,
  workCell: GridCell,
): boolean {
  if (!isInBounds(workCell, map.size)) {
    return false;
  }
  const mapCell = getCellAt(map, workCell);
  if (!mapCell || !mapCell.walkable) {
    return false;
  }
  const manhattanDistance =
    Math.abs(workCell.col - wellCell.col) + Math.abs(workCell.row - wellCell.row);
  return manhattanDistance === 1;
}

/** Creates the initial deterministic simulation state for one villager and the village well. */
export function createVillageSimulation(
  map: SampleMap,
  options: CreateVillageSimulationOptions = {},
): VillageSimulationState {
  const villager = createVillagerState(map, options.villager);
  const wellPropId = options.wellPropId ?? WELL_PROP_ID;
  const workCell = options.wellWorkCell ?? DEFAULT_WELL_WORK_CELL;
  const workTicksRequired = options.workTicksRequired ?? DEFAULT_WATER_GATHER_TICKS;

  if (!Number.isInteger(workTicksRequired) || workTicksRequired < 1) {
    throw new Error(
      `workTicksRequired must be a positive integer, got ${workTicksRequired}.`,
    );
  }

  const wellProp = findWellProp(map, wellPropId);
  if (!wellProp) {
    throw new Error(`Well prop "${wellPropId}" was not found on the map.`);
  }

  const wellCell: GridCell = {
    col: wellProp.footprint.col,
    row: wellProp.footprint.row,
  };

  if (!isWellAdjacentWorkCell(map, wellCell, workCell)) {
    throw new Error(
      `Work cell (${workCell.col}, ${workCell.row}) must be walkable and cardinally adjacent to well (${wellCell.col}, ${wellCell.row}).`,
    );
  }

  const wellWorkRouteIndex = villager.route.findIndex((cell) => cellsEqual(cell, workCell));
  if (wellWorkRouteIndex < 0) {
    throw new Error(
      `Well work cell (${workCell.col}, ${workCell.row}) must lie on the villager's validated route.`,
    );
  }

  return {
    villager,
    activity: 'walking-route',
    activeTask: null,
    resources: { water: 0 },
    completedWaterTasks: 0,
    wellPropId,
    wellCell,
    wellWorkCell: { col: workCell.col, row: workCell.row },
    wellWorkRouteIndex,
    workTicksRequired,
  };
}

/**
 * Builds a validated, walkable open route along the villager's authored loop to the
 * well-adjacent work cell, choosing the shorter direction without general pathfinding.
 */
export function buildValidatedRouteToWorkCell(
  map: SampleMap,
  villager: VillagerState,
  wellWorkRouteIndex: number,
): BuiltWorkRoute | null {
  const loop = villager.route;
  const length = loop.length;
  if (wellWorkRouteIndex < 0 || wellWorkRouteIndex >= length) {
    return null;
  }

  const currentIndex = villager.routeIndex;
  const segmentTick = villager.segmentTick;
  const ticksPerCell = villager.ticksPerCell;

  let candidateRoute: GridCell[];
  let initialSegmentTick = 0;

  if (segmentTick === 0) {
    if (currentIndex === wellWorkRouteIndex) {
      const cell = loop[wellWorkRouteIndex];
      candidateRoute = [{ col: cell.col, row: cell.row }];
    } else {
      const forwardSteps = (wellWorkRouteIndex - currentIndex + length) % length;
      const backwardSteps = (currentIndex - wellWorkRouteIndex + length) % length;
      candidateRoute =
        forwardSteps <= backwardSteps
          ? sliceForward(loop, currentIndex, wellWorkRouteIndex)
          : sliceBackward(loop, currentIndex, wellWorkRouteIndex);
    }
  } else {
    const nextIndex = (currentIndex + 1) % length;
    const forwardStepsFromNext = (wellWorkRouteIndex - nextIndex + length) % length;
    const backwardStepsFromCurrent = (currentIndex - wellWorkRouteIndex + length) % length;

    const forwardTicks = ticksPerCell - segmentTick + forwardStepsFromNext * ticksPerCell;
    const backwardTicks = segmentTick + backwardStepsFromCurrent * ticksPerCell;

    if (forwardTicks <= backwardTicks) {
      const startCell = loop[currentIndex];
      candidateRoute = [
        { col: startCell.col, row: startCell.row },
        ...sliceForward(loop, nextIndex, wellWorkRouteIndex),
      ];
      initialSegmentTick = segmentTick;
    } else {
      const startCell = loop[nextIndex];
      candidateRoute = [
        { col: startCell.col, row: startCell.row },
        ...sliceBackward(loop, currentIndex, wellWorkRouteIndex),
      ];
      initialSegmentTick = ticksPerCell - segmentTick;
    }
  }

  const validation = validateWalkablePath(map, candidateRoute);
  if (!validation.valid) {
    return null;
  }

  return {
    route: candidateRoute,
    segmentTick: initialSegmentTick,
  };
}

/** Assigns a one-shot "gather water" task to the villager using a validated walkable route. */
export function assignGatherWaterTask(
  map: SampleMap,
  state: VillageSimulationState,
): AssignTaskResult {
  if (state.activeTask !== null) {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: 'Villager is already gathering water.',
    };
  }

  const wellProp = findWellProp(map, state.wellPropId);
  if (!wellProp) {
    return {
      ok: false,
      state,
      reason: 'well-not-found',
      message: 'Village well could not be found on the map.',
    };
  }

  const wellCell: GridCell = {
    col: wellProp.footprint.col,
    row: wellProp.footprint.row,
  };
  if (!isWellAdjacentWorkCell(map, wellCell, state.wellWorkCell)) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-cell',
      message: 'Well work cell is blocked or not adjacent to the well.',
    };
  }

  const built = buildValidatedRouteToWorkCell(
    map,
    state.villager,
    state.wellWorkRouteIndex,
  );
  if (!built) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: 'No validated walkable route reaches the village well.',
    };
  }

  const workCell = { col: state.wellWorkCell.col, row: state.wellWorkCell.row };

  if (built.route.length === 1) {
    const facingWell = getCardinalDirectionBetween(workCell, wellCell);
    return {
      ok: true,
      state: {
        ...state,
        activity: 'gathering-water',
        villager: {
          ...state.villager,
          position: { col: workCell.col, row: workCell.row },
          currentCell: workCell,
          facing: facingWell,
        },
        activeTask: {
          kind: 'gather-water',
          targetPropId: state.wellPropId,
          targetCell: wellCell,
          workCell,
          route: built.route,
          routeIndex: 0,
          segmentTick: 0,
          phase: 'gathering',
          workTicksElapsed: 0,
          workTicksRequired: state.workTicksRequired,
        },
      },
    };
  }

  const from = built.route[0];
  const to = built.route[1];
  const position = interpolateSegmentPosition(
    from,
    to,
    built.segmentTick,
    state.villager.ticksPerCell,
  );

  return {
    ok: true,
    state: {
      ...state,
      activity: 'moving-to-well',
      villager: {
        ...state.villager,
        position,
        currentCell: roundToCell(position),
        facing: getCardinalDirectionBetween(from, to),
      },
      activeTask: {
        kind: 'gather-water',
        targetPropId: state.wellPropId,
        targetCell: wellCell,
        workCell,
        route: built.route,
        routeIndex: 0,
        segmentTick: built.segmentTick,
        phase: 'moving-to-well',
        workTicksElapsed: 0,
        workTicksRequired: state.workTicksRequired,
      },
    },
  };
}

/** Returns normalized task completion progress in `[0, 1]` while gathering water. */
export function getGatherWaterProgress(task: GatherWaterTask | null): number {
  if (!task || task.phase !== 'gathering') {
    return 0;
  }
  return Math.min(1, task.workTicksElapsed / task.workTicksRequired);
}

/** Advances the village simulation by exactly one deterministic fixed simulation tick. */
export function advanceVillageTick(
  state: VillageSimulationState,
): VillageSimulationState {
  const task = state.activeTask;

  if (!task) {
    return {
      ...state,
      activity: 'walking-route',
      villager: advanceVillagerTick(state.villager),
    };
  }

  if (task.phase === 'moving-to-well') {
    let nextRouteIndex = task.routeIndex;
    let nextSegmentTick = task.segmentTick + 1;

    if (nextSegmentTick >= state.villager.ticksPerCell) {
      nextRouteIndex += 1;
      nextSegmentTick = 0;
    }

    if (nextRouteIndex >= task.route.length - 1) {
      const workCell = { col: task.workCell.col, row: task.workCell.row };
      const facingWell = getCardinalDirectionBetween(workCell, task.targetCell);

      return {
        ...state,
        activity: 'gathering-water',
        villager: {
          ...state.villager,
          tickCount: state.villager.tickCount + 1,
          position: { col: workCell.col, row: workCell.row },
          currentCell: workCell,
          facing: facingWell,
        },
        activeTask: {
          ...task,
          routeIndex: task.route.length - 1,
          segmentTick: 0,
          phase: 'gathering',
          workTicksElapsed: 0,
        },
      };
    }

    const from = task.route[nextRouteIndex];
    const to = task.route[nextRouteIndex + 1];
    const position = interpolateSegmentPosition(
      from,
      to,
      nextSegmentTick,
      state.villager.ticksPerCell,
    );

    return {
      ...state,
      activity: 'moving-to-well',
      villager: {
        ...state.villager,
        tickCount: state.villager.tickCount + 1,
        position,
        currentCell: roundToCell(position),
        facing: getCardinalDirectionBetween(from, to),
      },
      activeTask: {
        ...task,
        routeIndex: nextRouteIndex,
        segmentTick: nextSegmentTick,
      },
    };
  }

  const nextWorkTicksElapsed = task.workTicksElapsed + 1;
  if (nextWorkTicksElapsed >= task.workTicksRequired) {
    const resumeIndex = state.wellWorkRouteIndex;
    const resumeCell = state.villager.route[resumeIndex];
    const nextRouteCell =
      state.villager.route[(resumeIndex + 1) % state.villager.route.length];
    const resumeFacing: CardinalDirection = getCardinalDirectionBetween(
      resumeCell,
      nextRouteCell,
    );

    return {
      ...state,
      activity: 'walking-route',
      activeTask: null,
      resources: {
        water: state.resources.water + 1,
      },
      completedWaterTasks: state.completedWaterTasks + 1,
      villager: {
        ...state.villager,
        routeIndex: resumeIndex,
        segmentTick: 0,
        tickCount: state.villager.tickCount + 1,
        position: { col: resumeCell.col, row: resumeCell.row },
        currentCell: { col: resumeCell.col, row: resumeCell.row },
        facing: resumeFacing,
      },
    };
  }

  const workCell = { col: task.workCell.col, row: task.workCell.row };
  const facingWell = getCardinalDirectionBetween(workCell, task.targetCell);

  return {
    ...state,
    activity: 'gathering-water',
    villager: {
      ...state.villager,
      tickCount: state.villager.tickCount + 1,
      position: { col: workCell.col, row: workCell.row },
      currentCell: workCell,
      facing: facingWell,
    },
    activeTask: {
      ...task,
      workTicksElapsed: nextWorkTicksElapsed,
    },
  };
}

/** Advances the village simulation by a non-negative integer number of fixed ticks. */
export function advanceVillageTicks(
  state: VillageSimulationState,
  ticks: number,
): VillageSimulationState {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new Error(`Expected a non-negative integer tick count, got ${ticks}.`);
  }

  let next = state;
  for (let i = 0; i < ticks; i += 1) {
    next = advanceVillageTick(next);
  }
  return next;
}

/**
 * Accumulates bounded elapsed frame time into deterministic fixed simulation ticks.
 * Clamps large frame deltas to avoid catch-up bursts after background pauses.
 */
export function advanceVillageSimulationElapsed(
  accumulatorMs: number,
  deltaMs: number,
  state: VillageSimulationState,
  tickMs = SIMULATION_TICK_MS,
  maxDeltaMs = MAX_FRAME_DELTA_MS,
): VillageElapsedStep {
  if (!Number.isFinite(tickMs) || tickMs <= 0) {
    throw new Error(`tickMs must be a positive finite number, got ${tickMs}.`);
  }

  const safeDelta = Number.isFinite(deltaMs) ? Math.min(Math.max(0, deltaMs), maxDeltaMs) : 0;
  let remainingMs = Math.max(0, accumulatorMs) + safeDelta;
  let nextState = state;
  let ticksAdvanced = 0;

  while (remainingMs >= tickMs) {
    nextState = advanceVillageTick(nextState);
    remainingMs -= tickMs;
    ticksAdvanced += 1;
  }

  return {
    state: nextState,
    accumulatorMs: normalizeZero(remainingMs),
    ticksAdvanced,
  };
}

