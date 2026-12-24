import {
  isInBounds,
  type CardinalDirection,
  type GridCell,
  type GridPoint,
} from '../world/iso';
import {
  getCellAt,
  createSampleMap,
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
  type VillagerState,
} from './villagerMovement';
import {
  GROWING_FIELD_KIND,
  RAIN_CISTERN_DAWN_WATER,
  RAIN_CISTERN_KIND,
  confirmCandidatePlacement,
  createInitialBuildingPlacementState,
  getPlacedBuildingAtCell,
  placeBuildingAt,
  type BuildingKind,
  type BuildingPlacementState,
  type PlacedBuilding,
  type PlacementEvaluation,
} from './buildingPlacement';
import {
  CONSTRUCTION_STONE_COST,
  DEFAULT_CONSTRUCTION_TICKS,
  getPlacedFootprintCellKeys,
  validateWalkablePathWithoutBuildings,
} from './construction';
import {
  collectReachableFromFootpath,
  findShortestReturnToLoop,
  findShortestWalkableRoute,
  isWalkableGridCell,
} from './pathfinding';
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
import {
  SECOND_CHAPTER_STEP_ORDER,
  areAllSecondChapterStepsCompleted,
  createInitialSecondChapterState,
  deriveMigratedSecondChapterState,
  deriveSecondChapterProgress,
  syncSecondChapterState,
  type SecondChapterMode,
  type SecondChapterProgressSummary,
  type SecondChapterState,
  type SecondChapterStepId,
  type SecondChapterStepProgress,
  type SecondChapterStepStatus,
} from './secondChapter';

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
  RAIN_CISTERN_DAWN_WATER,
  SECOND_CHAPTER_STEP_ORDER,
  STONE_PROP_ID,
  TIRED_WORK_DURATION_MULTIPLIER,
  areAllFirstChapterStepsCompleted,
  areAllSecondChapterStepsCompleted,
  areFirstChapterPrerequisitesCompleted,
  createInitialFirstChapterState,
  createInitialSecondChapterState,
  deriveFirstChapterProgress,
  deriveMigratedFirstChapterState,
  deriveMigratedSecondChapterState,
  deriveSecondChapterProgress,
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
  syncSecondChapterState,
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
  type SecondChapterMode,
  type SecondChapterProgressSummary,
  type SecondChapterState,
  type SecondChapterStepId,
  type SecondChapterStepProgress,
  type SecondChapterStepStatus,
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

/** Number of villagers in each arriving family. */
export const FAMILY_SIZE = 2;

/** Maximum number of new families that can move into player-built houses. */
export const MAX_ARRIVING_FAMILIES = 3;

/** Maximum village population (3 starting residents + 3 families of 2). */
export const MAX_VILLAGERS = 3 + MAX_ARRIVING_FAMILIES * FAMILY_SIZE;

/** Saved per-field water and growing progress, preserved when a farmer leaves mid-round. */
export interface FieldWorkState {
  readonly watered: boolean;
  readonly workTicksElapsed: number;
}

/** Descriptor for any usable food-growing field (original plot or completed extra field). */
export interface FoodFieldDescriptor {
  readonly id: string;
  readonly label: string;
  readonly plotCell: GridCell;
  readonly workCell: GridCell;
}

/** Record of a family that moved into a completed player-built house. */
export interface ArrivedFamilyRecord {
  readonly houseId: string;
  readonly villagerIds: readonly [string, string];
  readonly arrivedOnDay: number;
}

/** Player-facing status summary of house-driven family arrivals. */
export interface FamilyArrivalStatus {
  readonly arrivedFamilyCount: number;
  readonly maxFamilies: number;
  readonly completedPlayerHouseCount: number;
  readonly noMoreFamiliesWaiting: boolean;
  readonly waitingHouseId: string | null;
  readonly waitingHouseCount: number;
  readonly nextVillagerCount: number;
  readonly foodTargetForNextFamily: number;
  readonly waterTargetForNextFamily: number;
  readonly missingFood: number;
  readonly missingWater: number;
  readonly goalsReadyForFamilies: boolean;
  readonly statusMessage: string | null;
}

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

export interface VillageVillagerState {
  readonly id: string;
  readonly label: string;
  readonly villager: VillagerState;
  readonly homeCell: GridCell | null;
  readonly activity: VillagerActivity;
  readonly workSubTick: 0 | 1;
  readonly activeTask: VillagerTask | null;
  readonly returnState: ReturnRouteState | null;
}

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

export interface CreateVillageVillagerOptions {
  readonly id: string;
  readonly label: string;
  readonly route: readonly GridCell[];
  readonly ticksPerCell?: number;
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
  readonly fieldStates: Readonly<Record<string, FieldWorkState>>;
  readonly arrivedFamilies: readonly ArrivedFamilyRecord[];
  readonly firstChapter: FirstChapterState;
  readonly secondChapter: SecondChapterState;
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
  readonly travelTicks: number;
}

const DEFAULT_FALLBACK_MAP: SampleMap = createSampleMap();

/**
 * Authored villager group with pairwise non-overlapping walkable loops around
 * the central clearing. Work, return, and job-switch routes are found dynamically.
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

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: cell.col, row: cell.row };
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

/** Lists all usable food fields: the original growing plot followed by completed extra Growing Fields. */
export function getAllFoodFields(state: VillageSimulationState): FoodFieldDescriptor[] {
  const fields: FoodFieldDescriptor[] = [
    {
      id: state.foodPlotPropId,
      label: 'Growing Plot',
      plotCell: cloneCell(state.foodPlotCell),
      workCell: cloneCell(state.foodWorkCell),
    },
  ];
  let extraIndex = 1;
  for (const building of state.buildingPlacement.placedBuildings) {
    if (building.kind === GROWING_FIELD_KIND && building.status === 'completed') {
      extraIndex += 1;
      fields.push({
        id: building.id,
        label: `Growing Field #${extraIndex}`,
        plotCell: { col: building.footprint.col, row: building.footprint.row },
        workCell: cloneCell(building.workCell),
      });
    }
  }
  return fields;
}

/** Returns true when at least one player-built Rain Cistern is completed. */
export function hasCompletedRainCistern(
  placedBuildings: readonly PlacedBuilding[],
): boolean {
  return placedBuildings.some(
    (building) =>
      building.kind === RAIN_CISTERN_KIND && building.status === 'completed',
  );
}

/** Returns the dawn water bonus produced by completed Rain Cisterns (6 or 0). */
export function getRainCisternDawnWater(state: VillageSimulationState): number {
  return hasCompletedRainCistern(state.buildingPlacement.placedBuildings)
    ? RAIN_CISTERN_DAWN_WATER
    : 0;
}

/** Finds the field ID currently occupied by an active farmer, if any. */
export function getOccupiedFoodFieldIds(state: VillageSimulationState): Set<string> {
  const occupied = new Set<string>();
  for (const entry of state.villagers) {
    if (entry.activeTask?.kind === 'tend-plot') {
      occupied.add(entry.activeTask.targetPropId);
    }
  }
  return occupied;
}

/** Returns all completed food fields that currently have no farmer assigned. */
export function getAvailableFoodFields(
  map: SampleMap,
  state: VillageSimulationState,
): FoodFieldDescriptor[] {
  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const occupiedIds = getOccupiedFoodFieldIds(state);
  return getAllFoodFields(state).filter((field) => {
    if (occupiedIds.has(field.id)) return false;
    if (field.id === state.foodPlotPropId) {
      if (!findFoodPlotProp(map, state.foodPlotPropId)) {
        return false;
      }
      return (
        isFoodPlotAdjacentWorkCell(effectiveMap, field.plotCell, field.workCell) &&
        getPlacedBuildingAtCell(
          state.buildingPlacement.placedBuildings,
          field.workCell,
        ) === null
      );
    }
    return isFoodPlotAdjacentWorkCell(effectiveMap, field.plotCell, field.workCell);
  });
}

