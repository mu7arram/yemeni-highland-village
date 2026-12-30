import type {
  BuildingKind,
  PlacedBuilding,
  PlacementRejectionReason,
} from '../sim/buildingPlacement';
import type { BuildingConstructionStatus } from '../sim/construction';
import type { DailyFoodUpkeepReport, DayPhase } from '../sim/dayCycle';
import type { FirstChapterProgressSummary } from '../sim/firstChapter';
import type { SecondChapterProgressSummary } from '../sim/secondChapter';
import type { VillageSave, VillageSaveSummary } from '../sim/villageSave';
import type {
  ArrivedFamilyRecord,
  FamilyArrivalStatus,
  VillagerActivity,
} from '../sim/waterGathering';
import type { CardinalDirection, Footprint, GridCell, GridPoint } from '../world/iso';

export type PanDirection = 'up' | 'down' | 'left' | 'right';

export interface VillagerSnapshot {
  readonly id: string;
  readonly label: string;
  readonly currentCell: GridCell;
  readonly facing: CardinalDirection;
  readonly activity: VillagerActivity;
  readonly hasActiveTask: boolean;
  readonly activeTaskKind:
    | 'gather-water'
    | 'gather-stone'
    | 'tend-plot'
    | 'construct-building'
    | null;
  readonly isWaitingForWater: boolean;
  readonly isStationaryHome?: boolean;
  readonly gatheringProgress: number;
  readonly assignedWorkCell: GridCell | null;
  readonly assignedBuildingId: string | null;
}

export interface TaskCommandResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface PlacementCommandResult {
  readonly ok: boolean;
  readonly message: string;
  readonly placedBuildingId: string | null;
  readonly reasons: readonly PlacementRejectionReason[];
}

export interface PlacementPreviewSnapshot {
  readonly kind: BuildingKind;
  readonly origin: GridCell;
  readonly footprint: Footprint;
  readonly anchor: GridPoint;
  readonly valid: boolean;
  readonly siteValid: boolean;
  readonly stoneCost: number;
  readonly availableStone: number;
  readonly hasEnoughStone: boolean;
  readonly primaryReason: PlacementRejectionReason | null;
  readonly reasons: readonly PlacementRejectionReason[];
  readonly message: string;
}

export interface PlacementFeedbackSnapshot {
  readonly sequence: number;
  readonly outcome: 'placed' | 'rejected';
  readonly message: string;
}

export interface LoadSaveCommandResult {
  readonly ok: boolean;
  readonly message: string;
  readonly summary: VillageSaveSummary | null;
}

export interface ConstructionSiteSnapshot {
  readonly id: string;
  readonly kind: BuildingKind;
  readonly label: string;
  readonly origin: GridCell;
  readonly footprint: Footprint;
  readonly workCell: GridCell;
  readonly status: BuildingConstructionStatus;
  readonly stoneCost: number;
  readonly progress: number;
  readonly workTicksCompleted: number;
  readonly workTicksRequired: number;
  readonly assignedBuilderId: string | null;
  readonly assignedBuilderLabel: string | null;
  readonly builderPhase: 'moving-to-site' | 'constructing' | null;
  readonly hasFamily: boolean;
  readonly familyMessage: string | null;
}

export interface MapSnapshot {
  readonly sessionRevision: number;
  readonly selectedCell: GridCell;
  readonly hoveredCell: GridCell | null;
  readonly selectedVillagerId: string | null;
  readonly villagers: readonly VillagerSnapshot[];
  readonly waterCount: number;
  readonly completedWaterTasks: number;
  readonly availableWellWorkPositions: number;
  readonly totalWellWorkPositions: number;
  readonly stoneCount: number;
  readonly completedStoneTasks: number;
  readonly availableStoneWorkPositions: number;
  readonly totalStoneWorkPositions: number;
  readonly foodCount: number;
  readonly completedFoodTasks: number;
  readonly availableFoodWorkPositions: number;
  readonly totalFoodWorkPositions: number;
  readonly foodPlotCell: GridCell;
  readonly foodWorkCell: GridCell;
  readonly foodHarvestYield: number;
  readonly day: number;
  readonly dayPhase: DayPhase;
  readonly dayProgress: number;
  readonly tickInDay: number;
  readonly ticksPerDay: number;
  readonly dailyFoodRequired: number;
  readonly foodPerVillagerPerDay: number;
  readonly dailyWaterRequired: number;
  readonly waterPerVillagerPerDay: number;
  readonly isWaterUpkeepActive: boolean;
  readonly isTired: boolean;
  readonly isPlotWaitingForWater: boolean;
  readonly lastDailyUpkeep: DailyFoodUpkeepReport | null;
  readonly arrivedFamilies: readonly ArrivedFamilyRecord[];
  readonly familyStatus: FamilyArrivalStatus;
  readonly rainCisternCompleted: boolean;
  readonly buildingStoneCost: number;
  readonly unfinishedSiteCount: number;
  readonly completedBuildingCount: number;
  readonly constructionSites: readonly ConstructionSiteSnapshot[];
  readonly placementActive: boolean;
  readonly placementKind: BuildingKind;
  readonly placementPreview: PlacementPreviewSnapshot | null;
  readonly placedBuildings: readonly PlacedBuilding[];
  readonly lastPlacementFeedback: PlacementFeedbackSnapshot | null;
  readonly firstChapter: FirstChapterProgressSummary;
  readonly secondChapter: SecondChapterProgressSummary;
  readonly zoom: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export interface MapController {
  panDirection(direction: PanDirection): void;
  zoomIn(): void;
  zoomOut(): void;
  resetView(): void;
  selectCell(cell: GridCell): void;
  moveSelection(direction: CardinalDirection): void;
  focusSelected(): void;
  selectVillager(villagerId?: string): void;
  deselectVillager(): void;
  assignGatherWaterTask(villagerId?: string): TaskCommandResult;
  assignGatherStoneTask(villagerId?: string): TaskCommandResult;
  assignTendPlotTask(villagerId?: string, fieldId?: string): TaskCommandResult;
  stopTendPlotTask(villagerId?: string): TaskCommandResult;
  stopWorkingTask(villagerId?: string): TaskCommandResult;
  assignConstructBuildingTask(
    villagerId?: string,
    buildingId?: string,
  ): TaskCommandResult;
  enterPlacementMode(origin?: GridCell, kind?: BuildingKind): void;
  exitPlacementMode(): void;
  setPlacementCandidate(origin: GridCell): void;
  confirmPlacement(): PlacementCommandResult;
  skipFirstChapter(): void;
  resumeFirstChapter(): void;
  skipSecondChapter(): void;
  resumeSecondChapter(): void;
  setVillageViewMode(active: boolean): void;
  refreshBounds(): void;
  exportSave(savedAt?: string): VillageSave;
  loadSave(raw: unknown): LoadSaveCommandResult;
  destroy(): void;
}
