import {
  isInBounds,
  type CardinalDirection,
  type GridCell,
  type GridPoint,
} from '../world/iso';
import {
  getCellAt,
  withGrowingPlotAt,
  type MapProp,
  type SampleMap,
} from '../world/sampleMap';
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
  confirmCandidatePlacement,
  createInitialBuildingPlacementState,
  getPlacedBuildingAtCell,
  placeBuildingAt,
  type BuildingPlacementState,
  type PlacedBuilding,
  type PlacementEvaluation,
} from './buildingPlacement';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_CONSTRUCTION_TICKS,
  buildVillagerConnectorToWorkCell,
  getPlacedFootprintCellKeys,
  validateWalkablePathWithoutBuildings,
} from './construction';
import {
  DEFAULT_STONE_GATHER_TICKS,
  DEFAULT_STONE_WORK_CELL,
  STONE_PROP_ID,
  findStoneProp,
  isStoneAdjacentWorkCell,
} from './stoneGathering';
import {
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_TEND_TICKS,
  DEFAULT_FOOD_WORK_CELL,
  FOOD_PLOT_MIGRATION_CANDIDATES,
  FOOD_PLOT_PROP_ID,
  FOOD_ROUND_WATER_COST,
  findFoodPlotProp,
  isFoodPlotAdjacentWorkCell,
  type FoodPlotPlacementCandidate,
} from './foodGrowing';
import {
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DAY_PHASE_ORDER,
  DEFAULT_TICKS_PER_DAY,
  MIN_TICKS_PER_DAY,
  TIRED_WORK_DURATION_MULTIPLIER,
  advanceDayCycleTick,
  createInitialDayCycleState,
  getDailyFoodRequirement,
  getDailyWaterRequirement,
  getDayPhaseForTick,
  getDayProgress,
  type DailyFoodUpkeepReport,
  type DayCycleState,
  type DayPhase,
} from './dayCycle';
import {
  FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
  FIRST_CHAPTER_FOOD_HARVEST_TARGET,
  FIRST_CHAPTER_PLACED_BUILDING_TARGET,
  FIRST_CHAPTER_PREREQUISITE_STEP_IDS,
  FIRST_CHAPTER_STEP_ORDER,
  FIRST_CHAPTER_STONE_TARGET,
  FIRST_CHAPTER_WATER_TARGET,
  areAllFirstChapterStepsCompleted,
  areFirstChapterPrerequisitesCompleted,
  createInitialFirstChapterState,
  deriveFirstChapterProgress,
  deriveMigratedFirstChapterState,
  evaluateFirstChapterStepCompletion,
  hasObservedVillagerInteraction,
  isFullUpkeepActiveForDawn,
  isFullUpkeepActiveNow,
  syncFirstChapterState,
  type FirstChapterMode,
  type FirstChapterProgressSummary,
  type FirstChapterState,
  type FirstChapterStepId,
  type FirstChapterStepProgress,
  type FirstChapterStepStatus,
} from './firstChapter';

export {
  CONSTRUCTION_STONE_COST,
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DAY_PHASE_ORDER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_TEND_TICKS,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_STONE_GATHER_TICKS,
  DEFAULT_STONE_WORK_CELL,
  DEFAULT_TICKS_PER_DAY,
  FIRST_CHAPTER_COMPLETED_BUILDING_TARGET,
  FIRST_CHAPTER_FOOD_HARVEST_TARGET,
  FIRST_CHAPTER_PLACED_BUILDING_TARGET,
  FIRST_CHAPTER_PREREQUISITE_STEP_IDS,
  FIRST_CHAPTER_STEP_ORDER,
  FIRST_CHAPTER_STONE_TARGET,
  FIRST_CHAPTER_WATER_TARGET,
  FOOD_PLOT_MIGRATION_CANDIDATES,
  FOOD_PLOT_PROP_ID,
  FOOD_ROUND_WATER_COST,
  MIN_TICKS_PER_DAY,
  STONE_PROP_ID,
  TIRED_WORK_DURATION_MULTIPLIER,
  areAllFirstChapterStepsCompleted,
  areFirstChapterPrerequisitesCompleted,
  createInitialFirstChapterState,
  deriveFirstChapterProgress,
  deriveMigratedFirstChapterState,
  evaluateFirstChapterStepCompletion,
  findFoodPlotProp,
  findStoneProp,
  getDailyFoodRequirement,
  getDailyWaterRequirement,
  getDayPhaseForTick,
  getDayProgress,
  hasObservedVillagerInteraction,
  isFoodPlotAdjacentWorkCell,
  isFullUpkeepActiveForDawn,
  isFullUpkeepActiveNow,
  isStoneAdjacentWorkCell,
  syncFirstChapterState,
  type DailyFoodUpkeepReport,
  type DayCycleState,
  type DayPhase,
  type FirstChapterMode,
  type FirstChapterProgressSummary,
  type FirstChapterState,
  type FirstChapterStepId,
  type FirstChapterStepProgress,
  type FirstChapterStepStatus,
  type FoodPlotPlacementCandidate,
};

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
  | 'moving-to-stone'
  | 'gathering-stone'
  | 'moving-to-plot'
  | 'waiting-for-water'
  | 'tending-plot'
  | 'moving-to-site'
  | 'constructing'
  | 'returning-to-route';

export type GatherWaterTaskPhase = 'moving-to-well' | 'gathering';
export type GatherStoneTaskPhase = 'moving-to-stone' | 'gathering';
export type TendPlotTaskPhase = 'moving-to-plot' | 'waiting-for-water' | 'tending';
export type ConstructBuildingTaskPhase = 'moving-to-site' | 'constructing';

export interface WorkConnector {
  readonly workCell: GridCell;
  readonly path: readonly GridCell[];
  readonly routeIndex: number;
}

export type WellWorkConnector = WorkConnector;

