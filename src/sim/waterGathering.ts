import {
  isInBounds,
  type CardinalDirection,
  type GridCell,
  type GridPoint,
} from '../world/iso';
import { getCellAt, type MapProp, type SampleMap } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  MAX_FRAME_DELTA_MS,
  SIMULATION_TICK_MS,
  advanceVillagerTick,
  createVillagerState,
  getCardinalDirectionBetween,
  interpolateSegmentPosition,
  validateWalkablePath,
  type VillagerState,
} from './villagerMovement';
import {
  createInitialBuildingPlacementState,
  type BuildingPlacementState,
} from './buildingPlacement';

/** Identifier of the central village well prop on the sample map. */
export const WELL_PROP_ID = 'village-well';

/** Primary walkable footpath cell directly south of the village well. */
export const DEFAULT_WELL_WORK_CELL: GridCell = { col: 6, row: 7 };

/** Distinct walkable well-adjacent work positions supporting two concurrent gatherers. */
export const DEFAULT_WELL_WORK_CELLS: readonly GridCell[] = [
  { col: 6, row: 7 },
  { col: 7, row: 6 },
];

/** Fixed simulation ticks spent drawing water at the well (100 * 20 ms = 2.0 s). */
export const DEFAULT_WATER_GATHER_TICKS = 100;

export type VillagerActivity =
  | 'walking-route'
  | 'moving-to-well'
  | 'gathering-water'
  | 'returning-to-route';

export type GatherWaterTaskPhase = 'moving-to-well' | 'gathering';

export interface WellWorkConnector {
  readonly workCell: GridCell;
  readonly path: readonly GridCell[];
  readonly routeIndex: number;
}

export interface ReturnRouteState {
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly resumeRouteIndex: number;
  readonly fromWorkCell: GridCell;
}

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
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export interface VillageResources {
  readonly water: number;
}

export interface VillageVillagerState {
  readonly id: string;
  readonly label: string;
  readonly villager: VillagerState;
  readonly activity: VillagerActivity;
  readonly activeTask: GatherWaterTask | null;
  readonly returnState: ReturnRouteState | null;
  readonly wellWorkConnectors: readonly WellWorkConnector[];
}

export interface VillageSimulationState {
  readonly villagers: readonly VillageVillagerState[];
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly wellPropId: string;
  readonly wellCell: GridCell;
  readonly wellWorkCells: readonly GridCell[];
  readonly workTicksRequired: number;
  readonly buildingPlacement: BuildingPlacementState;
}

export interface CreateVillageVillagerOptions {
  readonly id: string;
  readonly label: string;
  readonly route: readonly GridCell[];
  readonly wellWorkConnectors: readonly (readonly GridCell[])[];
  readonly ticksPerCell?: number;
}

export interface CreateVillageSimulationOptions {
  readonly villagers?: readonly CreateVillageVillagerOptions[];
  readonly ticksPerCell?: number;
  readonly wellPropId?: string;
  readonly wellWorkCells?: readonly GridCell[];
  readonly workTicksRequired?: number;
}

export type TaskAssignmentFailureReason =
  | 'villager-not-found'
  | 'task-already-active'
  | 'well-not-found'
  | 'no-available-work-cell'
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

/**
 * Authored villager group with pairwise non-overlapping walkable loops around
 * the central clearing and authored connectors to both well work cells.
 */
