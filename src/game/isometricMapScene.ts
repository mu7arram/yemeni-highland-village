import * as Phaser from 'phaser';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  clampCameraCenter,
  clampCell,
  clampZoom,
  getDepthKey,
  getFootprintAnchorWorld,
  getMapWorldBounds,
  getTileDiamond,
  gridToWorld,
  isInBounds,
  screenToWorld,
  stepCell,
  worldToCell,
  type CameraTransform,
  type CardinalDirection,
  type Footprint,
  type GridCell,
  type WorldBounds,
  type WorldPoint,
} from '../world/iso';
import {
  DEFAULT_SELECTED_CELL,
  getPropAtCell,
  withGrowingPlotAt,
  type MapCell,
  type MapProp,
  type SampleMap,
  type TerrainKind,
} from '../world/sampleMap';
import {
  BUILDING_SPECS,
  GROWING_FIELD_KIND,
  PLACEHOLDER_BUILDING_KIND,
  PLACEHOLDER_BUILDING_SPEC,
  RAIN_CISTERN_KIND,
  enterPlacementMode,
  evaluateBuildingPlacement,
  exitPlacementMode,
  getPlacedBuildingAtCell,
  setPlacementCandidate,
  type BuildingKind,
  type PlacedBuilding,
  type PlacementEvaluation,
} from '../sim/buildingPlacement';
import {
  serializeVillageSimulation,
  summarizeVillageSave,
  validateAndHydrateVillageSave,
  type VillageSave,
} from '../sim/villageSave';
import {
  CONSTRUCTION_STONE_COST,
  advanceVillageSimulationElapsed,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  buildPlacementValidationContext,
  confirmVillageBuildingPlacement,
  createVillageSimulation,
  deriveFamilyArrivalStatus,
  deriveFirstChapterProgress,
  deriveSecondChapterProgress,
  findFoodPlotProp,
  getAllFoodFields,
  getAvailableFoodWorkCells,
  getAvailableStoneWorkCells,
  getAvailableWellWorkCells,
  getConstructionProgress,
  getConstructionSiteBuilder,
  getConstructionSiteById,
  getDailyFoodRequirement,
  getDailyWaterRequirement,
  getDayProgress,
  getTaskProgress,
  getVillagerById,
  hasCompletedRainCistern,
  isFullUpkeepActiveNow,
  recordFirstChapterVillagerSelection,
  resumeFirstChapter,
  resumeSecondChapter,
  skipFirstChapter,
  skipSecondChapter,
  stopTendPlotTask,
  stopVillagerTask,
  type CreateVillageSimulationOptions,
  type DayPhase,
  type FirstChapterMode,
  type VillageSimulationState,
  type VillageVillagerState,
  type VillagerActivity,
} from '../sim/waterGathering';
import type {
  ConstructionSiteSnapshot,
  LoadSaveCommandResult,
  MapSnapshot,
  PanDirection,
  PlacementCommandResult,
  PlacementFeedbackSnapshot,
  PlacementPreviewSnapshot,
  TaskCommandResult,
  VillagerSnapshot,
} from './mapBridge';
import {
  DRAG_THRESHOLD_PX,
  completePointerInteraction,
  pickVillagerAtWorldPoint,
  type ActivePointerState,
  type DragState,
  type PinchState,
} from './pointerInput';
import {
  VILLAGE_ASSET_BY_KEY,
  VILLAGE_ASSET_SPECS,
  VILLAGER_1_WALK_ATLAS_KEY,
  VILLAGER_1_WALK_ATLAS_SPEC,
  getBuildingAssetSpec,
  getPropPicture,
  getVillagerAssetKey,
  getWallPieceFrame,
  isVillagerBehindTree,
  resolveVillageAssetUrl,
  shouldFlipVillagerSprite,
  type VillageAssetKey,
  type VillageAssetSpec,
} from './villageAssets';
import {
  Villager1Animator,
  deriveVillager1MotionContext,
  isWalkAtlasEligibleVillager,
} from './villager1Animator';
import { SIMULATION_TICK_MS } from '../sim/villagerMovement';
import {
  SURROUNDING_ITEMS,
  getCameraPadding,
  getMinZoomForViewport,
} from './surroundings';
import {
  TREE_STRIP_POINT_COUNT,
  computeRopeCenterForAnchor,
  isAnimatedTreeAssetKey,
} from './environmentalMotion';
import {
  EnvironmentalMotionController,
  type EnvironmentalMotionMetrics,
} from './environmentalMotionController';

export const DAY_PHASE_LIGHTING: Record<
  DayPhase,
  { readonly color: number; readonly alpha: number }
> = {
  morning: { color: 0xf7d794, alpha: 0.1 },
  midday: { color: 0xfff8e7, alpha: 0 },
  evening: { color: 0xd97b38, alpha: 0.16 },
  night: { color: 0x1c2b4a, alpha: 0.26 },
};

/** Strength of a tree picture while a villager is behind it. */
const TREE_FADED_ALPHA = 0.5;

/** Time a tree takes to fade fully between clear and faded. */
const TREE_FADE_MS = 200;

const DAY_PHASE_LABELS: Record<DayPhase, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  night: 'Night',
};

const CHAPTER_MODE_LABELS: Record<FirstChapterMode, string> = {
  active: 'Active',
  skipped: 'Skipped',
  completed: 'Complete',
};

const TERRAIN_FILLS: Record<TerrainKind, number> = {
  'highland-soil': 0xd8ccb0,
  'terrace-soil': 0xc8bd98,
  clearing: 0xe3d9c0,
  path: 0xc9c0ac,
  'terrace-wall': 0xb7aa8f,
};

const TERRAIN_STROKES: Record<TerrainKind, number> = {
  'highland-soil': 0xc2b496,
  'terrace-soil': 0xb3a783,
  clearing: 0xcdc1a5,
  path: 0xa69c86,
  'terrace-wall': 0x998c72,
};

const VILLAGER_FACING_OFFSETS: Record<CardinalDirection, WorldPoint> = {
  north: { x: 1, y: -0.5 },
  east: { x: 1, y: 0.5 },
  south: { x: -1, y: 0.5 },
  west: { x: -1, y: -0.5 },
};

interface VillagerVisualPalette {
  readonly tunicColor: number;
  readonly sashColor: number;
  readonly wrapColor: number;
  readonly trimStyle: 'plain' | 'hem-band' | 'shoulder-band';
}

const DEFAULT_PALETTE: VillagerVisualPalette = {
  tunicColor: 0x34544c,
  sashColor: 0xa8643b,
  wrapColor: 0xf3ebd8,
  trimStyle: 'plain',
};

const VILLAGER_PALETTES: readonly VillagerVisualPalette[] = [
  DEFAULT_PALETTE,
  {
    tunicColor: 0x8e5236,
    sashColor: 0x34544c,
    wrapColor: 0xefe3c8,
    trimStyle: 'hem-band',
  },
  {
    tunicColor: 0x3e4f65,
    sashColor: 0xb68642,
    wrapColor: 0xf7f1e3,
    trimStyle: 'shoulder-band',
  },
];

function getVillagerPalette(villagerId: string): VillagerVisualPalette {
  const match = /^villager-(\d+)$/.exec(villagerId);
  if (!match) {
    return DEFAULT_PALETTE;
  }
  const num = Number.parseInt(match[1], 10);
  if (!Number.isInteger(num) || num < 1) {
    return DEFAULT_PALETTE;
  }
  return VILLAGER_PALETTES[(num - 1) % VILLAGER_PALETTES.length] ?? DEFAULT_PALETTE;
}

interface TreeVisual {
  readonly sprite: { readonly alpha: number; setAlpha(value: number): unknown };
  readonly assetKey: VillageAssetKey;
  readonly displayWidth: number;
  readonly anchorWorld: WorldPoint;
}

function cellsEqual(a: GridCell | null, b: GridCell | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.col === b.col && a.row === b.row;
}

/** Phaser 4 scene that renders and controls the 16x16 isometric sample map. */
export class IsometricMapScene extends Phaser.Scene {
  private readonly map: SampleMap;
  private readonly mapBounds: WorldBounds;
  private readonly onSnapshot: (snapshot: MapSnapshot) => void;
  private readonly simulationOptions: CreateVillageSimulationOptions;

  private selectedCell: GridCell = DEFAULT_SELECTED_CELL;
  private hoveredCell: GridCell | null = null;
  private selectedVillagerId: string | null = null;
  private cameraCenter: WorldPoint;
  private daylightOverlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private renderedDayPhase: DayPhase | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private simulation: VillageSimulationState;
  private tickAccumulatorMs = 0;
  private readonly villagerGraphics = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly villagerSprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly renderedVillagerKeys = new Map<string, string>();
  private readonly placedBuildingGraphics = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly placedBuildingSprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly renderedBuildingKeys = new Map<string, string>();
  private readonly propSprites: Array<Phaser.GameObjects.Image | Phaser.GameObjects.Rope> = [];
  private readonly treeVisuals: TreeVisual[] = [];
  private environmentalMotion: EnvironmentalMotionController | null = null;
  private readonly villagerWalkAnimators = new Map<string, Villager1Animator>();
  private foodPlotGraphics: Phaser.GameObjects.Graphics | null = null;
  private foodPlotSprite: Phaser.GameObjects.Image | null = null;
  private waitingWaterLabel: Phaser.GameObjects.Text | null = null;
  private waitingWaterBackdrop: Phaser.GameObjects.Graphics | null = null;
  private renderedFoodPlotKey: string | null = null;
  private placementFeedbackSeq = 0;
  private lastPlacementFeedback: PlacementFeedbackSnapshot | null = null;
  private lastSnapshotKey: string | null = null;
  private sessionRevision = 0;

  private readonly activePointers = new Map<number, ActivePointerState>();
  private dragState: DragState | null = null;
  private pinchState: PinchState | null = null;
  private villageViewActive = false;
  private sceneReady = false;

  constructor(
    map: SampleMap,
    onSnapshot: (snapshot: MapSnapshot) => void,
    simulationOptions: CreateVillageSimulationOptions = {},
  ) {
    super('isometric-map');
    this.map = map;
    this.mapBounds = getMapWorldBounds(map.size);
    this.onSnapshot = onSnapshot;
    this.simulationOptions = simulationOptions;
    this.simulation = createVillageSimulation(map, simulationOptions);
    this.cameraCenter = {
      x: this.mapBounds.centerX,
      y: this.mapBounds.centerY,
    };
  }

  preload(): void {
    if (typeof this.load?.image !== 'function') {
      return;
    }
    for (const spec of VILLAGE_ASSET_SPECS) {
      const url = resolveVillageAssetUrl(spec.path);
      if (spec.frameSize !== undefined) {
        this.load.spritesheet(spec.key, url, {
          frameWidth: spec.frameSize,
          frameHeight: spec.frameSize,
        });
      } else {
        this.load.image(spec.key, url);
      }
    }
    if (typeof this.load?.atlas === 'function') {
      this.load.atlas(
        VILLAGER_1_WALK_ATLAS_SPEC.key,
        resolveVillageAssetUrl(VILLAGER_1_WALK_ATLAS_SPEC.texturePath),
        resolveVillageAssetUrl(VILLAGER_1_WALK_ATLAS_SPEC.atlasPath),
      );
    }
  }

  create(): void {
    this.sceneReady = true;
    this.simulation = createVillageSimulation(this.map, this.simulationOptions);
    this.selectedVillagerId = null;
    this.tickAccumulatorMs = 0;
    this.villagerGraphics.clear();
    this.villagerSprites.clear();
    this.renderedVillagerKeys.clear();
    this.placedBuildingGraphics.clear();
    this.placedBuildingSprites.clear();
    this.renderedBuildingKeys.clear();
    this.propSprites.length = 0;
    this.treeVisuals.length = 0;
    this.villagerWalkAnimators.clear();
    this.environmentalMotion?.destroy();
    this.environmentalMotion = new EnvironmentalMotionController(this, undefined, () => {
      if (this.sceneReady) {
        this.syncVillagerVisuals(0);
      }
    });
    this.foodPlotGraphics = null;
    this.foodPlotSprite = null;
    this.waitingWaterLabel = null;
    this.waitingWaterBackdrop = null;
    this.renderedFoodPlotKey = null;
    this.daylightOverlayGraphics = null;
    this.renderedDayPhase = null;
    this.placementFeedbackSeq = 0;
    this.lastPlacementFeedback = null;
    this.lastSnapshotKey = null;
    this.sessionRevision = 0;
    this.input.addPointer(1);

    this.drawSurroundings();
    this.drawGroundLayer();
    this.drawTerraceWalls();
    this.drawPlaceholderProps();
    this.syncFoodPlotVisual();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.createVillagerVisuals();
    this.updateTreeFade(TREE_FADE_MS);

    this.daylightOverlayGraphics = this.add.graphics();
    this.daylightOverlayGraphics.setName('day-cycle-lighting');
    this.daylightOverlayGraphics.setDepth(2500);
    this.syncDaylightVisual();

    this.overlayGraphics = this.add.graphics();
    this.overlayGraphics.setName('map-overlay');
    this.overlayGraphics.setDepth(3000);

    this.resetView();
    this.redrawOverlay();
    this.registerInputHandlers();

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  override update(_time: number, delta: number): void {
    if (!this.sceneReady) return;
    const prevOverlayKey = this.getTaskOverlayKey();
    const step = advanceVillageSimulationElapsed(
      this.tickAccumulatorMs,
      delta,
      this.simulation,
      undefined,
      undefined,
      this.map,
    );
    this.tickAccumulatorMs = step.accumulatorMs;
    if (step.ticksAdvanced > 0) {
      this.simulation = step.state;
      this.syncVillagerVisuals(step.ticksAdvanced * SIMULATION_TICK_MS);
      this.syncWaitingWaterIndicator();
      this.syncPlacedBuildingVisuals();
      this.syncDaylightVisual();

      if (prevOverlayKey !== this.getTaskOverlayKey()) {
        this.redrawOverlay();
      }

      const nextSnapshotKey = this.getSnapshotDisplayKey();
      if (nextSnapshotKey !== this.lastSnapshotKey) {
        this.emitSnapshot();
      }
    }
    this.updateTreeFade(delta);
    this.environmentalMotion?.update(delta, this.cameras?.main?.worldView);
  }

  panDirection(direction: PanDirection): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    const stepWorld = 140 / Math.max(MIN_ZOOM, cam.zoom);
    const delta = {
      up: { x: 0, y: -stepWorld },
      down: { x: 0, y: stepWorld },
      left: { x: -stepWorld, y: 0 },
      right: { x: stepWorld, y: 0 },
    }[direction];

    this.applyCameraState(
      {
        x: this.cameraCenter.x + delta.x,
        y: this.cameraCenter.y + delta.y,
      },
      cam.zoom,
    );
  }

  zoomIn(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    this.applyCameraState(this.cameraCenter, cam.zoom + ZOOM_STEP);
  }

  zoomOut(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    this.applyCameraState(this.cameraCenter, cam.zoom - ZOOM_STEP);
  }