export interface ReturnRouteState {
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly resumeRouteIndex: number;
  readonly fromWorkCell: GridCell;
  readonly taskKind: 'gather-water' | 'gather-stone' | 'tend-plot' | 'construct-building';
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

export interface GatherStoneTask {
  readonly kind: 'gather-stone';
  readonly targetPropId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly phase: GatherStoneTaskPhase;
  readonly workTicksElapsed: number;
  readonly workTicksRequired: number;
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export interface TendPlotTask {
  readonly kind: 'tend-plot';
  readonly targetPropId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly phase: TendPlotTaskPhase;
  readonly workTicksElapsed: number;
  readonly workTicksRequired: number;
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export interface ConstructBuildingTask {
  readonly kind: 'construct-building';
  readonly buildingId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly connectorStartIndexInRoute: number;
  readonly phase: ConstructBuildingTaskPhase;
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export type VillagerTask =
  | GatherWaterTask
  | GatherStoneTask
  | TendPlotTask
  | ConstructBuildingTask;

export interface VillageResources {
  readonly water: number;
  readonly stone: number;
  readonly food: number;
}

export interface VillageVillagerState {
  readonly id: string;
  readonly label: string;
  readonly villager: VillagerState;
  readonly activity: VillagerActivity;
  readonly workSubTick: 0 | 1;
  readonly activeTask: VillagerTask | null;
  readonly returnState: ReturnRouteState | null;
  readonly wellWorkConnectors: readonly WellWorkConnector[];
  readonly stoneWorkConnector: WorkConnector | null;
  readonly foodWorkConnector: WorkConnector | null;
}

export interface VillageSimulationState {
  readonly villagers: readonly VillageVillagerState[];
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly wellPropId: string;
  readonly wellCell: GridCell;
  readonly wellWorkCells: readonly GridCell[];
  readonly workTicksRequired: number;
  readonly stonePropId: string;
  readonly stoneCell: GridCell;
  readonly stoneWorkCell: GridCell;
  readonly stoneWorkTicksRequired: number;
  readonly foodPlotPropId: string;
  readonly foodPlotCell: GridCell;
  readonly foodWorkCell: GridCell;
  readonly foodWorkTicksRequired: number;
  readonly foodHarvestYield: number;
  readonly constructionWorkTicksRequired: number;
  readonly dayCycle: DayCycleState;
  readonly buildingPlacement: BuildingPlacementState;
  readonly firstChapter: FirstChapterState;
}

export interface CreateVillageVillagerOptions {
  readonly id: string;
  readonly label: string;
  readonly route: readonly GridCell[];
  readonly wellWorkConnectors: readonly (readonly GridCell[])[];
  readonly stoneWorkConnector?: readonly GridCell[];
  readonly foodWorkConnector?: readonly GridCell[];
  readonly ticksPerCell?: number;
}

export interface CreateVillageSimulationOptions {
  readonly villagers?: readonly CreateVillageVillagerOptions[];
  readonly ticksPerCell?: number;
  readonly initialWater?: number;
  readonly initialStone?: number;
  readonly initialFood?: number;
  readonly wellPropId?: string;
  readonly wellWorkCells?: readonly GridCell[];
  readonly workTicksRequired?: number;
  readonly stonePropId?: string;
  readonly stoneWorkCell?: GridCell;
  readonly stoneWorkTicksRequired?: number;
  readonly foodPlotPropId?: string;
  readonly foodWorkCell?: GridCell;
  readonly foodWorkTicksRequired?: number;
  readonly foodHarvestYield?: number;
  readonly constructionWorkTicksRequired?: number;
  readonly ticksPerDay?: number;
  readonly foodPerVillagerPerDay?: number;
  readonly waterPerVillagerPerDay?: number;
  readonly initialChapterMode?: 'active' | 'skipped';
}

export type TaskAssignmentFailureReason =
  | 'villager-not-found'
  | 'task-already-active'
  | 'no-active-task'
  | 'no-active-tend-task'
  | 'well-not-found'
  | 'stone-source-not-found'
  | 'food-plot-not-found'
  | 'no-available-work-cell'
  | 'invalid-work-cell'
  | 'invalid-work-route'
  | 'no-construction-site'
  | 'construction-site-not-found'
  | 'construction-already-completed'
  | 'construction-site-occupied';

export type AssignTaskResult =
  | { readonly ok: true; readonly state: VillageSimulationState }
  | {
      readonly ok: false;
      readonly state: VillageSimulationState;
      readonly reason: TaskAssignmentFailureReason;
      readonly message: string;
    };

export type VillagePlacementResult =
  | {
      readonly ok: true;
      readonly state: VillageSimulationState;
      readonly building: PlacedBuilding;
      readonly evaluation: PlacementEvaluation;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly state: VillageSimulationState;
      readonly building: null;
      readonly evaluation: PlacementEvaluation | null;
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
  readonly connectorStartIndexInRoute: number;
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
    stoneWorkConnector: [
      { col: 5, row: 5 },
      { col: 6, row: 5 },
      { col: 7, row: 5 },
      { col: 7, row: 4 },
      { col: 7, row: 3 },
      { col: 8, row: 3 },
      { col: 9, row: 3 },
      { col: 10, row: 3 },
      { col: 11, row: 3 },
      { col: 12, row: 3 },
      { col: 13, row: 3 },
      { col: 14, row: 3 },
      { col: 14, row: 2 },
    ],
    foodWorkConnector: [
      { col: 5, row: 7 },
      { col: 6, row: 7 },
      { col: 7, row: 7 },
      { col: 7, row: 8 },
      { col: 7, row: 9 },
      { col: 7, row: 10 },
      { col: 7, row: 11 },
      { col: 7, row: 12 },
      { col: 7, row: 13 },
      { col: 6, row: 13 },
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
    stoneWorkConnector: [
      { col: 8, row: 5 },
      { col: 8, row: 4 },
      { col: 8, row: 3 },
      { col: 9, row: 3 },
      { col: 10, row: 3 },
      { col: 11, row: 3 },
      { col: 12, row: 3 },
      { col: 13, row: 3 },
      { col: 14, row: 3 },
      { col: 14, row: 2 },
    ],
    foodWorkConnector: [
      { col: 8, row: 7 },
      { col: 8, row: 8 },
      { col: 8, row: 9 },
      { col: 8, row: 10 },
      { col: 8, row: 11 },
      { col: 8, row: 12 },
      { col: 8, row: 13 },
      { col: 7, row: 13 },
      { col: 6, row: 13 },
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
    stoneWorkConnector: [
      { col: 7, row: 8 },
      { col: 7, row: 7 },
      { col: 7, row: 6 },
      { col: 7, row: 5 },
      { col: 7, row: 4 },
      { col: 7, row: 3 },
      { col: 8, row: 3 },
      { col: 9, row: 3 },
      { col: 10, row: 3 },
      { col: 11, row: 3 },
      { col: 12, row: 3 },
      { col: 13, row: 3 },
      { col: 14, row: 3 },
      { col: 14, row: 2 },
    ],
    foodWorkConnector: [
      { col: 7, row: 10 },
      { col: 7, row: 11 },
      { col: 7, row: 12 },
      { col: 7, row: 13 },
      { col: 6, row: 13 },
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
): { readonly route: readonly GridCell[]; readonly segmentTick: number } {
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

/** Returns the well work cells currently reserved by active water-gathering villager tasks. */
export function getOccupiedWellWorkCells(state: VillageSimulationState): GridCell[] {
  const occupied: GridCell[] = [];
  for (const entry of state.villagers) {
    if (entry.activeTask?.kind === 'gather-water') {
      occupied.push(cloneCell(entry.activeTask.workCell));
    }
  }
  return occupied;
}

/** Returns valid well-adjacent work cells not currently reserved by any water-gathering task. */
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

function getOccupiedSingleWorkCells(
  state: VillageSimulationState,
  taskKind: 'gather-stone' | 'tend-plot',
): GridCell[] {
  const occupied: GridCell[] = [];
  const seenKeys = new Set<string>();
  const addOccupied = (cell: GridCell) => {
    const key = cellKey(cell);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      occupied.push(cloneCell(cell));
    }
  };

  for (const entry of state.villagers) {
    if (entry.activeTask?.kind === taskKind) {
      addOccupied(entry.activeTask.workCell);
    }
  }
  return occupied;
}

/**
 * Returns the stone work cells currently reserved by active stone-gathering tasks.
 * Stopping or switching frees the stone spot immediately.
 */
export function getOccupiedStoneWorkCells(state: VillageSimulationState): GridCell[] {
  return getOccupiedSingleWorkCells(state, 'gather-stone');
}

/** Returns the stone work cell if valid and unoccupied, or an empty array while occupied. */
export function getAvailableStoneWorkCells(
  map: SampleMap,
  state: VillageSimulationState,
): GridCell[] {
  if (!isStoneAdjacentWorkCell(map, state.stoneCell, state.stoneWorkCell)) {
    return [];
  }
  return getOccupiedStoneWorkCells(state).length === 0
    ? [cloneCell(state.stoneWorkCell)]
    : [];
}

/** Returns true when the single stone work position is valid and unoccupied. */
export function isStoneWorkCellAvailable(
  map: SampleMap,
  state: VillageSimulationState,
): boolean {
  return getAvailableStoneWorkCells(map, state).length > 0;
}

/**
 * Returns the growing-plot work cells currently reserved by active tending tasks.
 * Stopping or switching frees the plot spot immediately.
 */
export function getOccupiedFoodWorkCells(state: VillageSimulationState): GridCell[] {
  return getOccupiedSingleWorkCells(state, 'tend-plot');
}

function resolveEffectiveFoodPlotMap(
  map: SampleMap,
  state: VillageSimulationState,
): SampleMap {
  return withGrowingPlotAt(map, state.foodPlotCell, state.foodPlotPropId);
}

/** Returns the growing-plot work cell if valid and unoccupied, or an empty array while occupied. */
export function getAvailableFoodWorkCells(
  map: SampleMap,
  state: VillageSimulationState,
): GridCell[] {
  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  if (!isFoodPlotAdjacentWorkCell(effectiveMap, state.foodPlotCell, state.foodWorkCell)) {
    return [];
  }
  if (
    getPlacedBuildingAtCell(
      state.buildingPlacement.placedBuildings,
      state.foodWorkCell,
    ) !== null
  ) {
    return [];
  }
  return getOccupiedFoodWorkCells(state).length === 0
    ? [cloneCell(state.foodWorkCell)]
    : [];
}

/** Returns true when the single growing-plot work position is valid and unoccupied. */
export function isFoodWorkCellAvailable(
  map: SampleMap,
  state: VillageSimulationState,
): boolean {
  return getAvailableFoodWorkCells(map, state).length > 0;
}

/** Creates the initial deterministic simulation state for the villager group, well, stone source, growing plot, and placement state. */
export function createVillageSimulation(
  map: SampleMap,
  options: CreateVillageSimulationOptions = {},
): VillageSimulationState {
  const wellPropId = options.wellPropId ?? WELL_PROP_ID;
  const rawWorkCells = options.wellWorkCells ?? DEFAULT_WELL_WORK_CELLS;
  const workTicksRequired = options.workTicksRequired ?? DEFAULT_WATER_GATHER_TICKS;
  const stonePropId = options.stonePropId ?? STONE_PROP_ID;
  const rawStoneWorkCell = options.stoneWorkCell ?? DEFAULT_STONE_WORK_CELL;
  const stoneWorkTicksRequired =
    options.stoneWorkTicksRequired ?? DEFAULT_STONE_GATHER_TICKS;
  const foodPlotPropId = options.foodPlotPropId ?? FOOD_PLOT_PROP_ID;
  const rawFoodWorkCell = options.foodWorkCell ?? DEFAULT_FOOD_WORK_CELL;
  const foodWorkTicksRequired =
    options.foodWorkTicksRequired ?? DEFAULT_FOOD_TEND_TICKS;
  const foodHarvestYield = options.foodHarvestYield ?? DEFAULT_FOOD_HARVEST_YIELD;
  const constructionWorkTicksRequired =
    options.constructionWorkTicksRequired ?? DEFAULT_CONSTRUCTION_TICKS;
  const dayCycle = createInitialDayCycleState({
    ticksPerDay: options.ticksPerDay,
    foodPerVillagerPerDay: options.foodPerVillagerPerDay,
    waterPerVillagerPerDay: options.waterPerVillagerPerDay,
  });
  const initialWater = options.initialWater ?? 0;
  const initialStone = options.initialStone ?? 0;
  const initialFood = options.initialFood ?? 0;
  const defaultTicksPerCell = options.ticksPerCell ?? DEFAULT_TICKS_PER_CELL;
  const rawVillagers = options.villagers ?? DEFAULT_VILLAGER_SPECS;

  if (!Number.isInteger(workTicksRequired) || workTicksRequired < 1) {
    throw new Error(
      `workTicksRequired must be a positive integer, got ${workTicksRequired}.`,
    );
  }
  if (!Number.isInteger(stoneWorkTicksRequired) || stoneWorkTicksRequired < 1) {
    throw new Error(
      `stoneWorkTicksRequired must be a positive integer, got ${stoneWorkTicksRequired}.`,
    );
  }
  if (!Number.isInteger(foodWorkTicksRequired) || foodWorkTicksRequired < 1) {
    throw new Error(
      `foodWorkTicksRequired must be a positive integer, got ${foodWorkTicksRequired}.`,
    );
  }
  if (!Number.isInteger(foodHarvestYield) || foodHarvestYield < 1) {
    throw new Error(
      `foodHarvestYield must be a positive integer, got ${foodHarvestYield}.`,
    );
  }
  if (
    !Number.isInteger(constructionWorkTicksRequired) ||
    constructionWorkTicksRequired < 1
  ) {
    throw new Error(
      `constructionWorkTicksRequired must be a positive integer, got ${constructionWorkTicksRequired}.`,
    );
  }
  if (!Number.isInteger(initialWater) || initialWater < 0) {
    throw new Error(
      `initialWater must be a non-negative integer, got ${initialWater}.`,
    );
  }
  if (!Number.isInteger(initialStone) || initialStone < 0) {
    throw new Error(
      `initialStone must be a non-negative integer, got ${initialStone}.`,
    );
  }
  if (!Number.isInteger(initialFood) || initialFood < 0) {
    throw new Error(
      `initialFood must be a non-negative integer, got ${initialFood}.`,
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

  const stoneProp = findStoneProp(map, stonePropId);
  if (!stoneProp) {
    throw new Error(`Stone prop "${stonePropId}" was not found on the map.`);
  }

  const stoneCell: GridCell = {
    col: stoneProp.footprint.col,
    row: stoneProp.footprint.row,
  };

  if (!isStoneAdjacentWorkCell(map, stoneCell, rawStoneWorkCell)) {
    throw new Error(
      `Stone work cell (${rawStoneWorkCell.col}, ${rawStoneWorkCell.row}) must be walkable and cardinally adjacent to stone source (${stoneCell.col}, ${stoneCell.row}).`,
    );
  }
  const stoneWorkCell = cloneCell(rawStoneWorkCell);

  const foodPlotProp = findFoodPlotProp(map, foodPlotPropId);
  if (!foodPlotProp) {
    throw new Error(`Growing plot prop "${foodPlotPropId}" was not found on the map.`);
  }

  const foodPlotCell: GridCell = {
    col: foodPlotProp.footprint.col,
    row: foodPlotProp.footprint.row,
  };

  if (!isFoodPlotAdjacentWorkCell(map, foodPlotCell, rawFoodWorkCell)) {
    throw new Error(
      `Food work cell (${rawFoodWorkCell.col}, ${rawFoodWorkCell.row}) must be walkable and cardinally adjacent to growing plot (${foodPlotCell.col}, ${foodPlotCell.row}).`,
    );
  }
  const foodWorkCell = cloneCell(rawFoodWorkCell);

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

    let stoneWorkConnector: WorkConnector | null = null;
    if (spec.stoneWorkConnector !== undefined) {
      const rawStonePath = spec.stoneWorkConnector;
      const stoneValidation = validateWalkablePath(map, rawStonePath);
      if (!stoneValidation.valid) {
        throw new Error(
          `Invalid stone connector for villager "${trimmedId}": ${stoneValidation.issue.message}`,
        );
      }

      const startCell = rawStonePath[0];
      const endCell = rawStonePath[rawStonePath.length - 1];
      const routeIndex = villager.route.findIndex((cell) => cellsEqual(cell, startCell));
      if (routeIndex < 0) {
        throw new Error(
          `Stone connector start (${startCell.col}, ${startCell.row}) must lie on villager "${trimmedId}"'s route.`,
        );
      }

      if (!cellsEqual(endCell, stoneWorkCell)) {
        throw new Error(
          `Stone connector target (${endCell.col}, ${endCell.row}) for villager "${trimmedId}" must equal stoneWorkCell (${stoneWorkCell.col}, ${stoneWorkCell.row}).`,
        );
      }

      stoneWorkConnector = {
        workCell: cloneCell(endCell),
        path: rawStonePath.map(cloneCell),
        routeIndex,
      };
    }

    let foodWorkConnector: WorkConnector | null = null;
    if (spec.foodWorkConnector !== undefined) {
      const rawFoodPath = spec.foodWorkConnector;
      const foodValidation = validateWalkablePath(map, rawFoodPath);
      if (!foodValidation.valid) {
        throw new Error(
          `Invalid growing-plot connector for villager "${trimmedId}": ${foodValidation.issue.message}`,
        );
      }

      const startCell = rawFoodPath[0];
      const endCell = rawFoodPath[rawFoodPath.length - 1];
      const routeIndex = villager.route.findIndex((cell) => cellsEqual(cell, startCell));
      if (routeIndex < 0) {
        throw new Error(
          `Growing-plot connector start (${startCell.col}, ${startCell.row}) must lie on villager "${trimmedId}"'s route.`,
        );
      }

      if (!cellsEqual(endCell, foodWorkCell)) {
        throw new Error(
          `Growing-plot connector target (${endCell.col}, ${endCell.row}) for villager "${trimmedId}" must equal foodWorkCell (${foodWorkCell.col}, ${foodWorkCell.row}).`,
        );
      }

      foodWorkConnector = {
        workCell: cloneCell(endCell),
        path: rawFoodPath.map(cloneCell),
        routeIndex,
      };
    }

    villagers.push({
      id: trimmedId,
      label: spec.label,
      villager,
      activity: 'walking-route',
      workSubTick: 0,
      activeTask: null,
      returnState: null,
      wellWorkConnectors: connectors,
      stoneWorkConnector,
      foodWorkConnector,
    });
  }

  return {
    villagers,
    resources: { water: initialWater, stone: initialStone, food: initialFood },
    completedWaterTasks: 0,
    completedStoneTasks: 0,
    completedFoodTasks: 0,
    completedBuildings: 0,
    wellPropId,
    wellCell,
    wellWorkCells,
    workTicksRequired,
    stonePropId,
    stoneCell,
    stoneWorkCell,
    stoneWorkTicksRequired,
    foodPlotPropId,
    foodPlotCell,
    foodWorkCell,
    foodWorkTicksRequired,
    foodHarvestYield,
    constructionWorkTicksRequired,
    dayCycle,
    buildingPlacement: createInitialBuildingPlacementState(),
    firstChapter: createInitialFirstChapterState({
      mode: options.initialChapterMode,
    }),
  };
}

function withSyncedFirstChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  const syncedChapter = syncFirstChapterState(state);
  if (syncedChapter === state.firstChapter) {
    return state;
  }
  return {
    ...state,
    firstChapter: syncedChapter,
  };
}

/** Records explicit player selection of a villager for the guided first chapter. */
export function recordFirstChapterVillagerSelection(
  state: VillageSimulationState,
  villagerId: string,
): VillageSimulationState {
  if (!getVillagerById(state, villagerId)) {
    return state;
  }
  if (state.firstChapter.villagerSelected) {
    return withSyncedFirstChapter(state);
  }
  return withSyncedFirstChapter({
    ...state,
    firstChapter: {
      ...state.firstChapter,
      villagerSelected: true,
    },
  });
}

/** Skips an active guided first chapter into free sandbox play without altering village state. */
export function skipFirstChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  if (state.firstChapter.mode !== 'active') {
    return state;
  }
  return {
    ...state,
    firstChapter: {
      ...state.firstChapter,
      mode: 'skipped',
      completedOnDay: null,
    },
  };
}

/** Resumes a skipped guided first chapter, completing immediately if all goals are already met. */
export function resumeFirstChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  if (state.firstChapter.mode !== 'skipped') {
    return state;
  }
  return withSyncedFirstChapter({
    ...state,
    firstChapter: {
      ...state.firstChapter,
      mode: 'active',
      completedOnDay: null,
    },
  });
}

/** Looks up a placed building or unfinished construction site by id. */
export function getConstructionSiteById(
  state: VillageSimulationState,
  buildingId: string,
): PlacedBuilding | null {
  return (
    state.buildingPlacement.placedBuildings.find((item) => item.id === buildingId) ??
    null
  );
}

/** Returns all currently unfinished construction sites in placement order. */
export function getUnfinishedConstructionSites(
  state: VillageSimulationState,
): PlacedBuilding[] {
  return state.buildingPlacement.placedBuildings.filter(
    (item) => item.status === 'under-construction',
  );
}

/** Finds the villager currently assigned to construct the given building site, if any. */
export function getConstructionSiteBuilder(
  state: VillageSimulationState,
  buildingId: string,
): VillageVillagerState | null {
  for (const entry of state.villagers) {
    if (
      entry.activeTask?.kind === 'construct-building' &&
      entry.activeTask.buildingId === buildingId
    ) {
      return entry;
    }
  }
  return null;
}

/** Returns normalized construction completion progress in `[0, 1]` for a placed building. */
export function getConstructionProgress(building: PlacedBuilding): number {
  if (building.status === 'completed') {
    return 1;
  }
  return Math.min(1, building.workTicksCompleted / building.workTicksRequired);
}

/** Atomically validates a 2×2 site + 3 stone cost, deducts stone, and places an unfinished site. */
export function placeVillageBuildingAt(
  map: SampleMap,
  state: VillageSimulationState,
  origin: GridCell,
): VillagePlacementResult {
  const result = placeBuildingAt(map, state, origin);
  if (!result.ok) {
    return {
      ok: false,
      state,
      building: null,
      evaluation: result.evaluation,
      message: result.message,
    };
  }

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      resources: {
        ...state.resources,
        stone: state.resources.stone - result.stoneDeducted,
      },
      buildingPlacement: result.placementState,
    }),
    building: result.building,
    evaluation: result.evaluation,
    message: result.message,
  };
}

/** Atomically confirms the active placement candidate + 3 stone cost, leaving state unchanged on failure. */
export function confirmVillageBuildingPlacement(
  map: SampleMap,
  state: VillageSimulationState,
): VillagePlacementResult {
  const result = confirmCandidatePlacement(map, state);
  if (!result.ok) {
    return {
      ok: false,
      state,
      building: null,
      evaluation: result.evaluation,
      message: result.message,
    };
  }

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      resources: {
        ...state.resources,
        stone: state.resources.stone - result.stoneDeducted,
      },
      buildingPlacement: result.placementState,
    }),
    building: result.building,
    evaluation: result.evaluation,
    message: result.message,
  };
}