/** Returns all unoccupied growing-plot work cells across the original plot and completed extra fields. */
export function getAvailableFoodWorkCells(
  map: SampleMap,
  state: VillageSimulationState,
): GridCell[] {
  return getAvailableFoodFields(map, state).map((field) => cloneCell(field.workCell));
}

/** Returns true when at least one growing-plot work position is valid and unoccupied. */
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

    villagers.push({
      id: trimmedId,
      label: spec.label,
      villager,
      homeCell: null,
      activity: 'walking-route',
      workSubTick: 0,
      activeTask: null,
      returnState: null,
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
    fieldStates: {},
    arrivedFamilies: [],
    firstChapter: createInitialFirstChapterState({
      mode: options.initialChapterMode,
    }),
    secondChapter: createInitialSecondChapterState(),
  };
}

function withSyncedFirstChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  const syncedChapter = syncFirstChapterState(state);
  const intermediate: VillageSimulationState =
    syncedChapter === state.firstChapter
      ? state
      : {
          ...state,
          firstChapter: syncedChapter,
        };
  const syncedSecond = syncSecondChapterState(intermediate);
  if (syncedSecond === intermediate.secondChapter) {
    return intermediate;
  }
  return {
    ...intermediate,
    secondChapter: syncedSecond,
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

/** Skips an active second chapter ("A growing village") without affecting progress. */
export function skipSecondChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  if (state.secondChapter.mode !== 'active') {
    return state;
  }
  return {
    ...state,
    secondChapter: {
      ...state.secondChapter,
      mode: 'skipped',
      completedOnDay: null,
    },
  };
}