  resetView(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    const defaultZoom = this.getDefaultZoom(cam.width, cam.height);
    this.applyCameraState(
      { x: this.mapBounds.centerX, y: this.mapBounds.centerY },
      defaultZoom,
    );
  }

  selectCell(cell: GridCell): void {
    const next = clampCell(cell, this.map.size);
    if (!isInBounds(next, this.map.size)) return;
    if (this.simulation.buildingPlacement.mode.active) {
      if (cellsEqual(this.simulation.buildingPlacement.mode.candidateOrigin, next)) {
        return;
      }
      this.selectedVillagerId = null;
      this.selectedCell = next;
      this.simulation = {
        ...this.simulation,
        buildingPlacement: setPlacementCandidate(
          this.simulation.buildingPlacement,
          next,
        ),
      };
      this.redrawOverlay();
      this.emitSnapshot();
      return;
    }
    if (cellsEqual(this.selectedCell, next) && this.selectedVillagerId === null) return;
    this.selectedVillagerId = null;
    this.selectedCell = next;
    this.syncVillagerVisuals();
    this.redrawOverlay();
    this.emitSnapshot();
  }

  moveSelection(direction: CardinalDirection): void {
    if (this.simulation.buildingPlacement.mode.active) {
      const base =
        this.simulation.buildingPlacement.mode.candidateOrigin ?? this.selectedCell;
      const next = clampCell(stepCell(base, direction), this.map.size);
      this.selectedVillagerId = null;
      this.selectedCell = next;
      this.simulation = {
        ...this.simulation,
        buildingPlacement: setPlacementCandidate(
          this.simulation.buildingPlacement,
          next,
        ),
      };
      this.redrawOverlay();
      this.ensureSelectedVisible();
      this.emitSnapshot();
      return;
    }
    const next = clampCell(stepCell(this.selectedCell, direction), this.map.size);
    this.selectedVillagerId = null;
    this.selectedCell = next;
    this.syncVillagerVisuals();
    this.redrawOverlay();
    this.ensureSelectedVisible();
    this.emitSnapshot();
  }

  focusSelected(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    const selectedVillager =
      this.selectedVillagerId !== null
        ? getVillagerById(this.simulation, this.selectedVillagerId)
        : null;
    const targetWorld = selectedVillager
      ? gridToWorld(selectedVillager.villager.position)
      : gridToWorld(this.selectedCell);
    this.applyCameraState(targetWorld, cam.zoom);
  }

  selectVillager(villagerId?: string): void {
    let target: VillageVillagerState | null = null;
    if (villagerId !== undefined) {
      target = getVillagerById(this.simulation, villagerId);
    } else if (this.simulation.villagers.length > 0) {
      if (this.selectedVillagerId === null) {
        target = this.simulation.villagers[0];
      } else {
        const currentIndex = this.simulation.villagers.findIndex(
          (item) => item.id === this.selectedVillagerId,
        );
        const nextIndex =
          currentIndex >= 0 ? (currentIndex + 1) % this.simulation.villagers.length : 0;
        target = this.simulation.villagers[nextIndex];
      }
    }

    if (!target) return;
    if (this.simulation.buildingPlacement.mode.active) {
      this.simulation = {
        ...this.simulation,
        buildingPlacement: exitPlacementMode(this.simulation.buildingPlacement),
      };
    }
    this.selectedVillagerId = target.id;
    this.selectedCell = target.villager.currentCell;
    this.simulation = recordFirstChapterVillagerSelection(
      this.simulation,
      target.id,
    );
    this.syncVillagerVisuals();
    this.redrawOverlay();
    this.emitSnapshot();
  }

  deselectVillager(): void {
    if (this.selectedVillagerId === null) return;
    this.selectedVillagerId = null;
    this.syncVillagerVisuals();
    this.redrawOverlay();
    this.emitSnapshot();
  }

