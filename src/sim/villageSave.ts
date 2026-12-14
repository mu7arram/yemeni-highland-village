import {
  getFootprintAnchor,
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
  type GridPoint,
  type MapSize,
} from '../world/iso';
import { getCellAt, getPropAtCell, type SampleMap } from '../world/sampleMap';
import {
  PLACEHOLDER_BUILDING_KIND,
  PLACEHOLDER_BUILDING_SPEC,
  PLACEHOLDER_FOOTPRINT_SIZE,
  createInitialBuildingPlacementState,
  getVillagerReservedCellKeys,
  type PlacedBuilding,
} from './buildingPlacement';
import {
  validateWalkablePathWithoutBuildings,
  type BuildingConstructionStatus,
} from './construction';
import {
  getCardinalDirectionBetween,
  interpolateSegmentPosition,
} from './villagerMovement';
import {
  createVillageSimulation,
  type ConstructBuildingTask,
  type CreateVillageSimulationOptions,
  type GatherStoneTask,
  type GatherWaterTask,
  type ReturnRouteState,
  type TendPlotTask,
  type VillageResources,
  type VillageSimulationState,
  type VillageVillagerState,
  type VillagerActivity,
  type VillagerTask,
} from './waterGathering';

export const VILLAGE_SAVE_SCHEMA_VERSION = 2 as const;

export const VILLAGE_SAVE_MAP_ID = 'sample-highland-village-16x16' as const;