/**
 * Builds a validated, walkable open route from a villager's current idle or return
 * position along authored loop/connector segments to a specific work cell.
 */
export function buildValidatedRouteToWorkCell(
  map: SampleMap,
  entry: VillageVillagerState,
  connector: WorkConnector,
  placedFootprints: readonly {
    readonly col: number;
    readonly row: number;
    readonly cols: number;
    readonly rows: number;
  }[] = [],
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
  let connectorStartIndexInRoute: number;

  if (entry.returnState !== null) {
    const returnState = entry.returnState;
    if (
      cellsEqual(connector.workCell, returnState.fromWorkCell) &&
      cellsEqual(returnState.route[0], returnState.fromWorkCell)
    ) {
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
      connectorStartIndexInRoute = 0;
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
      connectorStartIndexInRoute =
        remainingReturn.length - 1 + loopSlice.route.length - 1;
    }
  } else {
    const loopSlice = buildShortestLoopSlice(entry.villager, connector.routeIndex);
    const connectorTail = connector.path.slice(1).map(cloneCell);
    candidateRoute = [...loopSlice.route, ...connectorTail];
    initialSegmentTick = loopSlice.segmentTick;
    connectorStartIndexInRoute = loopSlice.route.length - 1;
  }

  const validation = validateWalkablePathWithoutBuildings(
    map,
    placedFootprints,
    candidateRoute,
  );
  if (!validation.valid) {
    return null;
  }

  return {
    route: candidateRoute,
    segmentTick: initialSegmentTick,
    connectorStartIndexInRoute,
  };
}

