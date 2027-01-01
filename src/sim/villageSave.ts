import {
  getFootprintAnchor,
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
  type GridPoint,
  type MapSize,
} from '../world/iso';
import {
  getCellAt,
  getPropAtCell,
  withGrowingPlotAt,
  withoutMapProp,
  type SampleMap,
} from '../world/sampleMap';
import {
  BUILDING_SPECS,
  GROWING_FIELD_KIND,
  PLACEHOLDER_BUILDING_KIND,
  RAIN_CISTERN_KIND,
  createInitialBuildingPlacementState,
  getVillagerReservedCellKeys,
  type BuildingKind,
  type PlacedBuilding,
} from './buildingPlacement';
import {
  validateWalkablePathWithoutBuildings,
  type BuildingConstructionStatus,
} from './construction';
import { findShortestWalkableRoute } from './pathfinding';
import {
  DEFAULT_TICKS_PER_CELL,
  LEGACY_DEFAULT_TICKS_PER_CELL,
  getCardinalDirectionBetween,
  interpolateSegmentPosition,
} from './villagerMovement';
import {
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_WORK_CELL,
  FAMILY_SIZE,
  FOOD_PLOT_MIGRATION_CANDIDATES,
  MAX_ARRIVING_FAMILIES,
  MAX_VILLAGERS,
  MIN_TICKS_PER_DAY,
  areAllFirstChapterStepsCompleted,
  areFirstChapterPrerequisitesCompleted,
  createVillageSimulation,
  deriveMigratedFirstChapterState,
  deriveMigratedSecondChapterState,
  findFoodPlotProp,
  getDailyFoodRequirement,
  getDailyWaterRequirement,
  getDayPhaseForTick,
  hasObservedVillagerInteraction,
  isFoodPlotAdjacentWorkCell,
  type ArrivedFamilyRecord,
  type FieldWorkState,
  type ConstructBuildingTask,
  type CreateVillageSimulationOptions,
  type DailyFoodUpkeepReport,
  type DayCycleState,
  type DayPhase,
  type FirstChapterMode,
  type FirstChapterState,
  type SecondChapterMode,
  type SecondChapterState,
  type FoodPlotPlacementCandidate,
  type GatherStoneTask,
  type GatherWaterTask,
  type ReturnRouteState,
  type TendPlotTask,
  type TendPlotTaskPhase,
  type VillageResources,
  type VillageSimulationState,
  type VillageVillagerState,
  type VillagerActivity,
  type VillagerTask,
} from './waterGathering';

export const VILLAGE_SAVE_SCHEMA_VERSION = 8 as const;

export const VILLAGE_SAVE_MAP_ID = 'sample-highland-village-16x16' as const;

export interface SavedPlacedBuildingV6 {
  readonly id: string;
  readonly kind: typeof PLACEHOLDER_BUILDING_KIND;
  readonly footprint: Footprint;
  readonly status: BuildingConstructionStatus;
  readonly stoneCost: number;
  readonly workCell: GridCell;
  readonly workTargetCell: GridCell;
  readonly workTicksCompleted: number;
  readonly workTicksRequired: number;
}

export interface SavedPlacedBuilding {
  readonly id: string;
  readonly kind: BuildingKind;
  readonly footprint: Footprint;
  readonly status: BuildingConstructionStatus;
  readonly stoneCost: number;
  readonly workCell: GridCell;
  readonly workTargetCell: GridCell;
  readonly workTicksCompleted: number;
  readonly workTicksRequired: number;
  readonly completedSequence: number | null;
}