export interface SavedPlacedBuilding {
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
  readonly phase: 'moving-to-plot' | 'tending';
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

export interface SavedVillagerState {
  readonly id: string;
  readonly routeIndex: number;
  readonly segmentTick: number;
  readonly tickCount: number;
  readonly activity: VillagerActivity;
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

export interface VillageSaveV2 {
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
  readonly placedBuildings: readonly SavedPlacedBuilding[];
  readonly villagers: readonly SavedVillagerState[];
}

export type VillageSave = VillageSaveV2;

export interface VillageSaveSummary {
  readonly schemaVersion: typeof VILLAGE_SAVE_SCHEMA_VERSION;
  readonly savedAt: string;
  readonly water: number;
  readonly stone: number;
  readonly food: number;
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
  | 'invalid-buildings'
  | 'invalid-villagers'
  | 'inconsistent-state';

export type VillageSaveParseResult =
  | {
      readonly ok: true;
      readonly save: VillageSaveV2;
      readonly state: VillageSimulationState;
      readonly migratedFromVersion: 1 | null;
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

const VALID_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set<VillagerActivity>([
  ...VALID_V1_ACTIVITIES,
  'moving-to-plot',
  'tending-plot',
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

/** Serializes durable village simulation state into a versioned JSON-safe save payload. */
export function serializeVillageSimulation(
  map: SampleMap,
  state: VillageSimulationState,
  savedAt = new Date().toISOString(),
): VillageSaveV2 {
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
    })),
    villagers: state.villagers.map((entry) => ({
      id: entry.id,
      routeIndex: entry.villager.routeIndex,
      segmentTick: entry.villager.segmentTick,
      tickCount: entry.villager.tickCount,
      activity: entry.activity,
      activeTask: entry.activeTask ? cloneTask(entry.activeTask) : null,
      returnState: entry.returnState ? cloneReturnState(entry.returnState) : null,
    })),
  };
}

/** Summarizes a validated save record for UI availability and confirmation displays. */
export function summarizeVillageSave(save: VillageSaveV2): VillageSaveSummary {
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
    unfinishedSiteCount,
    completedBuildingCount,
  };
}

/**
 * Validates an untrusted save payload against schema v2 (or migrates schema v1)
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

  if (raw.schemaVersion !== 1 && raw.schemaVersion !== VILLAGE_SAVE_SCHEMA_VERSION) {
    const versionDetail =
      typeof raw.schemaVersion === 'number' || typeof raw.schemaVersion === 'string'
        ? ` (found version ${String(raw.schemaVersion)}, expected version ${VILLAGE_SAVE_SCHEMA_VERSION})`
        : '';
    return fail(
      'unsupported-version',
      `Saved village data uses an unsupported save format${versionDetail}. Your current session was left unchanged.`,
    );
  }
  const sourceVersion: 1 | 2 = raw.schemaVersion;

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
  if (sourceVersion === 2 && !isNonNegativeInt(raw.resources.food)) {
    return fail(
      'invalid-resources',
      'Saved village resource counts are invalid. Your current session was left unchanged.',
    );
  }

  const resources: VillageResources = {
    water: normalizeZero(raw.resources.water),
    stone: normalizeZero(raw.resources.stone),
    food: sourceVersion === 2 ? normalizeZero(raw.resources.food as number) : 0,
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
  if (sourceVersion === 2 && !isNonNegativeInt(raw.completedFoodTasks)) {
    return fail(
      'invalid-counters',
      'Saved village progress counters are invalid. Your current session was left unchanged.',
    );
  }

  const completedWaterTasks = normalizeZero(raw.completedWaterTasks);
  const completedStoneTasks = normalizeZero(raw.completedStoneTasks);
  const completedFoodTasks =
    sourceVersion === 2 ? normalizeZero(raw.completedFoodTasks as number) : 0;
  const completedBuildings = normalizeZero(raw.completedBuildings);
  const nextBuildingNumber = normalizeZero(raw.nextBuildingNumber);

  if (!Array.isArray(raw.placedBuildings)) {
    return fail(
      'invalid-buildings',
      'Saved building records are malformed. Your current session was left unchanged.',
    );
  }

  const baseline = createVillageSimulation(map, options);
  const wellWorkKeys = new Set(baseline.wellWorkCells.map(cellKey));
  const stoneWorkKey = cellKey(baseline.stoneWorkCell);
  const foodWorkKey = cellKey(baseline.foodWorkCell);
  const baselineReservedKeys = getVillagerReservedCellKeys(baseline.villagers);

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

    const idMatch = /^placeholder-building-(\d+)$/.exec(id);
    if (idMatch) {
      const parsedNumber = Number(idMatch[1]);
      if (parsedNumber >= nextBuildingNumber) {
        return fail(
          'inconsistent-state',
          'Saved building numbering is inconsistent with placed structures. Your current session was left unchanged.',
        );
      }
    }

    if (rawBuilding.kind !== PLACEHOLDER_BUILDING_KIND) {
      return fail(
        'invalid-buildings',
        'Saved building kind is unsupported. Your current session was left unchanged.',
      );
    }

    if (!isPlainObject(rawBuilding.footprint)) {
      return fail(
        'invalid-buildings',
        'Saved building footprint is malformed. Your current session was left unchanged.',
      );
    }

    const fpOrigin = parseGridCell(rawBuilding.footprint);
    if (
      !fpOrigin ||
      rawBuilding.footprint.cols !== PLACEHOLDER_FOOTPRINT_SIZE.cols ||
      rawBuilding.footprint.rows !== PLACEHOLDER_FOOTPRINT_SIZE.rows
    ) {
      return fail(
        'invalid-buildings',
        'Saved building footprint dimensions are invalid. Your current session was left unchanged.',
      );
    }

    const footprint: Footprint = {
      col: fpOrigin.col,
      row: fpOrigin.row,
      cols: PLACEHOLDER_FOOTPRINT_SIZE.cols,
      rows: PLACEHOLDER_FOOTPRINT_SIZE.rows,
    };

    for (const cell of getFootprintCells(footprint)) {
      if (!isInBounds(cell, map.size)) {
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
      const mapCell = getCellAt(map, cell);
      const prop = getPropAtCell(map, cell);
      if (
        !mapCell ||
        !mapCell.walkable ||
        mapCell.terrain === 'terrace-wall' ||
        mapCell.terrain === 'path' ||
        prop !== null ||
        cellsEqual(cell, baseline.wellCell) ||
        wellWorkKeys.has(key) ||
        key === stoneWorkKey ||
        key === foodWorkKey ||
        baselineReservedKeys.has(key)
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

    const workCellData = isInBounds(workCell, map.size) ? getCellAt(map, workCell) : null;
    const workManhattan =
      Math.abs(workCell.col - workTargetCell.col) +
      Math.abs(workCell.row - workTargetCell.row);
    if (!workCellData || !workCellData.walkable || workManhattan !== 1) {
      return fail(
        'invalid-buildings',
        'Saved building work position is blocked or not adjacent to the structure. Your current session was left unchanged.',
      );
    }

    placedBuildings.push({
      id,
      kind: PLACEHOLDER_BUILDING_KIND,
      label: PLACEHOLDER_BUILDING_SPEC.label,
      footprint,
      anchor: getFootprintAnchor(footprint),
      blocksMovement: true,
      visualHeight: PLACEHOLDER_BUILDING_SPEC.visualHeight,
      status,
      stoneCost,
      workCell,
      workTargetCell,
      workTicksCompleted,
      workTicksRequired,
    });

    savedPlacedBuildings.push({
      id,
      kind: PLACEHOLDER_BUILDING_KIND,
      footprint: { ...footprint },
      status,
      stoneCost,
      workCell: cloneCell(workCell),
      workTargetCell: cloneCell(workTargetCell),
      workTicksCompleted,
      workTicksRequired,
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
      workKey === foodWorkKey ||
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
  const savedVillagersById = new Map<string, Record<string, unknown>>();

  for (const rawVillager of raw.villagers) {
    if (!isPlainObject(rawVillager) || typeof rawVillager.id !== 'string') {
      return fail(
        'invalid-villagers',
        'Saved villager record is malformed. Your current session was left unchanged.',
      );
    }
    if (!baselineById.has(rawVillager.id)) {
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

  if (savedVillagersById.size !== baseline.villagers.length) {
    return fail(
      'invalid-villagers',
      'Saved data does not include all village residents. Your current session was left unchanged.',
    );
  }

  const hydratedVillagers: VillageVillagerState[] = [];
  const savedVillagers: SavedVillagerState[] = [];
  const claimedWellWorkKeys = new Set<string>();
  const claimedBuilderSiteIds = new Set<string>();
  let stoneSpotClaimedByVillagerId: string | null = null;
  let foodSpotClaimedByVillagerId: string | null = null;
  const allowedActivities =
    sourceVersion === 1 ? VALID_V1_ACTIVITIES : VALID_ACTIVITIES;

  for (const baselineEntry of baseline.villagers) {
    const rawVillager = savedVillagersById.get(baselineEntry.id)!;
    const idleRoute = baselineEntry.villager.route;
    const ticksPerCell = baselineEntry.villager.ticksPerCell;

    if (
      !isNonNegativeInt(rawVillager.routeIndex) ||
      rawVillager.routeIndex >= idleRoute.length ||
      !isNonNegativeInt(rawVillager.segmentTick) ||
      rawVillager.segmentTick >= ticksPerCell ||
      !isNonNegativeInt(rawVillager.tickCount)
    ) {
      return fail(
        'invalid-villagers',
        `Saved position state for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
      );
    }

    const routeIndex = normalizeZero(rawVillager.routeIndex);
    const segmentTick = normalizeZero(rawVillager.segmentTick);
    const tickCount = normalizeZero(rawVillager.tickCount);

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
      const to = idleRoute[(routeIndex + 1) % idleRoute.length];
      position = interpolateSegmentPosition(from, to, segmentTick, ticksPerCell);
      currentCell = roundToCell(position);
      facing = getCardinalDirectionBetween(from, to);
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
        rawReturn.segmentTick >= ticksPerCell ||
        (rawReturn.taskKind !== 'gather-water' &&
          rawReturn.taskKind !== 'gather-stone' &&
          rawReturn.taskKind !== 'construct-building' &&
          (sourceVersion !== 2 || rawReturn.taskKind !== 'tend-plot'))
      ) {
        return fail(
          'invalid-villagers',
          `Saved return path for ${baselineEntry.label} is invalid. Your current session was left unchanged.`,
        );
      }

      const pathValidation = validateWalkablePathWithoutBuildings(
        map,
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

      if (rawReturn.taskKind === 'gather-stone') {
        if (stoneSpotClaimedByVillagerId !== null) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the single stone work spot. Your current session was left unchanged.',
          );
        }
        stoneSpotClaimedByVillagerId = baselineEntry.id;
      }

      if (rawReturn.taskKind === 'tend-plot') {
        if (foodSpotClaimedByVillagerId !== null) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the single growing-plot work spot. Your current session was left unchanged.',
          );
        }
        foodSpotClaimedByVillagerId = baselineEntry.id;
      }

      const returnRouteIndex = normalizeZero(rawReturn.routeIndex);
      const returnSegmentTick = normalizeZero(rawReturn.segmentTick);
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
        map,
        placedFootprints,
        taskRoute,
      );
      const returnRouteValidation = validateWalkablePathWithoutBuildings(
        map,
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
      } else if (activity === 'moving-to-plot' || activity === 'tending-plot') {
        const expectedPhase =
          activity === 'tending-plot' ? 'tending' : 'moving-to-plot';
        if (
          rawTask.kind !== 'tend-plot' ||
          rawTask.phase !== expectedPhase ||
          rawTask.targetPropId !== baseline.foodPlotPropId ||
          !cellsEqual(targetCell, baseline.foodPlotCell) ||
          !cellsEqual(workCell, baseline.foodWorkCell) ||
          !isPositiveInt(rawTask.workTicksRequired) ||
          !isNonNegativeInt(rawTask.workTicksElapsed) ||
          rawTask.workTicksElapsed >= rawTask.workTicksRequired
        ) {
          return fail(
            'inconsistent-state',
            `Saved growing-plot task for ${baselineEntry.label} is inconsistent. Your current session was left unchanged.`,
          );
        }

        if (foodSpotClaimedByVillagerId !== null) {
          return fail(
            'inconsistent-state',
            'Saved data assigns multiple villagers to the single growing-plot work spot. Your current session was left unchanged.',
          );
        }
        foodSpotClaimedByVillagerId = baselineEntry.id;

        const taskState = parseTaskMotionState(
          taskRoute,
          workCell,
          targetCell,
          expectedPhase === 'tending',
          rawTask.routeIndex,
          rawTask.segmentTick,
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
          targetPropId: baseline.foodPlotPropId,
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
        if (taskRoute.length - 1 - connectorStartIndexInRoute > returnRoute.length - 1) {
          return fail(
            'inconsistent-state',
            `Saved construction route for ${baselineEntry.label} has an inconsistent connector index. Your current session was left unchanged.`,
          );
        }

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

    if (
      cellsEqual(currentCell, baseline.stoneWorkCell) &&
      stoneSpotClaimedByVillagerId !== null &&
      stoneSpotClaimedByVillagerId !== baselineEntry.id
    ) {
      return fail(
        'inconsistent-state',
        'Saved villager positions overlap on the stone-gathering work spot. Your current session was left unchanged.',
      );
    }

    if (
      cellsEqual(currentCell, baseline.foodWorkCell) &&
      foodSpotClaimedByVillagerId !== null &&
      foodSpotClaimedByVillagerId !== baselineEntry.id
    ) {
      return fail(
        'inconsistent-state',
        'Saved villager positions overlap on the growing-plot work spot. Your current session was left unchanged.',
      );
    }

    hydratedVillagers.push({
      ...baselineEntry,
      activity,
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
      activity,
      activeTask: hydratedActiveTask ? cloneTask(hydratedActiveTask) : null,
      returnState: hydratedReturnState ? cloneReturnState(hydratedReturnState) : null,
    });
  }

  const state: VillageSimulationState = {
    ...baseline,
    villagers: hydratedVillagers,
    resources,
    completedWaterTasks,
    completedStoneTasks,
    completedFoodTasks,
    completedBuildings,
    buildingPlacement: {
      ...createInitialBuildingPlacementState(),
      placedBuildings,
      nextBuildingNumber,
    },
  };

  const canonicalSave: VillageSaveV2 = {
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
    placedBuildings: savedPlacedBuildings,
    villagers: savedVillagers,
  };

  return {
    ok: true,
    save: canonicalSave,
    state,
    migratedFromVersion: sourceVersion === 1 ? 1 : null,
  };
}

function parseTaskMotionState(
  route: readonly GridCell[],
  workCell: GridCell,
  targetCell: GridCell,
  atWorkSpot: boolean,
  rawRouteIndex: unknown,
  rawSegmentTick: unknown,
  ticksPerCell: number,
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
    rawSegmentTick >= ticksPerCell
  ) {
    return null;
  }

  const routeIndex = normalizeZero(rawRouteIndex);
  const segmentTick = normalizeZero(rawSegmentTick);
  const from = route[routeIndex];
  const to = route[routeIndex + 1];
  const position = interpolateSegmentPosition(from, to, segmentTick, ticksPerCell);
  return {
    routeIndex,
    segmentTick,
    position,
    currentCell: roundToCell(position),
    facing: getCardinalDirectionBetween(from, to),
  };
}