function buildVirtualEntryForStoppedTask(
  entry: VillageVillagerState,
): VillageVillagerState {
  const task = entry.activeTask;
  if (!task) {
    return entry;
  }

  if (task.kind === 'construct-building') {
    if (task.phase === 'constructing') {
      return transitionTaskToReturn(entry, task, entry.villager.tickCount);
    }

    if (task.routeIndex < task.connectorStartIndexInRoute) {
      const forwardSlice = task.route
        .slice(task.routeIndex, task.connectorStartIndexInRoute + 1)
        .map(cloneCell);
      return {
        ...entry,
        activity: 'returning-to-route',
        workSubTick: 0,
        activeTask: null,
        returnState: {
          route: forwardSlice,
          routeIndex: 0,
          segmentTick: task.segmentTick,
          resumeRouteIndex: task.resumeRouteIndex,
          fromWorkCell: cloneCell(task.workCell),
          taskKind: 'construct-building',
        },
        villager: {
          ...entry.villager,
          facing:
            forwardSlice.length >= 2
              ? getCardinalDirectionBetween(forwardSlice[0], forwardSlice[1])
              : entry.villager.facing,
        },
      };
    }

    const stepsToWork = task.route.length - 1 - task.routeIndex;
    if (task.segmentTick === 0) {
      const returnSlice = task.returnRoute.slice(stepsToWork).map(cloneCell);
      if (returnSlice.length <= 1) {
        return resumeIdleRouteEntry(
          entry,
          task.resumeRouteIndex,
          entry.villager.tickCount,
        );
      }
      return {
        ...entry,
        activity: 'returning-to-route',
        workSubTick: 0,
        activeTask: null,
        returnState: {
          route: returnSlice,
          routeIndex: 0,
          segmentTick: 0,
          resumeRouteIndex: task.resumeRouteIndex,
          fromWorkCell: cloneCell(task.workCell),
          taskKind: 'construct-building',
        },
        villager: {
          ...entry.villager,
          position: cloneCell(returnSlice[0]),
          currentCell: cloneCell(returnSlice[0]),
          facing: getCardinalDirectionBetween(returnSlice[0], returnSlice[1]),
        },
      };
    }

    const returnSlice = task.returnRoute.slice(stepsToWork - 1).map(cloneCell);
    const reversedSegmentTick = entry.villager.ticksPerCell - task.segmentTick;
    const position = interpolateSegmentPosition(
      returnSlice[0],
      returnSlice[1],
      reversedSegmentTick,
      entry.villager.ticksPerCell,
    );
    return {
      ...entry,
      activity: 'returning-to-route',
      workSubTick: 0,
      activeTask: null,
      returnState: {
        route: returnSlice,
        routeIndex: 0,
        segmentTick: reversedSegmentTick,
        resumeRouteIndex: task.resumeRouteIndex,
        fromWorkCell: cloneCell(task.workCell),
        taskKind: 'construct-building',
      },
      villager: {
        ...entry.villager,
        position,
        currentCell: roundToCell(position),
        facing: getCardinalDirectionBetween(returnSlice[0], returnSlice[1]),
      },
    };
  }

  const isWorking =
    task.kind === 'tend-plot'
      ? task.phase === 'tending' || task.phase === 'waiting-for-water'
      : task.phase === 'gathering';

  if (isWorking) {
    return transitionTaskToReturn(entry, task, entry.villager.tickCount);
  }

  const stepsToWork = task.route.length - 1 - task.routeIndex;
  const maxConnectorSteps = task.returnRoute.length - 1;

  if (stepsToWork > maxConnectorSteps) {
    const connectorStart = task.route.length - task.returnRoute.length;
    const forwardSlice = task.route
      .slice(task.routeIndex, connectorStart + 1)
      .map(cloneCell);
    return {
      ...entry,
      activity: 'returning-to-route',
      workSubTick: 0,
      activeTask: null,
      returnState: {
        route: forwardSlice,
        routeIndex: 0,
        segmentTick: task.segmentTick,
        resumeRouteIndex: task.resumeRouteIndex,
        fromWorkCell: cloneCell(task.workCell),
        taskKind: task.kind,
      },
      villager: {
        ...entry.villager,
        facing:
          forwardSlice.length >= 2
            ? getCardinalDirectionBetween(forwardSlice[0], forwardSlice[1])
            : entry.villager.facing,
      },
    };
  }

  if (task.segmentTick === 0) {
    const returnSlice = task.returnRoute.slice(stepsToWork).map(cloneCell);
    if (returnSlice.length <= 1) {
      return resumeIdleRouteEntry(
        entry,
        task.resumeRouteIndex,
        entry.villager.tickCount,
      );
    }
    return {
      ...entry,
      activity: 'returning-to-route',
      workSubTick: 0,
      activeTask: null,
      returnState: {
        route: returnSlice,
        routeIndex: 0,
        segmentTick: 0,
        resumeRouteIndex: task.resumeRouteIndex,
        fromWorkCell: cloneCell(task.workCell),
        taskKind: task.kind,
      },
      villager: {
        ...entry.villager,
        position: cloneCell(returnSlice[0]),
        currentCell: cloneCell(returnSlice[0]),
        facing: getCardinalDirectionBetween(returnSlice[0], returnSlice[1]),
      },
    };
  }

  const returnSlice = task.returnRoute.slice(stepsToWork - 1).map(cloneCell);
  const reversedSegmentTick = entry.villager.ticksPerCell - task.segmentTick;
  const position = interpolateSegmentPosition(
    returnSlice[0],
    returnSlice[1],
    reversedSegmentTick,
    entry.villager.ticksPerCell,
  );
  return {
    ...entry,
    activity: 'returning-to-route',
    workSubTick: 0,
    activeTask: null,
    returnState: {
      route: returnSlice,
      routeIndex: 0,
      segmentTick: reversedSegmentTick,
      resumeRouteIndex: task.resumeRouteIndex,
      fromWorkCell: cloneCell(task.workCell),
      taskKind: task.kind,
    },
    villager: {
      ...entry.villager,
      position,
      currentCell: roundToCell(position),
      facing: getCardinalDirectionBetween(returnSlice[0], returnSlice[1]),
    },
  };
}