export const DEFAULT_VILLAGER_SPECS: readonly CreateVillageVillagerOptions[] = [
  {
    id: 'villager-1',
    label: 'Villager 1',
    route: [
      { col: 4, row: 5 },
      { col: 5, row: 5 },
      { col: 5, row: 6 },
      { col: 5, row: 7 },
      { col: 5, row: 8 },
      { col: 4, row: 8 },
      { col: 4, row: 7 },
      { col: 4, row: 6 },
    ],
    wellWorkConnectors: [
      [
        { col: 5, row: 7 },
        { col: 6, row: 7 },
      ],
      [
        { col: 5, row: 5 },
        { col: 6, row: 5 },
        { col: 7, row: 5 },
        { col: 7, row: 6 },
      ],
    ],
  },
  {
    id: 'villager-2',
    label: 'Villager 2',
    route: [
      { col: 10, row: 5 },
      { col: 10, row: 6 },
      { col: 10, row: 7 },
      { col: 9, row: 7 },
      { col: 8, row: 7 },
      { col: 8, row: 6 },
      { col: 8, row: 5 },
      { col: 9, row: 5 },
    ],
    wellWorkConnectors: [
      [
        { col: 8, row: 6 },
        { col: 7, row: 6 },
      ],
      [
        { col: 8, row: 7 },
        { col: 7, row: 7 },
        { col: 6, row: 7 },
      ],
    ],
  },
  {
    id: 'villager-3',
    label: 'Villager 3',
    route: [
      { col: 8, row: 10 },
      { col: 7, row: 10 },
      { col: 6, row: 10 },
      { col: 6, row: 9 },
      { col: 6, row: 8 },
      { col: 7, row: 8 },
      { col: 8, row: 8 },
      { col: 9, row: 8 },
      { col: 9, row: 9 },
      { col: 9, row: 10 },
    ],
    wellWorkConnectors: [
      [
        { col: 6, row: 8 },
        { col: 6, row: 7 },
      ],
      [
        { col: 7, row: 8 },
        { col: 7, row: 7 },
        { col: 7, row: 6 },
      ],
    ],
  },
];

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

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: cell.col, row: cell.row };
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
    result.push(cloneCell(route[index]));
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
    result.push(cloneCell(route[index]));
    if (index === endIndex) break;
    index = (index - 1 + length) % length;
  }
  return result;
}