export interface SavedGatherWaterTask {
  readonly kind: 'gather-water';
  readonly targetPropId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly phase: 'moving-to-well' | 'gathering';
  readonly workTicksElapsed: number;
  readonly workTicksRequired: number;
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export interface SavedGatherStoneTask {
  readonly kind: 'gather-stone';
  readonly targetPropId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly phase: 'moving-to-stone' | 'gathering';
  readonly workTicksElapsed: number;
  readonly workTicksRequired: number;
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export interface SavedTendPlotTask {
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

export interface SavedConstructBuildingTask {
  readonly kind: 'construct-building';
  readonly buildingId: string;
  readonly targetCell: GridCell;
  readonly workCell: GridCell;
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly connectorStartIndexInRoute: number;
  readonly phase: 'moving-to-site' | 'constructing';
  readonly returnRoute: readonly GridCell[];
  readonly resumeRouteIndex: number;
}

export type SavedVillagerTaskV1 =
  | SavedGatherWaterTask
  | SavedGatherStoneTask
  | SavedConstructBuildingTask;

export type SavedVillagerTask =
  | SavedGatherWaterTask
  | SavedGatherStoneTask
  | SavedTendPlotTask
  | SavedConstructBuildingTask;

export type VillagerActivityV1 = Exclude<
  VillagerActivity,
  'moving-to-plot' | 'tending-plot'
>;

export interface SavedReturnRouteStateV1 {
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly resumeRouteIndex: number;
  readonly fromWorkCell: GridCell;
  readonly taskKind: 'gather-water' | 'gather-stone' | 'construct-building';
}

export interface SavedReturnRouteState {
  readonly route: readonly GridCell[];
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly resumeRouteIndex: number;
  readonly fromWorkCell: GridCell;
  readonly taskKind: 'gather-water' | 'gather-stone' | 'tend-plot' | 'construct-building';
}

export interface SavedVillagerStateV1 {
  readonly id: string;
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly tickCount: number;
  readonly activity: VillagerActivityV1;
  readonly activeTask: SavedVillagerTaskV1 | null;
  readonly returnState: SavedReturnRouteStateV1 | null;
}

export interface SavedVillagerStateV5 {
  readonly id: string;
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly tickCount: number;
  readonly activity: Exclude<VillagerActivity, 'waiting-for-water'>;
  readonly activeTask: SavedVillagerTask | null;
  readonly returnState: SavedReturnRouteState | null;
}

export interface SavedVillagerStateV6 {
  readonly id: string;
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly tickCount: number;
  readonly activity: VillagerActivity;
  readonly workSubTick: 0 | 1;
  readonly activeTask: SavedVillagerTask | null;
  readonly returnState: SavedReturnRouteState | null;
}

export interface SavedVillagerState {
  readonly id: string;
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly tickCount: number;
  readonly homeCell: GridCell | null;
  readonly activity: VillagerActivity;
  readonly workSubTick: 0 | 1;
  readonly activeTask: SavedVillagerTask | null;
  readonly returnState: SavedReturnRouteState | null;
}

export interface VillageSaveV1 {
  readonly schemaVersion: 1;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: {
    readonly water: number;
    readonly stone: number;
  };
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerStateV1[];
}

export interface SavedFoodPlotPlacement {
  readonly cell: GridCell;
  readonly workCell: GridCell;
}

export interface SavedDailyFoodUpkeepReportV5 {
  readonly day: number;
  readonly required: number;
  readonly consumed: number;
  readonly shortage: number;
  readonly remainingFood: number;
}

export interface SavedDailyFoodUpkeepReportV6 {
  readonly day: number;
  readonly required: number;
  readonly consumed: number;
  readonly shortage: number;
  readonly remainingFood: number;
  readonly waterRequired: number;
  readonly waterConsumed: number;
  readonly waterShortage: number;
  readonly remainingWater: number;
}

export interface SavedDailyFoodUpkeepReport {
  readonly day: number;
  readonly villagersFed: number;
  readonly required: number;
  readonly consumed: number;
  readonly shortage: number;
  readonly remainingFood: number;
  readonly waterRequired: number;
  readonly waterConsumed: number;
  readonly waterShortage: number;
  readonly cisternWaterAdded: number;
  readonly remainingWater: number;
  readonly arrivedFamilyHouseId: string | null;
  readonly arrivedVillagerIds: readonly string[];
}

export interface SavedDayCycleStateV6 {
  readonly day: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly isTired: boolean;
  readonly lastUpkeep: SavedDailyFoodUpkeepReportV6 | null;
}

export interface SavedDayCycleStateV5 {
  readonly day: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly lastUpkeep: SavedDailyFoodUpkeepReportV5 | null;
}

export interface SavedDayCycleState {
  readonly day: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly isTired: boolean;
  readonly lastUpkeep: SavedDailyFoodUpkeepReport | null;
}

export interface SavedFirstChapterStateV4 {
  readonly mode: FirstChapterMode;
  readonly villagerSelected: boolean;
  readonly completedOnDay: number | null;
}

export interface SavedFirstChapterState {
  readonly mode: FirstChapterMode;
  readonly villagerSelected: boolean;
  readonly completedOnDay: number | null;
  readonly prerequisitesMetOnDay: number | null;
}

export interface VillageSaveV2 {
  readonly schemaVersion: 2;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerStateV5[];
}

export interface VillageSaveV3 {
  readonly schemaVersion: 3;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleStateV5;
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerStateV5[];
}

export interface VillageSaveV4 {
  readonly schemaVersion: 4;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleStateV5;
  readonly firstChapter: SavedFirstChapterStateV4;
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerStateV5[];
}

export interface VillageSaveV5 {
  readonly schemaVersion: 5;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleStateV5;
  readonly firstChapter: SavedFirstChapterState;
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerStateV5[];
}

export interface VillageSaveV6 {
  readonly schemaVersion: 6;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleStateV6;
  readonly firstChapter: SavedFirstChapterState;
  readonly placedBuildings: readonly SavedPlacedBuildingV6[];
  readonly villagers: readonly SavedVillagerStateV6[];
}

export interface SavedArrivedFamily {
  readonly houseId: string;
  readonly villagerIds: readonly [string, string];
  readonly arrivedOnDay: number;
}

export interface SavedSecondChapterState {
  readonly mode: SecondChapterMode;
  readonly completedOnDay: number | null;
  readonly sustainedNineAtDawn: boolean;
}

export interface VillageSaveV7 {
  readonly schemaVersion: 7;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly nextCompletedSequence: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleState;
  readonly firstChapter: SavedFirstChapterState;
  readonly secondChapter?: SavedSecondChapterState;
  readonly fieldStates: Readonly<Record<string, FieldWorkState>>;
  readonly arrivedFamilies: readonly SavedArrivedFamily[];
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerState[];
}

export interface VillageSaveV8 {
  readonly schemaVersion: typeof VILLAGE_SAVE_SCHEMA_VERSION;
  readonly savedAt: string;
  readonly mapId: typeof VILLAGE_SAVE_MAP_ID;
  readonly mapSize: MapSize;
  readonly resources: VillageResources;
  readonly completedWaterTasks: number;
  readonly completedStoneTasks: number;
  readonly completedFoodTasks: number;
  readonly completedBuildings: number;
  readonly nextBuildingNumber: number;
  readonly nextCompletedSequence: number;
  readonly foodPlot?: SavedFoodPlotPlacement;
  readonly dayCycle: SavedDayCycleState;
  readonly firstChapter: SavedFirstChapterState;
  readonly secondChapter?: SavedSecondChapterState;
  readonly fieldStates: Readonly<Record<string, FieldWorkState>>;
  readonly arrivedFamilies: readonly SavedArrivedFamily[];
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerState[];
}

export type VillageSave = VillageSaveV8;

export interface VillageSaveSummary {
  readonly schemaVersion: typeof VILLAGE_SAVE_SCHEMA_VERSION;
  readonly savedAt: string;
  readonly water: number;
  readonly stone: number;
  readonly food: number;
  readonly villagerCount: number;
  readonly day: number;
  readonly dayPhase: DayPhase;
  readonly isTired: boolean;
  readonly chapterMode: FirstChapterMode;
  readonly unfinishedSiteCount: number;
  readonly completedBuildingCount: number;
}

export type SaveValidationIssueCode =
  | 'invalid-root'
  | 'unsupported-version'
  | 'incompatible-map'
  | 'invalid-timestamp'
  | 'invalid-resources'
  | 'invalid-counters'
  | 'invalid-day-cycle'
  | 'invalid-chapter'
  | 'invalid-buildings'
  | 'invalid-villagers'
  | 'inconsistent-state';

export type VillageSaveParseResult =
  | {
      readonly ok: true;
      readonly save: VillageSaveV8;
      readonly state: VillageSimulationState;
      readonly migratedFromVersion: 1 | 2 | 3 | 4 | 5 | 6 | 7 | null;
    }
  | {
      readonly ok: false;
      readonly code: SaveValidationIssueCode;
      readonly message: string;
    };

const VALID_V1_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set<VillagerActivity>([
  'walking-route',
  'moving-to-well',
  'gathering-water',
  'moving-to-stone',
  'gathering-stone',
  'moving-to-site',
  'constructing',
  'returning-to-route',
]);

const VALID_V5_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set<VillagerActivity>([
  ...VALID_V1_ACTIVITIES,
  'moving-to-plot',
  'tending-plot',
]);

const VALID_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set<VillagerActivity>([
  ...VALID_V5_ACTIVITIES,
  'waiting-for-water',
]);

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function cloneCell(cell: GridCell): GridCell {
  return { col: normalizeZero(cell.col), row: normalizeZero(cell.row) };
}

function cellsEqual(a: GridCell, b: GridCell): boolean {
  return a.col === b.col && a.row === b.row;
}

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function roundToCell(position: GridPoint): GridCell {
  return {
    col: normalizeZero(Math.round(position.col)),
    row: normalizeZero(Math.round(position.row)),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function parseGridCell(value: unknown): GridCell | null {
  if (!isPlainObject(value)) return null;
  if (
    typeof value.col !== 'number' ||
    typeof value.row !== 'number' ||
    !Number.isInteger(value.col) ||
    !Number.isInteger(value.row)
  ) {
    return null;
  }
  return {
    col: normalizeZero(value.col),
    row: normalizeZero(value.row),
  };
}

function parseCellArray(value: unknown, minLength: number): GridCell[] | null {
  if (!Array.isArray(value) || value.length < minLength) {
    return null;
  }
  const result: GridCell[] = [];
  for (const item of value) {
    const cell = parseGridCell(item);
    if (!cell) return null;
    result.push(cell);
  }
  return result;
}

function cloneTask(task: VillagerTask): SavedVillagerTask {
  if (task.kind === 'construct-building') {
    return {
      kind: 'construct-building',
      buildingId: task.buildingId,
      targetCell: cloneCell(task.targetCell),
      workCell: cloneCell(task.workCell),
      route: task.route.map(cloneCell),
      routeIndex: task.routeIndex,
      segmentTick: task.segmentTick,
      connectorStartIndexInRoute: task.connectorStartIndexInRoute,
      phase: task.phase,
      returnRoute: task.returnRoute.map(cloneCell),
      resumeRouteIndex: task.resumeRouteIndex,
    };
  }
  if (task.kind === 'gather-water') {
    return {
      kind: 'gather-water',
      targetPropId: task.targetPropId,
      targetCell: cloneCell(task.targetCell),
      workCell: cloneCell(task.workCell),
      route: task.route.map(cloneCell),
      routeIndex: task.routeIndex,
      segmentTick: task.segmentTick,
      phase: task.phase,
      workTicksElapsed: task.workTicksElapsed,
      workTicksRequired: task.workTicksRequired,
      returnRoute: task.returnRoute.map(cloneCell),
      resumeRouteIndex: task.resumeRouteIndex,
    };
  }
  if (task.kind === 'tend-plot') {
    return {
      kind: 'tend-plot',
      targetPropId: task.targetPropId,
      targetCell: cloneCell(task.targetCell),
      workCell: cloneCell(task.workCell),
      route: task.route.map(cloneCell),
      routeIndex: task.routeIndex,
      segmentTick: task.segmentTick,
      phase: task.phase,
      workTicksElapsed: task.workTicksElapsed,
      workTicksRequired: task.workTicksRequired,
      returnRoute: task.returnRoute.map(cloneCell),
      resumeRouteIndex: task.resumeRouteIndex,
    };
  }
  return {
    kind: 'gather-stone',
    targetPropId: task.targetPropId,
    targetCell: cloneCell(task.targetCell),
    workCell: cloneCell(task.workCell),
    route: task.route.map(cloneCell),
    routeIndex: task.routeIndex,
    segmentTick: task.segmentTick,
    phase: task.phase,
    workTicksElapsed: task.workTicksElapsed,
    workTicksRequired: task.workTicksRequired,
    returnRoute: task.returnRoute.map(cloneCell),
    resumeRouteIndex: task.resumeRouteIndex,
  };
}

function cloneReturnState(returnState: ReturnRouteState): SavedReturnRouteState {
  return {
    route: returnState.route.map(cloneCell),
    routeIndex: returnState.routeIndex,
    segmentTick: returnState.segmentTick,
    resumeRouteIndex: returnState.resumeRouteIndex,
    fromWorkCell: cloneCell(returnState.fromWorkCell),
    taskKind: returnState.taskKind,
  };
}

function isCellInFootprint(cell: GridCell, footprint: Footprint): boolean {
  return (
    cell.col >= footprint.col &&
    cell.col < footprint.col + footprint.cols &&
    cell.row >= footprint.row &&
    cell.row < footprint.row + footprint.rows
  );
}

function fail(
  code: SaveValidationIssueCode,
  message: string,
): VillageSaveParseResult {
  return { ok: false, code, message };
}

/**
 * Converts a validated legacy segment tick from its original pace into the
 * target pace, preserving fractional progress with nearest-tick rounding.
 */
function migrateLegacySegmentTick(
  rawSegmentTick: number,
  sourceTicksPerCell: number,
  targetTicksPerCell: number,
): number {
  if (sourceTicksPerCell === targetTicksPerCell || rawSegmentTick === 0) {
    return normalizeZero(rawSegmentTick);
  }
  const scaled = Math.round((rawSegmentTick * targetTicksPerCell) / sourceTicksPerCell);
  return normalizeZero(Math.min(targetTicksPerCell - 1, Math.max(0, scaled)));
}

/** Serializes durable village simulation state into a versioned JSON-safe save payload. */
export function serializeVillageSimulation(
  map: SampleMap,
  state: VillageSimulationState,
  savedAt = new Date().toISOString(),
): VillageSaveV8 {
  const defaultPlotProp = findFoodPlotProp(map, state.foodPlotPropId);
  const defaultPlotCell = defaultPlotProp
    ? { col: defaultPlotProp.footprint.col, row: defaultPlotProp.footprint.row }
    : DEFAULT_FOOD_PLOT_CELL;
  const isDefaultFoodPlot =
    cellsEqual(state.foodPlotCell, defaultPlotCell) &&
    cellsEqual(state.foodWorkCell, DEFAULT_FOOD_WORK_CELL);

  return {
    schemaVersion: VILLAGE_SAVE_SCHEMA_VERSION,
    savedAt,
    mapId: VILLAGE_SAVE_MAP_ID,
    mapSize: {
      cols: map.size.cols,
      rows: map.size.rows,
    },
    resources: {
      water: state.resources.water,
      stone: state.resources.stone,
      food: state.resources.food,
    },
    completedWaterTasks: state.completedWaterTasks,
    completedStoneTasks: state.completedStoneTasks,
    completedFoodTasks: state.completedFoodTasks,
    completedBuildings: state.completedBuildings,
    nextBuildingNumber: state.buildingPlacement.nextBuildingNumber,
    nextCompletedSequence: state.buildingPlacement.nextCompletedSequence,
    ...(isDefaultFoodPlot
      ? {}
      : {
          foodPlot: {
            cell: cloneCell(state.foodPlotCell),
            workCell: cloneCell(state.foodWorkCell),
          },
        }),
    dayCycle: {
      day: state.dayCycle.day,
      tickInDay: state.dayCycle.tickInDay,
      ticksPerDay: state.dayCycle.ticksPerDay,
      isTired: state.dayCycle.isTired,
      lastUpkeep: state.dayCycle.lastUpkeep
        ? {
            ...state.dayCycle.lastUpkeep,
            arrivedVillagerIds: [...state.dayCycle.lastUpkeep.arrivedVillagerIds],
          }
        : null,
    },
    firstChapter: {
      mode: state.firstChapter.mode,
      villagerSelected: state.firstChapter.villagerSelected,
      completedOnDay: state.firstChapter.completedOnDay,
      prerequisitesMetOnDay: state.firstChapter.prerequisitesMetOnDay,
    },
    secondChapter: {
      mode: state.secondChapter.mode,
      completedOnDay: state.secondChapter.completedOnDay,
      sustainedNineAtDawn: state.secondChapter.sustainedNineAtDawn,
    },
    arrivedFamilies: state.arrivedFamilies.map((item) => ({
      houseId: item.houseId,
      villagerIds: [item.villagerIds[0], item.villagerIds[1]],
      arrivedOnDay: item.arrivedOnDay,
    })),
    fieldStates: Object.fromEntries(
      Object.entries(state.fieldStates).map(([k, v]) => [
        k,
        { watered: v.watered, workTicksElapsed: v.workTicksElapsed },
      ]),
    ),
    placedBuildings: state.buildingPlacement.placedBuildings.map((building) => ({
      id: building.id,
      kind: building.kind,
      footprint: {
        col: building.footprint.col,
        row: building.footprint.row,
        cols: building.footprint.cols,
        rows: building.footprint.rows,
      },
      status: building.status,
      stoneCost: building.stoneCost,
      workCell: cloneCell(building.workCell),
      workTargetCell: cloneCell(building.workTargetCell),
      workTicksCompleted: building.workTicksCompleted,
      workTicksRequired: building.workTicksRequired,
      completedSequence: building.completedSequence,
    })),
    villagers: state.villagers.map((entry) => ({
      id: entry.id,
      routeIndex: entry.villager.routeIndex,
      segmentTick: entry.villager.segmentTick,
      tickCount: entry.villager.tickCount,
      homeCell: entry.homeCell ? cloneCell(entry.homeCell) : null,
      activity: entry.activity,
      workSubTick: entry.workSubTick,
      activeTask: entry.activeTask ? cloneTask(entry.activeTask) : null,
      returnState: entry.returnState ? cloneReturnState(entry.returnState) : null,
    })),
  };
}

/** Summarizes a validated save record for UI availability and confirmation displays. */
export function summarizeVillageSave(save: VillageSaveV8): VillageSaveSummary {
  let unfinishedSiteCount = 0;
  let completedBuildingCount = 0;

  for (const building of save.placedBuildings) {
    if (building.status === 'completed') {
      completedBuildingCount += 1;
    } else {
      unfinishedSiteCount += 1;
    }
  }

  return {
    schemaVersion: save.schemaVersion,
    savedAt: save.savedAt,
    water: save.resources.water,
    stone: save.resources.stone,
    food: save.resources.food,
    villagerCount: save.villagers.length,
    day: save.dayCycle.day,
    dayPhase: getDayPhaseForTick(save.dayCycle.tickInDay, save.dayCycle.ticksPerDay),
    isTired: save.dayCycle.isTired,
    chapterMode: save.firstChapter.mode,
    unfinishedSiteCount,
    completedBuildingCount,
  };
}

/**
 * Validates an untrusted save payload against schema v8 (or migrates schema v1–v7,
 * rescaling legacy 35-tick segment progress once into the current 47-tick default)
 * and map invariants before hydrating state.
 */
export function validateAndHydrateVillageSave(
  map: SampleMap,
  raw: unknown,
  options: CreateVillageSimulationOptions = {},
): VillageSaveParseResult {
  if (!isPlainObject(raw)) {
    return fail(
      'invalid-root',
      'Saved village data is malformed and could not be loaded. Your current session was left unchanged.',
    );
  }

  if (
    raw.schemaVersion !== 1 &&
    raw.schemaVersion !== 2 &&
    raw.schemaVersion !== 3 &&
    raw.schemaVersion !== 4 &&
    raw.schemaVersion !== 5 &&
    raw.schemaVersion !== 6 &&
    raw.schemaVersion !== 7 &&
    raw.schemaVersion !== VILLAGE_SAVE_SCHEMA_VERSION
  ) {
    const versionDetail =
      typeof raw.schemaVersion === 'number' || typeof raw.schemaVersion === 'string'
        ? ` (found version ${String(raw.schemaVersion)}, expected version ${VILLAGE_SAVE_SCHEMA_VERSION})`
        : '';
    return fail(
      'unsupported-version',
      `Saved village data uses an unsupported save format${versionDetail}. Your current session was left unchanged.`,
    );
  }
  const sourceVersion: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 = raw.schemaVersion;

  if (raw.mapId !== VILLAGE_SAVE_MAP_ID || !isPlainObject(raw.mapSize)) {
    return fail(
      'incompatible-map',
      'Saved village data does not match this highland village map. Your current session was left unchanged.',
    );
  }

  if (
    raw.mapSize.cols !== map.size.cols ||
    raw.mapSize.rows !== map.size.rows
  ) {
    return fail(
      'incompatible-map',
      'Saved village map dimensions do not match the current map. Your current session was left unchanged.',
    );
  }

  if (
    typeof raw.savedAt !== 'string' ||
    raw.savedAt.trim().length === 0 ||
    !Number.isFinite(Date.parse(raw.savedAt))
  ) {
    return fail(
      'invalid-timestamp',
      'Saved village timestamp is invalid. Your current session was left unchanged.',
    );
  }
  const savedAt = raw.savedAt;

  if (
    !isPlainObject(raw.resources) ||
    !isNonNegativeInt(raw.resources.water) ||
    !isNonNegativeInt(raw.resources.stone)
  ) {
    return fail(
      'invalid-resources',
      'Saved village resource counts are invalid. Your current session was left unchanged.',
    );
  }

  if (sourceVersion === 1 && raw.resources.food !== undefined) {
    return fail(
      'invalid-resources',
      'Saved village resource counts are invalid for save version 1. Your current session was left unchanged.',
    );
  }
  if (sourceVersion >= 2 && !isNonNegativeInt(raw.resources.food)) {
    return fail(
      'invalid-resources',
      'Saved village resource counts are invalid. Your current session was left unchanged.',
    );
  }

  const resources: VillageResources = {
    water: normalizeZero(raw.resources.water),
    stone: normalizeZero(raw.resources.stone),
    food: sourceVersion >= 2 ? normalizeZero(raw.resources.food as number) : 0,
  };

  if (
    !isNonNegativeInt(raw.completedWaterTasks) ||
    !isNonNegativeInt(raw.completedStoneTasks) ||
    !isNonNegativeInt(raw.completedBuildings) ||
    !isPositiveInt(raw.nextBuildingNumber)
  ) {
    return fail(
      'invalid-counters',
      'Saved village progress counters are invalid. Your current session was left unchanged.',
    );
  }

  if (sourceVersion === 1 && raw.completedFoodTasks !== undefined) {
    return fail(
      'invalid-counters',
      'Saved village progress counters are invalid for save version 1. Your current session was left unchanged.',
    );
  }
  if (sourceVersion >= 2 && !isNonNegativeInt(raw.completedFoodTasks)) {
    return fail(
      'invalid-counters',
      'Saved village progress counters are invalid. Your current session was left unchanged.',
    );
  }

  const completedWaterTasks = normalizeZero(raw.completedWaterTasks);
  const completedStoneTasks = normalizeZero(raw.completedStoneTasks);
  const completedFoodTasks =
    sourceVersion >= 2 ? normalizeZero(raw.completedFoodTasks as number) : 0;
  const completedBuildings = normalizeZero(raw.completedBuildings);
  const nextBuildingNumber = normalizeZero(raw.nextBuildingNumber);

  if (!Array.isArray(raw.placedBuildings)) {
    return fail(
      'invalid-buildings',
      'Saved building records are malformed. Your current session was left unchanged.',
    );
  }

  const baseline = createVillageSimulation(map, options);

  // Parse arrived families early (v7 only) so day-cycle & villager count checks know expected population.
  const arrivedFamilies: ArrivedFamilyRecord[] = [];
  if (sourceVersion < 7) {
    if (raw.arrivedFamilies !== undefined) {
      return fail(
        'invalid-villagers',
        `Saved arrivedFamilies is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
      );
    }
  } else {
    if (!Array.isArray(raw.arrivedFamilies)) {
      return fail(
        'invalid-villagers',
        'Saved family arrival records are malformed. Your current session was left unchanged.',
      );
    }
    if (raw.arrivedFamilies.length > MAX_ARRIVING_FAMILIES) {
      return fail(
        'invalid-villagers',
        'Saved data contains more arrived families than allowed. Your current session was left unchanged.',
      );
    }
    const seenHouseIds = new Set<string>();
    const seenMemberIds = new Set<string>();
    for (let familyIndex = 0; familyIndex < raw.arrivedFamilies.length; familyIndex += 1) {
      const rawFam = raw.arrivedFamilies[familyIndex];
      if (
        !isPlainObject(rawFam) ||
        typeof rawFam.houseId !== 'string' ||
        rawFam.houseId.trim().length === 0 ||
        !Array.isArray(rawFam.villagerIds) ||
        rawFam.villagerIds.length !== FAMILY_SIZE ||
        typeof rawFam.villagerIds[0] !== 'string' ||
        typeof rawFam.villagerIds[1] !== 'string' ||
        !isPositiveInt(rawFam.arrivedOnDay)
      ) {
        return fail(
          'invalid-villagers',
          'Saved family arrival entry is malformed. Your current session was left unchanged.',
        );
      }
      const [id1, id2] = rawFam.villagerIds;
      const firstExpectedNumber =
        baseline.villagers.length + 1 + familyIndex * FAMILY_SIZE;
      const expectedId1 = `villager-${firstExpectedNumber}`;
      const expectedId2 = `villager-${firstExpectedNumber + 1}`;
      if (id1 !== expectedId1 || id2 !== expectedId2) {
        return fail(
          'inconsistent-state',
          `Saved family arrival #${familyIndex + 1} must use villager ids "${expectedId1}" and "${expectedId2}" in order. Your current session was left unchanged.`,
        );
      }
      if (
        seenHouseIds.has(rawFam.houseId) ||
        id1 === id2 ||
        seenMemberIds.has(id1) ||
        seenMemberIds.has(id2)
      ) {
        return fail(
          'inconsistent-state',
          'Saved family arrival records contain duplicate houses or villagers. Your current session was left unchanged.',
        );
      }
      seenHouseIds.add(rawFam.houseId);
      seenMemberIds.add(id1);
      seenMemberIds.add(id2);
      arrivedFamilies.push({
        houseId: rawFam.houseId,
        villagerIds: [id1, id2],
        arrivedOnDay: normalizeZero(rawFam.arrivedOnDay),
      });
    }
  }
  const expectedVillagerCount =
    baseline.villagers.length + arrivedFamilies.length * FAMILY_SIZE;
  if (expectedVillagerCount > MAX_VILLAGERS) {
    return fail(
      'inconsistent-state',
      'Saved village population exceeds maximum allowed villagers. Your current session was left unchanged.',
    );
  }

  let hydratedDayCycle: DayCycleState = baseline.dayCycle;
  if (sourceVersion < 3) {
    if (raw.dayCycle !== undefined) {
      return fail(
        'invalid-day-cycle',
        `Saved village day-cycle data is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
      );
    }
  } else {
    if (!isPlainObject(raw.dayCycle)) {
      return fail(
        'invalid-day-cycle',
        'Saved village day-cycle state is malformed. Your current session was left unchanged.',
      );
    }
    const rawDayCycle = raw.dayCycle;
    if (
      !isPositiveInt(rawDayCycle.day) ||
      !isNonNegativeInt(rawDayCycle.tickInDay) ||
      !isPositiveInt(rawDayCycle.ticksPerDay) ||
      rawDayCycle.ticksPerDay < MIN_TICKS_PER_DAY ||
      rawDayCycle.tickInDay >= rawDayCycle.ticksPerDay
    ) {
      return fail(
        'invalid-day-cycle',
        'Saved village day or tick progress is invalid. Your current session was left unchanged.',
      );
    }

    const day = normalizeZero(rawDayCycle.day);
    const tickInDay = normalizeZero(rawDayCycle.tickInDay);
    const ticksPerDay = normalizeZero(rawDayCycle.ticksPerDay);

    let isTired = false;
    if (sourceVersion < 6) {
      if (rawDayCycle.isTired !== undefined) {
        return fail(
          'invalid-day-cycle',
          `Saved tiredness flag is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
        );
      }
    } else {
      if (typeof rawDayCycle.isTired !== 'boolean') {
        return fail(
          'invalid-day-cycle',
          'Saved village tiredness flag is invalid. Your current session was left unchanged.',
        );
      }
      isTired = rawDayCycle.isTired;
    }

    let lastUpkeep: DailyFoodUpkeepReport | null = null;
    if (day === 1) {
      if (rawDayCycle.lastUpkeep !== null) {
        return fail(
          'invalid-day-cycle',
          'Saved Day 1 state cannot include prior daily upkeep data. Your current session was left unchanged.',
        );
      }
      if (isTired) {
        return fail(
          'invalid-day-cycle',
          'Saved Day 1 state cannot start tired before the first dawn. Your current session was left unchanged.',
        );
      }
    } else {
      if (!isPlainObject(rawDayCycle.lastUpkeep)) {
        return fail(
          'invalid-day-cycle',
          'Saved village daily upkeep report is missing or malformed. Your current session was left unchanged.',
        );
      }
      const lu = rawDayCycle.lastUpkeep;
      let villagersFed = baseline.villagers.length;
      if (sourceVersion >= 7) {
        if (
          !isPositiveInt(lu.villagersFed) ||
          lu.villagersFed < baseline.villagers.length ||
          lu.villagersFed > expectedVillagerCount
        ) {
          return fail(
            'invalid-day-cycle',
            'Saved daily upkeep villager count is invalid. Your current session was left unchanged.',
          );
        }
        villagersFed = normalizeZero(lu.villagersFed);
      }
      const expectedDailyRequired = getDailyFoodRequirement(
        villagersFed,
        baseline.dayCycle.foodPerVillagerPerDay,
      );
      if (
        !isPositiveInt(lu.day) ||
        lu.day !== day ||
        !isNonNegativeInt(lu.required) ||
        !isNonNegativeInt(lu.consumed) ||
        !isNonNegativeInt(lu.shortage) ||
        !isNonNegativeInt(lu.remainingFood) ||
        lu.required !== expectedDailyRequired ||
        lu.consumed > expectedDailyRequired ||
        lu.consumed + lu.shortage !== expectedDailyRequired ||
        (lu.shortage > 0 && lu.remainingFood !== 0) ||
        resources.food < lu.remainingFood ||
        (tickInDay === 0 && resources.food !== lu.remainingFood)
      ) {
        return fail(
          'invalid-day-cycle',
          'Saved village daily upkeep report is invalid. Your current session was left unchanged.',
        );
      }

      let waterRequired = 0;
      let waterConsumed = 0;
      let waterShortage = 0;
      let cisternWaterAdded = 0;
      let remainingWater = resources.water;
      let arrivedFamilyHouseId: string | null = null;
      let arrivedVillagerIds: string[] = [];

      if (sourceVersion < 6) {
        if (
          lu.waterRequired !== undefined ||
          lu.waterConsumed !== undefined ||
          lu.waterShortage !== undefined ||
          lu.remainingWater !== undefined
        ) {
          return fail(
            'invalid-day-cycle',
            `Saved water upkeep data is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
          );
        }
      } else {
        const expectedDailyWaterRequired = getDailyWaterRequirement(
          villagersFed,
          baseline.dayCycle.waterPerVillagerPerDay,
        );
        if (sourceVersion >= 7) {
          if (!isNonNegativeInt(lu.cisternWaterAdded)) {
            return fail(
              'invalid-day-cycle',
              'Saved cistern water amount is invalid. Your current session was left unchanged.',
            );
          }
          cisternWaterAdded = normalizeZero(lu.cisternWaterAdded);
          if (
            lu.arrivedFamilyHouseId !== null &&
            typeof lu.arrivedFamilyHouseId !== 'string'
          ) {
            return fail(
              'invalid-day-cycle',
              'Saved arriving family house id is invalid. Your current session was left unchanged.',
            );
          }
          if (!Array.isArray(lu.arrivedVillagerIds)) {
            return fail(
              'invalid-day-cycle',
              'Saved arriving family villagers list is invalid. Your current session was left unchanged.',
            );
          }
          arrivedFamilyHouseId = lu.arrivedFamilyHouseId;
          arrivedVillagerIds = lu.arrivedVillagerIds.filter(
            (id): id is string => typeof id === 'string',
          );
          if (arrivedVillagerIds.length !== lu.arrivedVillagerIds.length) {
            return fail(
              'invalid-day-cycle',
              'Saved arriving family villagers list contains invalid ids. Your current session was left unchanged.',
            );
          }
          if (
            (arrivedFamilyHouseId === null) !== (arrivedVillagerIds.length === 0)
          ) {
            return fail(
              'invalid-day-cycle',
              'Saved arriving family report fields are inconsistent. Your current session was left unchanged.',
            );
          }
        }
        if (
          !isNonNegativeInt(lu.waterRequired) ||
          !isNonNegativeInt(lu.waterConsumed) ||
          !isNonNegativeInt(lu.waterShortage) ||
          !isNonNegativeInt(lu.remainingWater) ||
          (lu.waterRequired !== 0 && lu.waterRequired !== expectedDailyWaterRequired) ||
          lu.waterConsumed > lu.waterRequired ||
          lu.waterConsumed + lu.waterShortage !== lu.waterRequired ||
          (lu.waterShortage > 0 && lu.remainingWater !== cisternWaterAdded)
        ) {
          return fail(
            'invalid-day-cycle',
            'Saved village water upkeep report is invalid. Your current session was left unchanged.',
          );
        }
        waterRequired = normalizeZero(lu.waterRequired);
        waterConsumed = normalizeZero(lu.waterConsumed);
        waterShortage = normalizeZero(lu.waterShortage);
        remainingWater = normalizeZero(lu.remainingWater);

        const expectedTired =
          waterRequired > 0 && (lu.shortage > 0 || waterShortage > 0);
        if (isTired !== expectedTired) {
          return fail(
            'invalid-day-cycle',
            'Saved village tiredness flag conflicts with the last dawn upkeep report. Your current session was left unchanged.',
          );
        }
      }

      lastUpkeep = {
        day: normalizeZero(lu.day),
        villagersFed,
        required: normalizeZero(lu.required),
        consumed: normalizeZero(lu.consumed),
        shortage: normalizeZero(lu.shortage),
        remainingFood: normalizeZero(lu.remainingFood),
        waterRequired,
        waterConsumed,
        waterShortage,
        cisternWaterAdded,
        remainingWater,
        arrivedFamilyHouseId,
        arrivedVillagerIds,
      };
    }

    hydratedDayCycle = {
      day,
      tickInDay,
      ticksPerDay,
      phase: getDayPhaseForTick(tickInDay, ticksPerDay),
      foodPerVillagerPerDay: baseline.dayCycle.foodPerVillagerPerDay,
      waterPerVillagerPerDay: baseline.dayCycle.waterPerVillagerPerDay,
      isTired,
      lastUpkeep,
    };
  }

  if (sourceVersion >= 7 && arrivedFamilies.length > 0) {
    let previousArrivedOnDay: number | null = null;
    for (const fam of arrivedFamilies) {
      if (fam.arrivedOnDay > hydratedDayCycle.day) {
        return fail(
          'inconsistent-state',
          `Saved family arrival day (${fam.arrivedOnDay}) cannot be later than current day (${hydratedDayCycle.day}). Your current session was left unchanged.`,
        );
      }
      if (previousArrivedOnDay !== null && fam.arrivedOnDay <= previousArrivedOnDay) {
        return fail(
          'inconsistent-state',
          'Saved families must each arrive on a later day than the previous family. Your current session was left unchanged.',
        );
      }
      previousArrivedOnDay = fam.arrivedOnDay;
    }
  }
  const v1BaseMap = withoutMapProp(map, baseline.foodPlotPropId);
  const wellWorkKeys = new Set(baseline.wellWorkCells.map(cellKey));
  const stoneWorkKey = cellKey(baseline.stoneWorkCell);
  const idleLoopKeys = new Set<string>();
  for (const entry of baseline.villagers) {
    for (const routeCell of entry.villager.route) {
      idleLoopKeys.add(cellKey(routeCell));
    }
  }
  const baselineReservedKeys = getVillagerReservedCellKeys(baseline.villagers);
  const v1ReservedKeys = getVillagerReservedCellKeys(baseline.villagers);

  const isValidPlotCellOnBaseMap = (plotCell: GridCell): boolean => {
    if (!isInBounds(plotCell, v1BaseMap.size)) {
      return false;
    }
    const key = cellKey(plotCell);
    const mapCell = getCellAt(v1BaseMap, plotCell);
    const prop = getPropAtCell(v1BaseMap, plotCell);
    return (
      mapCell !== null &&
      mapCell.walkable &&
      mapCell.terrain !== 'terrace-wall' &&
      mapCell.terrain !== 'path' &&
      prop === null &&
      !cellsEqual(plotCell, baseline.wellCell) &&
      !wellWorkKeys.has(key) &&
      key !== stoneWorkKey &&
      !v1ReservedKeys.has(key)
    );
  };

  const isValidWorkCellOnEffectiveMap = (
    effectiveMap: SampleMap,
    plotCell: GridCell,
    workCell: GridCell,
  ): boolean => {
    if (!isFoodPlotAdjacentWorkCell(effectiveMap, plotCell, workCell)) {
      return false;
    }
    const key = cellKey(workCell);
    return (
      !cellsEqual(workCell, baseline.wellCell) &&
      !wellWorkKeys.has(key) &&
      key !== stoneWorkKey &&
      !idleLoopKeys.has(key)
    );
  };

  const isFoodWorkCellReachableByAllVillagers = (
    effectiveMap: SampleMap,
    placedFootprints: readonly Footprint[],
    blockedBuildingKeys: ReadonlySet<string>,
    workCell: GridCell,
  ): boolean => {
    for (const baselineEntry of baseline.villagers) {
      const startCell = baselineEntry.villager.route[0];
      const route = findShortestWalkableRoute(effectiveMap, startCell, workCell, {
        blockedCellKeys: blockedBuildingKeys,
      });
      if (
        !route ||
        !validateWalkablePathWithoutBuildings(effectiveMap, placedFootprints, route)
          .valid
      ) {
        return false;
      }
    }
    return true;
  };

  let explicitFoodPlotCell: GridCell | null = null;
  let explicitFoodWorkCell: GridCell | null = null;

  if (sourceVersion === 1) {
    if (raw.foodPlot !== undefined) {
      return fail(
        'inconsistent-state',
        'Saved village growing-plot placement is invalid for save version 1. Your current session was left unchanged.',
      );
    }
  } else if (raw.foodPlot !== undefined) {
    if (!isPlainObject(raw.foodPlot)) {
      return fail(
        'inconsistent-state',
        'Saved growing-plot placement is malformed. Your current session was left unchanged.',
      );
    }
    const parsedCell = parseGridCell(raw.foodPlot.cell);
    const parsedWorkCell = parseGridCell(raw.foodPlot.workCell);
    if (!parsedCell || !parsedWorkCell) {
      return fail(
        'inconsistent-state',
        'Saved growing-plot placement coordinates are invalid. Your current session was left unchanged.',
      );
    }
    explicitFoodPlotCell = parsedCell;
    explicitFoodWorkCell = parsedWorkCell;
  }

  let validationMap: SampleMap = v1BaseMap;
  let resolvedFoodPlotCell: GridCell = cloneCell(baseline.foodPlotCell);
  let resolvedFoodWorkCell: GridCell = cloneCell(baseline.foodWorkCell);
  let foodWorkKey: string | null = null;
  let reservedKeysForBuildings = v1ReservedKeys;

  if (sourceVersion >= 2) {
    resolvedFoodPlotCell = explicitFoodPlotCell ?? cloneCell(baseline.foodPlotCell);
    resolvedFoodWorkCell = explicitFoodWorkCell ?? cloneCell(baseline.foodWorkCell);

    if (!isValidPlotCellOnBaseMap(resolvedFoodPlotCell)) {
      return fail(
        'inconsistent-state',
        'Saved growing-plot cell overlaps blocked terrain, props, or village paths. Your current session was left unchanged.',
      );
    }

    validationMap = withGrowingPlotAt(
      map,
      resolvedFoodPlotCell,
      baseline.foodPlotPropId,
    );
    if (
      !findFoodPlotProp(validationMap, baseline.foodPlotPropId) ||
      !isValidWorkCellOnEffectiveMap(
        validationMap,
        resolvedFoodPlotCell,
        resolvedFoodWorkCell,
      )
    ) {
      return fail(
        'inconsistent-state',
        'Saved growing-plot work position is blocked or not adjacent to the growing plot. Your current session was left unchanged.',
      );
    }

    foodWorkKey = cellKey(resolvedFoodWorkCell);
    const isDefaultTarget =
      cellsEqual(resolvedFoodPlotCell, baseline.foodPlotCell) &&
      cellsEqual(resolvedFoodWorkCell, baseline.foodWorkCell);
    reservedKeysForBuildings = isDefaultTarget ? baselineReservedKeys : v1ReservedKeys;
  }

  const seenBuildingIds = new Set<string>();
  const occupiedBuildingCellKeys = new Set<string>();
  const placedBuildings: PlacedBuilding[] = [];
  const savedPlacedBuildings: SavedPlacedBuilding[] = [];

  for (const rawBuilding of raw.placedBuildings) {
    if (!isPlainObject(rawBuilding)) {
      return fail(
        'invalid-buildings',
        'Saved building record is malformed. Your current session was left unchanged.',
      );
    }

    if (typeof rawBuilding.id !== 'string' || rawBuilding.id.trim().length === 0) {
      return fail(
        'invalid-buildings',
        'Saved building identifier is invalid. Your current session was left unchanged.',
      );
    }
    const id = rawBuilding.id;
    if (seenBuildingIds.has(id)) {
      return fail(
        'invalid-buildings',
        `Saved data contains duplicate building id "${id}". Your current session was left unchanged.`,
      );
    }
    seenBuildingIds.add(id);

    const idMatch = /^(placeholder-building|growing-field|rain-cistern)-(\d+)$/.exec(id);
    if (idMatch) {
      const parsedNumber = Number(idMatch[2]);
      if (parsedNumber >= nextBuildingNumber) {
        return fail(
          'inconsistent-state',
          'Saved building numbering is inconsistent with placed structures. Your current session was left unchanged.',
        );
      }
    }

    const allowedKind =
      rawBuilding.kind === PLACEHOLDER_BUILDING_KIND ||
      (sourceVersion >= 7 &&
        (rawBuilding.kind === GROWING_FIELD_KIND ||
          rawBuilding.kind === RAIN_CISTERN_KIND));
    if (!allowedKind) {
      return fail(
        'invalid-buildings',
        'Saved building kind is unsupported. Your current session was left unchanged.',
      );
    }
    const kind = rawBuilding.kind as BuildingKind;
    const spec = BUILDING_SPECS[kind];

    if (!isPlainObject(rawBuilding.footprint)) {
      return fail(
        'invalid-buildings',
        'Saved building footprint is malformed. Your current session was left unchanged.',
      );
    }

    const fpOrigin = parseGridCell(rawBuilding.footprint);
    if (
      !fpOrigin ||
      rawBuilding.footprint.cols !== spec.footprintSize.cols ||
      rawBuilding.footprint.rows !== spec.footprintSize.rows
    ) {
      return fail(
        'invalid-buildings',
        'Saved building footprint dimensions are invalid. Your current session was left unchanged.',
      );
    }

    const footprint: Footprint = {
      col: fpOrigin.col,
      row: fpOrigin.row,
      cols: spec.footprintSize.cols,
      rows: spec.footprintSize.rows,
    };

    for (const cell of getFootprintCells(footprint)) {
      if (!isInBounds(cell, validationMap.size)) {
        return fail(
          'invalid-buildings',
          'Saved building footprint extends outside the map. Your current session was left unchanged.',
        );
      }
      const key = cellKey(cell);
      if (occupiedBuildingCellKeys.has(key)) {
        return fail(
          'invalid-buildings',
          'Saved buildings overlap each other. Your current session was left unchanged.',
        );
      }
      const mapCell = getCellAt(validationMap, cell);
      const prop = getPropAtCell(validationMap, cell);
      if (
        !mapCell ||
        !mapCell.walkable ||
        mapCell.terrain === 'terrace-wall' ||
        mapCell.terrain === 'path' ||
        prop !== null ||
        cellsEqual(cell, baseline.wellCell) ||
        wellWorkKeys.has(key) ||
        key === stoneWorkKey ||
        (foodWorkKey !== null && key === foodWorkKey) ||
        reservedKeysForBuildings.has(key)
      ) {
        return fail(
          'invalid-buildings',
          'Saved building footprint overlaps blocked terrain, props, or village paths. Your current session was left unchanged.',
        );
      }
      occupiedBuildingCellKeys.add(key);
    }

    if (
      rawBuilding.status !== 'under-construction' &&
      rawBuilding.status !== 'completed'
    ) {
      return fail(
        'invalid-buildings',
        'Saved building status is invalid. Your current session was left unchanged.',
      );
    }
    const status: BuildingConstructionStatus = rawBuilding.status;

    if (
      !isNonNegativeInt(rawBuilding.stoneCost) ||
      !isPositiveInt(rawBuilding.workTicksRequired) ||
      !isNonNegativeInt(rawBuilding.workTicksCompleted)
    ) {
      return fail(
        'invalid-buildings',
        'Saved building construction progress is invalid. Your current session was left unchanged.',
      );
    }

    const stoneCost = normalizeZero(rawBuilding.stoneCost);
    const workTicksRequired = normalizeZero(rawBuilding.workTicksRequired);
    const workTicksCompleted = normalizeZero(rawBuilding.workTicksCompleted);

    if (status === 'completed' && workTicksCompleted !== workTicksRequired) {
      return fail(
        'inconsistent-state',
        'Completed saved structure has mismatched construction ticks. Your current session was left unchanged.',
      );
    }
    if (status === 'under-construction' && workTicksCompleted >= workTicksRequired) {
      return fail(
        'inconsistent-state',
        'Unfinished saved construction site exceeds required work ticks. Your current session was left unchanged.',
      );
    }

    const workCell = parseGridCell(rawBuilding.workCell);
    const workTargetCell = parseGridCell(rawBuilding.workTargetCell);
    if (!workCell || !workTargetCell) {
      return fail(
        'invalid-buildings',
        'Saved building work coordinates are invalid. Your current session was left unchanged.',
      );
    }

    if (!isCellInFootprint(workTargetCell, footprint)) {
      return fail(
        'invalid-buildings',
        'Saved building work target cell lies outside its footprint. Your current session was left unchanged.',
      );
    }

    const workCellData = isInBounds(workCell, validationMap.size)
      ? getCellAt(validationMap, workCell)
      : null;
    const workManhattan =
      Math.abs(workCell.col - workTargetCell.col) +
      Math.abs(workCell.row - workTargetCell.row);
    if (!workCellData || !workCellData.walkable || workManhattan !== 1) {
      return fail(
        'invalid-buildings',
        'Saved building work position is blocked or not adjacent to the structure. Your current session was left unchanged.',
      );
    }

    let completedSequence: number | null = null;
    if (sourceVersion >= 7) {
      if (rawBuilding.completedSequence !== null) {
        if (!isPositiveInt(rawBuilding.completedSequence)) {
          return fail(
            'invalid-buildings',
            'Saved building completion sequence is invalid. Your current session was left unchanged.',
          );
        }
        completedSequence = normalizeZero(rawBuilding.completedSequence);
      }
      if (status === 'completed' && completedSequence === null) {
        return fail(
          'inconsistent-state',
          'Completed saved building is missing its completion sequence. Your current session was left unchanged.',
        );
      }
      if (status === 'under-construction' && completedSequence !== null) {
        return fail(
          'inconsistent-state',
          'Unfinished saved building cannot have a completion sequence. Your current session was left unchanged.',
        );
      }
    }

    placedBuildings.push({
      id,
      kind,
      label: spec.label,
      footprint,
      anchor: getFootprintAnchor(footprint),
      blocksMovement: true,
      visualHeight: spec.visualHeight,
      status,
      stoneCost,
      workCell,
      workTargetCell,
      workTicksCompleted,
      workTicksRequired,
      completedSequence,
    });

    savedPlacedBuildings.push({
      id,
      kind,
      footprint: { ...footprint },
      status,
      stoneCost,
      workCell: cloneCell(workCell),
      workTargetCell: cloneCell(workTargetCell),
      workTicksCompleted,
      workTicksRequired,
      completedSequence,
    });
  }

  let actualCompletedBuildings = 0;
  const activeConstructionWorkKeys = new Set<string>();
  const unfinishedSitesById = new Map<string, PlacedBuilding>();
  const placedFootprints = placedBuildings.map((item) => item.footprint);

  for (const building of placedBuildings) {
    if (building.status === 'completed') {
      actualCompletedBuildings += 1;
      continue;
    }

    const workKey = cellKey(building.workCell);
    if (
      occupiedBuildingCellKeys.has(workKey) ||
      cellsEqual(building.workCell, baseline.wellCell) ||
      wellWorkKeys.has(workKey) ||
      workKey === stoneWorkKey ||
      (foodWorkKey !== null && workKey === foodWorkKey) ||
      activeConstructionWorkKeys.has(workKey)
    ) {
      return fail(
        'inconsistent-state',
        'Saved construction site work position conflicts with a structure or resource spot. Your current session was left unchanged.',
      );
    }
    activeConstructionWorkKeys.add(workKey);
    unfinishedSitesById.set(building.id, building);
  }

  if (actualCompletedBuildings !== completedBuildings) {
    return fail(
      'inconsistent-state',
      'Saved completed structure count does not match placed structures. Your current session was left unchanged.',
    );
  }

  if (!Array.isArray(raw.villagers)) {
    return fail(
      'invalid-villagers',
      'Saved villager records are malformed. Your current session was left unchanged.',
    );
  }

  const baselineById = new Map(baseline.villagers.map((entry) => [entry.id, entry]));
  const placedBuildingsById = new Map(placedBuildings.map((b) => [b.id, b]));
  const expectedNewcomerIds = new Set<string>();
  for (const fam of arrivedFamilies) {
    const house = placedBuildingsById.get(fam.houseId);
    if (!house) {
      return fail(
        'inconsistent-state',
        `Saved family references missing house "${fam.houseId}". Your current session was left unchanged.`,
      );
    }
    if (house.kind !== PLACEHOLDER_BUILDING_KIND || house.status !== 'completed') {
      return fail(
        'inconsistent-state',
        `Saved family house "${fam.houseId}" must be a completed Highland House. Your current session was left unchanged.`,
      );
    }
    expectedNewcomerIds.add(fam.villagerIds[0]);
    expectedNewcomerIds.add(fam.villagerIds[1]);
  }
  const savedVillagersById = new Map<string, Record<string, unknown>>();

  for (const rawVillager of raw.villagers) {
    if (!isPlainObject(rawVillager) || typeof rawVillager.id !== 'string') {
      return fail(
        'invalid-villagers',
        'Saved villager record is malformed. Your current session was left unchanged.',
      );
    }
    if (!baselineById.has(rawVillager.id) && !expectedNewcomerIds.has(rawVillager.id)) {
      return fail(
        'invalid-villagers',
        `Saved data references unknown villager "${rawVillager.id}". Your current session was left unchanged.`,
      );
    }
    if (savedVillagersById.has(rawVillager.id)) {
      return fail(
        'invalid-villagers',
        `Saved data contains duplicate villager "${rawVillager.id}". Your current session was left unchanged.`,
      );
    }
    savedVillagersById.set(rawVillager.id, rawVillager);
  }

  if (savedVillagersById.size !== expectedVillagerCount) {
    return fail(
      'invalid-villagers',
      'Saved data does not include all village residents. Your current session was left unchanged.',
    );
  }

  const orderedVillagerEntries: Array<{
    readonly baselineEntry: VillageVillagerState;
    readonly homeCell: GridCell | null;
  }> = baseline.villagers.map((entry) => ({
    baselineEntry: entry,
    homeCell: null,
  }));

  if (sourceVersion >= 7) {
    const defaultTicksPerCell =
      baseline.villagers[0]?.villager.ticksPerCell ?? DEFAULT_TICKS_PER_CELL;
    const seenNewcomerHomeKeys = new Set<string>();
    for (const fam of arrivedFamilies) {
      const memberList = fam.villagerIds;
      for (let memberIdx = 0; memberIdx < memberList.length; memberIdx += 1) {
        const memberId = memberList[memberIdx];
        const rawMember = savedVillagersById.get(memberId);
        if (!rawMember) {
          return fail(
            'invalid-villagers',
            `Saved data is missing villager "${memberId}". Your current session was left unchanged.`,
          );
        }
        const homeCell = parseGridCell(rawMember.homeCell);
        if (
          !homeCell ||
          !isInBounds(homeCell, validationMap.size) ||
          !getCellAt(validationMap, homeCell)?.walkable ||
          occupiedBuildingCellKeys.has(cellKey(homeCell))
        ) {
          return fail(
            'invalid-villagers',
            `Saved home spot for "${memberId}" is invalid or blocked. Your current session was left unchanged.`,
          );
        }
        const homeKey = cellKey(homeCell);
        if (seenNewcomerHomeKeys.has(homeKey)) {
          return fail(
            'inconsistent-state',
            `Saved home spot for "${memberId}" is already used by another new villager. Your current session was left unchanged.`,
          );
        }
        seenNewcomerHomeKeys.add(homeKey);
        const match = /^villager-(\d+)$/.exec(memberId);
        const memberLabel = match ? `Villager ${match[1]}` : memberId;
        orderedVillagerEntries.push({
          baselineEntry: {
            id: memberId,
            label: memberLabel,
            homeCell,
            activity: 'walking-route',
            workSubTick: 0,
            activeTask: null,
            returnState: null,
            villager: {
              id: memberId,
              route: [homeCell],
              routeIndex: 0,
              segmentTick: 0,
              ticksPerCell: defaultTicksPerCell,
              tickCount: 0,
              position: cloneCell(homeCell),
              currentCell: cloneCell(homeCell),
              facing: memberIdx === 0 ? 'south' : 'east',
            },
          },
          homeCell,
        });
      }
    }
  }

  const foodFieldsById = new Map<
    string,
    { readonly id: string; readonly plotCell: GridCell; readonly workCell: GridCell }
  >();
  foodFieldsById.set(baseline.foodPlotPropId, {
    id: baseline.foodPlotPropId,
    plotCell: resolvedFoodPlotCell,
    workCell: resolvedFoodWorkCell,
  });
  for (const building of placedBuildings) {
    if (building.kind === GROWING_FIELD_KIND && building.status === 'completed') {
      foodFieldsById.set(building.id, {
        id: building.id,
        plotCell: { col: building.footprint.col, row: building.footprint.row },
        workCell: cloneCell(building.workCell),
      });
    }
  }

  const hydratedVillagers: VillageVillagerState[] = [];
  const savedVillagers: SavedVillagerState[] = [];
  const claimedWellWorkKeys = new Set<string>();
  const claimedBuilderSiteIds = new Set<string>();
  let stoneSpotClaimedByVillagerId: string | null = null;
  const claimedFoodFieldIds = new Set<string>();
  const allowedActivities =
    sourceVersion === 1
      ? VALID_V1_ACTIVITIES
      : sourceVersion < 6
        ? VALID_V5_ACTIVITIES
        : VALID_ACTIVITIES;

  for (const { baselineEntry, homeCell } of orderedVillagerEntries) {
    const rawVillager = savedVillagersById.get(baselineEntry.id)!;
    const idleRoute = baselineEntry.villager.route;
    const ticksPerCell = baselineEntry.villager.ticksPerCell;
    const sourceTicksPerCell =
      sourceVersion < VILLAGE_SAVE_SCHEMA_VERSION && options.ticksPerCell === undefined
        ? LEGACY_DEFAULT_TICKS_PER_CELL
        : ticksPerCell;

    if (
      !isNonNegativeInt(rawVillager.routeIndex) ||
      rawVillager.routeIndex >= idleRoute.length ||
      !isNonNegativeInt(rawVillager.segmentTick) ||
      rawVillager.segmentTick >= sourceTicksPerCell ||
      !isNonNegativeInt(rawVillager.tickCount)
    ) {
      return fail(
        'invalid-villagers',
        `Saved position state for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
      );
    }

    const routeIndex = normalizeZero(rawVillager.routeIndex);
    const segmentTick = migrateLegacySegmentTick(
      rawVillager.segmentTick,
      sourceTicksPerCell,
      ticksPerCell,
    );
    const tickCount = normalizeZero(rawVillager.tickCount);

    let workSubTick: 0 | 1 = 0;
    if (sourceVersion < 6) {
      if (rawVillager.workSubTick !== undefined) {
        return fail(
          'invalid-villagers',
          `Saved workSubTick is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
        );
      }
    } else {
      if (rawVillager.workSubTick !== 0 && rawVillager.workSubTick !== 1) {
        return fail(
          'invalid-villagers',
          `Saved work progress sub-tick for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
        );
      }
      if (rawVillager.workSubTick === 1 && !hydratedDayCycle.isTired) {
        return fail(
          'invalid-villagers',
          `Saved tired work sub-tick for ${baselineEntry.label} conflicts with rested villagers. Your current session was left unchanged.`,
        );
      }
      workSubTick = rawVillager.workSubTick;
    }

    if (
      typeof rawVillager.activity !== 'string' ||
      !allowedActivities.has(rawVillager.activity as VillagerActivity)
    ) {
      return fail(
        'invalid-villagers',
        `Saved activity for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
      );
    }
    const activity = rawVillager.activity as VillagerActivity;

    let hydratedActiveTask: VillagerTask | null = null;
    let hydratedReturnState: ReturnRouteState | null = null;
    let position: GridPoint;
    let currentCell: GridCell;
    let facing: ReturnType<typeof getCardinalDirectionBetween>;

    if (activity === 'walking-route') {
      if (rawVillager.activeTask !== null || rawVillager.returnState !== null) {
        return fail(
          'inconsistent-state',
          `Saved idle state for ${baselineEntry.label} cannot also contain an active task or return route. Your current session was left unchanged.`,
        );
      }

      const from = idleRoute[routeIndex];
      if (idleRoute.length === 1) {
        position = cloneCell(from);
        currentCell = cloneCell(from);
        facing = baselineEntry.villager.facing;
      } else {
        const to = idleRoute[(routeIndex + 1) % idleRoute.length];
        position = interpolateSegmentPosition(from, to, segmentTick, ticksPerCell);
        currentCell = roundToCell(position);
        facing = getCardinalDirectionBetween(from, to);
      }
    } else if (activity === 'returning-to-route') {
      if (rawVillager.activeTask !== null || !isPlainObject(rawVillager.returnState)) {
        return fail(
          'inconsistent-state',
          `Saved return state for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
        );
      }

      const rawReturn = rawVillager.returnState;
      const returnRoute = parseCellArray(rawReturn.route, 2);
      const fromWorkCell = parseGridCell(rawReturn.fromWorkCell);
      if (
        !returnRoute ||
        !fromWorkCell ||
        !isInBounds(fromWorkCell, map.size) ||
        !isNonNegativeInt(rawReturn.resumeRouteIndex) ||
        rawReturn.resumeRouteIndex >= idleRoute.length ||
        !isNonNegativeInt(rawReturn.routeIndex) ||
        rawReturn.routeIndex >= returnRoute.length - 1 ||
        !isNonNegativeInt(rawReturn.segmentTick) ||
        rawReturn.segmentTick >= sourceTicksPerCell ||
        (rawReturn.taskKind !== 'gather-water' &&
          rawReturn.taskKind !== 'gather-stone' &&
          rawReturn.taskKind !== 'construct-building' &&
          (sourceVersion < 2 || rawReturn.taskKind !== 'tend-plot'))
      ) {
        return fail(
          'invalid-villagers',
          `Saved return path for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
        );
      }

      const pathValidation = validateWalkablePathWithoutBuildings(
        validationMap,
        placedFootprints,
        returnRoute,
      );
      if (!pathValidation.valid) {
        return fail(
          'inconsistent-state',
          `Saved return path for ${baselineEntry.label} is blocked or non-contiguous. Your current session was left unchanged.`,
        );
      }

      const resumeRouteIndex = normalizeZero(rawReturn.resumeRouteIndex);
      if (!cellsEqual(returnRoute[returnRoute.length - 1], idleRoute[resumeRouteIndex])) {
        return fail(
          'inconsistent-state',
          `Saved return path for ${baselineEntry.label} does not reconnect to its route. Your current session was left unchanged.`,
        );
      }

      const returnRouteIndex = normalizeZero(rawReturn.routeIndex);
      const returnSegmentTick = migrateLegacySegmentTick(
        rawReturn.segmentTick,
        sourceTicksPerCell,
        ticksPerCell,
      );
      const from = returnRoute[returnRouteIndex];
      const to = returnRoute[returnRouteIndex + 1];
      position = interpolateSegmentPosition(from, to, returnSegmentTick, ticksPerCell);
      currentCell = roundToCell(position);
      facing = getCardinalDirectionBetween(from, to);

      hydratedReturnState = {
        route: returnRoute,
        routeIndex: returnRouteIndex,
        segmentTick: returnSegmentTick,
        resumeRouteIndex,
        fromWorkCell,
        taskKind: rawReturn.taskKind,
      };
    } else {
      if (rawVillager.returnState !== null || !isPlainObject(rawVillager.activeTask)) {
        return fail(
          'inconsistent-state',
          `Saved task state for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
        );
      }

      const rawTask = rawVillager.activeTask;
      const taskRoute = parseCellArray(rawTask.route, 1);
      const returnRoute = parseCellArray(rawTask.returnRoute, 1);
      const workCell = parseGridCell(rawTask.workCell);
      const targetCell = parseGridCell(rawTask.targetCell);

      if (
        !taskRoute ||
        !returnRoute ||
        !workCell ||
        !targetCell ||
        !isNonNegativeInt(rawTask.resumeRouteIndex) ||
        rawTask.resumeRouteIndex >= idleRoute.length
      ) {
        return fail(
          'invalid-villagers',
          `Saved task route for ${baselineEntry.label} is malformed. Your current session was left unchanged.`,
        );
      }

      const resumeRouteIndex = normalizeZero(rawTask.resumeRouteIndex);
      const taskRouteValidation = validateWalkablePathWithoutBuildings(
        validationMap,
        placedFootprints,
        taskRoute,
      );
      const returnRouteValidation = validateWalkablePathWithoutBuildings(
        validationMap,
        placedFootprints,
        returnRoute,
      );

      if (!taskRouteValidation.valid || !returnRouteValidation.valid) {
        return fail(
          'inconsistent-state',
          `Saved task route for ${baselineEntry.label} crosses blocked terrain or structures. Your current session was left unchanged.`,
        );
      }

      if (
        !cellsEqual(taskRoute[taskRoute.length - 1], workCell) ||
        !cellsEqual(returnRoute[0], workCell) ||
        !cellsEqual(returnRoute[returnRoute.length - 1], idleRoute[resumeRouteIndex])
      ) {
        return fail(
          'inconsistent-state',
          `Saved task route endpoints for ${baselineEntry.label} are inconsistent. Your current session was left unchanged.`,
        );
      }

      if (activity === 'moving-to-well' || activity === 'gathering-water') {
        const expectedPhase = activity === 'gathering-water' ? 'gathering' : 'moving-to-well';
        if (
          rawTask.kind !== 'gather-water' ||
          rawTask.phase !== expectedPhase ||
          rawTask.targetPropId !== baseline.wellPropId ||
          !cellsEqual(targetCell, baseline.wellCell) ||
          !wellWorkKeys.has(cellKey(workCell)) ||
          !isPositiveInt(rawTask.workTicksRequired) ||
          !isNonNegativeInt(rawTask.workTicksElapsed) ||
          rawTask.workTicksElapsed >= rawTask.workTicksRequired
        ) {
          return fail(
            'inconsistent-state',
            `Saved water-gathering task for ${baselineEntry.label} is inconsistent. Your current session was left unchanged.`,
          );
        }

        const wellKey = cellKey(workCell);
        if (claimedWellWorkKeys.has(wellKey)) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the same well work position. Your current session was left unchanged.',
          );
        }
        claimedWellWorkKeys.add(wellKey);

        const taskState = parseTaskMotionState(
          taskRoute,
          workCell,
          targetCell,
          expectedPhase === 'gathering',
          rawTask.routeIndex,
          rawTask.segmentTick,
          sourceTicksPerCell,
          ticksPerCell,
        );
        if (!taskState) {
          return fail(
            'invalid-villagers',
            `Saved water-gathering progress for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
          );
        }

        position = taskState.position;
        currentCell = taskState.currentCell;
        facing = taskState.facing;

        const gatherTask: GatherWaterTask = {
          kind: 'gather-water',
          targetPropId: baseline.wellPropId,
          targetCell,
          workCell,
          route: taskRoute,
          routeIndex: taskState.routeIndex,
          segmentTick: taskState.segmentTick,
          phase: expectedPhase,
          workTicksElapsed: normalizeZero(rawTask.workTicksElapsed),
          workTicksRequired: normalizeZero(rawTask.workTicksRequired),
          returnRoute,
          resumeRouteIndex,
        };
        hydratedActiveTask = gatherTask;
      } else if (activity === 'moving-to-stone' || activity === 'gathering-stone') {
        const expectedPhase =
          activity === 'gathering-stone' ? 'gathering' : 'moving-to-stone';
        if (
          rawTask.kind !== 'gather-stone' ||
          rawTask.phase !== expectedPhase ||
          rawTask.targetPropId !== baseline.stonePropId ||
          !cellsEqual(targetCell, baseline.stoneCell) ||
          !cellsEqual(workCell, baseline.stoneWorkCell) ||
          !isPositiveInt(rawTask.workTicksRequired) ||
          !isNonNegativeInt(rawTask.workTicksElapsed) ||
          rawTask.workTicksElapsed >= rawTask.workTicksRequired
        ) {
          return fail(
            'inconsistent-state',
            `Saved stone-gathering task for ${baselineEntry.label} is inconsistent. Your current session was left unchanged.`,
          );
        }

        if (stoneSpotClaimedByVillagerId !== null) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the single stone work spot. Your current session was left unchanged.',
          );
        }
        stoneSpotClaimedByVillagerId = baselineEntry.id;

        const taskState = parseTaskMotionState(
          taskRoute,
          workCell,
          targetCell,
          expectedPhase === 'gathering',
          rawTask.routeIndex,
          rawTask.segmentTick,
          sourceTicksPerCell,
          ticksPerCell,
        );
        if (!taskState) {
          return fail(
            'invalid-villagers',
            `Saved stone-gathering progress for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
          );
        }

        position = taskState.position;
        currentCell = taskState.currentCell;
        facing = taskState.facing;

        const stoneTask: GatherStoneTask = {
          kind: 'gather-stone',
          targetPropId: baseline.stonePropId,
          targetCell,
          workCell,
          route: taskRoute,
          routeIndex: taskState.routeIndex,
          segmentTick: taskState.segmentTick,
          phase: expectedPhase,
          workTicksElapsed: normalizeZero(rawTask.workTicksElapsed),
          workTicksRequired: normalizeZero(rawTask.workTicksRequired),
          returnRoute,
          resumeRouteIndex,
        };
        hydratedActiveTask = stoneTask;
      } else if (
        activity === 'moving-to-plot' ||
        activity === 'waiting-for-water' ||
        activity === 'tending-plot'
      ) {
        const expectedPhase: TendPlotTaskPhase =
          activity === 'tending-plot'
            ? 'tending'
            : activity === 'waiting-for-water'
              ? 'waiting-for-water'
              : 'moving-to-plot';
        const targetField =
          typeof rawTask.targetPropId === 'string'
            ? (foodFieldsById.get(rawTask.targetPropId) ?? null)
            : null;
        if (
          rawTask.kind !== 'tend-plot' ||
          rawTask.phase !== expectedPhase ||
          !targetField ||
          !cellsEqual(targetCell, targetField.plotCell) ||
          !cellsEqual(workCell, targetField.workCell) ||
          !isPositiveInt(rawTask.workTicksRequired) ||
          !isNonNegativeInt(rawTask.workTicksElapsed) ||
          rawTask.workTicksElapsed >= rawTask.workTicksRequired ||
          (expectedPhase === 'waiting-for-water' && rawTask.workTicksElapsed !== 0)
        ) {
          return fail(
            'inconsistent-state',
            `Saved growing-plot task for ${baselineEntry.label} is inconsistent. Your current session was left unchanged.`,
          );
        }

        if (claimedFoodFieldIds.has(targetField.id)) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the same growing-field work spot. Your current session was left unchanged.',
          );
        }
        claimedFoodFieldIds.add(targetField.id);

        const atWorkSpot =
          expectedPhase === 'tending' || expectedPhase === 'waiting-for-water';
        const taskState = parseTaskMotionState(
          taskRoute,
          workCell,
          targetCell,
          atWorkSpot,
          rawTask.routeIndex,
          rawTask.segmentTick,
          sourceTicksPerCell,
          ticksPerCell,
        );
        if (!taskState) {
          return fail(
            'invalid-villagers',
            `Saved growing-plot progress for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
          );
        }

        position = taskState.position;
        currentCell = taskState.currentCell;
        facing = taskState.facing;

        const tendTask: TendPlotTask = {
          kind: 'tend-plot',
          targetPropId: targetField.id,
          targetCell,
          workCell,
          route: taskRoute,
          routeIndex: taskState.routeIndex,
          segmentTick: taskState.segmentTick,
          phase: expectedPhase,
          workTicksElapsed: normalizeZero(rawTask.workTicksElapsed),
          workTicksRequired: normalizeZero(rawTask.workTicksRequired),
          returnRoute,
          resumeRouteIndex,
        };
        hydratedActiveTask = tendTask;
      } else {
        const expectedPhase =
          activity === 'constructing' ? 'constructing' : 'moving-to-site';
        if (
          rawTask.kind !== 'construct-building' ||
          rawTask.phase !== expectedPhase ||
          typeof rawTask.buildingId !== 'string' ||
          !isNonNegativeInt(rawTask.connectorStartIndexInRoute) ||
          rawTask.connectorStartIndexInRoute >= taskRoute.length
        ) {
          return fail(
            'inconsistent-state',
            `Saved construction task for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
          );
        }

        const site = unfinishedSitesById.get(rawTask.buildingId);
        if (
          !site ||
          !cellsEqual(workCell, site.workCell) ||
          !cellsEqual(targetCell, site.workTargetCell)
        ) {
          return fail(
            'inconsistent-state',
            `Saved construction task for ${baselineEntry.label} references a missing or completed site. Your current session was left unchanged.`,
          );
        }

        const connectorStartIndexInRoute = normalizeZero(
          rawTask.connectorStartIndexInRoute,
        );

        if (claimedBuilderSiteIds.has(site.id)) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple builders to the same construction site. Your current session was left unchanged.',
          );
        }
        claimedBuilderSiteIds.add(site.id);

        const taskState = parseTaskMotionState(
          taskRoute,
          workCell,
          targetCell,
          expectedPhase === 'constructing',
          rawTask.routeIndex,
          rawTask.segmentTick,
          sourceTicksPerCell,
          ticksPerCell,
        );
        if (!taskState) {
          return fail(
            'invalid-villagers',
            `Saved construction progress for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
          );
        }

        position = taskState.position;
        currentCell = taskState.currentCell;
        facing = taskState.facing;

        const constructTask: ConstructBuildingTask = {
          kind: 'construct-building',
          buildingId: site.id,
          targetCell,
          workCell,
          route: taskRoute,
          routeIndex: taskState.routeIndex,
          segmentTick: taskState.segmentTick,
          connectorStartIndexInRoute,
          phase: expectedPhase,
          returnRoute,
          resumeRouteIndex,
        };
        hydratedActiveTask = constructTask;
      }
    }

    hydratedVillagers.push({
      ...baselineEntry,
      homeCell,
      activity,
      workSubTick,
      activeTask: hydratedActiveTask,
      returnState: hydratedReturnState,
      villager: {
        ...baselineEntry.villager,
        routeIndex,
        segmentTick,
        tickCount,
        position,
        currentCell,
        facing,
      },
    });

    savedVillagers.push({
      id: baselineEntry.id,
      routeIndex,
      segmentTick,
      tickCount,
      homeCell: homeCell ? cloneCell(homeCell) : null,
      activity,
      workSubTick,
      activeTask: hydratedActiveTask ? cloneTask(hydratedActiveTask) : null,
      returnState: hydratedReturnState ? cloneReturnState(hydratedReturnState) : null,
    });
  }

  if (sourceVersion === 1) {
    let foundMigratedPlot = false;
    const allBuildingWorkKeys = new Set<string>(
      placedBuildings.map((building) => cellKey(building.workCell)),
    );
    const villagerActivePathKeys = new Set<string>();
    const villagerActiveWorkKeys = new Set<string>();

    for (const entry of hydratedVillagers) {
      villagerActivePathKeys.add(cellKey(entry.villager.currentCell));
      villagerActiveWorkKeys.add(cellKey(entry.villager.currentCell));

      if (entry.activeTask) {
        villagerActiveWorkKeys.add(cellKey(entry.activeTask.workCell));
        for (const cell of entry.activeTask.route) {
          villagerActivePathKeys.add(cellKey(cell));
        }
        for (const cell of entry.activeTask.returnRoute) {
          villagerActivePathKeys.add(cellKey(cell));
        }
      }

      if (entry.returnState) {
        villagerActiveWorkKeys.add(cellKey(entry.returnState.fromWorkCell));
        for (const cell of entry.returnState.route) {
          villagerActivePathKeys.add(cellKey(cell));
        }
      }
    }

    const candidates: FoodPlotPlacementCandidate[] = [
      { plotCell: baseline.foodPlotCell, workCell: baseline.foodWorkCell },
    ];
    for (const candidate of FOOD_PLOT_MIGRATION_CANDIDATES) {
      if (
        !cellsEqual(candidate.plotCell, baseline.foodPlotCell) ||
        !cellsEqual(candidate.workCell, baseline.foodWorkCell)
      ) {
        candidates.push(candidate);
      }
    }

    for (const candidate of candidates) {
      const plotKey = cellKey(candidate.plotCell);
      const workKey = cellKey(candidate.workCell);

      if (!isValidPlotCellOnBaseMap(candidate.plotCell)) {
        continue;
      }
      if (
        occupiedBuildingCellKeys.has(plotKey) ||
        allBuildingWorkKeys.has(plotKey) ||
        villagerActivePathKeys.has(plotKey)
      ) {
        continue;
      }

      const candidateMap = withGrowingPlotAt(
        map,
        candidate.plotCell,
        baseline.foodPlotPropId,
      );
      if (!findFoodPlotProp(candidateMap, baseline.foodPlotPropId)) {
        continue;
      }
      if (!isValidWorkCellOnEffectiveMap(candidateMap, candidate.plotCell, candidate.workCell)) {
        continue;
      }
      if (
        occupiedBuildingCellKeys.has(workKey) ||
        activeConstructionWorkKeys.has(workKey) ||
        villagerActiveWorkKeys.has(workKey)
      ) {
        continue;
      }

      if (
        isFoodWorkCellReachableByAllVillagers(
          candidateMap,
          placedFootprints,
          occupiedBuildingCellKeys,
          candidate.workCell,
        )
      ) {
        resolvedFoodPlotCell = cloneCell(candidate.plotCell);
        resolvedFoodWorkCell = cloneCell(candidate.workCell);
        foundMigratedPlot = true;
        break;
      }
    }

    if (!foundMigratedPlot) {
      return fail(
        'inconsistent-state',
        'Could not find a reachable conflict-free growing-plot location for the saved village. Your current session was left unchanged.',
      );
    }
  } else {
    if (
      !isFoodWorkCellReachableByAllVillagers(
        validationMap,
        placedFootprints,
        occupiedBuildingCellKeys,
        resolvedFoodWorkCell,
      )
    ) {
      return fail(
        'inconsistent-state',
        'Saved structures block all walkable routes to the growing-plot work position. Your current session was left unchanged.',
      );
    }
  }

  const finalVillagers = hydratedVillagers;

  let nextCompletedSequence = 1;
  const placedBuildingsWithSeq = placedBuildings.map((b) => {
    if (b.status !== 'completed') {
      return b;
    }
    if (sourceVersion >= 7 && b.completedSequence !== null) {
      if (b.completedSequence >= nextCompletedSequence) {
        nextCompletedSequence = b.completedSequence + 1;
      }
      return b;
    }
    return { ...b, completedSequence: nextCompletedSequence++ };
  });
  const savedPlacedBuildingsWithSeq = savedPlacedBuildings.map((b, i) => ({
    ...b,
    completedSequence: placedBuildingsWithSeq[i].completedSequence,
  }));

  if (sourceVersion >= 7) {
    if (
      !isPositiveInt(raw.nextCompletedSequence) ||
      raw.nextCompletedSequence < nextCompletedSequence
    ) {
      return fail(
        'inconsistent-state',
        'Saved building completion sequence counter is invalid. Your current session was left unchanged.',
      );
    }
    nextCompletedSequence = normalizeZero(raw.nextCompletedSequence);
  }

  const hydratedFieldStates: Record<string, FieldWorkState> = {};
  if (sourceVersion < 7) {
    if (raw.fieldStates !== undefined) {
      return fail(
        'inconsistent-state',
        `Saved fieldStates is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
      );
    }
    for (const entry of finalVillagers) {
      if (
        entry.activeTask?.kind === 'tend-plot' &&
        entry.activeTask.phase === 'tending'
      ) {
        hydratedFieldStates[entry.activeTask.targetPropId] = {
          watered: true,
          workTicksElapsed: entry.activeTask.workTicksElapsed,
        };
      }
    }
  } else {
    if (!isPlainObject(raw.fieldStates)) {
      return fail(
        'inconsistent-state',
        'Saved growing-field states are malformed. Your current session was left unchanged.',
      );
    }
    for (const [fieldId, rawFieldState] of Object.entries(raw.fieldStates)) {
      if (
        !foodFieldsById.has(fieldId) ||
        !isPlainObject(rawFieldState) ||
        typeof rawFieldState.watered !== 'boolean' ||
        !isNonNegativeInt(rawFieldState.workTicksElapsed) ||
        (!rawFieldState.watered && rawFieldState.workTicksElapsed !== 0)
      ) {
        return fail(
          'inconsistent-state',
          `Saved growing-field state for "${fieldId}" is invalid. Your current session was left unchanged.`,
        );
      }
      if (rawFieldState.watered || rawFieldState.workTicksElapsed > 0) {
        hydratedFieldStates[fieldId] = {
          watered: rawFieldState.watered,
          workTicksElapsed: normalizeZero(rawFieldState.workTicksElapsed),
        };
      }
    }
  }