/** Assigns a repeating "gather water" task to the selected villager at an available well spot. */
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
  if (entry.activeTask?.kind === 'gather-water') {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already gathering water.`,
    };
  }

  const effectiveEntry =
    entry.activeTask !== null ? buildVirtualEntryForStoppedTask(entry) : entry;

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const wellProp = findWellProp(effectiveMap, state.wellPropId);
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
    isWellAdjacentWorkCell(effectiveMap, wellCell, cell),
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

  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );

  interface CandidateAssignment {
    readonly connector: WellWorkConnector;
    readonly built: BuiltWorkRoute;
    readonly returnRoute: readonly GridCell[];
    readonly travelTicks: number;
  }

  let bestCandidate: CandidateAssignment | null = null;
  for (const workCell of availableWorkCells) {
    const connector = effectiveEntry.wellWorkConnectors.find((item) =>
      cellsEqual(item.workCell, workCell),
    );
    if (!connector) continue;

    const built = buildValidatedRouteToWorkCell(
      effectiveMap,
      effectiveEntry,
      connector,
      placedFootprints,
    );
    if (!built) continue;

    const returnRoute = [...connector.path].reverse().map(cloneCell);
    const returnValidation = validateWalkablePathWithoutBuildings(
      effectiveMap,
      placedFootprints,
      returnRoute,
    );
    if (!returnValidation.valid) continue;

    const travelTicks =
      (built.route.length - 1) * effectiveEntry.villager.ticksPerCell -
      built.segmentTick;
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
  const updatedEntry = buildAssignedTaskEntry(effectiveEntry, {
    kind: 'gather-water',
    targetPropId: state.wellPropId,
    targetCell: wellCell,
    connector,
    built,
    returnRoute,
    workTicksRequired: state.workTicksRequired,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      villagers: nextVillagers,
    }),
  };
}

function buildAssignedTaskEntry(
  entry: VillageVillagerState,
  options:
    | {
        readonly kind: 'gather-water' | 'gather-stone' | 'tend-plot';
        readonly targetPropId: string;
        readonly targetCell: GridCell;
        readonly connector: WorkConnector;
        readonly built: BuiltWorkRoute;
        readonly returnRoute: readonly GridCell[];
        readonly workTicksRequired: number;
      }
    | {
        readonly kind: 'construct-building';
        readonly buildingId: string;
        readonly targetCell: GridCell;
        readonly connector: WorkConnector;
        readonly built: BuiltWorkRoute;
        readonly returnRoute: readonly GridCell[];
      },
): VillageVillagerState {
  const workCell = cloneCell(options.connector.workCell);
  const targetCell = cloneCell(options.targetCell);

  const movingActivity: VillagerActivity =
    options.kind === 'gather-stone'
      ? 'moving-to-stone'
      : options.kind === 'tend-plot'
        ? 'moving-to-plot'
        : options.kind === 'construct-building'
          ? 'moving-to-site'
          : 'moving-to-well';

  const workActivity: VillagerActivity =
    options.kind === 'gather-stone'
      ? 'gathering-stone'
      : options.kind === 'tend-plot'
        ? 'tending-plot'
        : options.kind === 'construct-building'
          ? 'constructing'
          : 'gathering-water';

  const makeTask = (atWorkSpot: boolean, segmentTick: number): VillagerTask => {
    if (options.kind === 'gather-stone') {
      return {
        kind: 'gather-stone',
        targetPropId: options.targetPropId,
        targetCell,
        workCell,
        route: options.built.route,
        routeIndex: 0,
        segmentTick,
        phase: atWorkSpot ? 'gathering' : 'moving-to-stone',
        workTicksElapsed: 0,
        workTicksRequired: options.workTicksRequired,
        returnRoute: options.returnRoute,
        resumeRouteIndex: options.connector.routeIndex,
      };
    }
    if (options.kind === 'tend-plot') {
      return {
        kind: 'tend-plot',
        targetPropId: options.targetPropId,
        targetCell,
        workCell,
        route: options.built.route,
        routeIndex: 0,
        segmentTick,
        phase: atWorkSpot ? 'tending' : 'moving-to-plot',
        workTicksElapsed: 0,
        workTicksRequired: options.workTicksRequired,
        returnRoute: options.returnRoute,
        resumeRouteIndex: options.connector.routeIndex,
      };
    }
    if (options.kind === 'construct-building') {
      return {
        kind: 'construct-building',
        buildingId: options.buildingId,
        targetCell,
        workCell,
        route: options.built.route,
        routeIndex: 0,
        segmentTick,
        connectorStartIndexInRoute: options.built.connectorStartIndexInRoute,
        phase: atWorkSpot ? 'constructing' : 'moving-to-site',
        returnRoute: options.returnRoute,
        resumeRouteIndex: options.connector.routeIndex,
      };
    }
    return {
      kind: 'gather-water',
      targetPropId: options.targetPropId,
      targetCell,
      workCell,
      route: options.built.route,
      routeIndex: 0,
      segmentTick,
      phase: atWorkSpot ? 'gathering' : 'moving-to-well',
      workTicksElapsed: 0,
      workTicksRequired: options.workTicksRequired,
      returnRoute: options.returnRoute,
      resumeRouteIndex: options.connector.routeIndex,
    };
  };

  if (options.built.route.length === 1) {
    return {
      ...entry,
      activity: workActivity,
      workSubTick: 0,
      returnState: null,
      villager: {
        ...entry.villager,
        position: cloneCell(workCell),
        currentCell: workCell,
        facing: getCardinalDirectionBetween(workCell, targetCell),
      },
      activeTask: makeTask(true, 0),
    };
  }

  const from = options.built.route[0];
  const to = options.built.route[1];
  const position = interpolateSegmentPosition(
    from,
    to,
    options.built.segmentTick,
    entry.villager.ticksPerCell,
  );

  return {
    ...entry,
    activity: movingActivity,
    workSubTick: 0,
    returnState: null,
    villager: {
      ...entry.villager,
      position,
      currentCell: roundToCell(position),
      facing: getCardinalDirectionBetween(from, to),
    },
    activeTask: makeTask(false, options.built.segmentTick),
  };
}

/** Assigns a repeating "gather stone" task to the selected villager at the single boulder work spot. */
export function assignGatherStoneTask(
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
  if (entry.activeTask?.kind === 'gather-stone') {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already gathering stone.`,
    };
  }

  const effectiveEntry =
    entry.activeTask !== null ? buildVirtualEntryForStoppedTask(entry) : entry;

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const stoneProp = findStoneProp(effectiveMap, state.stonePropId);
  if (!stoneProp) {
    return {
      ok: false,
      state,
      reason: 'stone-source-not-found',
      message: 'Limestone boulder could not be found on the map.',
    };
  }

  const stoneCell: GridCell = {
    col: stoneProp.footprint.col,
    row: stoneProp.footprint.row,
  };

  if (!isStoneAdjacentWorkCell(effectiveMap, stoneCell, state.stoneWorkCell)) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-cell',
      message:
        'No valid walkable work position is adjacent to the limestone boulder.',
    };
  }

  if (getOccupiedStoneWorkCells(state).length > 0) {
    return {
      ok: false,
      state,
      reason: 'no-available-work-cell',
      message: 'The limestone boulder work position is currently occupied.',
    };
  }

  const connector = effectiveEntry.stoneWorkConnector;
  if (!connector || !cellsEqual(connector.workCell, state.stoneWorkCell)) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the limestone boulder work position for ${entry.label}.`,
    };
  }

  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const built = buildValidatedRouteToWorkCell(
    effectiveMap,
    effectiveEntry,
    connector,
    placedFootprints,
  );
  const returnRoute = [...connector.path].reverse().map(cloneCell);
  const returnValidation = validateWalkablePathWithoutBuildings(
    effectiveMap,
    placedFootprints,
    returnRoute,
  );
  if (!built || !returnValidation.valid) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the limestone boulder work position for ${entry.label}.`,
    };
  }

  const updatedEntry = buildAssignedTaskEntry(effectiveEntry, {
    kind: 'gather-stone',
    targetPropId: state.stonePropId,
    targetCell: stoneCell,
    connector,
    built,
    returnRoute,
    workTicksRequired: state.stoneWorkTicksRequired,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      villagers: nextVillagers,
    }),
  };
}