function buildShortestLoopSlice(
  villager: VillagerState,
  targetRouteIndex: number,
): BuiltWorkRoute {
  const loop = villager.route;
  const length = loop.length;
  const currentIndex = villager.routeIndex;
  const segmentTick = villager.segmentTick;
  const ticksPerCell = villager.ticksPerCell;

  if (segmentTick === 0) {
    if (currentIndex === targetRouteIndex) {
      return {
        route: [cloneCell(loop[targetRouteIndex])],
        segmentTick: 0,
      };
    }
    const forwardSteps = (targetRouteIndex - currentIndex + length) % length;
    const backwardSteps = (currentIndex - targetRouteIndex + length) % length;
    return {
      route:
        forwardSteps <= backwardSteps
          ? sliceForward(loop, currentIndex, targetRouteIndex)
          : sliceBackward(loop, currentIndex, targetRouteIndex),
      segmentTick: 0,
    };
  }

  const nextIndex = (currentIndex + 1) % length;
  const forwardStepsFromNext = (targetRouteIndex - nextIndex + length) % length;
  const backwardStepsFromCurrent = (currentIndex - targetRouteIndex + length) % length;

  const forwardTicks = ticksPerCell - segmentTick + forwardStepsFromNext * ticksPerCell;
  const backwardTicks = segmentTick + backwardStepsFromCurrent * ticksPerCell;

  if (forwardTicks <= backwardTicks) {
    return {
      route: [
        cloneCell(loop[currentIndex]),
        ...sliceForward(loop, nextIndex, targetRouteIndex),
      ],
      segmentTick,
    };
  }

  return {
    route: [
      cloneCell(loop[nextIndex]),
      ...sliceBackward(loop, currentIndex, targetRouteIndex),
    ],
    segmentTick: ticksPerCell - segmentTick,
  };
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

/** Looks up one villager entry in the simulation state by stable identifier. */
export function getVillagerById(
  state: VillageSimulationState,
  villagerId: string,
): VillageVillagerState | null {
  return state.villagers.find((entry) => entry.id === villagerId) ?? null;
}

/** Returns the well work cells currently reserved by active villager tasks. */
export function getOccupiedWellWorkCells(state: VillageSimulationState): GridCell[] {
  const occupied: GridCell[] = [];
  for (const entry of state.villagers) {
    if (entry.activeTask) {
      occupied.push(cloneCell(entry.activeTask.workCell));
    }
  }
  return occupied;
}

/** Returns valid well-adjacent work cells not currently reserved by any villager task. */
export function getAvailableWellWorkCells(
  map: SampleMap,
  state: VillageSimulationState,
): GridCell[] {
  const occupiedKeys = new Set(getOccupiedWellWorkCells(state).map(cellKey));
  return state.wellWorkCells
    .filter(
      (cell) =>
        isWellAdjacentWorkCell(map, state.wellCell, cell) &&
        !occupiedKeys.has(cellKey(cell)),
    )
    .map(cloneCell);
}

/** Creates the initial deterministic simulation state for the villager group and village well. */
export function createVillageSimulation(
  map: SampleMap,
  options: CreateVillageSimulationOptions = {},
): VillageSimulationState {
  const wellPropId = options.wellPropId ?? WELL_PROP_ID;
  const rawWorkCells = options.wellWorkCells ?? DEFAULT_WELL_WORK_CELLS;
  const workTicksRequired = options.workTicksRequired ?? DEFAULT_WATER_GATHER_TICKS;
  const defaultTicksPerCell = options.ticksPerCell ?? DEFAULT_TICKS_PER_CELL;
  const rawVillagers = options.villagers ?? DEFAULT_VILLAGER_SPECS;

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

  if (rawWorkCells.length < 1) {
    throw new Error('At least one well-adjacent work cell is required.');
  }

  const wellWorkCells: GridCell[] = [];
  const workCellKeys = new Set<string>();
  for (const cell of rawWorkCells) {
    if (!isWellAdjacentWorkCell(map, wellCell, cell)) {
      throw new Error(
        `Work cell (${cell.col}, ${cell.row}) must be walkable and cardinally adjacent to well (${wellCell.col}, ${wellCell.row}).`,
      );
    }
    const key = cellKey(cell);
    if (workCellKeys.has(key)) {
      throw new Error(`Duplicate well work cell (${cell.col}, ${cell.row}).`);
    }
    workCellKeys.add(key);
    wellWorkCells.push(cloneCell(cell));
  }

  if (rawVillagers.length < 1) {
    throw new Error('At least one villager specification is required.');
  }

  const seenIds = new Set<string>();
  const claimedIdleCells = new Map<string, string>();
  const villagers: VillageVillagerState[] = [];

  for (const spec of rawVillagers) {
    const trimmedId = spec.id.trim();
    if (!trimmedId) {
      throw new Error('Villager id must be a non-empty string.');
    }
    if (seenIds.has(trimmedId)) {
      throw new Error(`Duplicate villager id "${trimmedId}".`);
    }
    seenIds.add(trimmedId);

    const villager = createVillagerState(map, {
      id: trimmedId,
      route: spec.route,
      ticksPerCell: spec.ticksPerCell ?? defaultTicksPerCell,
    });

    for (const routeCell of villager.route) {
      const key = cellKey(routeCell);
      const owner = claimedIdleCells.get(key);
      if (owner) {
        throw new Error(
          `Villager "${trimmedId}" route overlaps "${owner}" at cell (${routeCell.col}, ${routeCell.row}).`,
        );
      }
      claimedIdleCells.set(key, trimmedId);
    }

    const connectors: WellWorkConnector[] = [];
    const seenConnectorTargets = new Set<string>();
    for (const rawPath of spec.wellWorkConnectors) {
      const validation = validateWalkablePath(map, rawPath);
      if (!validation.valid) {
        throw new Error(
          `Invalid well connector for villager "${trimmedId}": ${validation.issue.message}`,
        );
      }

      const startCell = rawPath[0];
      const endCell = rawPath[rawPath.length - 1];
      const routeIndex = villager.route.findIndex((cell) => cellsEqual(cell, startCell));
      if (routeIndex < 0) {
        throw new Error(
          `Well connector start (${startCell.col}, ${startCell.row}) must lie on villager "${trimmedId}"'s route.`,
        );
      }

      const targetKey = cellKey(endCell);
      if (!workCellKeys.has(targetKey)) {
        throw new Error(
          `Well connector target (${endCell.col}, ${endCell.row}) for villager "${trimmedId}" is not in wellWorkCells.`,
        );
      }
      if (seenConnectorTargets.has(targetKey)) {
        throw new Error(
          `Duplicate well connector target (${endCell.col}, ${endCell.row}) for villager "${trimmedId}".`,
        );
      }
      seenConnectorTargets.add(targetKey);

      connectors.push({
        workCell: cloneCell(endCell),
        path: rawPath.map(cloneCell),
        routeIndex,
      });
    }

    if (connectors.length < 1) {
      throw new Error(`Villager "${trimmedId}" must define at least one well connector.`);
    }

    villagers.push({
      id: trimmedId,
      label: spec.label,
      villager,
      activity: 'walking-route',
      activeTask: null,
      returnState: null,
      wellWorkConnectors: connectors,
    });
  }

  return {
    villagers,
    resources: { water: 0 },
    completedWaterTasks: 0,
    wellPropId,
    wellCell,
    wellWorkCells,
    workTicksRequired,
    buildingPlacement: createInitialBuildingPlacementState(),
  };
}

/**
 * Builds a validated, walkable open route from a villager's current idle or return
 * position along authored loop/connector segments to a specific well work cell.
 */
export function buildValidatedRouteToWorkCell(
  map: SampleMap,
  entry: VillageVillagerState,
  connector: WellWorkConnector,
): BuiltWorkRoute | null {
  if (
    connector.routeIndex < 0 ||
    connector.routeIndex >= entry.villager.route.length ||
    connector.path.length < 1
  ) {
    return null;
  }

  let candidateRoute: GridCell[];
  let initialSegmentTick: number;

  if (entry.returnState !== null) {
    const returnState = entry.returnState;
    if (cellsEqual(connector.workCell, returnState.fromWorkCell)) {
      if (returnState.segmentTick === 0) {
        const backwardSlice = returnState.route
          .slice(0, returnState.routeIndex + 1)
          .reverse()
          .map(cloneCell);
        candidateRoute = backwardSlice;
        initialSegmentTick = 0;
      } else {
        const nextIndex = returnState.routeIndex + 1;
        const backwardSlice = [
          cloneCell(returnState.route[nextIndex]),
          ...returnState.route
            .slice(0, returnState.routeIndex + 1)
            .reverse()
            .map(cloneCell),
        ];
        candidateRoute = backwardSlice;
        initialSegmentTick = entry.villager.ticksPerCell - returnState.segmentTick;
      }
    } else {
      const remainingReturn = returnState.route
        .slice(returnState.routeIndex)
        .map(cloneCell);
      const virtualOnLoop: VillagerState = {
        ...entry.villager,
        routeIndex: returnState.resumeRouteIndex,
        segmentTick: 0,
      };
      const loopSlice = buildShortestLoopSlice(virtualOnLoop, connector.routeIndex);
      const connectorTail = connector.path.slice(1).map(cloneCell);
      candidateRoute = [
        ...remainingReturn,
        ...loopSlice.route.slice(1),
        ...connectorTail,
      ];
      initialSegmentTick = returnState.segmentTick;
    }
  } else {
    const loopSlice = buildShortestLoopSlice(entry.villager, connector.routeIndex);
    const connectorTail = connector.path.slice(1).map(cloneCell);
    candidateRoute = [...loopSlice.route, ...connectorTail];
    initialSegmentTick = loopSlice.segmentTick;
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

/** Assigns a one-shot "gather water" task to the selected villager at an available well spot. */
export function assignGatherWaterTask(
  map: SampleMap,
  state: VillageSimulationState,
  villagerId: string,
): AssignTaskResult {
  const villagerIndex = state.villagers.findIndex((entry) => entry.id === villagerId);
  if (villagerIndex < 0) {
    return {
      ok: false,
      state,
      reason: 'villager-not-found',
      message: `Villager "${villagerId}" was not found.`,
    };
  }

  const entry = state.villagers[villagerIndex];
  if (entry.activeTask !== null) {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already gathering water.`,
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

  const validWorkCells = state.wellWorkCells.filter((cell) =>
    isWellAdjacentWorkCell(map, wellCell, cell),
  );
  if (validWorkCells.length === 0) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-cell',
      message: 'No valid walkable work position is adjacent to the village well.',
    };
  }

  const occupiedKeys = new Set(getOccupiedWellWorkCells(state).map(cellKey));
  const availableWorkCells = validWorkCells.filter(
    (cell) => !occupiedKeys.has(cellKey(cell)),
  );
  if (availableWorkCells.length === 0) {
    return {
      ok: false,
      state,
      reason: 'no-available-work-cell',
      message: 'All village well work positions are currently occupied.',
    };
  }

  interface CandidateAssignment {
    readonly connector: WellWorkConnector;
    readonly built: BuiltWorkRoute;
    readonly returnRoute: readonly GridCell[];
    readonly travelTicks: number;
  }

  let bestCandidate: CandidateAssignment | null = null;
  for (const workCell of availableWorkCells) {
    const connector = entry.wellWorkConnectors.find((item) =>
      cellsEqual(item.workCell, workCell),
    );
    if (!connector) continue;

    const built = buildValidatedRouteToWorkCell(map, entry, connector);
    if (!built) continue;

    const returnRoute = [...connector.path].reverse().map(cloneCell);
    const returnValidation = validateWalkablePath(map, returnRoute);
    if (!returnValidation.valid) continue;

    const travelTicks =
      (built.route.length - 1) * entry.villager.ticksPerCell - built.segmentTick;
    if (!bestCandidate || travelTicks < bestCandidate.travelTicks) {
      bestCandidate = {
        connector,
        built,
        returnRoute,
        travelTicks,
      };
    }
  }

  if (!bestCandidate) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches an open well work position for ${entry.label}.`,
    };
  }

  const { connector, built, returnRoute } = bestCandidate;
  const workCell = cloneCell(connector.workCell);

  let updatedEntry: VillageVillagerState;
  if (built.route.length === 1) {
    const facingWell = getCardinalDirectionBetween(workCell, wellCell);
    updatedEntry = {
      ...entry,
      activity: 'gathering-water',
      returnState: null,
      villager: {
        ...entry.villager,
        position: cloneCell(workCell),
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
        returnRoute,
        resumeRouteIndex: connector.routeIndex,
      },
    };
  } else {
    const from = built.route[0];
    const to = built.route[1];
    const position = interpolateSegmentPosition(
      from,
      to,
      built.segmentTick,
      entry.villager.ticksPerCell,
    );

    updatedEntry = {
      ...entry,
      activity: 'moving-to-well',
      returnState: null,
      villager: {
        ...entry.villager,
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
        returnRoute,
        resumeRouteIndex: connector.routeIndex,
      },
    };
  }

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: {
      ...state,
      villagers: nextVillagers,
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

function resumeIdleRouteEntry(
  entry: VillageVillagerState,
  resumeRouteIndex: number,
  tickCount: number,
): VillageVillagerState {
  const resumeCell = entry.villager.route[resumeRouteIndex];
  const nextRouteCell =
    entry.villager.route[(resumeRouteIndex + 1) % entry.villager.route.length];
  const resumeFacing: CardinalDirection = getCardinalDirectionBetween(
    resumeCell,
    nextRouteCell,
  );

  return {
    ...entry,
    activity: 'walking-route',
    activeTask: null,
    returnState: null,
    villager: {
      ...entry.villager,
      routeIndex: resumeRouteIndex,
      segmentTick: 0,
      tickCount,
      position: cloneCell(resumeCell),
      currentCell: cloneCell(resumeCell),
      facing: resumeFacing,
    },
  };
}

function advanceVillagerEntryTick(entry: VillageVillagerState): {
  readonly entry: VillageVillagerState;
  readonly completedWater: number;
} {
  const task = entry.activeTask;
  if (task) {
    if (task.phase === 'moving-to-well') {
      let nextRouteIndex = task.routeIndex;
      let nextSegmentTick = task.segmentTick + 1;

      if (nextSegmentTick >= entry.villager.ticksPerCell) {
        nextRouteIndex += 1;
        nextSegmentTick = 0;
      }

      if (nextRouteIndex >= task.route.length - 1) {
        const workCell = cloneCell(task.workCell);
        const facingWell = getCardinalDirectionBetween(workCell, task.targetCell);

        return {
          completedWater: 0,
          entry: {
            ...entry,
            activity: 'gathering-water',
            villager: {
              ...entry.villager,
              tickCount: entry.villager.tickCount + 1,
              position: cloneCell(workCell),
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
          },
        };
      }

      const from = task.route[nextRouteIndex];
      const to = task.route[nextRouteIndex + 1];
      const position = interpolateSegmentPosition(
        from,
        to,
        nextSegmentTick,
        entry.villager.ticksPerCell,
      );

      return {
        completedWater: 0,
        entry: {
          ...entry,
          activity: 'moving-to-well',
          villager: {
            ...entry.villager,
            tickCount: entry.villager.tickCount + 1,
            position,
            currentCell: roundToCell(position),
            facing: getCardinalDirectionBetween(from, to),
          },
          activeTask: {
            ...task,
            routeIndex: nextRouteIndex,
            segmentTick: nextSegmentTick,
          },
        },
      };
    }

    const nextWorkTicksElapsed = task.workTicksElapsed + 1;
    if (nextWorkTicksElapsed >= task.workTicksRequired) {
      const nextTickCount = entry.villager.tickCount + 1;
      if (task.returnRoute.length <= 1) {
        return {
          completedWater: 1,
          entry: resumeIdleRouteEntry(entry, task.resumeRouteIndex, nextTickCount),
        };
      }

      const startCell = task.returnRoute[0];
      const nextCell = task.returnRoute[1];
      return {
        completedWater: 1,
        entry: {
          ...entry,
          activity: 'returning-to-route',
          activeTask: null,
          returnState: {
            route: task.returnRoute,
            routeIndex: 0,
            segmentTick: 0,
            resumeRouteIndex: task.resumeRouteIndex,
            fromWorkCell: cloneCell(task.workCell),
          },
          villager: {
            ...entry.villager,
            tickCount: nextTickCount,
            position: cloneCell(startCell),
            currentCell: cloneCell(startCell),
            facing: getCardinalDirectionBetween(startCell, nextCell),
          },
        },
      };
    }

    const workCell = cloneCell(task.workCell);
    const facingWell = getCardinalDirectionBetween(workCell, task.targetCell);

    return {
      completedWater: 0,
      entry: {
        ...entry,
        activity: 'gathering-water',
        villager: {
          ...entry.villager,
          tickCount: entry.villager.tickCount + 1,
          position: cloneCell(workCell),
          currentCell: workCell,
          facing: facingWell,
        },
        activeTask: {
          ...task,
          workTicksElapsed: nextWorkTicksElapsed,
        },
      },
    };
  }

  const returnState = entry.returnState;
  if (returnState) {
    let nextRouteIndex = returnState.routeIndex;
    let nextSegmentTick = returnState.segmentTick + 1;

    if (nextSegmentTick >= entry.villager.ticksPerCell) {
      nextRouteIndex += 1;
      nextSegmentTick = 0;
    }

    const nextTickCount = entry.villager.tickCount + 1;
    if (nextRouteIndex >= returnState.route.length - 1) {
      return {
        completedWater: 0,
        entry: resumeIdleRouteEntry(entry, returnState.resumeRouteIndex, nextTickCount),
      };
    }

    const from = returnState.route[nextRouteIndex];
    const to = returnState.route[nextRouteIndex + 1];
    const position = interpolateSegmentPosition(
      from,
      to,
      nextSegmentTick,
      entry.villager.ticksPerCell,
    );

    return {
      completedWater: 0,
      entry: {
        ...entry,
        activity: 'returning-to-route',
        returnState: {
          ...returnState,
          routeIndex: nextRouteIndex,
          segmentTick: nextSegmentTick,
        },
        villager: {
          ...entry.villager,
          tickCount: nextTickCount,
          position,
          currentCell: roundToCell(position),
          facing: getCardinalDirectionBetween(from, to),
        },
      },
    };
  }

  return {
    completedWater: 0,
    entry: {
      ...entry,
      activity: 'walking-route',
      villager: advanceVillagerTick(entry.villager),
    },
  };
}

/** Advances the village simulation by exactly one deterministic fixed simulation tick. */
export function advanceVillageTick(
  state: VillageSimulationState,
): VillageSimulationState {
  let completedThisTick = 0;
  const nextVillagers: VillageVillagerState[] = [];

  for (const entry of state.villagers) {
    const stepped = advanceVillagerEntryTick(entry);
    completedThisTick += stepped.completedWater;
    nextVillagers.push(stepped.entry);
  }

  return {
    ...state,
    villagers: nextVillagers,
    resources:
      completedThisTick > 0
        ? { water: state.resources.water + completedThisTick }
        : state.resources,
    completedWaterTasks: state.completedWaterTasks + completedThisTick,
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