/** Resumes a skipped second chapter, completing immediately if all 3 goals are already met. */
export function resumeSecondChapter(
  state: VillageSimulationState,
): VillageSimulationState {
  if (state.secondChapter.mode !== 'skipped') {
    return state;
  }
  return withSyncedFirstChapter({
    ...state,
    secondChapter: {
      ...state.secondChapter,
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

/** Collects all home spots currently assigned to arriving family villagers. */
export function getAllHomeCells(state: VillageSimulationState): GridCell[] {
  const cells: GridCell[] = [];
  for (const entry of state.villagers) {
    if (entry.homeCell !== null) {
      cells.push(cloneCell(entry.homeCell));
    }
  }
  return cells;
}

/** Returns the completed Highland Houses that do not yet have a family, oldest completed first. */
export function getWaitingFamilyHouses(state: VillageSimulationState): PlacedBuilding[] {
  const housesWithFamily = new Set(state.arrivedFamilies.map((item) => item.houseId));
  return state.buildingPlacement.placedBuildings
    .filter(
      (building) =>
        building.kind === 'placeholder-structure' &&
        building.status === 'completed' &&
        !housesWithFamily.has(building.id),
    )
    .sort((a, b) => {
      const seqA = a.completedSequence ?? Number.MAX_SAFE_INTEGER;
      const seqB = b.completedSequence ?? Number.MAX_SAFE_INTEGER;
      if (seqA !== seqB) return seqA - seqB;
      return a.id.localeCompare(b.id);
    });
}

/** Returns the number of player-built Highland Houses (under construction or completed). */
export function getPlayerBuiltHouseCount(state: VillageSimulationState): number {
  return state.buildingPlacement.placedBuildings.filter(
    (building) => building.kind === 'placeholder-structure',
  ).length;
}

/**
 * Picks `count` deterministic, distinct, reachable home cells for a family moving
 * into `houseFootprint`. Prefers free cells cardinally adjacent to the house; if
 * fewer adjacent cells are free (e.g. a shut-in house from an older save), falls
 * back to the nearest distinct reachable free cells on the map.
 */
export function resolveFamilyHomeCells(
  map: SampleMap,
  state: VillageSimulationState,
  houseFootprint: {
    readonly col: number;
    readonly row: number;
    readonly cols: number;
    readonly rows: number;
  },
  count = FAMILY_SIZE,
): GridCell[] {
  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const blockedKeys = getPlacedFootprintCellKeys(
    state.buildingPlacement.placedBuildings.map((item) => item.footprint),
  );
  const reachableKeys = collectReachableFromFootpath(effectiveMap, {
    blockedCellKeys: blockedKeys,
  });

  const reservedKeys = new Set<string>(blockedKeys);
  reservedKeys.add(cellKey(state.wellCell));
  for (const c of state.wellWorkCells) reservedKeys.add(cellKey(c));
  reservedKeys.add(cellKey(state.stoneWorkCell));
  reservedKeys.add(cellKey(state.foodWorkCell));
  for (const b of state.buildingPlacement.placedBuildings) {
    if (b.status === 'under-construction' || b.kind === GROWING_FIELD_KIND) {
      reservedKeys.add(cellKey(b.workCell));
    }
  }
  for (const entry of state.villagers) {
    if (entry.homeCell !== null) {
      reservedKeys.add(cellKey(entry.homeCell));
    } else {
      for (const c of entry.villager.route) {
        reservedKeys.add(cellKey(c));
      }
    }
  }

  const chosen: GridCell[] = [];
  const chosenKeys = new Set<string>();
  const tryAdd = (cell: GridCell, allowReserved: boolean): boolean => {
    if (chosen.length >= count) return true;
    const key = cellKey(cell);
    if (chosenKeys.has(key)) return false;
    if (!isWalkableGridCell(effectiveMap, cell, blockedKeys)) return false;
    if (!reachableKeys.has(key)) return false;
    if (!allowReserved && reservedKeys.has(key)) return false;
    chosen.push(cloneCell(cell));
    chosenKeys.add(key);
    return true;
  };

  // 1. Prefer free, reachable cells directly adjacent to the house footprint (south, east, west, north)
  const adjacentCandidates: GridCell[] = [];
  const { col, row, cols, rows } = houseFootprint;
  for (let dc = 0; dc < cols; dc += 1) {
    adjacentCandidates.push({ col: col + dc, row: row + rows });
  }
  for (let dr = 0; dr < rows; dr += 1) {
    adjacentCandidates.push({ col: col + cols, row: row + dr });
  }
  for (let dr = 0; dr < rows; dr += 1) {
    adjacentCandidates.push({ col: col - 1, row: row + dr });
  }
  for (let dc = 0; dc < cols; dc += 1) {
    adjacentCandidates.push({ col: col + dc, row: row - 1 });
  }
  for (const candidate of adjacentCandidates) {
    tryAdd(candidate, false);
  }

  // 2. Fall back to nearest distinct reachable free cells by Manhattan distance to house center
  if (chosen.length < count) {
    const centerCol = col + (cols - 1) / 2;
    const centerRow = row + (rows - 1) / 2;
    const fallbackCandidates: Array<{
      readonly cell: GridCell;
      readonly dist: number;
    }> = [];
    for (const mapCell of effectiveMap.cells) {
      const key = cellKey(mapCell);
      if (!reachableKeys.has(key) || reservedKeys.has(key) || chosenKeys.has(key)) {
        continue;
      }
      const dist =
        Math.abs(mapCell.col - centerCol) + Math.abs(mapCell.row - centerRow);
      fallbackCandidates.push({ cell: { col: mapCell.col, row: mapCell.row }, dist });
    }
    fallbackCandidates.sort((a, b) => {
      if (a.dist !== b.dist) return a.dist - b.dist;
      if (a.cell.row !== b.cell.row) return a.cell.row - b.cell.row;
      return a.cell.col - b.cell.col;
    });
    for (const item of fallbackCandidates) {
      tryAdd(item.cell, false);
      if (chosen.length >= count) break;
    }
  }

  // 3. Final resort (extremely crowded map): allow any distinct reachable cell
  if (chosen.length < count) {
    const centerCol = col + (cols - 1) / 2;
    const centerRow = row + (rows - 1) / 2;
    const lastResort: Array<{ readonly cell: GridCell; readonly dist: number }> = [];
    for (const mapCell of effectiveMap.cells) {
      const key = cellKey(mapCell);
      if (!reachableKeys.has(key) || chosenKeys.has(key)) continue;
      const dist =
        Math.abs(mapCell.col - centerCol) + Math.abs(mapCell.row - centerRow);
      lastResort.push({ cell: { col: mapCell.col, row: mapCell.row }, dist });
    }
    lastResort.sort((a, b) => {
      if (a.dist !== b.dist) return a.dist - b.dist;
      if (a.cell.row !== b.cell.row) return a.cell.row - b.cell.row;
      return a.cell.col - b.cell.col;
    });
    for (const item of lastResort) {
      tryAdd(item.cell, true);
      if (chosen.length >= count) break;
    }
  }

  // 4. Absolute safety fallback if fewer than `count` reachable cells exist in total
  while (chosen.length < count) {
    chosen.push(cloneCell(chosen[0] ?? state.wellWorkCells[0] ?? { col: 7, row: 7 }));
  }

  return chosen;
}

/**
 * Formats the plain-language status for the next waiting family and what stock
 * is still needed before dawn to welcome them.
 */
export function deriveFamilyArrivalStatus(
  state: VillageSimulationState,
  cisternDawnWater = getRainCisternDawnWater(state),
): FamilyArrivalStatus {
  const arrivedFamilyCount = state.arrivedFamilies.length;
  const completedPlayerHouseCount = state.buildingPlacement.placedBuildings.filter(
    (b) => b.kind === 'placeholder-structure' && b.status === 'completed',
  ).length;
  const noMoreFamiliesWaiting =
    getPlayerBuiltHouseCount(state) >= MAX_ARRIVING_FAMILIES ||
    arrivedFamilyCount >= MAX_ARRIVING_FAMILIES;
  const waitingHouses = getWaitingFamilyHouses(state);
  const waitingHouse =
    arrivedFamilyCount < MAX_ARRIVING_FAMILIES ? (waitingHouses[0] ?? null) : null;

  const currentCount = state.villagers.length;
  const nextVillagerCount = Math.min(MAX_VILLAGERS, currentCount + FAMILY_SIZE);
  const dailyFoodNeed = getDailyFoodRequirement(
    currentCount,
    state.dayCycle.foodPerVillagerPerDay,
  );
  const dailyWaterNeed = getDailyWaterRequirement(
    currentCount,
    state.dayCycle.waterPerVillagerPerDay,
  );
  const goalsReadyForFamilies = isFullUpkeepActiveNow(
    state.firstChapter,
    state.dayCycle.day,
  );

  if (arrivedFamilyCount >= MAX_ARRIVING_FAMILIES) {
    return {
      arrivedFamilyCount,
      maxFamilies: MAX_ARRIVING_FAMILIES,
      completedPlayerHouseCount,
      noMoreFamiliesWaiting: true,
      waitingHouseId: null,
      waitingHouseCount: 0,
      nextVillagerCount: currentCount,
      foodTargetForNextFamily: 0,
      waterTargetForNextFamily: 0,
      missingFood: 0,
      missingWater: 0,
      goalsReadyForFamilies,
      statusMessage: 'All 3 families have moved in. Your village is at 9 villagers.',
    };
  }

  if (!waitingHouse) {
    return {
      arrivedFamilyCount,
      maxFamilies: MAX_ARRIVING_FAMILIES,
      completedPlayerHouseCount,
      noMoreFamiliesWaiting,
      waitingHouseId: null,
      waitingHouseCount: 0,
      nextVillagerCount,
      foodTargetForNextFamily: 0,
      waterTargetForNextFamily: 0,
      missingFood: 0,
      missingWater: 0,
      goalsReadyForFamilies,
      statusMessage: null,
    };
  }

  const foodTargetForNextFamily = dailyFoodNeed + nextVillagerCount;
  // Cistern adds water only after current villagers drink, so before dawn we must
  // always hold at least dailyWaterNeed.
  const waterTargetForNextFamily = Math.max(
    dailyWaterNeed,
    dailyWaterNeed + nextVillagerCount - cisternDawnWater,
  );

  if (!goalsReadyForFamilies) {
    return {
      arrivedFamilyCount,
      maxFamilies: MAX_ARRIVING_FAMILIES,
      completedPlayerHouseCount,
      noMoreFamiliesWaiting,
      waitingHouseId: waitingHouse.id,
      waitingHouseCount: waitingHouses.length,
      nextVillagerCount,
      foodTargetForNextFamily,
      waterTargetForNextFamily,
      missingFood: Math.max(0, foodTargetForNextFamily - state.resources.food),
      missingWater: Math.max(0, waterTargetForNextFamily - state.resources.water),
      goalsReadyForFamilies,
      statusMessage:
        'A family is ready to move in after you finish goals 1 to 6 and reach the next dawn.',
    };
  }

  const missingFood = Math.max(0, foodTargetForNextFamily - state.resources.food);
  const missingWater = Math.max(0, waterTargetForNextFamily - state.resources.water);

  let statusMessage: string;
  if (missingFood === 0 && missingWater === 0) {
    statusMessage = `A family is ready to move in at the next dawn (brings the village to ${nextVillagerCount}).`;
  } else if (missingFood > 0 && missingWater > 0) {
    statusMessage = `A family is ready to move in. Store ${missingFood} more food and ${missingWater} more water.`;
  } else if (missingFood > 0) {
    statusMessage = `A family is ready to move in. Store ${missingFood} more food.`;
  } else {
    statusMessage = `A family is ready to move in. Store ${missingWater} more water.`;
  }

  return {
    arrivedFamilyCount,
    maxFamilies: MAX_ARRIVING_FAMILIES,
    completedPlayerHouseCount,
    noMoreFamiliesWaiting,
    waitingHouseId: waitingHouse.id,
    waitingHouseCount: waitingHouses.length,
    nextVillagerCount,
    foodTargetForNextFamily,
    waterTargetForNextFamily,
    missingFood,
    missingWater,
    goalsReadyForFamilies,
    statusMessage,
  };
}

/** Creates a placement validation context that includes all dynamic villager home cells and extra fields. */
export function buildPlacementValidationContext(
  state: VillageSimulationState,
) {
  const extraFieldWorkCells: GridCell[] = [];
  const extraFieldFootprints = [];
  for (const b of state.buildingPlacement.placedBuildings) {
    if (b.kind === GROWING_FIELD_KIND && b.status === 'completed') {
      extraFieldWorkCells.push(cloneCell(b.workCell));
      extraFieldFootprints.push(b.footprint);
    }
  }
  return {
    ...state,
    homeCells: getAllHomeCells(state),
    extraFieldWorkCells,
    extraFieldFootprints,
  };
}

/** Atomically validates a site + stone cost for `kind`, deducts stone, and places an unfinished site. */
export function placeVillageBuildingAt(
  map: SampleMap,
  state: VillageSimulationState,
  origin: GridCell,
  kind: BuildingKind = 'placeholder-structure',
): VillagePlacementResult {
  const result = placeBuildingAt(
    map,
    buildPlacementValidationContext(state),
    origin,
    kind,
  );
  if (!result.ok) {
    return {
      ok: false,
      state,
      building: null,
      evaluation: result.evaluation,
      message: result.message,
    };
  }

  const nextStateBase: VillageSimulationState = {
    ...state,
    resources: {
      ...state.resources,
      stone: state.resources.stone - result.stoneDeducted,
    },
    buildingPlacement: result.placementState,
  };

  return {
    ok: true,
    state: withSyncedFirstChapter(rerouteVillagersAroundPlacedBuildings(map, nextStateBase)),
    building: result.building,
    evaluation: result.evaluation,
    message: result.message,
  };
}

/** Atomically confirms the active placement candidate + building stone cost, leaving state unchanged on failure. */
export function confirmVillageBuildingPlacement(
  map: SampleMap,
  state: VillageSimulationState,
): VillagePlacementResult {
  const result = confirmCandidatePlacement(
    map,
    buildPlacementValidationContext(state),
  );
  if (!result.ok) {
    return {
      ok: false,
      state,
      building: null,
      evaluation: result.evaluation,
      message: result.message,
    };
  }

  const nextStateBase: VillageSimulationState = {
    ...state,
    resources: {
      ...state.resources,
      stone: state.resources.stone - result.stoneDeducted,
    },
    buildingPlacement: result.placementState,
  };

  return {
    ok: true,
    state: withSyncedFirstChapter(rerouteVillagersAroundPlacedBuildings(map, nextStateBase)),
    building: result.building,
    evaluation: result.evaluation,
    message: result.message,
  };
}

type VillagerMotionAnchor =
  | { readonly kind: 'cell'; readonly cell: GridCell }
  | {
      readonly kind: 'segment';
      readonly from: GridCell;
      readonly to: GridCell;
      readonly segmentTick: number;
    };

function isTaskAtWorkSpot(task: VillagerTask): boolean {
  if (task.kind === 'tend-plot') {
    return task.phase === 'tending' || task.phase === 'waiting-for-water';
  }
  if (task.kind === 'construct-building') {
    return task.phase === 'constructing';
  }
  return task.phase === 'gathering';
}

function getVillagerMotionAnchor(entry: VillageVillagerState): VillagerMotionAnchor {
  if (entry.activeTask !== null) {
    const task = entry.activeTask;
    if (isTaskAtWorkSpot(task)) {
      return { kind: 'cell', cell: cloneCell(task.workCell) };
    }
    if (task.segmentTick === 0) {
      return { kind: 'cell', cell: cloneCell(task.route[task.routeIndex]) };
    }
    return {
      kind: 'segment',
      from: cloneCell(task.route[task.routeIndex]),
      to: cloneCell(task.route[task.routeIndex + 1]),
      segmentTick: task.segmentTick,
    };
  }

  if (entry.returnState !== null) {
    const ret = entry.returnState;
    if (ret.segmentTick === 0) {
      return { kind: 'cell', cell: cloneCell(ret.route[ret.routeIndex]) };
    }
    return {
      kind: 'segment',
      from: cloneCell(ret.route[ret.routeIndex]),
      to: cloneCell(ret.route[ret.routeIndex + 1]),
      segmentTick: ret.segmentTick,
    };
  }

  const loop = entry.villager.route;
  const idx = entry.villager.routeIndex;
  if (entry.villager.segmentTick === 0) {
    return { kind: 'cell', cell: cloneCell(loop[idx]) };
  }
  return {
    kind: 'segment',
    from: cloneCell(loop[idx]),
    to: cloneCell(loop[(idx + 1) % loop.length]),
    segmentTick: entry.villager.segmentTick,
  };
}

/**
 * Builds the shortest deterministic walkable route from a villager's exact
 * current cell or in-progress grid segment to `targetCell`, avoiding placed
 * structures with zero position jump.
 */
export function buildShortestRouteToWorkCell(
  map: SampleMap,
  entry: VillageVillagerState,
  targetCell: GridCell,
  placedFootprints: readonly {
    readonly col: number;
    readonly row: number;
    readonly cols: number;
    readonly rows: number;
  }[] = [],
): BuiltWorkRoute | null {
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  const anchor = getVillagerMotionAnchor(entry);
  const ticksPerCell = entry.villager.ticksPerCell;

  if (anchor.kind === 'cell') {
    const route = findShortestWalkableRoute(map, anchor.cell, targetCell, {
      blockedCellKeys: blockedKeys,
    });
    if (!route) {
      return null;
    }
    const validation = validateWalkablePathWithoutBuildings(map, placedFootprints, route);
    if (!validation.valid) {
      return null;
    }
    return {
      route,
      segmentTick: 0,
      travelTicks: (route.length - 1) * ticksPerCell,
    };
  }

  if (
    blockedKeys.has(cellKey(anchor.from)) ||
    blockedKeys.has(cellKey(anchor.to))
  ) {
    return null;
  }

  const forwardTail = findShortestWalkableRoute(map, anchor.to, targetCell, {
    blockedCellKeys: blockedKeys,
  });
  const backwardTail = findShortestWalkableRoute(map, anchor.from, targetCell, {
    blockedCellKeys: blockedKeys,
  });

  let best: BuiltWorkRoute | null = null;

  if (forwardTail) {
    const forwardRoute = [cloneCell(anchor.from), ...forwardTail];
    const valid = validateWalkablePathWithoutBuildings(
      map,
      placedFootprints,
      forwardRoute,
    ).valid;
    if (valid) {
      best = {
        route: forwardRoute,
        segmentTick: anchor.segmentTick,
        travelTicks:
          ticksPerCell - anchor.segmentTick + (forwardTail.length - 1) * ticksPerCell,
      };
    }
  }

  if (backwardTail) {
    const backwardRoute = [cloneCell(anchor.to), ...backwardTail];
    const valid = validateWalkablePathWithoutBuildings(
      map,
      placedFootprints,
      backwardRoute,
    ).valid;
    if (valid) {
      const backwardTicks =
        anchor.segmentTick + (backwardTail.length - 1) * ticksPerCell;
      if (!best || backwardTicks < best.travelTicks) {
        best = {
          route: backwardRoute,
          segmentTick: ticksPerCell - anchor.segmentTick,
          travelTicks: backwardTicks,
        };
      }
    }
  }

  return best;
}

function buildReturnEntryFromCurrentMotion(
  effectiveMap: SampleMap,
  placedFootprints: readonly {
    readonly col: number;
    readonly row: number;
    readonly cols: number;
    readonly rows: number;
  }[],
  entry: VillageVillagerState,
  fromWorkCell: GridCell,
  taskKind: ReturnRouteState['taskKind'],
): VillageVillagerState | null {
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  const anchor = getVillagerMotionAnchor(entry);
  const ticksPerCell = entry.villager.ticksPerCell;

  if (anchor.kind === 'cell') {
    const plan = findShortestReturnToLoop(
      effectiveMap,
      anchor.cell,
      entry.villager.route,
      { blockedCellKeys: blockedKeys },
    );
    if (!plan) {
      return null;
    }
    if (plan.route.length <= 1) {
      return resumeIdleRouteEntry(
        entry,
        plan.resumeRouteIndex,
        entry.villager.tickCount,
      );
    }
    return {
      ...entry,
      activity: 'returning-to-route',
      workSubTick: 0,
      activeTask: null,
      returnState: {
        route: plan.route,
        routeIndex: 0,
        segmentTick: 0,
        resumeRouteIndex: plan.resumeRouteIndex,
        fromWorkCell: cloneCell(fromWorkCell),
        taskKind,
      },
      villager: {
        ...entry.villager,
        position: cloneCell(plan.route[0]),
        currentCell: cloneCell(plan.route[0]),
        facing: getCardinalDirectionBetween(plan.route[0], plan.route[1]),
      },
    };
  }

  const forwardPlan = findShortestReturnToLoop(
    effectiveMap,
    anchor.to,
    entry.villager.route,
    { blockedCellKeys: blockedKeys },
  );
  const backwardPlan = findShortestReturnToLoop(
    effectiveMap,
    anchor.from,
    entry.villager.route,
    { blockedCellKeys: blockedKeys },
  );

  let chosenRoute: GridCell[] | null = null;
  let chosenSegTick = 0;
  let chosenResumeIndex = 0;
  let bestTicks = Infinity;

  if (forwardPlan) {
    const candidateRoute = [cloneCell(anchor.from), ...forwardPlan.route];
    if (
      validateWalkablePathWithoutBuildings(
        effectiveMap,
        placedFootprints,
        candidateRoute,
      ).valid
    ) {
      const ticks =
        ticksPerCell -
        anchor.segmentTick +
        (forwardPlan.route.length - 1) * ticksPerCell;
      chosenRoute = candidateRoute;
      chosenSegTick = anchor.segmentTick;
      chosenResumeIndex = forwardPlan.resumeRouteIndex;
      bestTicks = ticks;
    }
  }

  if (backwardPlan) {
    const candidateRoute = [cloneCell(anchor.to), ...backwardPlan.route];
    if (
      validateWalkablePathWithoutBuildings(
        effectiveMap,
        placedFootprints,
        candidateRoute,
      ).valid
    ) {
      const ticks =
        anchor.segmentTick + (backwardPlan.route.length - 1) * ticksPerCell;
      if (ticks < bestTicks) {
        chosenRoute = candidateRoute;
        chosenSegTick = ticksPerCell - anchor.segmentTick;
        chosenResumeIndex = backwardPlan.resumeRouteIndex;
      }
    }
  }

  if (!chosenRoute) {
    return null;
  }

  const position = interpolateSegmentPosition(
    chosenRoute[0],
    chosenRoute[1],
    chosenSegTick,
    ticksPerCell,
  );
  return {
    ...entry,
    activity: 'returning-to-route',
    workSubTick: 0,
    activeTask: null,
    returnState: {
      route: chosenRoute,
      routeIndex: 0,
      segmentTick: chosenSegTick,
      resumeRouteIndex: chosenResumeIndex,
      fromWorkCell: cloneCell(fromWorkCell),
      taskKind,
    },
    villager: {
      ...entry.villager,
      position,
      currentCell: roundToCell(position),
      facing: getCardinalDirectionBetween(chosenRoute[0], chosenRoute[1]),
    },
  };
}

function rerouteVillagersAroundPlacedBuildings(
  map: SampleMap,
  state: VillageSimulationState,
): VillageSimulationState {
  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  if (blockedKeys.size === 0) {
    return state;
  }

  const pathHitsBlocked = (path: readonly GridCell[]): boolean =>
    path.some((cell) => blockedKeys.has(cellKey(cell)));

  let anyChanged = false;
  const nextVillagers = state.villagers.map((entry) => {
    if (entry.activeTask !== null) {
      const task = entry.activeTask;
      const routeDirty = pathHitsBlocked(task.route);
      const returnDirty = pathHitsBlocked(task.returnRoute);
      if (!routeDirty && !returnDirty) {
        return entry;
      }

      let nextReturnRoute = task.returnRoute;
      let nextResumeRouteIndex = task.resumeRouteIndex;
      if (returnDirty) {
        const returnPlan = findShortestReturnToLoop(
          effectiveMap,
          task.workCell,
          entry.villager.route,
          { blockedCellKeys: blockedKeys },
        );
        if (returnPlan) {
          nextReturnRoute = returnPlan.route;
          nextResumeRouteIndex = returnPlan.resumeRouteIndex;
        }
      }

      if (!routeDirty) {
        anyChanged = true;
        return {
          ...entry,
          activeTask: {
            ...task,
            returnRoute: nextReturnRoute,
            resumeRouteIndex: nextResumeRouteIndex,
          },
        };
      }

      if (isTaskAtWorkSpot(task)) {
        anyChanged = true;
        const singleCellRoute = [cloneCell(task.workCell)];
        const nextTask: VillagerTask =
          task.kind === 'construct-building'
            ? {
                ...task,
                route: singleCellRoute,
                routeIndex: 0,
                segmentTick: 0,
                connectorStartIndexInRoute: 0,
                returnRoute: nextReturnRoute,
                resumeRouteIndex: nextResumeRouteIndex,
              }
            : {
                ...task,
                route: singleCellRoute,
                routeIndex: 0,
                segmentTick: 0,
                returnRoute: nextReturnRoute,
                resumeRouteIndex: nextResumeRouteIndex,
              };
        return {
          ...entry,
          activeTask: nextTask,
        };
      }

      const remainingSlice = task.route.slice(task.routeIndex);
      if (!pathHitsBlocked(remainingSlice)) {
        anyChanged = true;
        const trimmedRoute = remainingSlice.map(cloneCell);
        const nextTask: VillagerTask =
          task.kind === 'construct-building'
            ? {
                ...task,
                route: trimmedRoute,
                routeIndex: 0,
                connectorStartIndexInRoute: 0,
                returnRoute: nextReturnRoute,
                resumeRouteIndex: nextResumeRouteIndex,
              }
            : {
                ...task,
                route: trimmedRoute,
                routeIndex: 0,
                returnRoute: nextReturnRoute,
                resumeRouteIndex: nextResumeRouteIndex,
              };
        return {
          ...entry,
          activeTask: nextTask,
        };
      }

      const rerouted = buildShortestRouteToWorkCell(
        effectiveMap,
        entry,
        task.workCell,
        placedFootprints,
      );
      if (!rerouted) {
        return entry;
      }

      anyChanged = true;
      const from = rerouted.route[0];
      const to = rerouted.route[1] ?? rerouted.route[0];
      const position =
        rerouted.route.length >= 2
          ? interpolateSegmentPosition(
              from,
              to,
              rerouted.segmentTick,
              entry.villager.ticksPerCell,
            )
          : cloneCell(from);
      const facing =
        rerouted.route.length >= 2
          ? getCardinalDirectionBetween(from, to)
          : getCardinalDirectionBetween(task.workCell, task.targetCell);

      const nextTask: VillagerTask =
        task.kind === 'construct-building'
          ? {
              ...task,
              route: rerouted.route,
              routeIndex: 0,
              segmentTick: rerouted.segmentTick,
              connectorStartIndexInRoute: 0,
              returnRoute: nextReturnRoute,
              resumeRouteIndex: nextResumeRouteIndex,
            }
          : {
              ...task,
              route: rerouted.route,
              routeIndex: 0,
              segmentTick: rerouted.segmentTick,
              returnRoute: nextReturnRoute,
              resumeRouteIndex: nextResumeRouteIndex,
            };

      return {
        ...entry,
        villager: {
          ...entry.villager,
          position,
          currentCell: roundToCell(position),
          facing,
        },
        activeTask: nextTask,
      };
    }

    if (entry.returnState !== null) {
      const ret = entry.returnState;
      if (!pathHitsBlocked(ret.route)) {
        return entry;
      }

      const remainingSlice = ret.route.slice(ret.routeIndex);
      if (!pathHitsBlocked(remainingSlice)) {
        anyChanged = true;
        return {
          ...entry,
          returnState: {
            ...ret,
            route: remainingSlice.map(cloneCell),
            routeIndex: 0,
          },
        };
      }

      const reroutedReturn = buildReturnEntryFromCurrentMotion(
        effectiveMap,
        placedFootprints,
        entry,
        ret.fromWorkCell,
        ret.taskKind,
      );
      if (!reroutedReturn) {
        return entry;
      }
      anyChanged = true;
      return reroutedReturn;
    }

    return entry;
  });

  if (!anyChanged) {
    return state;
  }

  return {
    ...state,
    villagers: nextVillagers,
  };
}

function setFieldWorkState(
  fieldStates: Readonly<Record<string, FieldWorkState>>,
  fieldId: string,
  next: FieldWorkState | null,
): Readonly<Record<string, FieldWorkState>> {
  if (next === null || (!next.watered && next.workTicksElapsed === 0)) {
    if (!(fieldId in fieldStates)) {
      return fieldStates;
    }
    const copy: Record<string, FieldWorkState> = { ...fieldStates };
    delete copy[fieldId];
    return copy;
  }
  const existing = fieldStates[fieldId];
  if (
    existing &&
    existing.watered === next.watered &&
    existing.workTicksElapsed === next.workTicksElapsed
  ) {
    return fieldStates;
  }
  return {
    ...fieldStates,
    [fieldId]: {
      watered: next.watered,
      workTicksElapsed: next.workTicksElapsed,
    },
  };
}

function captureFieldStateIfLeaving(
  entry: VillageVillagerState,
  fieldStates: Readonly<Record<string, FieldWorkState>>,
): Readonly<Record<string, FieldWorkState>> {
  const task = entry.activeTask;
  if (!task || task.kind !== 'tend-plot') {
    return fieldStates;
  }
  if (task.phase === 'tending') {
    return setFieldWorkState(fieldStates, task.targetPropId, {
      watered: true,
      workTicksElapsed: task.workTicksElapsed,
    });
  }
  return fieldStates;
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
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);

  interface CandidateAssignment {
    readonly workCell: GridCell;
    readonly built: BuiltWorkRoute;
    readonly returnRoute: readonly GridCell[];
    readonly resumeRouteIndex: number;
  }

  let bestCandidate: CandidateAssignment | null = null;
  for (const workCell of availableWorkCells) {
    const built = buildShortestRouteToWorkCell(
      effectiveMap,
      entry,
      workCell,
      placedFootprints,
    );
    if (!built) continue;

    const returnPlan = findShortestReturnToLoop(
      effectiveMap,
      workCell,
      entry.villager.route,
      { blockedCellKeys: blockedKeys },
    );
    if (!returnPlan) continue;

    const returnValidation = validateWalkablePathWithoutBuildings(
      effectiveMap,
      placedFootprints,
      returnPlan.route,
    );
    if (!returnValidation.valid) continue;

    if (!bestCandidate || built.travelTicks < bestCandidate.built.travelTicks) {
      bestCandidate = {
        workCell,
        built,
        returnRoute: returnPlan.route,
        resumeRouteIndex: returnPlan.resumeRouteIndex,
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

  const { workCell, built, returnRoute, resumeRouteIndex } = bestCandidate;
  const updatedEntry = buildAssignedTaskEntry(entry, {
    kind: 'gather-water',
    targetPropId: state.wellPropId,
    targetCell: wellCell,
    workCell,
    built,
    returnRoute,
    resumeRouteIndex,
    workTicksRequired: state.workTicksRequired,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );
  const nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      fieldStates: nextFieldStates,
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
        readonly workCell: GridCell;
        readonly built: BuiltWorkRoute;
        readonly returnRoute: readonly GridCell[];
        readonly resumeRouteIndex: number;
        readonly workTicksRequired: number;
      }
    | {
        readonly kind: 'construct-building';
        readonly buildingId: string;
        readonly targetCell: GridCell;
        readonly workCell: GridCell;
        readonly built: BuiltWorkRoute;
        readonly returnRoute: readonly GridCell[];
        readonly resumeRouteIndex: number;
      },
): VillageVillagerState {
  const workCell = cloneCell(options.workCell);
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
        resumeRouteIndex: options.resumeRouteIndex,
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
        resumeRouteIndex: options.resumeRouteIndex,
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
        connectorStartIndexInRoute: 0,
        phase: atWorkSpot ? 'constructing' : 'moving-to-site',
        returnRoute: options.returnRoute,
        resumeRouteIndex: options.resumeRouteIndex,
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
      resumeRouteIndex: options.resumeRouteIndex,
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

  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  const built = buildShortestRouteToWorkCell(
    effectiveMap,
    entry,
    state.stoneWorkCell,
    placedFootprints,
  );
  const returnPlan = findShortestReturnToLoop(
    effectiveMap,
    state.stoneWorkCell,
    entry.villager.route,
    { blockedCellKeys: blockedKeys },
  );
  const returnValidation = returnPlan
    ? validateWalkablePathWithoutBuildings(
        effectiveMap,
        placedFootprints,
        returnPlan.route,
      )
    : { valid: false as const };
  if (!built || !returnPlan || !returnValidation.valid) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the limestone boulder work position for ${entry.label}.`,
    };
  }

  const updatedEntry = buildAssignedTaskEntry(entry, {
    kind: 'gather-stone',
    targetPropId: state.stonePropId,
    targetCell: stoneCell,
    workCell: state.stoneWorkCell,
    built,
    returnRoute: returnPlan.route,
    resumeRouteIndex: returnPlan.resumeRouteIndex,
    workTicksRequired: state.stoneWorkTicksRequired,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );
  const nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      fieldStates: nextFieldStates,
      villagers: nextVillagers,
    }),
  };
}

/** Assigns a repeatable "tend growing plot" task to the selected villager at `preferredFieldId` or the nearest reachable free field. */
export function assignTendPlotTask(
  map: SampleMap,
  state: VillageSimulationState,
  villagerId: string,
  preferredFieldId?: string,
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
  if (
    entry.activeTask?.kind === 'tend-plot' &&
    (preferredFieldId === undefined ||
      entry.activeTask.targetPropId === preferredFieldId)
  ) {
    return {
      ok: false,
      state,
      reason: 'task-already-active',
      message: `${entry.label} is already tending this growing field.`,
    };
  }

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const allFields = getAllFoodFields(state).filter(
    (field) =>
      field.id !== state.foodPlotPropId ||
      findFoodPlotProp(map, state.foodPlotPropId) !== null,
  );
  if (allFields.length === 0) {
    return {
      ok: false,
      state,
      reason: 'food-plot-not-found',
      message: 'Growing plot could not be found on the map.',
    };
  }

  const occupiedIds = getOccupiedFoodFieldIds(state);
  let candidateFields: FoodFieldDescriptor[];

  if (preferredFieldId !== undefined) {
    const chosen = allFields.find((field) => field.id === preferredFieldId);
    if (!chosen) {
      return {
        ok: false,
        state,
        reason: 'food-plot-not-found',
        message: 'Selected growing field is not finished or could not be found.',
      };
    }
    if (occupiedIds.has(chosen.id)) {
      return {
        ok: false,
        state,
        reason: 'no-available-work-cell',
        message: `${chosen.label} is already taken.`,
      };
    }
    if (
      !isFoodPlotAdjacentWorkCell(effectiveMap, chosen.plotCell, chosen.workCell) ||
      (chosen.id === state.foodPlotPropId &&
        getPlacedBuildingAtCell(
          state.buildingPlacement.placedBuildings,
          chosen.workCell,
        ) !== null)
    ) {
      return {
        ok: false,
        state,
        reason: 'invalid-work-cell',
        message: `No valid walkable work position is adjacent to ${chosen.label}.`,
      };
    }
    candidateFields = [chosen];
  } else {
    const unoccupiedFields = allFields.filter((field) => !occupiedIds.has(field.id));
    if (unoccupiedFields.length === 0) {
      return {
        ok: false,
        state,
        reason: 'no-available-work-cell',
        message:
          allFields.length > 1
            ? 'Every growing field is already taken.'
            : 'The growing-plot work position is currently occupied.',
      };
    }
    const freeFields = getAvailableFoodFields(map, state).filter((field) =>
      unoccupiedFields.some((item) => item.id === field.id),
    );
    if (freeFields.length === 0) {
      return {
        ok: false,
        state,
        reason: 'invalid-work-cell',
        message: 'No valid walkable work position is adjacent to the growing plot.',
      };
    }
    candidateFields = freeFields;
  }

  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);

  let best: {
    readonly field: FoodFieldDescriptor;
    readonly built: BuiltWorkRoute;
    readonly returnRoute: readonly GridCell[];
    readonly resumeRouteIndex: number;
  } | null = null;

  for (const field of candidateFields) {
    const built = buildShortestRouteToWorkCell(
      effectiveMap,
      entry,
      field.workCell,
      placedFootprints,
    );
    if (!built) continue;
    const returnPlan = findShortestReturnToLoop(
      effectiveMap,
      field.workCell,
      entry.villager.route,
      { blockedCellKeys: blockedKeys },
    );
    if (!returnPlan) continue;
    const returnValidation = validateWalkablePathWithoutBuildings(
      effectiveMap,
      placedFootprints,
      returnPlan.route,
    );
    if (!returnValidation.valid) continue;

    if (!best || built.travelTicks < best.built.travelTicks) {
      best = {
        field,
        built,
        returnRoute: returnPlan.route,
        resumeRouteIndex: returnPlan.resumeRouteIndex,
      };
    }
  }

  if (!best) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches an open growing field for ${entry.label}.`,
    };
  }

  let nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);
  const savedFieldState = nextFieldStates[best.field.id];

  const updatedEntryBase = buildAssignedTaskEntry(entry, {
    kind: 'tend-plot',
    targetPropId: best.field.id,
    targetCell: best.field.plotCell,
    workCell: best.field.workCell,
    built: best.built,
    returnRoute: best.returnRoute,
    resumeRouteIndex: best.resumeRouteIndex,
    workTicksRequired: state.foodWorkTicksRequired,
  });

  let updatedEntry = updatedEntryBase;
  let nextWater = state.resources.water;
  if (
    updatedEntryBase.activeTask?.kind === 'tend-plot' &&
    updatedEntryBase.activeTask.phase === 'tending'
  ) {
    if (savedFieldState?.watered) {
      updatedEntry = {
        ...updatedEntryBase,
        activity: 'tending-plot',
        workSubTick: 0,
        activeTask: {
          ...updatedEntryBase.activeTask,
          phase: 'tending',
          workTicksElapsed: savedFieldState.workTicksElapsed,
        },
      };
    } else if (nextWater >= FOOD_ROUND_WATER_COST) {
      nextWater -= FOOD_ROUND_WATER_COST;
      nextFieldStates = setFieldWorkState(nextFieldStates, best.field.id, {
        watered: true,
        workTicksElapsed: 0,
      });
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
      fieldStates: nextFieldStates,
      resources:
        nextWater === state.resources.water
          ? state.resources
          : { ...state.resources, water: nextWater },
      villagers: nextVillagers,
    }),
  };
}

function stopEntryWithRouteFinder(
  map: SampleMap,
  state: VillageSimulationState,
  entry: VillageVillagerState,
): VillageVillagerState {
  const task = entry.activeTask!;
  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const dynamicReturn = buildReturnEntryFromCurrentMotion(
    effectiveMap,
    placedFootprints,
    entry,
    task.workCell,
    task.kind,
  );
  if (dynamicReturn) {
    return dynamicReturn;
  }
  return transitionTaskToReturn(entry, task, entry.villager.tickCount);
}

/** Stops any active villager job and returns the villager cleanly to their idle route. */
export function stopVillagerTask(
  state: VillageSimulationState,
  villagerId: string,
  map: SampleMap = DEFAULT_FALLBACK_MAP,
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

  const updatedEntry = stopEntryWithRouteFinder(map, state, entry);
  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );
  const nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      fieldStates: nextFieldStates,
      villagers: nextVillagers,
    }),
  };
}