  const stateBase = {
    ...baseline,
    foodPlotCell: cloneCell(resolvedFoodPlotCell),
    foodWorkCell: cloneCell(resolvedFoodWorkCell),
    villagers: finalVillagers,
    resources,
    completedWaterTasks,
    completedStoneTasks,
    completedFoodTasks,
    completedBuildings,
    dayCycle: hydratedDayCycle,
    buildingPlacement: {
      ...createInitialBuildingPlacementState(),
      placedBuildings: placedBuildingsWithSeq,
      nextBuildingNumber,
      nextCompletedSequence,
    },
    fieldStates: hydratedFieldStates,
    arrivedFamilies,
  };

  let hydratedFirstChapter: FirstChapterState;
  if (sourceVersion < 4) {
    if (raw.firstChapter !== undefined) {
      return fail(
        'invalid-chapter',
        `Saved village chapter progress is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
      );
    }
    hydratedFirstChapter = deriveMigratedFirstChapterState(stateBase);
  } else {
    if (!isPlainObject(raw.firstChapter)) {
      return fail(
        'invalid-chapter',
        'Saved village chapter progress is missing or malformed. Your current session was left unchanged.',
      );
    }
    const rawChapter = raw.firstChapter;
    if (
      rawChapter.mode !== 'active' &&
      rawChapter.mode !== 'skipped' &&
      rawChapter.mode !== 'completed'
    ) {
      return fail(
        'invalid-chapter',
        'Saved village chapter mode is invalid. Your current session was left unchanged.',
      );
    }
    if (typeof rawChapter.villagerSelected !== 'boolean') {
      return fail(
        'invalid-chapter',
        'Saved village chapter villager-selection flag is invalid. Your current session was left unchanged.',
      );
    }

    const mode: FirstChapterMode = rawChapter.mode;
    const villagerSelected = rawChapter.villagerSelected;
    let completedOnDay: number | null = null;

    if (mode === 'completed') {
      if (
        !isPositiveInt(rawChapter.completedOnDay) ||
        rawChapter.completedOnDay < 2 ||
        rawChapter.completedOnDay > hydratedDayCycle.day
      ) {
        return fail(
          'invalid-chapter',
          'Saved village chapter completion day is invalid. Your current session was left unchanged.',
        );
      }
      if (!villagerSelected) {
        return fail(
          'invalid-chapter',
          'Saved completed chapter must record villager selection. Your current session was left unchanged.',
        );
      }
      if (
        completedWaterTasks < 1 ||
        completedFoodTasks < 1 ||
        placedBuildings.length < 1 ||
        completedBuildings < 1
      ) {
        return fail(
          'invalid-chapter',
          'Saved completed chapter is inconsistent with village task or building counts. Your current session was left unchanged.',
        );
      }
      if (
        rawChapter.completedOnDay === hydratedDayCycle.day &&
        (hydratedDayCycle.lastUpkeep === null || hydratedDayCycle.lastUpkeep.shortage > 0)
      ) {
        return fail(
          'invalid-chapter',
          'Saved completed chapter day conflicts with daily food upkeep status. Your current session was left unchanged.',
        );
      }
      completedOnDay = normalizeZero(rawChapter.completedOnDay);
    } else {
      if (rawChapter.completedOnDay !== null) {
        return fail(
          'invalid-chapter',
          'Saved uncompleted chapter cannot specify a completion day. Your current session was left unchanged.',
        );
      }
    }

    const prerequisitesMet = areFirstChapterPrerequisitesCompleted({
      ...stateBase,
      firstChapter: {
        mode,
        villagerSelected,
        completedOnDay,
        prerequisitesMetOnDay: null,
      },
    });

    let prerequisitesMetOnDay: number | null = null;
    if (sourceVersion === 4) {
      if (rawChapter.prerequisitesMetOnDay !== undefined) {
        return fail(
          'invalid-chapter',
          'Saved village chapter prerequisite day is invalid for save version 4. Your current session was left unchanged.',
        );
      }
      if (mode === 'completed' && completedOnDay !== null) {
        prerequisitesMetOnDay = Math.max(1, completedOnDay - 1);
      } else {
        prerequisitesMetOnDay = prerequisitesMet ? hydratedDayCycle.day : null;
      }
    } else {
      if (
        rawChapter.prerequisitesMetOnDay !== null &&
        !isPositiveInt(rawChapter.prerequisitesMetOnDay)
      ) {
        return fail(
          'invalid-chapter',
          'Saved village chapter prerequisite day is invalid. Your current session was left unchanged.',
        );
      }
      if (rawChapter.prerequisitesMetOnDay !== null) {
        const normalizedDay = normalizeZero(rawChapter.prerequisitesMetOnDay);
        if (normalizedDay > hydratedDayCycle.day) {
          return fail(
            'invalid-chapter',
            'Saved village chapter prerequisite day is invalid. Your current session was left unchanged.',
          );
        }
        if (mode !== 'completed' && !prerequisitesMet) {
          return fail(
            'invalid-chapter',
            'Saved village chapter prerequisite day conflicts with unfinished chapter goals. Your current session was left unchanged.',
          );
        }
        if (
          mode === 'completed' &&
          completedOnDay !== null &&
          normalizedDay >= completedOnDay
        ) {
          return fail(
            'invalid-chapter',
            'Saved village chapter prerequisite day must precede completion day. Your current session was left unchanged.',
          );
        }
        prerequisitesMetOnDay = normalizedDay;
      } else if (mode === 'completed' || prerequisitesMet) {
        return fail(
          'invalid-chapter',
          'Saved village chapter is missing the day goals 1 to 6 were met. Your current session was left unchanged.',
        );
      }
    }

    const candidateChapter: FirstChapterState = {
      mode,
      villagerSelected,
      completedOnDay,
      prerequisitesMetOnDay,
    };
    const candidateState: VillageSimulationState = {
      ...stateBase,
      firstChapter: candidateChapter,
    };

    if (!villagerSelected && hasObservedVillagerInteraction(candidateState)) {
      return fail(
        'invalid-chapter',
        'Saved village chapter villager-selection flag conflicts with recorded task or building progress. Your current session was left unchanged.',
      );
    }
    if (mode === 'active' && areAllFirstChapterStepsCompleted(candidateState)) {
      return fail(
        'invalid-chapter',
        'Saved active chapter already satisfies all chapter goals without being marked complete. Your current session was left unchanged.',
      );
    }

    hydratedFirstChapter = candidateChapter;
  }

  let hydratedSecondChapter: SecondChapterState;
  if (sourceVersion < 7 || raw.secondChapter === undefined) {
    if (sourceVersion < 7 && raw.secondChapter !== undefined) {
      return fail(
        'invalid-chapter',
        `Saved second chapter progress is invalid for save version ${sourceVersion}. Your current session was left unchanged.`,
      );
    }
    hydratedSecondChapter = deriveMigratedSecondChapterState({
      ...stateBase,
      firstChapter: hydratedFirstChapter,
    });
  } else {
    if (!isPlainObject(raw.secondChapter)) {
      return fail(
        'invalid-chapter',
        'Saved second chapter progress is malformed. Your current session was left unchanged.',
      );
    }
    const rawSec = raw.secondChapter;
    if (
      rawSec.mode !== 'locked' &&
      rawSec.mode !== 'active' &&
      rawSec.mode !== 'skipped' &&
      rawSec.mode !== 'completed'
    ) {
      return fail(
        'invalid-chapter',
        'Saved second chapter mode is invalid. Your current session was left unchanged.',
      );
    }
    if (typeof rawSec.sustainedNineAtDawn !== 'boolean') {
      return fail(
        'invalid-chapter',
        'Saved second chapter sustained-dawn flag is invalid. Your current session was left unchanged.',
      );
    }
    if (
      rawSec.mode === 'completed'
        ? !isPositiveInt(rawSec.completedOnDay) || rawSec.completedOnDay > hydratedDayCycle.day
        : rawSec.completedOnDay !== null
    ) {
      return fail(
        'invalid-chapter',
        'Saved second chapter completion day is invalid. Your current session was left unchanged.',
      );
    }
    hydratedSecondChapter = {
      mode: rawSec.mode,
      completedOnDay:
        typeof rawSec.completedOnDay === 'number'
          ? normalizeZero(rawSec.completedOnDay)
          : null,
      sustainedNineAtDawn: rawSec.sustainedNineAtDawn,
    };
  }

  const state: VillageSimulationState = {
    ...stateBase,
    firstChapter: hydratedFirstChapter,
    secondChapter: hydratedSecondChapter,
  };

  const isDefaultResolvedFoodPlot =
    cellsEqual(resolvedFoodPlotCell, baseline.foodPlotCell) &&
    cellsEqual(resolvedFoodWorkCell, baseline.foodWorkCell);

  const canonicalSave: VillageSaveV8 = {
    schemaVersion: VILLAGE_SAVE_SCHEMA_VERSION,
    savedAt,
    mapId: VILLAGE_SAVE_MAP_ID,
    mapSize: {
      cols: map.size.cols,
      rows: map.size.rows,
    },
    resources: { ...resources },
    completedWaterTasks,
    completedStoneTasks,
    completedFoodTasks,
    completedBuildings,
    nextBuildingNumber,
    nextCompletedSequence,
    ...(isDefaultResolvedFoodPlot
      ? {}
      : {
          foodPlot: {
            cell: cloneCell(resolvedFoodPlotCell),
            workCell: cloneCell(resolvedFoodWorkCell),
          },
        }),
    dayCycle: {
      day: hydratedDayCycle.day,
      tickInDay: hydratedDayCycle.tickInDay,
      ticksPerDay: hydratedDayCycle.ticksPerDay,
      isTired: hydratedDayCycle.isTired,
      lastUpkeep: hydratedDayCycle.lastUpkeep
        ? {
            ...hydratedDayCycle.lastUpkeep,
            arrivedVillagerIds: [...hydratedDayCycle.lastUpkeep.arrivedVillagerIds],
          }
        : null,
    },
    firstChapter: {
      mode: hydratedFirstChapter.mode,
      villagerSelected: hydratedFirstChapter.villagerSelected,
      completedOnDay: hydratedFirstChapter.completedOnDay,
      prerequisitesMetOnDay: hydratedFirstChapter.prerequisitesMetOnDay,
    },
    secondChapter: {
      mode: hydratedSecondChapter.mode,
      completedOnDay: hydratedSecondChapter.completedOnDay,
      sustainedNineAtDawn: hydratedSecondChapter.sustainedNineAtDawn,
    },
    arrivedFamilies: arrivedFamilies.map((item) => ({
      houseId: item.houseId,
      villagerIds: [item.villagerIds[0], item.villagerIds[1]],
      arrivedOnDay: item.arrivedOnDay,
    })),
    fieldStates: Object.fromEntries(
      Object.entries(hydratedFieldStates).map(([k, v]) => [
        k,
        { watered: v.watered, workTicksElapsed: v.workTicksElapsed },
      ]),
    ),
    placedBuildings: savedPlacedBuildingsWithSeq,
    villagers: savedVillagers,
  };

  return {
    ok: true,
    save: canonicalSave,
    state,
    migratedFromVersion: sourceVersion === VILLAGE_SAVE_SCHEMA_VERSION ? null : sourceVersion,
  };
}

function parseTaskMotionState(
  route: readonly GridCell[],
  workCell: GridCell,
  targetCell: GridCell,
  atWorkSpot: boolean,
  rawRouteIndex: unknown,
  rawSegmentTick: unknown,
  sourceTicksPerCell: number,
  targetTicksPerCell: number,
): {
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly position: GridPoint;
  readonly currentCell: GridCell;
  readonly facing: ReturnType<typeof getCardinalDirectionBetween>;
} | null {
  if (atWorkSpot) {
    if (rawRouteIndex !== route.length - 1 || rawSegmentTick !== 0) {
      return null;
    }
    const workManhattan =
      Math.abs(workCell.col - targetCell.col) + Math.abs(workCell.row - targetCell.row);
    if (workManhattan !== 1) {
      return null;
    }
    return {
      routeIndex: route.length - 1,
      segmentTick: 0,
      position: cloneCell(workCell),
      currentCell: cloneCell(workCell),
      facing: getCardinalDirectionBetween(workCell, targetCell),
    };
  }

  if (
    route.length < 2 ||
    !isNonNegativeInt(rawRouteIndex) ||
    rawRouteIndex >= route.length - 1 ||
    !isNonNegativeInt(rawSegmentTick) ||
    rawSegmentTick >= sourceTicksPerCell
  ) {
    return null;
  }

  const routeIndex = normalizeZero(rawRouteIndex);
  const segmentTick = migrateLegacySegmentTick(
    rawSegmentTick,
    sourceTicksPerCell,
    targetTicksPerCell,
  );
  const from = route[routeIndex];
  const to = route[routeIndex + 1];
  const position = interpolateSegmentPosition(
    from,
    to,
    segmentTick,
    targetTicksPerCell,
  );
  return {
    routeIndex,
    segmentTick,
    position,
    currentCell: roundToCell(position),
    facing: getCardinalDirectionBetween(from, to),
  };
}