/** Assigns a repeatable "tend growing plot" task to the selected villager at the single plot work spot. */
export function assignTendPlotTask(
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
  if (entry.activeTask?.kind === 'tend-plot') {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already tending the growing plot.`,
    };
  }

  const effectiveEntry =
    entry.activeTask !== null ? buildVirtualEntryForStoppedTask(entry) : entry;

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const foodPlotProp = findFoodPlotProp(effectiveMap, state.foodPlotPropId);
  if (!foodPlotProp) {
    return {
      ok: false,
      state,
      reason: 'food-plot-not-found',
      message: 'Growing plot could not be found on the map.',
    };
  }

  const foodPlotCell: GridCell = {
    col: foodPlotProp.footprint.col,
    row: foodPlotProp.footprint.row,
  };

  if (
    !isFoodPlotAdjacentWorkCell(effectiveMap, foodPlotCell, state.foodWorkCell) ||
    getPlacedBuildingAtCell(
      state.buildingPlacement.placedBuildings,
      state.foodWorkCell,
    ) !== null
  ) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-cell',
      message: 'No valid walkable work position is adjacent to the growing plot.',
    };
  }

  if (getOccupiedFoodWorkCells(state).length > 0) {
    return {
      ok: false,
      state,
      reason: 'no-available-work-cell',
      message: 'The growing-plot work position is currently occupied.',
    };
  }

  const connector = effectiveEntry.foodWorkConnector;
  if (!connector || !cellsEqual(connector.workCell, state.foodWorkCell)) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the growing-plot work position for ${entry.label}.`,
    };
  }

  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const built = buildValidatedRouteToWorkCell(
    effectiveMap,
    effectiveEntry,
    connector,
    placedFootprints,
  );
  const returnRoute = [...connector.path].reverse().map(cloneCell);
  const returnValidation = validateWalkablePathWithoutBuildings(
    effectiveMap,
    placedFootprints,
    returnRoute,
  );
  if (!built || !returnValidation.valid) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the growing-plot work position for ${entry.label}.`,
    };
  }

  const updatedEntryBase = buildAssignedTaskEntry(effectiveEntry, {
    kind: 'tend-plot',
    targetPropId: state.foodPlotPropId,
    targetCell: foodPlotCell,
    connector,
    built,
    returnRoute,
    workTicksRequired: state.foodWorkTicksRequired,
  });

  let updatedEntry = updatedEntryBase;
  let nextWater = state.resources.water;
  if (
    updatedEntryBase.activeTask?.kind === 'tend-plot' &&
    updatedEntryBase.activeTask.phase === 'tending'
  ) {
    if (nextWater >= FOOD_ROUND_WATER_COST) {
      nextWater -= FOOD_ROUND_WATER_COST;
    } else {
      updatedEntry = {
        ...updatedEntryBase,
        activity: 'waiting-for-water',
        workSubTick: 0,
        activeTask: {
          ...updatedEntryBase.activeTask,
          phase: 'waiting-for-water',
          workTicksElapsed: 0,
        },
      };
    }
  }

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      resources:
        nextWater === state.resources.water
          ? state.resources
          : { ...state.resources, water: nextWater },
      villagers: nextVillagers,
    }),
  };
}

/** Stops any active villager job and returns the villager cleanly to their idle route. */
export function stopVillagerTask(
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
  if (entry.activeTask === null) {
    return {
      ok: false,
      state,
      reason: 'no-active-task',
      message: `${entry.label} does not have an active job.`,
    };
  }

  const updatedEntry = buildVirtualEntryForStoppedTask(entry);
  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      villagers: nextVillagers,
    }),
  };
}

/** Stops an active growing-plot tending task and returns the villager cleanly to their idle route. */
export function stopTendPlotTask(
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
  if (entry.activeTask?.kind !== 'tend-plot') {
    return {
      ok: false,
      state,
      reason: 'no-active-tend-task',
      message: `${entry.label} is not currently tending the growing plot.`,
    };
  }

  const updatedEntry = buildVirtualEntryForStoppedTask(entry);
  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      villagers: nextVillagers,
    }),
  };
}

/** Assigns one villager to travel to and construct an unfinished 2×2 building site. */
export function assignConstructBuildingTask(
  map: SampleMap,
  state: VillageSimulationState,
  villagerId: string,
  buildingId?: string,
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

  let targetSite: PlacedBuilding;
  if (buildingId !== undefined) {
    const foundSite = getConstructionSiteById(state, buildingId);
    if (!foundSite) {
      return {
        ok: false,
        state,
        reason: 'construction-site-not-found',
        message: `Construction site "${buildingId}" was not found.`,
      };
    }
    if (foundSite.status === 'completed') {
      return {
        ok: false,
        state,
        reason: 'construction-already-completed',
        message: `${foundSite.label} at Col ${foundSite.footprint.col}, Row ${foundSite.footprint.row} is already completed.`,
      };
    }
    targetSite = foundSite;
  } else {
    const unfinishedSites = getUnfinishedConstructionSites(state);
    if (unfinishedSites.length === 0) {
      return {
        ok: false,
        state,
        reason: 'no-construction-site',
        message:
          'No unfinished construction sites need a builder. Place a 2×2 site first.',
      };
    }

    const openSite = unfinishedSites.find(
      (site) => getConstructionSiteBuilder(state, site.id) === null,
    );
    if (!openSite) {
      if (entry.activeTask?.kind === 'construct-building') {
        return {
          ok: false,
          state,
          reason: 'task-already-active',
          message: `${entry.label} is already building the construction site.`,
        };
      }
      const firstSite = unfinishedSites[0];
      const holder = getConstructionSiteBuilder(state, firstSite.id);
      return {
        ok: false,
        state,
        reason: 'construction-site-occupied',
        message: holder
          ? `${holder.label} is already assigned to the construction site at Col ${firstSite.footprint.col}, Row ${firstSite.footprint.row}.`
          : `The construction site at Col ${firstSite.footprint.col}, Row ${firstSite.footprint.row} already has a builder.`,
      };
    }
    targetSite = openSite;
  }

  if (
    entry.activeTask?.kind === 'construct-building' &&
    entry.activeTask.buildingId === targetSite.id
  ) {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already assigned to this construction site.`,
    };
  }

  const existingBuilder = getConstructionSiteBuilder(state, targetSite.id);
  if (existingBuilder && existingBuilder.id !== villagerId) {
    return {
      ok: false,
      state,
      reason: 'construction-site-occupied',
      message: `${existingBuilder.label} is already assigned to the construction site at Col ${targetSite.footprint.col}, Row ${targetSite.footprint.row}.`,
    };
  }

  const effectiveEntry =
    entry.activeTask !== null ? buildVirtualEntryForStoppedTask(entry) : entry;

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  const connector = buildVillagerConnectorToWorkCell(
    effectiveMap,
    blockedKeys,
    effectiveEntry,
    targetSite.workCell,
  );
  if (!connector) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the construction site at Col ${targetSite.footprint.col}, Row ${targetSite.footprint.row} for ${entry.label}.`,
    };
  }

  const built = buildValidatedRouteToWorkCell(
    effectiveMap,
    effectiveEntry,
    connector,
    placedFootprints,
  );
  const returnRoute = [...connector.path].reverse().map(cloneCell);
  const returnValidation = validateWalkablePathWithoutBuildings(
    effectiveMap,
    placedFootprints,
    returnRoute,
  );
  if (!built || !returnValidation.valid) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the construction site at Col ${targetSite.footprint.col}, Row ${targetSite.footprint.row} for ${entry.label}.`,
    };
  }

  const updatedEntry = buildAssignedTaskEntry(effectiveEntry, {
    kind: 'construct-building',
    buildingId: targetSite.id,
    targetCell: targetSite.workTargetCell,
    connector,
    built,
    returnRoute,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      villagers: nextVillagers,
    }),
  };
}