/** Stops an active growing-plot tending task and returns the villager cleanly to their idle route. */
export function stopTendPlotTask(
  state: VillageSimulationState,
  villagerId: string,
  map: SampleMap = DEFAULT_FALLBACK_MAP,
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

  const updatedEntry = stopEntryWithRouteFinder(map, state, entry);
  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );
  const nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      fieldStates: nextFieldStates,
      villagers: nextVillagers,
    }),
  };
}

/** Assigns one villager to travel to and construct an unfinished building site. */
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
          'No unfinished construction sites need a builder. Place a building site first.',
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

  const effectiveMap = resolveEffectiveFoodPlotMap(map, state);
  const placedFootprints = state.buildingPlacement.placedBuildings.map(
    (building) => building.footprint,
  );
  const blockedKeys = getPlacedFootprintCellKeys(placedFootprints);
  const built = buildShortestRouteToWorkCell(
    effectiveMap,
    entry,
    targetSite.workCell,
    placedFootprints,
  );
  const returnPlan = findShortestReturnToLoop(
    effectiveMap,
    targetSite.workCell,
    entry.villager.route,
    { blockedCellKeys: blockedKeys },
  );
  const returnValidation = returnPlan
    ? validateWalkablePathWithoutBuildings(
        effectiveMap,
        placedFootprints,
        returnPlan.route,
      )
    : { valid: false as const };
  if (!built || !returnPlan || !returnValidation.valid) {
    return {
      ok: false,
      state,
      reason: 'invalid-work-route',
      message: `No validated walkable route reaches the construction site at Col ${targetSite.footprint.col}, Row ${targetSite.footprint.row} for ${entry.label}.`,
    };
  }

  const updatedEntry = buildAssignedTaskEntry(entry, {
    kind: 'construct-building',
    buildingId: targetSite.id,
    targetCell: targetSite.workTargetCell,
    workCell: targetSite.workCell,
    built,
    returnRoute: returnPlan.route,
    resumeRouteIndex: returnPlan.resumeRouteIndex,
  });

  const nextVillagers = state.villagers.map((item, idx) =>
    idx === villagerIndex ? updatedEntry : item,
  );
  const nextFieldStates = captureFieldStateIfLeaving(entry, state.fieldStates);

  return {
    ok: true,
    state: withSyncedFirstChapter({
      ...state,
      fieldStates: nextFieldStates,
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
  const resumeFacing: CardinalDirection =
    entry.villager.route.length === 1
      ? entry.villager.facing
      : getCardinalDirectionBetween(
          resumeCell,
          entry.villager.route[(resumeRouteIndex + 1) % entry.villager.route.length],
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
  fieldStates: Readonly<Record<string, FieldWorkState>>,
): {
  readonly entry: VillageVillagerState;
  readonly completedWater: number;
  readonly completedStone: number;
  readonly completedFood: number;
  readonly completedFieldId?: string | null;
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
          ? (() => {
              const saved = fieldStates[task.targetPropId];
              if (saved?.watered) {
                return {
                  ...task,
                  routeIndex: task.route.length - 1,
                  segmentTick: 0,
                  phase: 'tending' as const,
                  workTicksElapsed: saved.workTicksElapsed,
                  workTicksRequired: foodWorkTicksRequired,
                };
              }
              return {
                ...task,
                routeIndex: task.route.length - 1,
                segmentTick: 0,
                phase: 'waiting-for-water' as const,
                workTicksElapsed: 0,
                workTicksRequired: foodWorkTicksRequired,
              };
            })()
          : {
              ...task,
              routeIndex: task.route.length - 1,
              segmentTick: 0,
              phase: 'gathering',
              workTicksElapsed: 0,
            };

        const arrivedActivity: VillagerActivity =
          nextTask.kind === 'tend-plot'
            ? nextTask.phase === 'tending'
              ? 'tending-plot'
              : 'waiting-for-water'
            : workingActivity;

        return {
          completedWater: 0,
          completedStone: 0,
          completedFood: 0,
          completedFieldId: null,
          constructionWorkBuildingId: null,
          entry: {
            ...entry,
            activity: arrivedActivity,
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
          completedFieldId: task.targetPropId,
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
  map: SampleMap = DEFAULT_FALLBACK_MAP,
): VillageSimulationState {
  const buildingsById = new Map(
    state.buildingPlacement.placedBuildings.map((building) => [building.id, building]),
  );

  let completedWaterThisTick = 0;
  let completedStoneThisTick = 0;
  let completedFoodThisTick = 0;
  let nextFieldStates = state.fieldStates;
  const workTicksByBuildingId = new Map<string, number>();
  let nextVillagers: VillageVillagerState[] = [];

  for (const entry of state.villagers) {
    const stepped = advanceVillagerEntryTick(
      entry,
      buildingsById,
      state.dayCycle.isTired,
      state.foodWorkTicksRequired,
      nextFieldStates,
    );
    completedWaterThisTick += stepped.completedWater;
    completedStoneThisTick += stepped.completedStone;
    completedFoodThisTick += stepped.completedFood;
    if (stepped.completedFieldId) {
      nextFieldStates = setFieldWorkState(nextFieldStates, stepped.completedFieldId, null);
    } else if (
      stepped.entry.activeTask?.kind === 'tend-plot' &&
      stepped.entry.activeTask.phase === 'tending'
    ) {
      nextFieldStates = setFieldWorkState(
        nextFieldStates,
        stepped.entry.activeTask.targetPropId,
        {
          watered: true,
          workTicksElapsed: stepped.entry.activeTask.workTicksElapsed,
        },
      );
    }
    if (stepped.constructionWorkBuildingId !== null) {
      workTicksByBuildingId.set(
        stepped.constructionWorkBuildingId,
        (workTicksByBuildingId.get(stepped.constructionWorkBuildingId) ?? 0) + 1,
      );
    }
    nextVillagers.push(stepped.entry);
  }

  let completedBuildingsThisTick = 0;
  let nextCompletedSequence = state.buildingPlacement.nextCompletedSequence;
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
            const assignedSeq = nextCompletedSequence;
            nextCompletedSequence += 1;
            return {
              ...building,
              status: 'completed' as const,
              workTicksCompleted: building.workTicksRequired,
              completedSequence: assignedSeq,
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
          nextCompletedSequence,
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

  // 2. Settle dawn if the day changed: eat/drink -> cistern adds water -> family arrival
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
  let nextDayCycle = dayStep.dayCycle;
  let nextArrivedFamilies = state.arrivedFamilies;

  if (
    dayStep.crossedDayBoundary &&
    nextDayCycle.lastUpkeep !== null &&
    hasCompletedRainCistern(nextPlacedBuildings)
  ) {
    remainingWater += RAIN_CISTERN_DAWN_WATER;
    nextDayCycle = {
      ...nextDayCycle,
      lastUpkeep: {
        ...nextDayCycle.lastUpkeep,
        cisternWaterAdded: RAIN_CISTERN_DAWN_WATER,
        remainingWater,
      },
    };
  }

  if (
    dayStep.crossedDayBoundary &&
    fullUpkeepActiveForDawn &&
    nextDayCycle.lastUpkeep !== null &&
    nextDayCycle.lastUpkeep.shortage === 0 &&
    nextDayCycle.lastUpkeep.waterShortage === 0 &&
    nextArrivedFamilies.length < MAX_ARRIVING_FAMILIES &&
    nextVillagers.length + FAMILY_SIZE <= MAX_VILLAGERS
  ) {
    const waitingHouses = getWaitingFamilyHouses({
      ...preDawnState,
      arrivedFamilies: nextArrivedFamilies,
    });
    const nextHouse = waitingHouses[0] ?? null;
    const newPopulation = nextVillagers.length + FAMILY_SIZE;
    if (
      nextHouse !== null &&
      remainingFood >= newPopulation &&
      remainingWater >= newPopulation
    ) {
      const effectiveMap = resolveEffectiveFoodPlotMap(map, preDawnState);
      const homeCells = resolveFamilyHomeCells(
        effectiveMap,
        {
          ...preDawnState,
          villagers: nextVillagers,
          arrivedFamilies: nextArrivedFamilies,
        },
        nextHouse.footprint,
        FAMILY_SIZE,
      );
      const firstIndex = nextVillagers.length + 1;
      const secondIndex = nextVillagers.length + 2;
      const id1 = `villager-${firstIndex}`;
      const id2 = `villager-${secondIndex}`;
      const ticksPerCell =
        nextVillagers[0]?.villager.ticksPerCell ?? DEFAULT_TICKS_PER_CELL;

      const newcomer1: VillageVillagerState = {
        id: id1,
        label: `Villager ${firstIndex}`,
        homeCell: cloneCell(homeCells[0]),
        villager: createVillagerState(effectiveMap, {
          id: id1,
          route: [homeCells[0]],
          ticksPerCell,
          allowStationary: true,
          initialFacing: 'south',
        }),
        activity: 'walking-route',
        workSubTick: 0,
        activeTask: null,
        returnState: null,
      };
      const newcomer2: VillageVillagerState = {
        id: id2,
        label: `Villager ${secondIndex}`,
        homeCell: cloneCell(homeCells[1]),
        villager: createVillagerState(effectiveMap, {
          id: id2,
          route: [homeCells[1]],
          ticksPerCell,
          allowStationary: true,
          initialFacing: 'east',
        }),
        activity: 'walking-route',
        workSubTick: 0,
        activeTask: null,
        returnState: null,
      };

      nextVillagers = [...nextVillagers, newcomer1, newcomer2];
      nextArrivedFamilies = [
        ...nextArrivedFamilies,
        {
          houseId: nextHouse.id,
          villagerIds: [id1, id2],
          arrivedOnDay: nextDayCycle.day,
        },
      ];
      nextDayCycle = {
        ...nextDayCycle,
        lastUpkeep: {
          ...nextDayCycle.lastUpkeep,
          arrivedFamilyHouseId: nextHouse.id,
          arrivedVillagerIds: [id1, id2],
        },
      };
    }
  }

  if (!nextDayCycle.isTired) {
    nextVillagers = nextVillagers.map((entry) =>
      entry.workSubTick === 0 ? entry : { ...entry, workSubTick: 0 },
    );
  }

  // 3. Let any waiting plot take water and start growing automatically (independently per field)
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
        nextFieldStates = setFieldWorkState(
          nextFieldStates,
          entry.activeTask.targetPropId,
          {
            watered: true,
            workTicksElapsed: 0,
          },
        );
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
    dayCycle: nextDayCycle,
    fieldStates: nextFieldStates,
    arrivedFamilies: nextArrivedFamilies,
    firstChapter: preDawnChapter,
  });
}

/** Advances the village simulation by a non-negative integer number of fixed ticks. */
export function advanceVillageTicks(
  state: VillageSimulationState,
  ticks: number,
  map: SampleMap = DEFAULT_FALLBACK_MAP,
): VillageSimulationState {
  if (!Number.isInteger(ticks) || ticks < 0) {
    throw new Error(`Expected a non-negative integer tick count, got ${ticks}.`);
  }

  let next = state;
  for (let i = 0; i < ticks; i += 1) {
    next = advanceVillageTick(next, map);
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
  map: SampleMap = DEFAULT_FALLBACK_MAP,
): VillageElapsedStep {
  if (!Number.isFinite(tickMs) || tickMs <= 0) {
    throw new Error(`tickMs must be a positive finite number, got ${tickMs}.`);
  }

  const safeDelta = Number.isFinite(deltaMs) ? Math.min(Math.max(0, deltaMs), maxDeltaMs) : 0;
  let remainingMs = Math.max(0, accumulatorMs) + safeDelta;
  let nextState = state;
  let ticksAdvanced = 0;

  while (remainingMs >= tickMs) {
    nextState = advanceVillageTick(nextState, map);
    remainingMs -= tickMs;
    ticksAdvanced += 1;
  }

  return {
    state: nextState,
    accumulatorMs: normalizeZero(remainingMs),
    ticksAdvanced,
  };
}