  assignGatherWaterTask(villagerId?: string): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before assigning a task.',
      };
    }

    const previousTaskKind = getVillagerById(this.simulation, targetId)?.activeTask?.kind;
    const result = assignGatherWaterTask(this.map, this.simulation, targetId);
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager) {
      return { ok: true, message: 'Water-gathering task assigned.' };
    }

    const workCell = updatedVillager.activeTask?.workCell;
    const spotLabel = workCell ? ` (Col ${workCell.col}, Row ${workCell.row})` : '';
    const switchSuffix =
      previousTaskKind === 'construct-building'
        ? ' (construction progress preserved)'
        : previousTaskKind === 'gather-stone'
          ? ' (stopped gathering stone)'
          : previousTaskKind === 'tend-plot'
            ? ' (stopped tending plot)'
            : '';
    return {
      ok: true,
      message:
        updatedVillager.activity === 'gathering-water'
          ? `${updatedVillager.label} is gathering water at the village well${spotLabel}${switchSuffix}.`
          : `${updatedVillager.label} is walking to the village well${spotLabel} to gather water${switchSuffix}.`,
    };
  }

  assignGatherStoneTask(villagerId?: string): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before assigning a task.',
      };
    }

    const previousTaskKind = getVillagerById(this.simulation, targetId)?.activeTask?.kind;
    const result = assignGatherStoneTask(this.map, this.simulation, targetId);
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager) {
      return { ok: true, message: 'Stone-gathering task assigned.' };
    }

    const workCell = updatedVillager.activeTask?.workCell;
    const spotLabel = workCell ? ` (Col ${workCell.col}, Row ${workCell.row})` : '';
    const switchSuffix =
      previousTaskKind === 'construct-building'
        ? ' (construction progress preserved)'
        : previousTaskKind === 'gather-water'
          ? ' (stopped gathering water)'
          : previousTaskKind === 'tend-plot'
            ? ' (stopped tending plot)'
            : '';
    return {
      ok: true,
      message:
        updatedVillager.activity === 'gathering-stone'
          ? `${updatedVillager.label} is gathering stone at the limestone boulder${spotLabel}${switchSuffix}.`
          : `${updatedVillager.label} is walking to the limestone boulder${spotLabel} to gather stone${switchSuffix}.`,
    };
  }

  assignTendPlotTask(villagerId?: string, fieldId?: string): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before assigning a task.',
      };
    }

    let preferredFieldId = fieldId;
    if (preferredFieldId === undefined) {
      const selectedField = getAllFoodFields(this.simulation).find(
        (field) =>
          field.plotCell.col === this.selectedCell.col &&
          field.plotCell.row === this.selectedCell.row,
      );
      if (selectedField) {
        preferredFieldId = selectedField.id;
      }
    }

    const previousTaskKind = getVillagerById(this.simulation, targetId)?.activeTask?.kind;
    const result = assignTendPlotTask(
      this.map,
      this.simulation,
      targetId,
      preferredFieldId,
    );
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager) {
      return { ok: true, message: 'Growing-plot tending task assigned.' };
    }

    const workCell = updatedVillager.activeTask?.workCell;
    const spotLabel = workCell ? ` (Col ${workCell.col}, Row ${workCell.row})` : '';
    const switchSuffix =
      previousTaskKind === 'construct-building'
        ? ' (construction progress preserved)'
        : previousTaskKind === 'gather-water'
          ? ' (stopped gathering water)'
          : previousTaskKind === 'gather-stone'
            ? ' (stopped gathering stone)'
            : '';
    return {
      ok: true,
      message:
        updatedVillager.activity === 'tending-plot'
          ? `${updatedVillager.label} is tending the growing plot${spotLabel}${switchSuffix}.`
          : `${updatedVillager.label} is walking to the growing plot${spotLabel} to tend it${switchSuffix}.`,
    };
  }

  stopWorkingTask(villagerId?: string): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before stopping work.',
      };
    }

    const previousTaskKind = getVillagerById(this.simulation, targetId)?.activeTask?.kind;
    const result = stopVillagerTask(this.simulation, targetId, this.map);
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager) {
      return {
        ok: true,
        message: 'Stopped working.',
      };
    }

    const progressNote =
      previousTaskKind === 'construct-building'
        ? ' Construction progress is preserved.'
        : '';
    return {
      ok: true,
      message: `${updatedVillager.label} stopped working and is returning to the village route.${progressNote}`,
    };
  }

  stopTendPlotTask(villagerId?: string): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before stopping plot tending.',
      };
    }

    const result = stopTendPlotTask(this.simulation, targetId, this.map);
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager) {
      return {
        ok: true,
        message: 'Stopped tending the growing plot.',
      };
    }

    return {
      ok: true,
      message: `${updatedVillager.label} stopped tending the growing plot and is returning to the village route.`,
    };
  }

  assignConstructBuildingTask(
    villagerId?: string,
    buildingId?: string,
  ): TaskCommandResult {
    const targetId = villagerId ?? this.selectedVillagerId;
    if (!targetId) {
      return {
        ok: false,
        message: 'Select a villager before assigning a construction site.',
      };
    }

    const previousTaskKind = getVillagerById(this.simulation, targetId)?.activeTask?.kind;
    const result = assignConstructBuildingTask(
      this.map,
      this.simulation,
      targetId,
      buildingId,
    );
    if (!result.ok) {
      return {
        ok: false,
        message: result.message,
      };
    }

    this.simulation = result.state;
    const updatedVillager = getVillagerById(this.simulation, targetId);
    if (updatedVillager && this.selectedVillagerId === targetId) {
      this.selectedCell = updatedVillager.villager.currentCell;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    if (!updatedVillager || updatedVillager.activeTask?.kind !== 'construct-building') {
      return { ok: true, message: 'Construction task assigned.' };
    }

    const site = getConstructionSiteById(
      this.simulation,
      updatedVillager.activeTask.buildingId,
    );
    const siteLabel = site
      ? ` at Col ${site.footprint.col}, Row ${site.footprint.row}`
      : '';
    const workCell = updatedVillager.activeTask.workCell;
    const spotLabel = ` (work spot Col ${workCell.col}, Row ${workCell.row})`;
    const switchSuffix =
      previousTaskKind === 'tend-plot'
        ? ' (stopped tending plot)'
        : previousTaskKind === 'gather-water'
          ? ' (stopped gathering water)'
          : previousTaskKind === 'gather-stone'
            ? ' (stopped gathering stone)'
            : previousTaskKind === 'construct-building'
              ? ' (switched construction sites)'
              : '';

    return {
      ok: true,
      message:
        updatedVillager.activity === 'constructing'
          ? `${updatedVillager.label} is constructing the site${siteLabel}${spotLabel}${switchSuffix}.`
          : `${updatedVillager.label} is walking to the construction site${siteLabel}${spotLabel}${switchSuffix}.`,
    };
  }

  enterPlacementMode(
    origin?: GridCell,
    kind: BuildingKind = PLACEHOLDER_BUILDING_KIND,
  ): void {
    const startOrigin = origin ? clampCell(origin, this.map.size) : this.selectedCell;
    if (this.villageViewActive) {
      this.villageViewActive = false;
    }
    this.selectedVillagerId = null;
    this.selectedCell = startOrigin;
    this.simulation = {
      ...this.simulation,
      buildingPlacement: enterPlacementMode(
        this.simulation.buildingPlacement,
        startOrigin,
        kind,
      ),
    };
    this.syncVillagerVisuals();
    this.redrawOverlay();
    this.emitSnapshot();
  }

  exitPlacementMode(): void {
    if (!this.simulation.buildingPlacement.mode.active) return;
    this.simulation = {
      ...this.simulation,
      buildingPlacement: exitPlacementMode(this.simulation.buildingPlacement),
    };
    this.redrawOverlay();
    this.emitSnapshot();
  }

  setPlacementCandidate(origin: GridCell): void {
    if (!this.simulation.buildingPlacement.mode.active) return;
    this.simulation = {
      ...this.simulation,
      buildingPlacement: setPlacementCandidate(
        this.simulation.buildingPlacement,
        origin,
      ),
    };
    if (isInBounds(origin, this.map.size)) {
      this.selectedCell = { col: origin.col, row: origin.row };
    }
    this.redrawOverlay();
    this.emitSnapshot();
  }

  confirmPlacement(): PlacementCommandResult {
    const result = confirmVillageBuildingPlacement(this.map, this.simulation);
    this.placementFeedbackSeq += 1;

    if (!result.ok) {
      this.lastPlacementFeedback = {
        sequence: this.placementFeedbackSeq,
        outcome: 'rejected',
        message: result.message,
      };
      this.redrawOverlay();
      this.emitSnapshot();
      return {
        ok: false,
        message: result.message,
        placedBuildingId: null,
        reasons: result.evaluation?.reasons ?? [],
      };
    }

    this.simulation = result.state;
    this.selectedCell = {
      col: result.building.footprint.col,
      row: result.building.footprint.row,
    };
    this.lastPlacementFeedback = {
      sequence: this.placementFeedbackSeq,
      outcome: 'placed',
      message: result.message,
    };
    this.syncVillagerVisuals();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
    this.emitSnapshot();

    return {
      ok: true,
      message: result.message,
      placedBuildingId: result.building.id,
      reasons: [],
    };
  }

  skipFirstChapter(): void {
    const next = skipFirstChapter(this.simulation);
    if (next === this.simulation) return;
    this.simulation = next;
    this.emitSnapshot();
  }

  resumeFirstChapter(): void {
    const next = resumeFirstChapter(this.simulation);
    if (next === this.simulation) return;
    this.simulation = next;
    this.emitSnapshot();
  }

  skipSecondChapter(): void {
    const next = skipSecondChapter(this.simulation);
    if (next === this.simulation) return;
    this.simulation = next;
    this.emitSnapshot();
  }

  resumeSecondChapter(): void {
    const next = resumeSecondChapter(this.simulation);
    if (next === this.simulation) return;
    this.simulation = next;
    this.emitSnapshot();
  }

  setVillageViewMode(active: boolean): void {
    if (active && this.simulation.buildingPlacement.mode.active) {
      return;
    }
    if (this.villageViewActive === active) {
      return;
    }
    this.villageViewActive = active;
    if (!this.sceneReady) {
      return;
    }
    if (active && this.hoveredCell !== null) {
      this.hoveredCell = null;
    }
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();
    this.redrawOverlay();
  }

  exportSave(savedAt?: string): VillageSave {
    return serializeVillageSimulation(this.map, this.simulation, savedAt);
  }

  loadSave(raw: unknown): LoadSaveCommandResult {
    if (!this.sceneReady) {
      return {
        ok: false,
        message: 'The village map is not ready yet. Try loading again in a moment.',
        summary: null,
      };
    }

    const parsed = validateAndHydrateVillageSave(
      this.map,
      raw,
      this.simulationOptions,
    );
    if (!parsed.ok) {
      return {
        ok: false,
        message: parsed.message,
        summary: null,
      };
    }

    this.simulation = parsed.state;
    this.tickAccumulatorMs = 0;
    this.selectedVillagerId = null;
    this.hoveredCell = null;
    this.selectedCell = DEFAULT_SELECTED_CELL;
    this.lastPlacementFeedback = null;
    this.sessionRevision += 1;
    this.lastSnapshotKey = null;

    for (const graphics of this.placedBuildingGraphics.values()) {
      graphics.destroy();
    }
    this.placedBuildingGraphics.clear();
    for (const sprite of this.placedBuildingSprites.values()) {
      sprite.destroy();
    }
    this.placedBuildingSprites.clear();
    this.renderedBuildingKeys.clear();
    if (this.foodPlotSprite) {
      this.foodPlotSprite.destroy();
      this.foodPlotSprite = null;
    }
    this.renderedFoodPlotKey = null;
    this.syncFoodPlotVisual();
    this.syncWaitingWaterIndicator();
    this.syncPlacedBuildingVisuals();

    const activeVillagerIds = new Set(this.simulation.villagers.map((entry) => entry.id));
    for (const [id, sprite] of this.villagerSprites.entries()) {
      if (!activeVillagerIds.has(id)) {
        sprite.destroy();
        this.villagerSprites.delete(id);
      }
    }
    for (const [id, graphics] of this.villagerGraphics.entries()) {
      if (!activeVillagerIds.has(id)) {
        graphics.destroy();
        this.villagerGraphics.delete(id);
      }
    }
    for (const entry of this.simulation.villagers) {
      this.ensureVillagerSprite(entry.id);
      if (!this.villagerGraphics.has(entry.id)) {
        const graphics = this.add.graphics();
        graphics.setName(`villager-visual-${entry.id}`);
        this.villagerGraphics.set(entry.id, graphics);
      }
    }
    this.renderedVillagerKeys.clear();
    this.villagerWalkAnimators.clear();
    this.syncVillagerVisuals();
    this.syncWaitingWaterIndicator();
    this.renderedDayPhase = null;
    this.syncDaylightVisual();
    this.environmentalMotion?.clearActiveLeaves();

    this.redrawOverlay();
    this.emitSnapshot();

    const summary = summarizeVillageSave(parsed.save);
    const migrationNote =
      parsed.migratedFromVersion !== null
        ? ` (migrated from save v${parsed.migratedFromVersion})`
        : '';
    return {
      ok: true,
      message: `Loaded saved village (Day ${summary.day} · ${DAY_PHASE_LABELS[summary.dayPhase]}, Water: ${summary.water}, Stone: ${summary.stone}, Food: ${summary.food}, In progress: ${summary.unfinishedSiteCount}, Built: ${summary.completedBuildingCount}, Guide: ${CHAPTER_MODE_LABELS[summary.chapterMode]})${migrationNote}.`,
      summary,
    };
  }

  private cleanup(): void {
    this.sceneReady = false;
    this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize, this);
    this.activePointers.clear();
    this.dragState = null;
    this.pinchState = null;
    this.villageViewActive = false;
    for (const sprite of this.villagerSprites.values()) {
      sprite.destroy();
    }
    this.villagerSprites.clear();
    this.villagerGraphics.clear();
    this.renderedVillagerKeys.clear();
    for (const sprite of this.placedBuildingSprites.values()) {
      sprite.destroy();
    }
    this.placedBuildingSprites.clear();
    this.placedBuildingGraphics.clear();
    this.renderedBuildingKeys.clear();
    for (const sprite of this.propSprites) {
      sprite.destroy();
    }
    this.propSprites.length = 0;
    this.treeVisuals.length = 0;
    this.villagerWalkAnimators.clear();
    this.environmentalMotion?.destroy();
    this.environmentalMotion = null;
    this.foodPlotGraphics = null;
    if (this.foodPlotSprite) {
      this.foodPlotSprite.destroy();
      this.foodPlotSprite = null;
    }
    if (this.waitingWaterLabel) {
      this.waitingWaterLabel.destroy();
      this.waitingWaterLabel = null;
    }
    if (this.waitingWaterBackdrop) {
      this.waitingWaterBackdrop.destroy();
      this.waitingWaterBackdrop = null;
    }
    this.renderedFoodPlotKey = null;
    this.daylightOverlayGraphics = null;
    this.renderedDayPhase = null;
    this.placementFeedbackSeq = 0;
    this.lastPlacementFeedback = null;
    this.overlayGraphics = null;
    this.lastSnapshotKey = null;
    this.sessionRevision = 0;
    this.tickAccumulatorMs = 0;
  }

  private hasLoadedTexture(key: VillageAssetKey): boolean {
    return typeof this.textures?.exists === 'function' && this.textures.exists(key);
  }

  private canUseWebGLRope(): boolean {
    const rendererType = this.sys?.game?.renderer?.type;
    return (
      typeof rendererType === 'number' &&
      rendererType === Phaser.WEBGL &&
      typeof this.add?.rope === 'function'
    );
  }

  /**
   * Adds a tree picture using a WebGL vertical Rope strip for gentle canopy
   * movement when available, or falls back to a standard Image.
   */
  private addTreePicture(
    spec: VillageAssetSpec,
    anchor: WorldPoint,
    depth: number,
    name: string,
    displayWidth = spec.displayWidth,
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Rope | null {
    if (!isAnimatedTreeAssetKey(spec.key)) {
      return this.addPicture(spec, anchor, depth, name, displayWidth);
    }

    if (this.canUseWebGLRope() && this.hasLoadedTexture(spec.key)) {
      const displayHeight = (displayWidth * spec.displayHeight) / spec.displayWidth;
      const center = computeRopeCenterForAnchor(
        anchor,
        displayWidth,
        displayHeight,
        spec.originX,
        spec.originY,
      );
      const initialPoints = Array.from({ length: TREE_STRIP_POINT_COUNT }, (_, i) => ({
        x: 0,
        y: (i / (TREE_STRIP_POINT_COUNT - 1) - 0.5) * spec.pixelHeight,
      }));
      const rope = this.add.rope(
        center.x,
        center.y,
        spec.key,
        undefined,
        initialPoints,
        false,
      );
      rope.setName(name);
      rope.setDepth(depth);
      const frameWidth = rope.frame?.width ?? spec.pixelWidth;
      const frameHeight = rope.frame?.height ?? spec.pixelHeight;
      rope.setScale(displayWidth / frameWidth, displayHeight / frameHeight);
      this.propSprites.push(rope);
      this.environmentalMotion?.registerTree(spec.key, spec, anchor, displayWidth, rope);
      return rope;
    }

    const fallbackSprite = this.addPicture(spec, anchor, depth, name, displayWidth);
    if (fallbackSprite) {
      this.environmentalMotion?.registerTree(spec.key, spec, anchor, displayWidth, null);
    }
    return fallbackSprite;
  }

  /** Exposes read-only environmental motion diagnostics for testing and profiling. */
  getEnvironmentalMotionMetrics(): EnvironmentalMotionMetrics | null {
    return this.environmentalMotion?.getMetrics() ?? null;
  }

  /** Adds a picture at its ground anchor, or returns null so the caller can draw its fallback. */
  private addPicture(
    spec: VillageAssetSpec,
    anchor: WorldPoint,
    depth: number,
    name: string,
    displayWidth = spec.displayWidth,
    frame?: number,
  ): Phaser.GameObjects.Image | null {
    if (!this.hasLoadedTexture(spec.key) || typeof this.add?.image !== 'function') {
      return null;
    }
    const sprite = this.add.image(anchor.x, anchor.y, spec.key, frame);
    sprite.setName(name);
    sprite.setOrigin(spec.originX, spec.originY);
    sprite.setDisplaySize(
      displayWidth,
      (displayWidth * spec.displayHeight) / spec.displayWidth,
    );
    sprite.setDepth(depth);
    this.propSprites.push(sprite);
    return sprite;
  }

  /** Eases each tree toward half strength while it covers a villager, and back afterwards. */
  private updateTreeFade(deltaMs: number): void {
    if (this.treeVisuals.length === 0) return;
    const villagerPoints = this.simulation.villagers.map((entry) =>
      gridToWorld(entry.villager.position),
    );
    const maxStep = ((1 - TREE_FADED_ALPHA) * deltaMs) / TREE_FADE_MS;
    for (const { sprite, assetKey, displayWidth, anchorWorld } of this.treeVisuals) {
      const covers = villagerPoints.some((point) =>
        isVillagerBehindTree(assetKey, displayWidth, anchorWorld, point),
      );
      const target = covers ? TREE_FADED_ALPHA : 1;
      if (sprite.alpha === target) continue;
      sprite.setAlpha(
        target < sprite.alpha
          ? Math.max(target, sprite.alpha - maxStep)
          : Math.min(target, sprite.alpha + maxStep),
      );
    }
  }

  private ensureVillagerSprite(villagerId: string): Phaser.GameObjects.Image | null {
    const existing = this.villagerSprites.get(villagerId);
    if (existing) {
      return existing;
    }
    const assetKey = getVillagerAssetKey(villagerId);
    if (!assetKey || !this.hasLoadedTexture(assetKey) || typeof this.add?.image !== 'function') {
      return null;
    }
    const spec = VILLAGE_ASSET_BY_KEY[assetKey];
    const sprite = this.add.image(0, 0, spec.key);
    sprite.setName(`villager-sprite-${villagerId}`);
    sprite.setOrigin(spec.originX, spec.originY);
    sprite.setDisplaySize(spec.displayWidth, spec.displayHeight);
    this.villagerSprites.set(villagerId, sprite);
    return sprite;
  }

  private createVillagerVisuals(): void {
    for (const entry of this.simulation.villagers) {
      this.ensureVillagerSprite(entry.id);
      const graphics = this.add.graphics();
      graphics.setName(`villager-visual-${entry.id}`);
      this.villagerGraphics.set(entry.id, graphics);
    }
    this.syncVillagerVisuals();
  }

  private hasLoadedAtlasFrame(frameName: string): boolean {
    if (
      typeof this.textures?.exists !== 'function' ||
      !this.textures.exists(VILLAGER_1_WALK_ATLAS_KEY) ||
      typeof this.textures?.get !== 'function'
    ) {
      return false;
    }
    const texture = this.textures.get(VILLAGER_1_WALK_ATLAS_KEY);
    return typeof texture?.has === 'function' && texture.has(frameName);
  }

  private applyVillagerWalkVisual(
    entry: VillageVillagerState,
    sprite: Phaser.GameObjects.Image,
    animDeltaMs: number,
  ): void {
    let animator = this.villagerWalkAnimators.get(entry.id);
    if (!animator) {
      animator = new Villager1Animator();
      this.villagerWalkAnimators.set(entry.id, animator);
    }
    const context = deriveVillager1MotionContext(this.simulation, entry);
    const out = animator.step({
      worldPos: gridToWorld(entry.villager.position),
      facing: entry.villager.facing,
      isStationary: context.isStationary,
      deltaMs: animDeltaMs,
      reducedMotion: this.environmentalMotion?.isReducedMotion() ?? false,
      documentHidden: this.environmentalMotion?.isDocumentHidden() ?? false,
      upcomingCorner: context.upcomingCorner,
      anticLeadInRemainingMs: context.anticLeadInRemainingMs,
      remainingWestWorkApproachWorldPx: context.remainingWestWorkApproachWorldPx,
    });

    if (this.hasLoadedAtlasFrame(out.frameName)) {
      if (
        sprite.texture?.key !== VILLAGER_1_WALK_ATLAS_KEY ||
        sprite.frame?.name !== out.frameName
      ) {
        sprite.setTexture(VILLAGER_1_WALK_ATLAS_KEY, out.frameName);
      }
      sprite.setOrigin(
        VILLAGER_1_WALK_ATLAS_SPEC.originX,
        VILLAGER_1_WALK_ATLAS_SPEC.originY,
      );
      sprite.setDisplaySize(
        VILLAGER_1_WALK_ATLAS_SPEC.displayWidth,
        VILLAGER_1_WALK_ATLAS_SPEC.displayHeight,
      );
      sprite.setFlipX(out.flipX);
      return;
    }

    const staticSpec = VILLAGE_ASSET_BY_KEY['villager-1'];
    if (sprite.texture?.key !== staticSpec.key) {
      sprite.setTexture(staticSpec.key);
    }
    sprite.setOrigin(staticSpec.originX, staticSpec.originY);
    sprite.setDisplaySize(staticSpec.displayWidth, staticSpec.displayHeight);
    sprite.setFlipX(shouldFlipVillagerSprite(entry.villager.facing));
  }

  private syncVillagerVisuals(animDeltaMs = 0): void {
    const activeIds = new Set(this.simulation.villagers.map((entry) => entry.id));
    for (const [id, sprite] of this.villagerSprites.entries()) {
      if (!activeIds.has(id)) {
        sprite.destroy();
        this.villagerSprites.delete(id);
      }
    }
    for (const [id, graphics] of this.villagerGraphics.entries()) {
      if (!activeIds.has(id)) {
        graphics.destroy();
        this.villagerGraphics.delete(id);
        this.renderedVillagerKeys.delete(id);
      }
    }
    for (const id of this.villagerWalkAnimators.keys()) {
      if (!activeIds.has(id) || !isWalkAtlasEligibleVillager(id)) {
        this.villagerWalkAnimators.delete(id);
      }
    }

    for (const entry of this.simulation.villagers) {
      let graphics = this.villagerGraphics.get(entry.id);
      if (!graphics) {
        graphics = this.add.graphics();
        this.villagerGraphics.set(entry.id, graphics);
        this.renderedVillagerKeys.delete(entry.id);
      }
      if (!this.villagerSprites.has(entry.id)) {
        this.ensureVillagerSprite(entry.id);
      }

      const worldPos = gridToWorld(entry.villager.position);
      const depth = getDepthKey(worldPos, 2);
      graphics.setPosition(worldPos.x, worldPos.y);
      graphics.setDepth(depth);

      const sprite = this.villagerSprites.get(entry.id);
      if (sprite) {
        sprite.setPosition(worldPos.x, worldPos.y);
        sprite.setDepth(depth);
        if (isWalkAtlasEligibleVillager(entry.id)) {
          this.applyVillagerWalkVisual(entry, sprite, animDeltaMs);
        } else {
          sprite.setFlipX(shouldFlipVillagerSprite(entry.villager.facing));
        }
      }

      const isSelected =
        !this.villageViewActive && this.selectedVillagerId === entry.id;
      const progress = getTaskProgress(
        entry.activeTask,
        this.simulation.buildingPlacement.placedBuildings,
      );
      const progressBucket = Math.floor(progress * 20);
      const hasSprite = sprite !== undefined;
      const visualKey = `${hasSprite}|${this.villageViewActive}|${entry.villager.facing}|${isSelected}|${entry.activity}|${progressBucket}`;

      if (this.renderedVillagerKeys.get(entry.id) !== visualKey) {
        this.renderedVillagerKeys.set(entry.id, visualKey);
        if (hasSprite) {
          graphics.clear();
          this.drawVillagerHudCues(
            graphics,
            entry.villager.facing,
            isSelected,
            entry.activity,
            progress,
            -50,
          );
        } else {
          this.drawVillagerPlaceholder(
            graphics,
            entry.id,
            entry.villager.facing,
            isSelected,
            entry.activity,
            progress,
          );
        }
      }
    }
  }

  private drawVillagerHudCues(
    graphics: Phaser.GameObjects.Graphics,
    facing: CardinalDirection,
    isSelected: boolean,
    activity: VillagerActivity,
    gatheringProgress: number,
    barY: number,
  ): void {
    const facingOffset = VILLAGER_FACING_OFFSETS[facing];

    if (isSelected) {
      graphics.lineStyle(2.5, 0x263a31, 0.95);
      graphics.strokeEllipse(0, 1, 34, 17);
      graphics.lineStyle(1.5, 0xfbf9f3, 0.95);
      graphics.strokeEllipse(0, 1, 28, 14);
    }

    if (activity === 'gathering-water') {
      graphics.fillStyle(0x3a5d53, 1);
      graphics.lineStyle(1.2, 0x263a31, 0.95);
      graphics.fillCircle(facingOffset.x * 9, -8, 4);
      graphics.strokeCircle(facingOffset.x * 9, -8, 4);
    } else if (activity === 'gathering-stone') {
      graphics.fillStyle(0xa79d89, 1);
      graphics.lineStyle(1.2, 0x5c5344, 0.95);
      graphics.fillRect(facingOffset.x * 9 - 4, -12, 8, 7);
      graphics.strokeRect(facingOffset.x * 9 - 4, -12, 8, 7);
    } else if (!this.villageViewActive && activity === 'waiting-for-water') {
      graphics.fillStyle(0xf7ecda, 1);
      graphics.lineStyle(1.4, 0x8c5a2b, 0.95);
      graphics.fillCircle(0, barY + 2, 7);
      graphics.strokeCircle(0, barY + 2, 7);
      graphics.fillStyle(0x5b330d, 1);
      graphics.fillRect(-1, barY - 2, 2, 5);
      graphics.fillRect(-1, barY + 4.5, 2, 2);
    } else if (activity === 'tending-plot') {
      graphics.fillStyle(0x5c7a3b, 1);
      graphics.lineStyle(1.2, 0x3d5c2e, 0.95);
      graphics.fillRect(facingOffset.x * 9 - 4, -12, 8, 6);
      graphics.strokeRect(facingOffset.x * 9 - 4, -12, 8, 6);
    } else if (activity === 'constructing') {
      graphics.fillStyle(0xc4b8a0, 1);
      graphics.lineStyle(1.2, 0x8c5a2b, 0.95);
      graphics.fillRect(facingOffset.x * 9 - 4, -12, 8, 7);
      graphics.strokeRect(facingOffset.x * 9 - 4, -12, 8, 7);
    }

    if (
      !this.villageViewActive &&
      (activity === 'gathering-water' ||
        activity === 'gathering-stone' ||
        activity === 'tending-plot' ||
        activity === 'constructing')
    ) {
      const barWidth = 28;
      const barHeight = 5;
      const barX = -barWidth / 2;
      const fillWidth = Math.max(2, Math.round((barWidth - 2) * gatheringProgress));

      graphics.fillStyle(0xfbf9f3, 0.96);
      graphics.lineStyle(1.2, 0x263a31, 0.95);
      graphics.fillRect(barX, barY, barWidth, barHeight);
      graphics.strokeRect(barX, barY, barWidth, barHeight);

      graphics.fillStyle(
        activity === 'gathering-stone'
          ? 0x76553d
          : activity === 'tending-plot'
            ? 0x3d5c2e
            : activity === 'constructing'
              ? 0x8c5a2b
              : 0x2c6e63,
        1,
      );
      graphics.fillRect(barX + 1, barY + 1, fillWidth, barHeight - 2);
    }
  }

  private drawVillagerPlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    villagerId: string,
    facing: CardinalDirection,
    isSelected: boolean,
    activity: VillagerActivity,
    gatheringProgress: number,
  ): void {
    const facingOffset = VILLAGER_FACING_OFFSETS[facing];
    const palette = getVillagerPalette(villagerId);
    graphics.clear();

    if (isSelected) {
      graphics.lineStyle(2.5, 0x263a31, 0.95);
      graphics.strokeEllipse(0, 1, 34, 17);
      graphics.lineStyle(1.5, 0xfbf9f3, 0.95);
      graphics.strokeEllipse(0, 1, 28, 14);
    }

    // Ground-contact shadow centered at local (0, 0)
    graphics.fillStyle(0x554d40, 0.28);
    graphics.fillEllipse(0, 1, 22, 11);

    // Feet touching ground contact
    graphics.fillStyle(0x3f362b, 1);
    graphics.fillEllipse(-3.5, -1, 6, 4);
    graphics.fillEllipse(3.5, -1, 6, 4);

    // Tapered highland tunic rising upward from ground contact
    graphics.fillStyle(palette.tunicColor, 1);
    graphics.lineStyle(1.5, 0x263a31, 0.95);
    graphics.beginPath();
    graphics.moveTo(-8, -3);
    graphics.lineTo(8, -3);
    graphics.lineTo(6, -21);
    graphics.lineTo(-6, -21);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Non-color trim variation per villager alongside palette contrast
    if (palette.trimStyle === 'hem-band') {
      graphics.fillStyle(palette.wrapColor, 0.92);
      graphics.fillRect(-7.5, -6, 15, 2.5);
    } else if (palette.trimStyle === 'shoulder-band') {
      graphics.lineStyle(2.2, palette.wrapColor, 0.95);
      graphics.beginPath();
      graphics.moveTo(-5, -20);
      graphics.lineTo(5, -11);
      graphics.strokePath();
    }

    // Waist sash
    graphics.fillStyle(palette.sashColor, 1);
    graphics.fillRect(-6.5, -13, 13, 4);

    // Small shoulder/hip satchel opposite the facing direction
    graphics.fillStyle(0x76553d, 0.95);
    graphics.fillCircle(-facingOffset.x * 5, -13, 3);

    // Head and highland wrap/cap
    graphics.fillStyle(0xd5a982, 1);
    graphics.lineStyle(1.5, 0x3f362b, 0.95);
    graphics.fillCircle(0, -27, 6);
    graphics.strokeCircle(0, -27, 6);

    graphics.fillStyle(palette.wrapColor, 1);
    graphics.lineStyle(1.5, 0x76553d, 0.95);
    graphics.fillEllipse(0, -32, 13, 6);
    graphics.strokeEllipse(0, -32, 13, 6);

    // Subtle facing indicator on the head
    graphics.fillStyle(0x2f271f, 0.95);
    graphics.fillCircle(facingOffset.x * 2.4, -27 + facingOffset.y * 1.4, 1.5);

    this.drawVillagerHudCues(
      graphics,
      facing,
      false,
      activity,
      gatheringProgress,
      -45,
    );
  }

  private getMinZoom(): number {
    const cam = this.cameras.main;
    return getMinZoomForViewport(cam.width, cam.height, MIN_ZOOM, MAX_ZOOM);
  }

  private getDefaultZoom(viewportWidth: number, viewportHeight: number): number {
    if (viewportWidth < 460) {
      return clampZoom(0.5);
    }
    if (viewportWidth < 720) {
      return clampZoom(0.6);
    }
    // Larger windows show the village larger, not just more land around it.
    return clampZoom(Math.max(0.75, Math.min(viewportWidth / 1920, viewportHeight / 1150, 1.1)));
  }

  private getCameraTransform(): CameraTransform {
    const cam = this.cameras.main;
    return {
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
      zoom: cam.zoom,
      viewportWidth: cam.width,
      viewportHeight: cam.height,
    };
  }

  private applyCameraState(targetCenter: WorldPoint, targetZoom: number): void {
    const cam = this.cameras.main;
    const zoom = clampZoom(targetZoom, this.getMinZoom(), MAX_ZOOM);
    const clampedCenter = clampCameraCenter(
      targetCenter,
      this.mapBounds,
      cam.width,
      cam.height,
      zoom,
      getCameraPadding(zoom),
    );

    cam.setZoom(zoom);
    cam.centerOn(clampedCenter.x, clampedCenter.y);
    this.cameraCenter = clampedCenter;
    this.emitSnapshot();
  }

  private ensureSelectedVisible(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    const world = gridToWorld(this.selectedCell);
    const halfViewW = cam.width / (2 * cam.zoom);
    const halfViewH = cam.height / (2 * cam.zoom);
    // Wide enough to keep the selected tile clear of the controls over the map edges.
    const marginX = Math.min(120 / cam.zoom, halfViewW * 0.45);
    const marginY = Math.min(200 / cam.zoom, halfViewH * 0.6);

    let nextX = this.cameraCenter.x;
    let nextY = this.cameraCenter.y;

    if (world.x < this.cameraCenter.x - (halfViewW - marginX)) {
      nextX = world.x + (halfViewW - marginX);
    } else if (world.x > this.cameraCenter.x + (halfViewW - marginX)) {
      nextX = world.x - (halfViewW - marginX);
    }

    if (world.y < this.cameraCenter.y - (halfViewH - marginY)) {
      nextY = world.y + (halfViewH - marginY);
    } else if (world.y > this.cameraCenter.y + (halfViewH - marginY)) {
      nextY = world.y - (halfViewH - marginY);
    }

    if (nextX !== this.cameraCenter.x || nextY !== this.cameraCenter.y) {
      this.applyCameraState({ x: nextX, y: nextY }, cam.zoom);
    }
  }

  private handleScaleResize(gameSize: Phaser.Structs.Size): void {
    if (!this.sceneReady) return;
    const width = Math.max(1, Math.round(gameSize.width));
    const height = Math.max(1, Math.round(gameSize.height));
    const cam = this.cameras.main;
    cam.setSize(width, height);
    this.applyCameraState(this.cameraCenter, cam.zoom);
  }

  private getTaskOverlayKey(): string {
    const villagerKey = this.simulation.villagers
      .map((entry) => {
        const task = entry.activeTask;
        const workKey = task ? `${task.workCell.col},${task.workCell.row}` : 'none';
        return `${entry.id}:${entry.activity}:${task?.kind ?? 'none'}:${task?.routeIndex ?? -1}:${workKey}`;
      })
      .join(';');
    const siteKey = this.simulation.buildingPlacement.placedBuildings
      .map((building) => {
        const builder = getConstructionSiteBuilder(this.simulation, building.id);
        return `${building.id}:${building.status}:${builder?.id ?? 'none'}`;
      })
      .join(';');
    return `${villagerKey}|${siteKey}`;
  }

  private getSnapshotDisplayKey(): string {
    const { placedBuildings, mode } = this.simulation.buildingPlacement;
    const villagerKey = this.simulation.villagers
      .map((entry) => {
        const progressBucket = Math.floor(
          getTaskProgress(entry.activeTask, placedBuildings) * 20,
        );
        const workCell = entry.activeTask?.workCell;
        const workKey = workCell ? `${workCell.col},${workCell.row}` : 'none';
        const buildingId =
          entry.activeTask?.kind === 'construct-building'
            ? entry.activeTask.buildingId
            : 'none';
        return `${entry.id}:${entry.villager.currentCell.col},${entry.villager.currentCell.row}:${entry.villager.facing}:${entry.activity}:${entry.activeTask?.kind ?? 'none'}:${workKey}:${buildingId}:${progressBucket}`;
      })
      .join(';');
    const buildingKey = placedBuildings
      .map((building) => {
        const progressBucket = Math.floor(getConstructionProgress(building) * 20);
        const builder = getConstructionSiteBuilder(this.simulation, building.id);
        return `${building.id}:${building.status}:${progressBucket}:${builder?.id ?? 'none'}`;
      })
      .join(';');
    const availableWellCount = getAvailableWellWorkCells(
      this.map,
      this.simulation,
    ).length;
    const availableStoneCount = getAvailableStoneWorkCells(
      this.map,
      this.simulation,
    ).length;
    const availableFoodCount = getAvailableFoodWorkCells(
      this.map,
      this.simulation,
    ).length;
    const candidateKey = mode.candidateOrigin
      ? `${mode.candidateOrigin.col},${mode.candidateOrigin.row}`
      : 'none';
    const feedbackKey = this.lastPlacementFeedback?.sequence ?? 0;
    const { dayCycle } = this.simulation;
    const dayProgressBucket = Math.floor(getDayProgress(dayCycle) * 20);
    const upkeepKey = dayCycle.lastUpkeep
      ? `${dayCycle.lastUpkeep.day},${dayCycle.lastUpkeep.consumed},${dayCycle.lastUpkeep.shortage},${dayCycle.lastUpkeep.waterConsumed},${dayCycle.lastUpkeep.waterShortage}`
      : 'none';
    const { firstChapter } = this.simulation;
    const chapterKey = `${firstChapter.mode}:${firstChapter.villagerSelected}:${firstChapter.completedOnDay ?? 'none'}:${firstChapter.prerequisitesMetOnDay ?? 'none'}:${this.simulation.secondChapter.mode}:${this.simulation.secondChapter.completedOnDay ?? 'none'}:${this.simulation.secondChapter.sustainedNineAtDawn}`;
    return `${this.sessionRevision}|${villagerKey}|${this.simulation.resources.water},${this.simulation.resources.stone},${this.simulation.resources.food}|${this.simulation.completedWaterTasks},${this.simulation.completedStoneTasks},${this.simulation.completedFoodTasks},${this.simulation.completedBuildings}|${this.simulation.arrivedFamilies.length}|${dayCycle.day}:${dayCycle.phase}:${dayCycle.isTired}:${dayProgressBucket}:${upkeepKey}|${chapterKey}|${this.selectedVillagerId ?? 'none'}|${availableWellCount},${availableStoneCount},${availableFoodCount}|${mode.active}:${candidateKey}:${placedBuildings.length}:${feedbackKey}|${buildingKey}`;
  }

  private buildPlacementPreviewSnapshot(): PlacementPreviewSnapshot | null {
    const { mode } = this.simulation.buildingPlacement;
    if (!mode.active || mode.candidateOrigin === null) {
      return null;
    }
    const evaluation = evaluateBuildingPlacement(
      this.map,
      buildPlacementValidationContext(this.simulation),
      mode.candidateOrigin,
      mode.selectedKind,
    );
    return {
      kind: evaluation.kind,
      origin: evaluation.origin,
      footprint: evaluation.footprint,
      anchor: evaluation.anchor,
      valid: evaluation.valid,
      siteValid: evaluation.siteValid,
      stoneCost: evaluation.stoneCost,
      availableStone: evaluation.availableStone,
      hasEnoughStone: evaluation.hasEnoughStone,
      primaryReason: evaluation.primaryReason,
      reasons: evaluation.reasons,
      message: evaluation.message,
    };
  }

  private emitSnapshot(): void {
    if (!this.sceneReady) return;
    const cam = this.cameras.main;
    const availableWellCount = getAvailableWellWorkCells(
      this.map,
      this.simulation,
    ).length;
    const availableStoneCount = getAvailableStoneWorkCells(
      this.map,
      this.simulation,
    ).length;
    const availableFoodCount = getAvailableFoodWorkCells(
      this.map,
      this.simulation,
    ).length;
    const placedBuildings = this.simulation.buildingPlacement.placedBuildings;
    const villagers: VillagerSnapshot[] = this.simulation.villagers.map((entry) => ({
      id: entry.id,
      label: entry.label,
      currentCell: entry.villager.currentCell,
      facing: entry.villager.facing,
      activity: entry.activity,
      hasActiveTask: entry.activeTask !== null,
      activeTaskKind: entry.activeTask?.kind ?? null,
      isWaitingForWater: entry.activity === 'waiting-for-water',
      isStationaryHome: entry.villager.route.length === 1,
      gatheringProgress: getTaskProgress(entry.activeTask, placedBuildings),
      assignedWorkCell: entry.activeTask ? entry.activeTask.workCell : null,
      assignedBuildingId:
        entry.activeTask?.kind === 'construct-building'
          ? entry.activeTask.buildingId
          : null,
    }));

    const familyStatus = deriveFamilyArrivalStatus(this.simulation);
    const housesWithFamily = new Set(
      this.simulation.arrivedFamilies.map((item) => item.houseId),
    );
    const constructionSites: ConstructionSiteSnapshot[] = placedBuildings.map(
      (building, index) => {
        const builder = getConstructionSiteBuilder(this.simulation, building.id);
        const builderPhase =
          builder?.activeTask?.kind === 'construct-building'
            ? builder.activeTask.phase
            : null;
        const isHouse = building.kind === PLACEHOLDER_BUILDING_KIND;
        const hasFamily = isHouse && housesWithFamily.has(building.id);
        const familyMessage = !isHouse
          ? null
          : hasFamily
            ? 'Family moved in'
            : familyStatus.waitingHouseId === building.id
              ? familyStatus.statusMessage
              : building.status === 'completed' && familyStatus.noMoreFamiliesWaiting
                ? 'No more families are waiting'
                : null;
        const displayLabel =
          building.kind === GROWING_FIELD_KIND
            ? `Growing Field #${index + 1}`
            : building.kind === RAIN_CISTERN_KIND
              ? `Rain Cistern`
              : `Highland House #${index + 1}`;
        return {
          id: building.id,
          kind: building.kind,
          label: displayLabel,
          origin: { col: building.footprint.col, row: building.footprint.row },
          footprint: building.footprint,
          workCell: building.workCell,
          status: building.status,
          stoneCost: building.stoneCost,
          progress: getConstructionProgress(building),
          workTicksCompleted: building.workTicksCompleted,
          workTicksRequired: building.workTicksRequired,
          assignedBuilderId: builder?.id ?? null,
          assignedBuilderLabel: builder?.label ?? null,
          builderPhase,
          hasFamily,
          familyMessage,
        };
      },
    );
    const unfinishedSiteCount = placedBuildings.filter(
      (item) => item.status === 'under-construction',
    ).length;

    this.lastSnapshotKey = this.getSnapshotDisplayKey();

    this.onSnapshot({
      sessionRevision: this.sessionRevision,
      selectedCell: this.selectedCell,
      hoveredCell: this.hoveredCell,
      selectedVillagerId: this.selectedVillagerId,
      villagers,
      waterCount: this.simulation.resources.water,
      completedWaterTasks: this.simulation.completedWaterTasks,
      availableWellWorkPositions: availableWellCount,
      totalWellWorkPositions: this.simulation.wellWorkCells.length,
      stoneCount: this.simulation.resources.stone,
      completedStoneTasks: this.simulation.completedStoneTasks,
      availableStoneWorkPositions: availableStoneCount,
      totalStoneWorkPositions: 1,
      foodCount: this.simulation.resources.food,
      completedFoodTasks: this.simulation.completedFoodTasks,
      availableFoodWorkPositions: availableFoodCount,
      totalFoodWorkPositions: getAllFoodFields(this.simulation).length,
      foodPlotCell: this.simulation.foodPlotCell,
      foodWorkCell: this.simulation.foodWorkCell,
      foodHarvestYield: this.simulation.foodHarvestYield,
      day: this.simulation.dayCycle.day,
      dayPhase: this.simulation.dayCycle.phase,
      dayProgress: getDayProgress(this.simulation.dayCycle),
      tickInDay: this.simulation.dayCycle.tickInDay,
      ticksPerDay: this.simulation.dayCycle.ticksPerDay,
      dailyFoodRequired: getDailyFoodRequirement(
        this.simulation.villagers.length,
        this.simulation.dayCycle.foodPerVillagerPerDay,
      ),
      foodPerVillagerPerDay: this.simulation.dayCycle.foodPerVillagerPerDay,
      dailyWaterRequired: getDailyWaterRequirement(
        this.simulation.villagers.length,
        this.simulation.dayCycle.waterPerVillagerPerDay,
      ),
      waterPerVillagerPerDay: this.simulation.dayCycle.waterPerVillagerPerDay,
      isWaterUpkeepActive: isFullUpkeepActiveNow(
        this.simulation.firstChapter,
        this.simulation.dayCycle.day,
      ),
      isTired: this.simulation.dayCycle.isTired,
      isPlotWaitingForWater: this.simulation.villagers.some(
        (entry) => entry.activity === 'waiting-for-water',
      ),
      lastDailyUpkeep: this.simulation.dayCycle.lastUpkeep,
      arrivedFamilies: this.simulation.arrivedFamilies,
      familyStatus,
      rainCisternCompleted: hasCompletedRainCistern(placedBuildings),
      buildingStoneCost: CONSTRUCTION_STONE_COST,
      unfinishedSiteCount,
      completedBuildingCount: this.simulation.completedBuildings,
      constructionSites,
      placementActive: this.simulation.buildingPlacement.mode.active,
      placementKind: this.simulation.buildingPlacement.mode.selectedKind,
      placementPreview: this.buildPlacementPreviewSnapshot(),
      placedBuildings,
      lastPlacementFeedback: this.lastPlacementFeedback,
      firstChapter: deriveFirstChapterProgress(this.simulation),
      secondChapter: deriveSecondChapterProgress(this.simulation),
      zoom: cam.zoom,
      minZoom: this.getMinZoom(),
      maxZoom: MAX_ZOOM,
      viewportWidth: cam.width,
      viewportHeight: cam.height,
    });
  }

  private registerInputHandlers(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      this.activePointers.set(pointer.id, { x: pointer.x, y: pointer.y });

      if (this.activePointers.size === 1) {
        this.pinchState = null;
        this.dragState = {
          pointerId: pointer.id,
          startX: pointer.x,
          startY: pointer.y,
          lastX: pointer.x,
          lastY: pointer.y,
          dragged: false,
        };
      } else if (this.activePointers.size >= 2) {
        this.dragState = null;
        this.pinchState = this.measurePinch();
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (this.activePointers.has(pointer.id)) {
        this.activePointers.set(pointer.id, { x: pointer.x, y: pointer.y });
      }

      if (this.activePointers.size >= 2 && this.pinchState) {
        const nextPinch = this.measurePinch();
        if (nextPinch) {
          this.handlePinchMove(this.pinchState, nextPinch);
          this.pinchState = nextPinch;
        }
        return;
      }

      if (this.dragState && pointer.id === this.dragState.pointerId && pointer.isDown) {
        const totalMove = Math.hypot(
          pointer.x - this.dragState.startX,
          pointer.y - this.dragState.startY,
        );
        if (totalMove > DRAG_THRESHOLD_PX) {
          this.dragState.dragged = true;
        }

        if (this.dragState.dragged) {
          const cam = this.cameras.main;
          const dxWorld = (this.dragState.lastX - pointer.x) / cam.zoom;
          const dyWorld = (this.dragState.lastY - pointer.y) / cam.zoom;
          this.applyCameraState(
            {
              x: this.cameraCenter.x + dxWorld,
              y: this.cameraCenter.y + dyWorld,
            },
            cam.zoom,
          );
        }

        this.dragState.lastX = pointer.x;
        this.dragState.lastY = pointer.y;
        return;
      }

      if (!this.villageViewActive && !pointer.isDown && !pointer.wasTouch) {
        const candidate = worldToCell(
          screenToWorld({ x: pointer.x, y: pointer.y }, this.getCameraTransform()),
        );
        const nextHovered = isInBounds(candidate, this.map.size) ? candidate : null;
        let changed = false;

        if (!cellsEqual(this.hoveredCell, nextHovered)) {
          this.hoveredCell = nextHovered;
          changed = true;
        }

        if (
          this.simulation.buildingPlacement.mode.active &&
          nextHovered !== null &&
          !cellsEqual(this.simulation.buildingPlacement.mode.candidateOrigin, nextHovered)
        ) {
          this.selectedCell = nextHovered;
          this.simulation = {
            ...this.simulation,
            buildingPlacement: setPlacementCandidate(
              this.simulation.buildingPlacement,
              nextHovered,
            ),
          };
          changed = true;
        }

        if (changed) {
          this.redrawOverlay();
          this.emitSnapshot();
        }
      }
    });

    const handlePointerEnd = (pointer: Phaser.Input.Pointer, isOutside: boolean) => {
      const result = completePointerInteraction(
        {
          activePointers: this.activePointers,
          dragState: this.dragState,
          pinchState: this.pinchState,
        },
        {
          pointerId: pointer.id,
          x: pointer.x,
          y: pointer.y,
          isOutside,
          wasCanceled: pointer.wasCanceled,
        },
      );

      this.dragState = result.dragState;
      this.pinchState = result.pinchState;

      if (result.shouldSelect && !this.villageViewActive) {
        const pointerWorld = screenToWorld(
          { x: pointer.x, y: pointer.y },
          this.getCameraTransform(),
        );
        const picked = worldToCell(pointerWorld);

        if (this.simulation.buildingPlacement.mode.active) {
          if (isInBounds(picked, this.map.size)) {
            this.selectedCell = picked;
            this.simulation = {
              ...this.simulation,
              buildingPlacement: setPlacementCandidate(
                this.simulation.buildingPlacement,
                picked,
              ),
            };
            this.confirmPlacement();
          } else {
            const evaluation = evaluateBuildingPlacement(
              this.map,
              buildPlacementValidationContext(this.simulation),
              picked,
              this.simulation.buildingPlacement.mode.selectedKind,
            );
            this.placementFeedbackSeq += 1;
            this.lastPlacementFeedback = {
              sequence: this.placementFeedbackSeq,
              outcome: 'rejected',
              message: evaluation.message,
            };
            this.redrawOverlay();
            this.emitSnapshot();
          }
          return;
        }

        const pickedVillager = pickVillagerAtWorldPoint(
          pointerWorld,
          picked,
          this.simulation.villagers.map((entry) => ({
            id: entry.id,
            worldPosition: gridToWorld(entry.villager.position),
            currentCell: entry.villager.currentCell,
          })),
        );

        if (pickedVillager) {
          this.selectVillager(pickedVillager.id);
        } else if (isInBounds(picked, this.map.size)) {
          this.selectedVillagerId = null;
          this.selectedCell = picked;
          this.syncVillagerVisuals();
          this.redrawOverlay();
          this.emitSnapshot();
        }
      }
    };

    this.input.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      handlePointerEnd(pointer, false);
    });
    this.input.on(
      Phaser.Input.Events.POINTER_UP_OUTSIDE,
      (pointer: Phaser.Input.Pointer) => {
        handlePointerEnd(pointer, true);
      },
    );

    this.input.on(Phaser.Input.Events.GAME_OUT, () => {
      if (this.hoveredCell !== null) {
        this.hoveredCell = null;
        this.redrawOverlay();
        this.emitSnapshot();
      }
    });

    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (
        pointer: Phaser.Input.Pointer,
        _currentlyOver: Phaser.GameObjects.GameObject[],
        _deltaX: number,
        deltaY: number,
      ) => {
        if (deltaY === 0) return;
        const cam = this.cameras.main;
        const zoomStep = deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
        const nextZoom = clampZoom(cam.zoom + zoomStep, this.getMinZoom(), MAX_ZOOM);
        if (nextZoom === cam.zoom) return;

        const worldBefore = screenToWorld(
          { x: pointer.x, y: pointer.y },
          this.getCameraTransform(),
        );

        const nextCenter: WorldPoint = {
          x: worldBefore.x - (pointer.x - cam.width / 2) / nextZoom,
          y: worldBefore.y - (pointer.y - cam.height / 2) / nextZoom,
        };

        this.applyCameraState(nextCenter, nextZoom);
      },
    );
  }

  private measurePinch(): PinchState | null {
    const entries = Array.from(this.activePointers.values());
    if (entries.length < 2) return null;
    const first = entries[0];
    const second = entries[1];
    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      midX: (first.x + second.x) / 2,
      midY: (first.y + second.y) / 2,
    };
  }

  private handlePinchMove(prev: PinchState, next: PinchState): void {
    const cam = this.cameras.main;
    let nextZoom = cam.zoom;
    if (prev.distance > 0 && next.distance > 0) {
      nextZoom = clampZoom(
        cam.zoom * (next.distance / prev.distance),
        this.getMinZoom(),
        MAX_ZOOM,
      );
    }

    const dxWorld = (prev.midX - next.midX) / cam.zoom;
    const dyWorld = (prev.midY - next.midY) / cam.zoom;

    this.applyCameraState(
      {
        x: this.cameraCenter.x + dxWorld,
        y: this.cameraCenter.y + dyWorld,
      },
      nextZoom,
    );
  }

  /** Draws the land around the village. Without its picture, the plain background shows. */
  private drawSurroundings(): void {
    const outerLand = this.addPicture(
      VILLAGE_ASSET_BY_KEY['outer-land'],
      { x: this.mapBounds.centerX, y: this.mapBounds.centerY },
      5,
      'outer-land-sprite',
    );
    if (!outerLand) return;

    for (const item of SURROUNDING_ITEMS) {
      const anchor = gridToWorld(item);
      const spec = VILLAGE_ASSET_BY_KEY[item.assetKey];
      const depth = getDepthKey(anchor, 1);
      const name = `surrounding-${item.assetKey}`;
      if (isAnimatedTreeAssetKey(spec.key)) {
        this.addTreePicture(spec, anchor, depth, name, item.displayWidth);
      } else {
        this.addPicture(spec, anchor, depth, name, item.displayWidth);
      }
    }
  }

  private drawGroundLayer(): void {
    const groundPicture = this.addPicture(
      VILLAGE_ASSET_BY_KEY['village-ground'],
      { x: this.mapBounds.centerX, y: this.mapBounds.centerY },
      10,
      'village-ground-sprite',
    );
    if (groundPicture) return;

    const graphics = this.add.graphics();
    graphics.setDepth(10);

    for (const cell of this.map.cells) {
      this.drawGroundCell(graphics, cell);
    }

    // Subtle outer border around the 16x16 village diamond
    graphics.lineStyle(2, 0x76553d, 0.55);
    this.strokeVillageBorder(graphics);
  }

  private strokeVillageBorder(graphics: Phaser.GameObjects.Graphics): void {
    const { cols, rows } = this.map.size;
    const [north, east, south, west] = [
      { col: -0.5, row: -0.5 },
      { col: cols - 0.5, row: -0.5 },
      { col: cols - 0.5, row: rows - 0.5 },
      { col: -0.5, row: rows - 0.5 },
    ].map(gridToWorld);

    graphics.beginPath();
    graphics.moveTo(north.x, north.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(west.x, west.y);
    graphics.closePath();
    graphics.strokePath();
  }

  private drawGroundCell(graphics: Phaser.GameObjects.Graphics, cell: MapCell): void {
    const [top, right, bottom, left] = getTileDiamond(cell);
    const center = gridToWorld(cell);

    graphics.fillStyle(TERRAIN_FILLS[cell.terrain], 1);
    graphics.lineStyle(1, TERRAIN_STROKES[cell.terrain], 0.9);
    graphics.beginPath();
    graphics.moveTo(top.x, top.y);
    graphics.lineTo(right.x, right.y);
    graphics.lineTo(bottom.x, bottom.y);
    graphics.lineTo(left.x, left.y);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Non-color surface cues to distinguish terrain bands and paths clearly
    if (cell.terrain === 'terrace-soil') {
      graphics.lineStyle(1, 0x8f8364, 0.55);
      graphics.beginPath();
      graphics.moveTo(center.x - 28, center.y - 4);
      graphics.lineTo(center.x + 28, center.y + 4);
      graphics.moveTo(center.x - 18, center.y + 10);
      graphics.lineTo(center.x + 20, center.y + 14);
      graphics.strokePath();
    } else if (cell.terrain === 'path') {
      graphics.fillStyle(0xb5aa94, 0.95);
      graphics.fillEllipse(center.x - 12, center.y - 4, 16, 8);
      graphics.fillEllipse(center.x + 14, center.y + 5, 14, 7);
    } else if (cell.terrain === 'clearing') {
      graphics.lineStyle(1, 0xb8aa8e, 0.55);
      graphics.strokeCircle(center.x, center.y, 4);
    }
  }

  private drawTerraceWalls(): void {
    const wallHeight = 16;

    for (const cell of this.map.cells) {
      if (cell.terrain !== 'terrace-wall') continue;

      const anchor = gridToWorld(cell);
      const depth = getDepthKey(anchor, 0);
      const wallPicture = this.addPicture(
        VILLAGE_ASSET_BY_KEY['terrace-walls'],
        anchor,
        depth,
        `terrace-wall-${cell.col}-${cell.row}`,
        undefined,
        getWallPieceFrame(this.map, cell),
      );
      if (wallPicture) continue;

      const [top, right, bottom, left] = getTileDiamond(cell);
      const graphics = this.add.graphics();
      graphics.setDepth(depth);

      // South-west face
      graphics.fillStyle(0x9a8d75, 1);
      graphics.beginPath();
      graphics.moveTo(left.x, left.y);
      graphics.lineTo(bottom.x, bottom.y);
      graphics.lineTo(bottom.x, bottom.y - wallHeight);
      graphics.lineTo(left.x, left.y - wallHeight);
      graphics.closePath();
      graphics.fillPath();

      // South-east face
      graphics.fillStyle(0x82755f, 1);
      graphics.beginPath();
      graphics.moveTo(bottom.x, bottom.y);
      graphics.lineTo(right.x, right.y);
      graphics.lineTo(right.x, right.y - wallHeight);
      graphics.lineTo(bottom.x, bottom.y - wallHeight);
      graphics.closePath();
      graphics.fillPath();

      // Top stone cap
      graphics.fillStyle(0xbcb096, 1);
      graphics.lineStyle(1.5, 0x625744, 0.95);
      graphics.beginPath();
      graphics.moveTo(top.x, top.y - wallHeight);
      graphics.lineTo(right.x, right.y - wallHeight);
      graphics.lineTo(bottom.x, bottom.y - wallHeight);
      graphics.lineTo(left.x, left.y - wallHeight);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();

      // Subtle masonry line on the front faces
      graphics.lineStyle(1, 0x625744, 0.55);
      graphics.beginPath();
      graphics.moveTo(left.x + 8, left.y - wallHeight * 0.45 + 4);
      graphics.lineTo(bottom.x, bottom.y - wallHeight * 0.45);
      graphics.lineTo(right.x - 8, right.y - wallHeight * 0.45 + 4);
      graphics.strokePath();
    }
  }

  private getEffectiveMap(): SampleMap {
    return withGrowingPlotAt(
      this.map,
      this.simulation.foodPlotCell,
      this.simulation.foodPlotPropId,
    );
  }

  private drawPlaceholderProps(): void {
    for (const prop of this.map.props) {
      if (prop.kind === 'growing-plot') {
        continue;
      }
      const anchorWorld = getFootprintAnchorWorld(prop.footprint);
      const depth = getDepthKey(anchorWorld, 1);

      const picture = getPropPicture(prop);
      const propSpec = picture ? VILLAGE_ASSET_BY_KEY[picture.assetKey] : null;
      const sprite =
        picture &&
        propSpec &&
        (isAnimatedTreeAssetKey(propSpec.key)
          ? this.addTreePicture(
              propSpec,
              anchorWorld,
              depth,
              `prop-sprite-${prop.id}`,
              picture.displayWidth,
            )
          : this.addPicture(
              propSpec,
              anchorWorld,
              depth,
              `prop-sprite-${prop.id}`,
              picture.displayWidth,
            ));
      if (sprite) {
        if (prop.kind === 'terrace-tree') {
          this.treeVisuals.push({ sprite, ...picture, anchorWorld });
        }
        continue;
      }

      const graphics = this.add.graphics();
      graphics.setDepth(depth);

      this.drawFootprintOutline(graphics, prop.footprint, 0x76553d, 0.35, 1.5);

      switch (prop.kind) {
        case 'stone-house':
          this.drawStoneHousePlaceholder(graphics, prop);
          break;
        case 'granary':
          this.drawGranaryPlaceholder(graphics, prop, anchorWorld);
          break;
        case 'well':
          this.drawWellPlaceholder(graphics, anchorWorld);
          break;
        case 'terrace-tree':
          this.drawTreePlaceholder(graphics, prop, anchorWorld);
          break;
        case 'boulder':
          this.drawBoulderPlaceholder(
            graphics,
            anchorWorld,
            prop.id === this.simulation.stonePropId,
          );
          break;
      }
    }
  }

  private syncDaylightVisual(): void {
    const graphics = this.daylightOverlayGraphics;
    if (!graphics) return;

    const phase = this.simulation.dayCycle.phase;
    if (this.renderedDayPhase === phase) {
      return;
    }

    graphics.clear();
    const lighting = DAY_PHASE_LIGHTING[phase];
    if (lighting.alpha > 0) {
      graphics.fillStyle(lighting.color, lighting.alpha);
      graphics.fillRect(
        this.mapBounds.minX - 2400,
        this.mapBounds.minY - 2400,
        this.mapBounds.width + 4800,
        this.mapBounds.height + 4800,
      );
    }
    this.renderedDayPhase = phase;
  }

  private syncWaitingWaterIndicator(): void {
    const waitingVillager = this.simulation.villagers.find(
      (entry) => entry.activity === 'waiting-for-water',
    );
    if (this.villageViewActive || !waitingVillager) {
      this.waitingWaterLabel?.setVisible(false);
      this.waitingWaterBackdrop?.setVisible(false);
      return;
    }

    const plotWorld = gridToWorld(this.simulation.foodPlotCell);
    const labelX = plotWorld.x;
    const labelY = plotWorld.y - 68;
    const depth = 2900;

    if (typeof this.add?.graphics === 'function') {
      if (!this.waitingWaterBackdrop) {
        this.waitingWaterBackdrop = this.add.graphics();
        this.waitingWaterBackdrop.setName('waiting-for-water-backdrop');
      }
      this.waitingWaterBackdrop.clear();
      this.waitingWaterBackdrop.setPosition(labelX, labelY);
      this.waitingWaterBackdrop.setDepth(depth);
      this.waitingWaterBackdrop.fillStyle(0xf7ecda, 0.96);
      this.waitingWaterBackdrop.lineStyle(1.5, 0x8c5a2b, 0.95);
      this.waitingWaterBackdrop.fillRect(-66, -12, 132, 24);
      this.waitingWaterBackdrop.strokeRect(-66, -12, 132, 24);
      this.waitingWaterBackdrop.setVisible(true);
    }

    if (typeof this.add?.text === 'function') {
      if (!this.waitingWaterLabel) {
        this.waitingWaterLabel = this.add.text(labelX, labelY, '! Waiting for water', {
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#5b330d',
        });
        this.waitingWaterLabel.setName('waiting-for-water-label');
        this.waitingWaterLabel.setOrigin(0.5, 0.5);
      } else {
        this.waitingWaterLabel.setPosition(labelX, labelY);
      }
      this.waitingWaterLabel.setDepth(depth + 1);
      this.waitingWaterLabel.setVisible(true);
    }
  }

  private syncFoodPlotVisual(): void {
    const effectiveMap = this.getEffectiveMap();
    const plotProp = findFoodPlotProp(effectiveMap, this.simulation.foodPlotPropId);
    if (!plotProp) {
      if (this.foodPlotGraphics) {
        this.foodPlotGraphics.destroy();
        this.foodPlotGraphics = null;
      }
      if (this.foodPlotSprite) {
        this.foodPlotSprite.destroy();
        this.foodPlotSprite = null;
      }
      this.renderedFoodPlotKey = null;
      return;
    }

    const hasPlotTexture = this.hasLoadedTexture('cultivated-plot');
    const renderKey = `${hasPlotTexture}|${plotProp.id}:${plotProp.footprint.col},${plotProp.footprint.row}`;
    if (this.foodPlotGraphics && this.renderedFoodPlotKey === renderKey) {
      return;
    }

    const anchorWorld = getFootprintAnchorWorld(plotProp.footprint);
    const depth = getDepthKey(anchorWorld, 1);

    if (hasPlotTexture && typeof this.add?.image === 'function') {
      const spec = VILLAGE_ASSET_BY_KEY['cultivated-plot'];
      if (!this.foodPlotSprite) {
        this.foodPlotSprite = this.add.image(anchorWorld.x, anchorWorld.y, spec.key);
        this.foodPlotSprite.setName('food-plot-sprite');
      } else {
        this.foodPlotSprite.setPosition(anchorWorld.x, anchorWorld.y);
      }
      this.foodPlotSprite.setOrigin(spec.originX, spec.originY);
      this.foodPlotSprite.setDisplaySize(spec.displayWidth, spec.displayHeight);
      this.foodPlotSprite.setDepth(depth);
    } else if (this.foodPlotSprite) {
      this.foodPlotSprite.destroy();
      this.foodPlotSprite = null;
    }

    if (!this.foodPlotGraphics) {
      this.foodPlotGraphics = this.add.graphics();
      this.foodPlotGraphics.setName('food-plot-visual');
    }

    this.foodPlotGraphics.clear();
    this.foodPlotGraphics.setDepth(depth);
    if (!this.foodPlotSprite) {
      this.drawFootprintOutline(
        this.foodPlotGraphics,
        plotProp.footprint,
        0x76553d,
        0.35,
        1.5,
      );
      this.drawGrowingPlotPlaceholder(this.foodPlotGraphics, plotProp);
    }
    this.renderedFoodPlotKey = renderKey;
  }

  private getFootprintCorners(
    footprint: Footprint,
  ): readonly [WorldPoint, WorldPoint, WorldPoint, WorldPoint] {
    const minCol = footprint.col - 0.42;
    const maxCol = footprint.col + footprint.cols - 0.58;
    const minRow = footprint.row - 0.42;
    const maxRow = footprint.row + footprint.rows - 0.58;

    return [
      gridToWorld({ col: minCol, row: minRow }),
      gridToWorld({ col: maxCol, row: minRow }),
      gridToWorld({ col: maxCol, row: maxRow }),
      gridToWorld({ col: minCol, row: maxRow }),
    ];
  }

  private drawFootprintOutline(
    graphics: Phaser.GameObjects.Graphics,
    footprint: Footprint,
    color: number,
    alpha: number,
    lineWidth: number,
  ): void {
    const [north, east, south, west] = this.getFootprintCorners(footprint);
    graphics.lineStyle(lineWidth, color, alpha);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(west.x, west.y);
    graphics.closePath();
    graphics.strokePath();
  }

  private drawStoneHousePlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    prop: MapProp,
  ): void {
    const [north, east, south, west] = this.getFootprintCorners(prop.footprint);
    const height = prop.visualHeight;

    // South-west stone facade
    graphics.fillStyle(0xd2c3a7, 1);
    graphics.beginPath();
    graphics.moveTo(west.x, west.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(south.x, south.y - height);
    graphics.lineTo(west.x, west.y - height);
    graphics.closePath();
    graphics.fillPath();

    // South-east shaded facade
    graphics.fillStyle(0xb7a688, 1);
    graphics.beginPath();
    graphics.moveTo(south.x, south.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(east.x, east.y - height);
    graphics.lineTo(south.x, south.y - height);
    graphics.closePath();
    graphics.fillPath();

    // Whitewashed highland upper frieze band
    const friezeTop = height;
    const friezeBottom = height - 10;
    graphics.fillStyle(0xf2ece0, 0.95);
    graphics.beginPath();
    graphics.moveTo(west.x, west.y - friezeBottom);
    graphics.lineTo(south.x, south.y - friezeBottom);
    graphics.lineTo(south.x, south.y - friezeTop);
    graphics.lineTo(west.x, west.y - friezeTop);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(0xe2d9c8, 0.95);
    graphics.beginPath();
    graphics.moveTo(south.x, south.y - friezeBottom);
    graphics.lineTo(east.x, east.y - friezeBottom);
    graphics.lineTo(east.x, east.y - friezeTop);
    graphics.lineTo(south.x, south.y - friezeTop);
    graphics.closePath();
    graphics.fillPath();

    // Flat terrace roof
    graphics.fillStyle(0xdfd3bc, 1);
    graphics.lineStyle(1.5, 0x5c4f3d, 0.9);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y - height);
    graphics.lineTo(east.x, east.y - height);
    graphics.lineTo(south.x, south.y - height);
    graphics.lineTo(west.x, west.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Simple window/door cutouts on the south-west wall
    const midSwX = (west.x + south.x) / 2;
    const midSwY = (west.y + south.y) / 2;
    graphics.fillStyle(0x3f362b, 0.9);
    graphics.fillRect(midSwX - 7, midSwY - 20, 14, 18);
    graphics.fillRect(midSwX - 18, midSwY - 38, 10, 10);
    graphics.fillRect(midSwX + 8, midSwY - 34, 10, 10);
  }

  private drawGranaryPlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    prop: MapProp,
    anchor: WorldPoint,
  ): void {
    const height = prop.visualHeight;
    const halfW = 28;
    const halfH = 14;

    graphics.fillStyle(0xc6b391, 1);
    graphics.beginPath();
    graphics.moveTo(anchor.x - halfW, anchor.y);
    graphics.lineTo(anchor.x, anchor.y + halfH);
    graphics.lineTo(anchor.x, anchor.y + halfH - height);
    graphics.lineTo(anchor.x - halfW, anchor.y - height);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(0xa99675, 1);
    graphics.beginPath();
    graphics.moveTo(anchor.x, anchor.y + halfH);
    graphics.lineTo(anchor.x + halfW, anchor.y);
    graphics.lineTo(anchor.x + halfW, anchor.y - height);
    graphics.lineTo(anchor.x, anchor.y + halfH - height);
    graphics.closePath();
    graphics.fillPath();

    graphics.fillStyle(0xe1d6bf, 1);
    graphics.lineStyle(1.5, 0x5c4f3d, 0.9);
    graphics.beginPath();
    graphics.moveTo(anchor.x, anchor.y - halfH - height);
    graphics.lineTo(anchor.x + halfW, anchor.y - height);
    graphics.lineTo(anchor.x, anchor.y + halfH - height);
    graphics.lineTo(anchor.x - halfW, anchor.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }

  private drawWellPlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    anchor: WorldPoint,
  ): void {
    // Low stone cylinder rim anchored at ground contact
    graphics.fillStyle(0x9a8f7a, 1);
    graphics.lineStyle(1.5, 0x554d40, 0.95);
    graphics.fillEllipse(anchor.x, anchor.y + 3, 44, 24);
    graphics.strokeEllipse(anchor.x, anchor.y + 3, 44, 24);

    graphics.fillStyle(0xb9ad96, 1);
    graphics.fillEllipse(anchor.x, anchor.y - 6, 44, 22);
    graphics.strokeEllipse(anchor.x, anchor.y - 6, 44, 22);

    graphics.fillStyle(0x3a5d53, 1);
    graphics.fillEllipse(anchor.x, anchor.y - 6, 26, 12);
  }

  private drawTreePlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    prop: MapProp,
    anchor: WorldPoint,
  ): void {
    // Ground shadow
    graphics.fillStyle(0x554d40, 0.22);
    graphics.fillEllipse(anchor.x, anchor.y + 2, 42, 20);

    // Trunk
    graphics.fillStyle(0x6e5139, 1);
    graphics.fillRect(anchor.x - 4, anchor.y - 18, 8, 20);

    // Layered geometric canopy
    const crownY = anchor.y - prop.visualHeight + 10;
    graphics.fillStyle(0x4c6850, 1);
    graphics.fillCircle(anchor.x - 11, crownY + 8, 14);
    graphics.fillCircle(anchor.x + 12, crownY + 8, 13);
    graphics.fillStyle(0x5e7c61, 1);
    graphics.fillCircle(anchor.x, crownY, 17);
    graphics.fillStyle(0x739374, 0.85);
    graphics.fillCircle(anchor.x - 4, crownY - 5, 10);
  }

  private drawBoulderPlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    anchor: WorldPoint,
    isStoneSource = false,
  ): void {
    graphics.fillStyle(0x554d40, 0.2);
    graphics.fillEllipse(anchor.x, anchor.y + 3, 36, 16);

    graphics.fillStyle(0xa79d89, 1);
    graphics.lineStyle(1.5, 0x5c5344, 0.9);
    graphics.beginPath();
    graphics.moveTo(anchor.x - 16, anchor.y + 2);
    graphics.lineTo(anchor.x - 10, anchor.y - 12);
    graphics.lineTo(anchor.x + 4, anchor.y - 15);
    graphics.lineTo(anchor.x + 17, anchor.y - 2);
    graphics.lineTo(anchor.x + 6, anchor.y + 7);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    if (isStoneSource) {
      // Subtle geometric quarry chip and work-spot cue for the designated stone source
      graphics.lineStyle(1.5, 0x76553d, 0.85);
      graphics.strokeEllipse(anchor.x, anchor.y + 2, 46, 22);
      graphics.fillStyle(0xc4b8a0, 1);
      graphics.lineStyle(1.2, 0x5c5344, 0.9);
      graphics.fillRect(anchor.x - 4, anchor.y - 4, 8, 6);
      graphics.strokeRect(anchor.x - 4, anchor.y - 4, 8, 6);
    }
  }

  private drawGrowingPlotPlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    prop: MapProp,
  ): void {
    const [north, east, south, west] = this.getFootprintCorners(prop.footprint);
    const borderHeight = 4;

    // Low neutral stone/earth bed sides
    graphics.fillStyle(0x9a896e, 1);
    graphics.lineStyle(1.2, 0x5a4531, 0.95);
    graphics.beginPath();
    graphics.moveTo(west.x, west.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(south.x, south.y - borderHeight);
    graphics.lineTo(west.x, west.y - borderHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    graphics.fillStyle(0x837258, 1);
    graphics.beginPath();
    graphics.moveTo(south.x, south.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(east.x, east.y - borderHeight);
    graphics.lineTo(south.x, south.y - borderHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Tilled neutral soil top surface
    graphics.fillStyle(0x7b6147, 1);
    graphics.lineStyle(1.5, 0x3d5c2e, 0.9);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y - borderHeight);
    graphics.lineTo(east.x, east.y - borderHeight);
    graphics.lineTo(south.x, south.y - borderHeight);
    graphics.lineTo(west.x, west.y - borderHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Three parallel neutral geometric furrow lines along the plot axis
    graphics.lineStyle(1.5, 0x5c7a3b, 0.9);
    for (const fraction of [0.28, 0.5, 0.72]) {
      const startX = north.x + (west.x - north.x) * fraction;
      const startY = north.y + (west.y - north.y) * fraction - borderHeight;
      const endX = east.x + (south.x - east.x) * fraction;
      const endY = east.y + (south.y - east.y) * fraction - borderHeight;
      graphics.beginPath();
      graphics.moveTo(startX, startY);
      graphics.lineTo(endX, endY);
      graphics.strokePath();
    }
  }

  private syncPlacedBuildingVisuals(): void {
    const activeIds = new Set(
      this.simulation.buildingPlacement.placedBuildings.map((building) => building.id),
    );
    for (const [id, sprite] of this.placedBuildingSprites.entries()) {
      if (!activeIds.has(id)) {
        sprite.destroy();
        this.placedBuildingSprites.delete(id);
      }
    }
    for (const [id, graphics] of this.placedBuildingGraphics.entries()) {
      if (!activeIds.has(id)) {
        graphics.destroy();
        this.placedBuildingGraphics.delete(id);
        this.renderedBuildingKeys.delete(id);
      }
    }

    for (const building of this.simulation.buildingPlacement.placedBuildings) {
      const anchorWorld = getFootprintAnchorWorld(building.footprint);
      const depth = getDepthKey(anchorWorld, 1);
      const buildingSpec =
        building.kind === PLACEHOLDER_BUILDING_KIND
          ? getBuildingAssetSpec(building.status)
          : building.kind === GROWING_FIELD_KIND && building.status === 'completed'
            ? VILLAGE_ASSET_BY_KEY['cultivated-plot']
            : building.kind === RAIN_CISTERN_KIND && building.status === 'completed'
              ? VILLAGE_ASSET_BY_KEY['rain-cistern']
              : null;
      const hasBuildingTexture =
        buildingSpec !== null &&
        this.hasLoadedTexture(buildingSpec.key) &&
        typeof this.add?.image === 'function';

      let sprite = this.placedBuildingSprites.get(building.id);
      if (hasBuildingTexture && buildingSpec) {
        if (!sprite) {
          sprite = this.add.image(anchorWorld.x, anchorWorld.y, buildingSpec.key);
          sprite.setName(`placed-building-sprite-${building.id}`);
          this.placedBuildingSprites.set(building.id, sprite);
        } else if (sprite.texture?.key !== buildingSpec.key) {
          sprite.setTexture(buildingSpec.key);
        }
        sprite.setPosition(anchorWorld.x, anchorWorld.y);
        sprite.setOrigin(buildingSpec.originX, buildingSpec.originY);
        sprite.setDisplaySize(buildingSpec.displayWidth, buildingSpec.displayHeight);
        sprite.setDepth(depth);
      } else if (sprite) {
        sprite.destroy();
        this.placedBuildingSprites.delete(building.id);
        sprite = undefined;
      }

      let graphics = this.placedBuildingGraphics.get(building.id);
      if (!graphics) {
        graphics = this.add.graphics();
        graphics.setName(`placed-building-${building.id}`);
        graphics.setPosition(anchorWorld.x, anchorWorld.y);
        graphics.setDepth(depth);
        this.placedBuildingGraphics.set(building.id, graphics);
      }

      const progress = getConstructionProgress(building);
      const progressBucket = Math.floor(progress * 20);
      const builder = getConstructionSiteBuilder(this.simulation, building.id);
      const hasSprite = sprite !== undefined;
      const renderKey = `${hasSprite}|${this.villageViewActive}|${building.kind}|${building.status}|${progressBucket}|${builder?.id ?? 'none'}`;
      if (this.renderedBuildingKeys.get(building.id) === renderKey) {
        continue;
      }
      this.renderedBuildingKeys.set(building.id, renderKey);
      graphics.clear();

      if (hasSprite) {
        if (building.status === 'under-construction') {
          this.drawConstructionProgressBar(
            graphics,
            { x: 0, y: 0 },
            progress,
            builder !== null,
            -44,
          );
        }
      } else if (building.kind === RAIN_CISTERN_KIND && building.status === 'completed') {
        // Simple drawn stone rain cistern used when the picture is missing.
        graphics.fillStyle(0xa89f8d, 1);
        graphics.lineStyle(2, 0x6f6656, 1);
        graphics.fillEllipse(0, 0, 56, 28);
        graphics.strokeEllipse(0, 0, 56, 28);
        graphics.fillStyle(0x958c79, 1);
        graphics.fillRect(-28, -14, 56, 14);
        graphics.strokeEllipse(0, -14, 56, 28);
        graphics.fillStyle(0x3a6f73, 0.95);
        graphics.fillEllipse(0, -14, 42, 20);
        graphics.lineStyle(1.4, 0x264b4e, 0.9);
        graphics.strokeEllipse(0, -14, 42, 20);
      } else if (building.status === 'completed' && building.kind === GROWING_FIELD_KIND) {
        this.drawGrowingPlotPlaceholder(graphics, {
          id: building.id,
          kind: 'growing-plot',
          label: building.label,
          footprint: building.footprint,
          blocksMovement: true,
          visualHeight: building.visualHeight,
        });
      } else if (building.status === 'completed') {
        this.drawNeutralPlaceholderBuilding(
          graphics,
          building.footprint,
          BUILDING_SPECS[building.kind].visualHeight,
          anchorWorld,
          1,
          false,
        );
      } else {
        this.drawConstructionSitePlaceholder(
          graphics,
          building,
          anchorWorld,
          progress,
          builder !== null,
        );
      }
    }
  }

  private drawConstructionProgressBar(
    graphics: Phaser.GameObjects.Graphics,
    localAnchor: WorldPoint,
    progress: number,
    hasBuilder: boolean,
    barY: number,
  ): void {
    if (this.villageViewActive) {
      return;
    }
    const barWidth = 52;
    const barHeight = 6;
    const barX = localAnchor.x - barWidth / 2;
    const fillWidth =
      progress > 0 ? Math.max(2, Math.round((barWidth - 2) * progress)) : 0;

    graphics.fillStyle(0xfbf9f3, 0.96);
    graphics.lineStyle(1.3, 0x263a31, 0.95);
    graphics.fillRect(barX, barY, barWidth, barHeight);
    graphics.strokeRect(barX, barY, barWidth, barHeight);

    if (fillWidth > 0) {
      graphics.fillStyle(0x8c5a2b, 1);
      graphics.fillRect(barX + 1, barY + 1, fillWidth, barHeight - 2);
    }

    if (hasBuilder) {
      graphics.fillStyle(0x2c6e63, 1);
      graphics.fillCircle(localAnchor.x, barY - 5, 3);
    }
  }

  private drawConstructionSitePlaceholder(
    graphics: Phaser.GameObjects.Graphics,
    building: PlacedBuilding,
    originOffset: WorldPoint,
    progress: number,
    hasBuilder: boolean,
  ): void {
    const [rawNorth, rawEast, rawSouth, rawWest] = this.getFootprintCorners(
      building.footprint,
    );
    const north = { x: rawNorth.x - originOffset.x, y: rawNorth.y - originOffset.y };
    const east = { x: rawEast.x - originOffset.x, y: rawEast.y - originOffset.y };
    const south = { x: rawSouth.x - originOffset.x, y: rawSouth.y - originOffset.y };
    const west = { x: rawWest.x - originOffset.x, y: rawWest.y - originOffset.y };

    const anchorWorld = getFootprintAnchorWorld(building.footprint);
    const localAnchor = {
      x: anchorWorld.x - originOffset.x,
      y: anchorWorld.y - originOffset.y,
    };

    const plinthHeight = 10;
    const postHeight = 26;

    // Ground-contact site shadow
    graphics.fillStyle(0x5c5344, 0.2);
    graphics.fillEllipse(localAnchor.x, localAnchor.y + 3, 148, 72);

    // Low neutral stone plinth foundation (south-west face)
    graphics.fillStyle(0xc7beab, 1);
    graphics.lineStyle(1.5, 0x5c5344, 0.95);
    graphics.beginPath();
    graphics.moveTo(west.x, west.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(south.x, south.y - plinthHeight);
    graphics.lineTo(west.x, west.y - plinthHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // South-east shaded plinth face
    graphics.fillStyle(0xada38e, 1);
    graphics.lineStyle(1.5, 0x5c5344, 0.95);
    graphics.beginPath();
    graphics.moveTo(south.x, south.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(east.x, east.y - plinthHeight);
    graphics.lineTo(south.x, south.y - plinthHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Plinth top surface
    graphics.fillStyle(0xdbd3c1, 1);
    graphics.lineStyle(1.5, 0x5c5344, 0.95);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y - plinthHeight);
    graphics.lineTo(east.x, east.y - plinthHeight);
    graphics.lineTo(south.x, south.y - plinthHeight);
    graphics.lineTo(west.x, west.y - plinthHeight);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Technical site 2x2 grid lines on plinth top
    graphics.lineStyle(1.2, 0x76553d, 0.65);
    graphics.beginPath();
    graphics.moveTo((north.x + east.x) / 2, (north.y + east.y) / 2 - plinthHeight);
    graphics.lineTo((west.x + south.x) / 2, (west.y + south.y) / 2 - plinthHeight);
    graphics.moveTo((north.x + west.x) / 2, (north.y + west.y) / 2 - plinthHeight);
    graphics.lineTo((east.x + south.x) / 2, (east.y + south.y) / 2 - plinthHeight);
    graphics.strokePath();

    // Four neutral timber/stone guide posts marking unfinished height
    graphics.lineStyle(2.5, 0x8c5a2b, 0.9);
    graphics.beginPath();
    for (const corner of [north, east, south, west]) {
      graphics.moveTo(corner.x, corner.y - plinthHeight);
      graphics.lineTo(corner.x, corner.y - postHeight);
    }
    graphics.strokePath();

    // Top guide frame connecting the four corner posts
    graphics.lineStyle(1.2, 0x8c5a2b, 0.75);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y - postHeight);
    graphics.lineTo(east.x, east.y - postHeight);
    graphics.lineTo(south.x, south.y - postHeight);
    graphics.lineTo(west.x, west.y - postHeight);
    graphics.closePath();
    graphics.strokePath();

    // Site progress bar above the plinth
    this.drawConstructionProgressBar(
      graphics,
      localAnchor,
      progress,
      hasBuilder,
      localAnchor.y - postHeight - 16,
    );
  }

  private drawNeutralPlaceholderBuilding(
    graphics: Phaser.GameObjects.Graphics,
    footprint: Footprint,
    height: number,
    originOffset: WorldPoint,
    alpha: number,
    isInvalidGhost: boolean,
  ): void {
    const [rawNorth, rawEast, rawSouth, rawWest] = this.getFootprintCorners(footprint);
    const north = { x: rawNorth.x - originOffset.x, y: rawNorth.y - originOffset.y };
    const east = { x: rawEast.x - originOffset.x, y: rawEast.y - originOffset.y };
    const south = { x: rawSouth.x - originOffset.x, y: rawSouth.y - originOffset.y };
    const west = { x: rawWest.x - originOffset.x, y: rawWest.y - originOffset.y };

    const anchorWorld = getFootprintAnchorWorld(footprint);
    const localAnchor = {
      x: anchorWorld.x - originOffset.x,
      y: anchorWorld.y - originOffset.y,
    };

    const swFill = isInvalidGhost ? 0xc88f84 : 0xb8bec2;
    const seFill = isInvalidGhost ? 0xa66f65 : 0x98a0a6;
    const topFill = isInvalidGhost ? 0xe0b2a8 : 0xd3d7da;
    const strokeColor = isInvalidGhost ? 0x7d2316 : 0x4b555c;

    // Ground-contact plinth shadow
    graphics.fillStyle(0x4b555c, 0.22 * alpha);
    graphics.fillEllipse(localAnchor.x, localAnchor.y + 3, 148, 72);

    // Neutral south-west face
    graphics.fillStyle(swFill, alpha);
    graphics.lineStyle(1.5, strokeColor, 0.9 * alpha);
    graphics.beginPath();
    graphics.moveTo(west.x, west.y);
    graphics.lineTo(south.x, south.y);
    graphics.lineTo(south.x, south.y - height);
    graphics.lineTo(west.x, west.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Neutral south-east shaded face
    graphics.fillStyle(seFill, alpha);
    graphics.lineStyle(1.5, strokeColor, 0.9 * alpha);
    graphics.beginPath();
    graphics.moveTo(south.x, south.y);
    graphics.lineTo(east.x, east.y);
    graphics.lineTo(east.x, east.y - height);
    graphics.lineTo(south.x, south.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Neutral flat top face
    graphics.fillStyle(topFill, alpha);
    graphics.lineStyle(1.5, strokeColor, 0.95 * alpha);
    graphics.beginPath();
    graphics.moveTo(north.x, north.y - height);
    graphics.lineTo(east.x, east.y - height);
    graphics.lineTo(south.x, south.y - height);
    graphics.lineTo(west.x, west.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();

    // Neutral technical 2x2 grid lines on the roof
    graphics.lineStyle(1.2, strokeColor, 0.7 * alpha);
    graphics.beginPath();
    graphics.moveTo((north.x + east.x) / 2, (north.y + east.y) / 2 - height);
    graphics.lineTo((west.x + south.x) / 2, (west.y + south.y) / 2 - height);
    graphics.moveTo((north.x + west.x) / 2, (north.y + west.y) / 2 - height);
    graphics.lineTo((east.x + south.x) / 2, (east.y + south.y) / 2 - height);
    graphics.strokePath();

    // Ground-contact anchor marker projected onto roof center
    graphics.fillStyle(0xfbf9f3, 0.88 * alpha);
    graphics.lineStyle(1.5, strokeColor, 0.9 * alpha);
    graphics.beginPath();
    graphics.moveTo(localAnchor.x, localAnchor.y - height - 5);
    graphics.lineTo(localAnchor.x + 9, localAnchor.y - height);
    graphics.lineTo(localAnchor.x, localAnchor.y - height + 5);
    graphics.lineTo(localAnchor.x - 9, localAnchor.y - height);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }

  private drawPlacementPreviewOverlay(
    graphics: Phaser.GameObjects.Graphics,
    evaluation: PlacementEvaluation,
  ): void {
    for (const cellEval of evaluation.cells) {
      const [top, right, bottom, left] = getTileDiamond(cellEval.cell);
      const center = gridToWorld(cellEval.cell);

      if (cellEval.valid) {
        graphics.fillStyle(0x2c6e63, 0.26);
        graphics.lineStyle(2, 0x263a31, 0.95);
      } else {
        graphics.fillStyle(0xa83e2b, 0.34);
        graphics.lineStyle(2.2, 0x7d2316, 0.95);
      }

      graphics.beginPath();
      graphics.moveTo(top.x, top.y);
      graphics.lineTo(right.x, right.y);
      graphics.lineTo(bottom.x, bottom.y);
      graphics.lineTo(left.x, left.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();

      if (!cellEval.valid) {
        graphics.lineStyle(2.5, 0x7d2316, 0.95);
        graphics.beginPath();
        graphics.moveTo(center.x - 14, center.y - 7);
        graphics.lineTo(center.x + 14, center.y + 7);
        graphics.moveTo(center.x + 14, center.y - 7);
        graphics.lineTo(center.x - 14, center.y + 7);
        graphics.strokePath();
      }
    }

    const insufficientStoneOnly = evaluation.siteValid && !evaluation.hasEnoughStone;

    this.drawNeutralPlaceholderBuilding(
      graphics,
      evaluation.footprint,
      PLACEHOLDER_BUILDING_SPEC.visualHeight,
      { x: 0, y: 0 },
      evaluation.valid ? 0.52 : insufficientStoneOnly ? 0.32 : 0.25,
      !evaluation.valid && !insufficientStoneOnly,
    );

    const anchorWorld = gridToWorld(evaluation.anchor);
    if (evaluation.valid) {
      this.drawFootprintOutline(graphics, evaluation.footprint, 0x263a31, 1, 3.5);
      this.drawFootprintOutline(graphics, evaluation.footprint, 0xfbf9f3, 0.95, 1.5);
      const [north, east, south, west] = this.getFootprintCorners(evaluation.footprint);
      graphics.lineStyle(2, 0x263a31, 1);
      graphics.strokeCircle(north.x, north.y, 3.5);
      graphics.strokeCircle(east.x, east.y, 3.5);
      graphics.strokeCircle(south.x, south.y, 3.5);
      graphics.strokeCircle(west.x, west.y, 3.5);

      graphics.fillStyle(0xfbf9f3, 0.95);
      graphics.lineStyle(2, 0x263a31, 1);
      graphics.beginPath();
      graphics.moveTo(anchorWorld.x, anchorWorld.y - 7);
      graphics.lineTo(anchorWorld.x + 12, anchorWorld.y);
      graphics.lineTo(anchorWorld.x, anchorWorld.y + 7);
      graphics.lineTo(anchorWorld.x - 12, anchorWorld.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
    } else if (insufficientStoneOnly) {
      this.drawFootprintOutline(graphics, evaluation.footprint, 0x8c5a2b, 1, 3.5);
      this.drawFootprintOutline(graphics, evaluation.footprint, 0xfbf9f3, 0.9, 1.5);
      graphics.fillStyle(0xfbf9f3, 0.95);
      graphics.lineStyle(2, 0x8c5a2b, 1);
      graphics.fillRect(anchorWorld.x - 9, anchorWorld.y - 5, 18, 10);
      graphics.strokeRect(anchorWorld.x - 9, anchorWorld.y - 5, 18, 10);
    } else {
      this.drawFootprintOutline(graphics, evaluation.footprint, 0x7d2316, 1, 3.5);
      this.drawFootprintOutline(graphics, evaluation.footprint, 0xfbf9f3, 0.9, 1.5);
      graphics.lineStyle(3, 0x7d2316, 1);
      graphics.beginPath();
      graphics.moveTo(anchorWorld.x - 12, anchorWorld.y - 6);
      graphics.lineTo(anchorWorld.x + 12, anchorWorld.y + 6);
      graphics.moveTo(anchorWorld.x + 12, anchorWorld.y - 6);
      graphics.lineTo(anchorWorld.x - 12, anchorWorld.y + 6);
      graphics.strokePath();
    }
  }

  private redrawOverlay(): void {
    const graphics = this.overlayGraphics;
    if (!graphics) return;
    graphics.clear();

    if (this.villageViewActive) {
      return;
    }

    if (this.simulation.buildingPlacement.mode.active) {
      // The land carries on past the village, so show where building is possible.
      graphics.lineStyle(5, 0xfbf9f3, 0.85);
      this.strokeVillageBorder(graphics);
      graphics.lineStyle(2, 0x263a31, 0.9);
      this.strokeVillageBorder(graphics);
    }

    for (const building of this.simulation.buildingPlacement.placedBuildings) {
      if (building.status !== 'under-construction') continue;
      if (getConstructionSiteBuilder(this.simulation, building.id) !== null) continue;
      const workWorld = gridToWorld(building.workCell);
      graphics.lineStyle(1.75, 0x8c5a2b, 0.85);
      graphics.strokeRect(workWorld.x - 12, workWorld.y - 6, 24, 12);
    }

    for (const entry of this.simulation.villagers) {
      const activeTask = entry.activeTask;
      if (!activeTask) continue;

      const isSelected =
        !this.villageViewActive && this.selectedVillagerId === entry.id;
      const isStoneTask = activeTask.kind === 'gather-stone';
      const isFoodTask = activeTask.kind === 'tend-plot';
      const isConstructTask = activeTask.kind === 'construct-building';
      const palette = getVillagerPalette(entry.id);
      const markerColor = isSelected
        ? isStoneTask
          ? 0x76553d
          : isFoodTask
            ? 0x3d5c2e
            : isConstructTask
              ? 0x8c5a2b
              : 0x2c6e63
        : palette.tunicColor;

      for (let i = activeTask.routeIndex; i < activeTask.route.length; i += 1) {
        const stepWorld = gridToWorld(activeTask.route[i]);
        graphics.fillStyle(markerColor, isSelected ? 0.78 : 0.56);
        graphics.lineStyle(1.5, 0xfbf9f3, 0.95);
        graphics.fillCircle(stepWorld.x, stepWorld.y, isSelected ? 4 : 3);
        graphics.strokeCircle(stepWorld.x, stepWorld.y, isSelected ? 4 : 3);
      }

      const targetWorld = gridToWorld(activeTask.workCell);
      graphics.lineStyle(isSelected ? 2.5 : 1.75, markerColor, isSelected ? 0.95 : 0.78);
      if (isStoneTask) {
        graphics.beginPath();
        graphics.moveTo(targetWorld.x, targetWorld.y - 11);
        graphics.lineTo(targetWorld.x + 20, targetWorld.y);
        graphics.lineTo(targetWorld.x, targetWorld.y + 11);
        graphics.lineTo(targetWorld.x - 20, targetWorld.y);
        graphics.closePath();
        graphics.strokePath();
      } else if (isFoodTask) {
        graphics.strokeEllipse(targetWorld.x, targetWorld.y, 34, 17);
        graphics.strokeEllipse(targetWorld.x, targetWorld.y, 22, 11);
      } else if (isConstructTask) {
        graphics.strokeRect(targetWorld.x - 14, targetWorld.y - 8, 28, 16);
      } else {
        graphics.strokeEllipse(targetWorld.x, targetWorld.y, 34, 17);
      }
    }

    const { mode, placedBuildings } = this.simulation.buildingPlacement;
    if (mode.active && mode.candidateOrigin !== null) {
      const evaluation = evaluateBuildingPlacement(
        this.map,
        buildPlacementValidationContext(this.simulation),
        mode.candidateOrigin,
        mode.selectedKind,
      );
      this.drawPlacementPreviewOverlay(graphics, evaluation);
      return;
    }

    if (this.hoveredCell && !cellsEqual(this.hoveredCell, this.selectedCell)) {
      const [top, right, bottom, left] = getTileDiamond(this.hoveredCell);
      graphics.fillStyle(0xfbf9f3, 0.22);
      graphics.lineStyle(2, 0x3d5547, 0.8);
      graphics.beginPath();
      graphics.moveTo(top.x, top.y + 2);
      graphics.lineTo(right.x - 4, right.y);
      graphics.lineTo(bottom.x, bottom.y - 2);
      graphics.lineTo(left.x + 4, left.y);
      graphics.closePath();
      graphics.fillPath();
      graphics.strokePath();
    }

    const selectedProp = getPropAtCell(this.getEffectiveMap(), this.selectedCell);
    if (
      selectedProp &&
      (selectedProp.footprint.cols > 1 || selectedProp.footprint.rows > 1)
    ) {
      this.drawFootprintOutline(graphics, selectedProp.footprint, 0x76553d, 0.9, 2.5);
    }

    const selectedPlacedBuilding = getPlacedBuildingAtCell(
      placedBuildings,
      this.selectedCell,
    );
    if (selectedPlacedBuilding) {
      this.drawFootprintOutline(
        graphics,
        selectedPlacedBuilding.footprint,
        0x4b555c,
        0.9,
        2.5,
      );
    }

    // Selected tile: high-contrast double outline + corner ticks + center reticle (non-color cues)
    const [top, right, bottom, left] = getTileDiamond(this.selectedCell);
    const center = gridToWorld(this.selectedCell);

    graphics.lineStyle(3.5, 0x263a31, 1);
    graphics.beginPath();
    graphics.moveTo(top.x, top.y);
    graphics.lineTo(right.x, right.y);
    graphics.lineTo(bottom.x, bottom.y);
    graphics.lineTo(left.x, left.y);
    graphics.closePath();
    graphics.strokePath();

    graphics.lineStyle(2, 0xfbf9f3, 0.95);
    graphics.beginPath();
    graphics.moveTo(top.x, top.y + 4);
    graphics.lineTo(right.x - 8, right.y);
    graphics.lineTo(bottom.x, bottom.y - 4);
    graphics.lineTo(left.x + 8, left.y);
    graphics.closePath();
    graphics.strokePath();

    // Corner ticks and center diamond reticle
    graphics.lineStyle(2, 0x263a31, 1);
    graphics.strokeCircle(top.x, top.y, 3);
    graphics.strokeCircle(right.x, right.y, 3);
    graphics.strokeCircle(bottom.x, bottom.y, 3);
    graphics.strokeCircle(left.x, left.y, 3);

    graphics.fillStyle(0xfbf9f3, 0.9);
    graphics.lineStyle(2, 0x263a31, 1);
    graphics.beginPath();
    graphics.moveTo(center.x, center.y - 7);
    graphics.lineTo(center.x + 12, center.y);
    graphics.lineTo(center.x, center.y + 7);
    graphics.lineTo(center.x - 12, center.y);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
  }
}