/** Returns normalized task completion progress in `[0, 1]` while working at a work position. */
export function getTaskProgress(
  task: VillagerTask | null,
  placedBuildings?: readonly PlacedBuilding[],
): number {
  if (!task) {
    return 0;
  }
  if (task.kind === 'construct-building') {
    if (task.phase !== 'constructing' || !placedBuildings) {
      return 0;
    }
    const site = placedBuildings.find((item) => item.id === task.buildingId);
    return site ? getConstructionProgress(site) : 0;
  }
  if (task.kind === 'tend-plot') {
    if (task.phase !== 'tending') {
      return 0;
    }
    return Math.min(1, task.workTicksElapsed / task.workTicksRequired);
  }
  if (task.phase !== 'gathering') {
    return 0;
  }
  return Math.min(1, task.workTicksElapsed / task.workTicksRequired);
}

/** Returns normalized task completion progress in `[0, 1]` while gathering water. */
export function getGatherWaterProgress(task: VillagerTask | null): number {
  if (!task || task.kind !== 'gather-water') {
    return 0;
  }
  return getTaskProgress(task);
}

/** Returns normalized task completion progress in `[0, 1]` while gathering stone. */
export function getGatherStoneProgress(task: VillagerTask | null): number {
  if (!task || task.kind !== 'gather-stone') {
    return 0;
  }
  return getTaskProgress(task);
}

/** Returns normalized task completion progress in `[0, 1]` while tending the growing plot. */
export function getTendPlotProgress(task: VillagerTask | null): number {
  if (!task || task.kind !== 'tend-plot') {
    return 0;
  }
  return getTaskProgress(task);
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
    workSubTick: 0,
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

function transitionTaskToReturn(
  entry: VillageVillagerState,
  task: VillagerTask,
  nextTickCount: number,
): VillageVillagerState {
  if (task.returnRoute.length <= 1) {
    return resumeIdleRouteEntry(entry, task.resumeRouteIndex, nextTickCount);
  }

  const startCell = task.returnRoute[0];
  const nextCell = task.returnRoute[1];
  return {
    ...entry,
    activity: 'returning-to-route',
    workSubTick: 0,
    activeTask: null,
    returnState: {
      route: task.returnRoute,
      routeIndex: 0,
      segmentTick: 0,
      resumeRouteIndex: task.resumeRouteIndex,
      fromWorkCell: cloneCell(task.workCell),
      taskKind: task.kind,
    },
    villager: {
      ...entry.villager,
      tickCount: nextTickCount,
      position: cloneCell(startCell),
      currentCell: cloneCell(startCell),
      facing: getCardinalDirectionBetween(startCell, nextCell),
    },
  };
}

function advanceVillagerEntryTick(
  entry: VillageVillagerState,
  buildingsById: ReadonlyMap<string, PlacedBuilding>,
  isTired: boolean,
  foodWorkTicksRequired: number,
): {
  readonly entry: VillageVillagerState;
  readonly completedWater: number;
  readonly completedStone: number;
  readonly completedFood: number;
  readonly constructionWorkBuildingId: string | null;
} {
  const task = entry.activeTask;
  if (task) {
    if (task.kind === 'construct-building') {
      if (task.phase === 'moving-to-site') {
        let nextRouteIndex = task.routeIndex;
        let nextSegmentTick = task.segmentTick + 1;

        if (nextSegmentTick >= entry.villager.ticksPerCell) {
          nextRouteIndex += 1;
          nextSegmentTick = 0;
        }

        if (nextRouteIndex >= task.route.length - 1) {
          const workCell = cloneCell(task.workCell);
          const facingTarget = getCardinalDirectionBetween(workCell, task.targetCell);

          return {
            completedWater: 0,
            completedStone: 0,
            completedFood: 0,
            constructionWorkBuildingId: null,
            entry: {
              ...entry,
              activity: 'constructing',
              workSubTick: 0,
              villager: {
                ...entry.villager,
                tickCount: entry.villager.tickCount + 1,
                position: cloneCell(workCell),
                currentCell: workCell,
                facing: facingTarget,
              },
              activeTask: {
                ...task,
                routeIndex: task.route.length - 1,
                segmentTick: 0,
                phase: 'constructing',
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
          completedStone: 0,
          completedFood: 0,
          constructionWorkBuildingId: null,
          entry: {
            ...entry,
            activity: 'moving-to-site',
            workSubTick: 0,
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

      const site = buildingsById.get(task.buildingId);
      const nextTickCount = entry.villager.tickCount + 1;
      if (!site || site.status === 'completed') {
        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 0,
          constructionWorkBuildingId: null,
          entry: transitionTaskToReturn(entry, task, nextTickCount),
        };
      }

      const workCell = cloneCell(task.workCell);
      const facingTarget = getCardinalDirectionBetween(workCell, task.targetCell);

      if (isTired && entry.workSubTick === 0) {
        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 0,
          constructionWorkBuildingId: null,
          entry: {
            ...entry,
            activity: 'constructing',
            workSubTick: 1,
            villager: {
              ...entry.villager,
              tickCount: nextTickCount,
              position: cloneCell(workCell),
              currentCell: workCell,
              facing: facingTarget,
            },
          },
        };
      }

      const nextWorkTicks = site.workTicksCompleted + 1;
      if (nextWorkTicks >= site.workTicksRequired) {
        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 0,
          constructionWorkBuildingId: site.id,
          entry: transitionTaskToReturn(entry, task, nextTickCount),
        };
      }

      return {
        completedWater: 0,
        completedStone: 0,
        completedFood: 0,
        constructionWorkBuildingId: site.id,
        entry: {
          ...entry,
          activity: 'constructing',
          workSubTick: 0,
          villager: {
            ...entry.villager,
            tickCount: nextTickCount,
            position: cloneCell(workCell),
            currentCell: workCell,
            facing: facingTarget,
          },
        },
      };
    }

    const isStone = task.kind === 'gather-stone';
    const isFood = task.kind === 'tend-plot';
    const movingActivity: VillagerActivity = isStone
      ? 'moving-to-stone'
      : isFood
        ? 'moving-to-plot'
        : 'moving-to-well';
    const workingActivity: VillagerActivity = isStone
      ? 'gathering-stone'
      : isFood
        ? 'tending-plot'
        : 'gathering-water';

    if (task.kind === 'tend-plot' && task.phase === 'waiting-for-water') {
      const workCell = cloneCell(task.workCell);
      const facingTarget = getCardinalDirectionBetween(workCell, task.targetCell);
      return {
        completedWater: 0,
        completedStone: 0,
        completedFood: 0,
        constructionWorkBuildingId: null,
        entry: {
          ...entry,
          activity: 'waiting-for-water',
          workSubTick: 0,
          villager: {
            ...entry.villager,
            tickCount: entry.villager.tickCount + 1,
            position: cloneCell(workCell),
            currentCell: workCell,
            facing: facingTarget,
          },
        },
      };
    }

    const isWorkingPhase = isFood
      ? task.phase === 'tending'
      : task.phase === 'gathering';

    if (!isWorkingPhase) {
      let nextRouteIndex = task.routeIndex;
      let nextSegmentTick = task.segmentTick + 1;

      if (nextSegmentTick >= entry.villager.ticksPerCell) {
        nextRouteIndex += 1;
        nextSegmentTick = 0;
      }

      if (nextRouteIndex >= task.route.length - 1) {
        const workCell = cloneCell(task.workCell);
        const facingTarget = getCardinalDirectionBetween(workCell, task.targetCell);
        const nextTask: VillagerTask = isFood
          ? {
              ...task,
              routeIndex: task.route.length - 1,
              segmentTick: 0,
              phase: 'waiting-for-water',
              workTicksElapsed: 0,
              workTicksRequired: foodWorkTicksRequired,
            }
          : {
              ...task,
              routeIndex: task.route.length - 1,
              segmentTick: 0,
              phase: 'gathering',
              workTicksElapsed: 0,
            };

        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 0,
          constructionWorkBuildingId: null,
          entry: {
            ...entry,
            activity: isFood ? 'waiting-for-water' : workingActivity,
            workSubTick: 0,
            villager: {
              ...entry.villager,
              tickCount: entry.villager.tickCount + 1,
              position: cloneCell(workCell),
              currentCell: workCell,
              facing: facingTarget,
            },
            activeTask: nextTask,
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
        completedStone: 0,
        completedFood: 0,
        constructionWorkBuildingId: null,
        entry: {
          ...entry,
          activity: movingActivity,
          workSubTick: 0,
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

    const workCell = cloneCell(task.workCell);
    const facingTarget = getCardinalDirectionBetween(workCell, task.targetCell);
    const nextTickCount = entry.villager.tickCount + 1;

    if (isTired && entry.workSubTick === 0) {
      return {
        completedWater: 0,
        completedStone: 0,
        completedFood: 0,
        constructionWorkBuildingId: null,
        entry: {
          ...entry,
          activity: workingActivity,
          workSubTick: 1,
          villager: {
            ...entry.villager,
            tickCount: nextTickCount,
            position: cloneCell(workCell),
            currentCell: workCell,
            facing: facingTarget,
          },
        },
      };
    }

    const nextWorkTicksElapsed = task.workTicksElapsed + 1;
    if (nextWorkTicksElapsed >= task.workTicksRequired) {
      if (task.kind === 'tend-plot') {
        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 1,
          constructionWorkBuildingId: null,
          entry: {
            ...entry,
            activity: 'waiting-for-water',
            workSubTick: 0,
            villager: {
              ...entry.villager,
              tickCount: nextTickCount,
              position: cloneCell(workCell),
              currentCell: workCell,
              facing: facingTarget,
            },
            activeTask: {
              ...task,
              phase: 'waiting-for-water',
              workTicksElapsed: 0,
              workTicksRequired: foodWorkTicksRequired,
            },
          },
        };
      }

      const completedWater = !isStone ? 1 : 0;
      const completedStone = isStone ? 1 : 0;

      return {
        completedWater,
        completedStone,
        completedFood: 0,
        constructionWorkBuildingId: null,
        entry: {
          ...entry,
          activity: workingActivity,
          workSubTick: 0,
          villager: {
            ...entry.villager,
            tickCount: nextTickCount,
            position: cloneCell(workCell),
            currentCell: workCell,
            facing: facingTarget,
          },
          activeTask: {
            ...task,
            phase: 'gathering',
            workTicksElapsed: 0,
          },
        },
      };
    }

    return {
      completedWater: 0,
      completedStone: 0,
      completedFood: 0,
      constructionWorkBuildingId: null,
      entry: {
        ...entry,
        activity: workingActivity,
        workSubTick: 0,
        villager: {
          ...entry.villager,
          tickCount: nextTickCount,
          position: cloneCell(workCell),
          currentCell: workCell,
          facing: facingTarget,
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
        completedStone: 0,
        completedFood: 0,
        constructionWorkBuildingId: null,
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
      completedStone: 0,
      completedFood: 0,
      constructionWorkBuildingId: null,
      entry: {
        ...entry,
        activity: 'returning-to-route',
        workSubTick: 0,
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
    completedStone: 0,
    completedFood: 0,
    constructionWorkBuildingId: null,
    entry: {
      ...entry,
      activity: 'walking-route',
      workSubTick: 0,
      villager: advanceVillagerTick(entry.villager),
    },
  };
}

/**
 * Advances the village simulation by exactly one deterministic fixed simulation tick.
 * Order within one tick:
 * 1. Add finished water, stone, and food (and building progress).
 * 2. Settle dawn if the day changed.
 * 3. Let a waiting plot take water.
 */
export function advanceVillageTick(
  state: VillageSimulationState,
): VillageSimulationState {
  const buildingsById = new Map(
    state.buildingPlacement.placedBuildings.map((building) => [building.id, building]),
  );

  let completedWaterThisTick = 0;
  let completedStoneThisTick = 0;
  let completedFoodThisTick = 0;
  const workTicksByBuildingId = new Map<string, number>();
  let nextVillagers: VillageVillagerState[] = [];

  for (const entry of state.villagers) {
    const stepped = advanceVillagerEntryTick(
      entry,
      buildingsById,
      state.dayCycle.isTired,
      state.foodWorkTicksRequired,
    );
    completedWaterThisTick += stepped.completedWater;
    completedStoneThisTick += stepped.completedStone;
    completedFoodThisTick += stepped.completedFood;
    if (stepped.constructionWorkBuildingId !== null) {
      workTicksByBuildingId.set(
        stepped.constructionWorkBuildingId,
        (workTicksByBuildingId.get(stepped.constructionWorkBuildingId) ?? 0) + 1,
      );
    }
    nextVillagers.push(stepped.entry);
  }

  let completedBuildingsThisTick = 0;
  const nextPlacedBuildings =
    workTicksByBuildingId.size === 0
      ? state.buildingPlacement.placedBuildings
      : state.buildingPlacement.placedBuildings.map((building) => {
          const addedTicks = workTicksByBuildingId.get(building.id) ?? 0;
          if (addedTicks === 0 || building.status === 'completed') {
            return building;
          }
          const nextTicks = Math.min(
            building.workTicksRequired,
            building.workTicksCompleted + addedTicks,
          );
          if (nextTicks >= building.workTicksRequired) {
            completedBuildingsThisTick += 1;
            return {
              ...building,
              status: 'completed' as const,
              workTicksCompleted: building.workTicksRequired,
            };
          }
          return {
            ...building,
            workTicksCompleted: nextTicks,
          };
        });

  // 1. Add finished water, stone, and food before dawn settles
  const waterAfterGather = state.resources.water + completedWaterThisTick;
  const stoneAfterGather = state.resources.stone + completedStoneThisTick;
  const foodAfterHarvest =
    state.resources.food + completedFoodThisTick * state.foodHarvestYield;
  const nextBuildingPlacement =
    workTicksByBuildingId.size === 0
      ? state.buildingPlacement
      : {
          ...state.buildingPlacement,
          placedBuildings: nextPlacedBuildings,
        };

  const preDawnState: VillageSimulationState = {
    ...state,
    villagers: nextVillagers,
    resources: {
      water: waterAfterGather,
      stone: stoneAfterGather,
      food: foodAfterHarvest,
    },
    completedWaterTasks: state.completedWaterTasks + completedWaterThisTick,
    completedStoneTasks: state.completedStoneTasks + completedStoneThisTick,
    completedFoodTasks: state.completedFoodTasks + completedFoodThisTick,
    completedBuildings: state.completedBuildings + completedBuildingsThisTick,
    buildingPlacement: nextBuildingPlacement,
  };
  const preDawnChapter = syncFirstChapterState(preDawnState);

  // 2. Settle dawn if the day changed
  const fullUpkeepActiveForDawn = isFullUpkeepActiveForDawn(
    preDawnChapter,
    state.dayCycle.day + 1,
  );
  const dayStep = advanceDayCycleTick(
    state.dayCycle,
    foodAfterHarvest,
    nextVillagers.length,
    waterAfterGather,
    fullUpkeepActiveForDawn,
  );

  let remainingWater = dayStep.remainingWater;
  const remainingFood = dayStep.remainingFood;

  if (!dayStep.dayCycle.isTired) {
    nextVillagers = nextVillagers.map((entry) =>
      entry.workSubTick === 0 ? entry : { ...entry, workSubTick: 0 },
    );
  }

  // 3. Let any waiting plot take water and start growing automatically
  if (remainingWater >= FOOD_ROUND_WATER_COST) {
    let anyStarted = false;
    const startedVillagers = nextVillagers.map((entry) => {
      if (
        entry.activeTask?.kind === 'tend-plot' &&
        entry.activeTask.phase === 'waiting-for-water' &&
        remainingWater >= FOOD_ROUND_WATER_COST
      ) {
        remainingWater -= FOOD_ROUND_WATER_COST;
        anyStarted = true;
        return {
          ...entry,
          activity: 'tending-plot' as const,
          workSubTick: 0 as const,
          activeTask: {
            ...entry.activeTask,
            phase: 'tending' as const,
            workTicksElapsed: 0,
            workTicksRequired: state.foodWorkTicksRequired,
          },
        };
      }
      return entry;
    });
    if (anyStarted) {
      nextVillagers = startedVillagers;
    }
  }

  const hasResourceChange =
    remainingWater !== state.resources.water ||
    stoneAfterGather !== state.resources.stone ||
    remainingFood !== state.resources.food;

  return withSyncedFirstChapter({
    ...preDawnState,
    villagers: nextVillagers,
    resources: hasResourceChange
      ? {
          water: remainingWater,
          stone: stoneAfterGather,
          food: remainingFood,
        }
      : state.resources,
    dayCycle: dayStep.dayCycle,
    firstChapter: preDawnChapter,
  });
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
