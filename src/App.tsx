import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createGame } from './game/createGame';
import type { MapController, MapSnapshot, VillagerSnapshot } from './game/mapBridge';
import {
  clampSoundVolume,
  loadSoundPreferences,
  saveSoundPreferences,
  type SoundPreferences,
} from './audio/soundPreferences';
import {
  createVillageAudioEngine,
  type VillageAudioEngine,
} from './audio/villageAudioEngine';
import {
  detectVillageSoundEvents,
  hasActiveConstruction,
} from './audio/villageSoundEvents';
import { createIndexedDbVillageSaveStore } from './persistence/villageSaveStore';
import {
  BUILDING_KINDS,
  BUILDING_SPECS,
  GROWING_FIELD_KIND,
  type BuildingKind,
} from './sim/buildingPlacement';
import {
  CONSTRUCTION_STONE_COST,
  DAILY_FOOD_PER_VILLAGER,
  DAILY_WATER_PER_VILLAGER,
  DAY_PHASE_ORDER,
  DEFAULT_FOOD_HARVEST_YIELD,
  DEFAULT_FOOD_PLOT_CELL,
  DEFAULT_FOOD_WORK_CELL,
  DEFAULT_TICKS_PER_DAY,
  DEFAULT_VILLAGER_SPECS,
  DEFAULT_WELL_WORK_CELLS,
  FIRST_CHAPTER_STEP_ORDER,
  SECOND_CHAPTER_STEP_ORDER,
  type FirstChapterProgressSummary,
  type SecondChapterProgressSummary,
} from './sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM, type CardinalDirection } from './world/iso';
import {
  DEFAULT_SELECTED_CELL,
  createSampleMap,
} from './world/sampleMap';
import {
  deriveDayCycleUiState,
  deriveUpcomingShortageWarning,
  describeDayCycleTransition,
  describeInitialDayCycleStatus,
  formatDayPhaseLabel,
} from './ui/dayCycleUi';
import {
  deriveFirstChapterUiState,
  describeFirstChapterTransition,
  describeInitialFirstChapterStatus,
  type ChapterActionFailure,
  type ChapterFeedbackTone,
} from './ui/firstChapterUi';
import { deriveSecondChapterUiState } from './ui/secondChapterUi';
import {
  PLACEMENT_EXIT_MESSAGE,
  PLACEMENT_IDLE_MESSAGE,
  derivePlacementUiState,
  handlePlacementKeyboardCommand,
  inspectCellWithPlacedBuildings,
} from './ui/placementUi';
import {
  createInitialSaveUiState,
  deriveSaveUiViewModel,
  inspectStoredVillageSave,
  performLoadVillage,
  performSaveVillage,
  type SaveUiState,
} from './ui/saveUi';
import { AppearanceSection } from './ui/AppearanceSection';
import { HudIcon } from './ui/HudIcon';
import {
  deriveResourceCollectionToast,
  formatVisualToastMessage,
} from './ui/hudToast';
import {
  attachPanelEscapeListener,
  focusDrawerOnOpen,
  restoreOpenerFocusAfterClose,
} from './ui/panelFocus';
import { useThemePreference } from './ui/useThemePreference';
import { VillagerActionTray } from './ui/VillagerActionTray';
import {
  INITIAL_TASK_STATUS_MESSAGE,
  deriveSequentialVillagerTarget,
  deriveVillagerTaskHint,
  describeTaskTransition,
  formatActivityLabel,
  formatShortActivity,
  handleTaskKeyboardCommand,
} from './ui/taskUi';
import {
  VILLAGE_VIEW_EXIT_LABEL,
  attachVillageViewEscapeListener,
  deriveVillageViewEntryControlState,
  handleVillageViewCanvasKeyDown,
  requestEnterVillageView,
  requestExitVillageView,
  resolveRestoreFocusTarget,
  type VillageViewRestoreFocusTarget,
} from './ui/villageViewUi';

const INITIAL_FACINGS: readonly CardinalDirection[] = ['east', 'south', 'west'];

const INITIAL_VILLAGERS: readonly VillagerSnapshot[] = DEFAULT_VILLAGER_SPECS.map(
  (spec, index) => ({
    id: spec.id,
    label: spec.label,
    currentCell: spec.route[0],
    facing: INITIAL_FACINGS[index] ?? 'east',
    activity: 'walking-route',
    hasActiveTask: false,
    activeTaskKind: null,
    isWaitingForWater: false,
    gatheringProgress: 0,
    assignedWorkCell: null,
    assignedBuildingId: null,
  }),
);

const INITIAL_FIRST_CHAPTER: FirstChapterProgressSummary = {
  mode: 'active',
  villagerSelected: false,
  completedOnDay: null,
  activeStepId: FIRST_CHAPTER_STEP_ORDER[0],
  completedCount: 0,
  totalCount: FIRST_CHAPTER_STEP_ORDER.length,
  steps: FIRST_CHAPTER_STEP_ORDER.map((id, index) => ({
    id,
    completed: false,
    status: index === 0 ? 'active' : 'upcoming',
    currentCount: 0,
    targetCount: id === 'gather-stone' ? CONSTRUCTION_STONE_COST : 1,
  })),
};

const INITIAL_SECOND_CHAPTER: SecondChapterProgressSummary = {
  mode: 'locked',
  completedOnDay: null,
  sustainedNineAtDawn: false,
  activeStepId: null,
  completedCount: 0,
  totalCount: SECOND_CHAPTER_STEP_ORDER.length,
  steps: SECOND_CHAPTER_STEP_ORDER.map((id) => ({
    id,
    completed: false,
    status: 'upcoming',
    currentCount: 0,
    targetCount: id === 'reach-nine-and-sustain' ? 9 : 1,
  })),
};

const INITIAL_SNAPSHOT: MapSnapshot = {
  sessionRevision: 0,
  selectedCell: DEFAULT_SELECTED_CELL,
  hoveredCell: null,
  selectedVillagerId: null,
  villagers: INITIAL_VILLAGERS,
  waterCount: 0,
  completedWaterTasks: 0,
  availableWellWorkPositions: DEFAULT_WELL_WORK_CELLS.length,
  totalWellWorkPositions: DEFAULT_WELL_WORK_CELLS.length,
  stoneCount: 0,
  completedStoneTasks: 0,
  availableStoneWorkPositions: 1,
  totalStoneWorkPositions: 1,
  foodCount: 0,
  completedFoodTasks: 0,
  availableFoodWorkPositions: 1,
  totalFoodWorkPositions: 1,
  foodPlotCell: DEFAULT_FOOD_PLOT_CELL,
  foodWorkCell: DEFAULT_FOOD_WORK_CELL,
  foodHarvestYield: DEFAULT_FOOD_HARVEST_YIELD,
  day: 1,
  dayPhase: 'morning',
  dayProgress: 0,
  tickInDay: 0,
  ticksPerDay: DEFAULT_TICKS_PER_DAY,
  dailyFoodRequired: DEFAULT_VILLAGER_SPECS.length * DAILY_FOOD_PER_VILLAGER,
  foodPerVillagerPerDay: DAILY_FOOD_PER_VILLAGER,
  dailyWaterRequired: DEFAULT_VILLAGER_SPECS.length * DAILY_WATER_PER_VILLAGER,
  waterPerVillagerPerDay: DAILY_WATER_PER_VILLAGER,
  isWaterUpkeepActive: false,
  isTired: false,
  isPlotWaitingForWater: false,
  lastDailyUpkeep: null,
  arrivedFamilies: [],
  familyStatus: {
    arrivedFamilyCount: 0,
    maxFamilies: 3,
    completedPlayerHouseCount: 0,
    noMoreFamiliesWaiting: false,
    waitingHouseId: null,
    waitingHouseCount: 0,
    nextVillagerCount: 5,
    foodTargetForNextFamily: 0,
    waterTargetForNextFamily: 0,
    missingFood: 0,
    missingWater: 0,
    goalsReadyForFamilies: false,
    statusMessage: null,
  },
  buildingStoneCost: CONSTRUCTION_STONE_COST,
  rainCisternCompleted: false,
  unfinishedSiteCount: 0,
  completedBuildingCount: 0,
  constructionSites: [],
  placementActive: false,
  placementKind: 'placeholder-structure',
  placementPreview: null,
  placedBuildings: [],
  lastPlacementFeedback: null,
  firstChapter: INITIAL_FIRST_CHAPTER,
  secondChapter: INITIAL_SECOND_CHAPTER,
  zoom: 0.75,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  viewportWidth: 960,
  viewportHeight: 540,
};

type HudPanelId = 'goals' | 'villagers' | 'build' | 'day' | 'menu';

const HUD_PANELS: readonly { readonly id: HudPanelId; readonly label: string }[] = [
  { id: 'goals', label: 'Goals' },
  { id: 'villagers', label: 'Villagers' },
  { id: 'build', label: 'Build' },
  { id: 'day', label: 'Day' },
  { id: 'menu', label: 'Menu' },
];

const TOAST_MS = 6000;

/** Resting messages that need no pop-up on the map. */
const QUIET_MESSAGES: ReadonlySet<string> = new Set([
  INITIAL_TASK_STATUS_MESSAGE,
  PLACEMENT_IDLE_MESSAGE,
  PLACEMENT_EXIT_MESSAGE,
  'Villager deselected.',
]);

const KEY_HELP: readonly (readonly [string, string])[] = [
  ['1–9', 'Select a villager'],
  ['V', 'Next villager'],
  ['G', 'Gather water'],
  ['T', 'Gather stone'],
  ['F', 'Tend plot'],
  ['C', 'Build site'],
  ['B', 'Place a Highland House'],
  ['Arrows', 'Move the selected tile'],
  ['WASD or Shift+Arrows', 'Move the map'],
  ['+ and −', 'Zoom'],
  ['0', 'Reset the view'],
  ['Enter', 'Place the building, or center the map'],
  ['Escape', 'Restore interface, cancel, or deselect'],
];

export default function App() {
  const sampleMap = useMemo(() => createSampleMap(), []);
  const saveStore = useMemo(() => createIndexedDbVillageSaveStore(), []);
  const gameContainer = useRef<HTMLDivElement>(null);
  const panelOpenerRefs = useRef<Map<HudPanelId, HTMLButtonElement>>(new Map());
  const drawerRef = useRef<HTMLElement>(null);
  const drawerCloseButtonRef = useRef<HTMLButtonElement>(null);
  const pendingPanelFocusReturnRef = useRef<HudPanelId | null>(null);
  const {
    preference: themePreference,
    resolvedTheme,
    setPreference: setThemePreference,
  } = useThemePreference();
  const hideHudButtonRef = useRef<HTMLButtonElement>(null);
  const restoreButtonRef = useRef<HTMLButtonElement>(null);
  const pendingRestoreFocusRef = useRef<VillageViewRestoreFocusTarget | null>(null);
  const toastSeqRef = useRef(0);
  const shownMessagesRef = useRef<readonly string[] | null>(null);
  const villagerRosterRef = useRef<HTMLDivElement>(null);
  const villagerCardRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const controllerRef = useRef<MapController | null>(null);
  const audioEngineRef = useRef<VillageAudioEngine | null>(null);
  const saveBusyRef = useRef(false);
  const chapterFailureSeqRef = useRef(0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [soundPrefs, setSoundPrefs] = useState<SoundPreferences>(() =>
    loadSoundPreferences(),
  );
  const [snapshot, setSnapshot] = useState<MapSnapshot>(INITIAL_SNAPSHOT);
  const [rosterCanScroll, setRosterCanScroll] = useState(false);
  const [chapterFailure, setChapterFailure] = useState<ChapterActionFailure | null>(null);
  const [chapterFeedback, setChapterFeedback] = useState<{
    readonly tone: ChapterFeedbackTone;
    readonly message: string;
  }>(() => ({
    tone: 'neutral',
    message: describeInitialFirstChapterStatus(INITIAL_SNAPSHOT),
  }));
  const [taskStatusMessage, setTaskStatusMessage] = useState<string>(
    INITIAL_TASK_STATUS_MESSAGE,
  );
  const [dayCycleStatusMessage, setDayCycleStatusMessage] = useState<string>(() =>
    describeInitialDayCycleStatus(INITIAL_SNAPSHOT),
  );
  const [placementStatusMessage, setPlacementStatusMessage] = useState<string>(
    PLACEMENT_IDLE_MESSAGE,
  );
  const [saveUiState, setSaveUiState] = useState<SaveUiState>(() =>
    createInitialSaveUiState(),
  );
  const [openPanel, setOpenPanel] = useState<HudPanelId | null>(null);
  const [goalExpanded, setGoalExpanded] = useState(
    () => window.innerWidth >= 760 && window.innerHeight >= 600,
  );
  const [toast, setToast] = useState<{
    readonly sequence: number;
    readonly message: string;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [villageViewActive, setVillageViewActive] = useState(false);
  const [hasToggledVillageView, setHasToggledVillageView] = useState(false);
  const [villageViewStatusMessage, setVillageViewStatusMessage] = useState('');
  const canUseFullscreen = document.fullscreenEnabled === true;
  const isVillageViewActive = villageViewActive && !snapshot.placementActive;
  const villageViewControl = deriveVillageViewEntryControlState(snapshot.placementActive);
  const prevSnapshotRef = useRef<MapSnapshot>(INITIAL_SNAPSHOT);
  const lastAnnouncedWarningDayRef = useRef<number | null>(null);

  useEffect(() => {
    const container = gameContainer.current;
    if (!container) return;

    let controller: MapController | null = null;
    try {
      controller = createGame(container, {
        map: sampleMap,
        onSnapshot: setSnapshot,
      });
      controllerRef.current = controller;
    } catch {
      setPreviewError('The isometric map canvas could not start in this browser.');
    }

    return () => {
      controllerRef.current = null;
      controller?.destroy();
      container.replaceChildren();
    };
  }, [sampleMap]);

  useEffect(() => {
    const engine = createVillageAudioEngine({
      initialPreferences: loadSoundPreferences(),
      initialDayPhase: INITIAL_SNAPSHOT.dayPhase,
    });
    audioEngineRef.current = engine;

    const unlockOnGesture = () => {
      engine.unlock();
    };
    const handleVisibilityChange = () => {
      engine.setPaused(document.hidden);
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    handleVisibilityChange();

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      engine.destroy();
      audioEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioEngineRef.current?.setPreferences(soundPrefs);
  }, [soundPrefs]);

  useEffect(() => {
    audioEngineRef.current?.setDayPhase(snapshot.dayPhase);
  }, [snapshot.dayPhase]);

  useEffect(() => {
    let cancelled = false;
    void inspectStoredVillageSave(saveStore, sampleMap).then((nextState) => {
      if (!cancelled) {
        setSaveUiState(nextState);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [saveStore, sampleMap]);

  useEffect(() => {
    const prev = prevSnapshotRef.current;
    prevSnapshotRef.current = snapshot;

    const soundEvents = detectVillageSoundEvents(prev, snapshot);
    if (soundEvents.length > 0) {
      audioEngineRef.current?.playEvents(soundEvents);
    }

    if (snapshot.sessionRevision !== prev.sessionRevision) {
      // A loaded village resets every message; none of them is news.
      audioEngineRef.current?.handleSessionReset();
      audioEngineRef.current?.setConstructionActive(hasActiveConstruction(snapshot), {
        immediate: false,
      });
      shownMessagesRef.current = null;
      setChapterFailure(null);
      setChapterFeedback({
        tone: snapshot.firstChapter.mode === 'completed' ? 'completed' : 'neutral',
        message: describeInitialFirstChapterStatus(snapshot),
      });
      setTaskStatusMessage(INITIAL_TASK_STATUS_MESSAGE);
      setDayCycleStatusMessage(describeInitialDayCycleStatus(snapshot));
      lastAnnouncedWarningDayRef.current =
        deriveUpcomingShortageWarning(snapshot) !== null ? snapshot.day : null;
      setPlacementStatusMessage(PLACEMENT_IDLE_MESSAGE);
      return;
    }

    audioEngineRef.current?.setConstructionActive(hasActiveConstruction(snapshot));

    const prevFeedbackSeq = prev.lastPlacementFeedback?.sequence ?? 0;
    const nextFeedbackSeq = snapshot.lastPlacementFeedback?.sequence ?? 0;

    if (
      snapshot.firstChapter.completedCount !== prev.firstChapter.completedCount ||
      snapshot.firstChapter.mode !== prev.firstChapter.mode ||
      snapshot.selectedVillagerId !== prev.selectedVillagerId
    ) {
      setChapterFailure(null);
    } else if (nextFeedbackSeq > prevFeedbackSeq && snapshot.lastPlacementFeedback) {
      if (
        snapshot.lastPlacementFeedback.outcome === 'rejected' &&
        snapshot.firstChapter.mode === 'active'
      ) {
        chapterFailureSeqRef.current += 1;
        setChapterFailure({
          sequence: chapterFailureSeqRef.current,
          message: snapshot.lastPlacementFeedback.message,
        });
      } else if (snapshot.lastPlacementFeedback.outcome === 'placed') {
        setChapterFailure(null);
      }
    }

    const nextChapterFeedback = describeFirstChapterTransition(prev, snapshot);
    if (nextChapterFeedback) {
      setChapterFeedback(nextChapterFeedback);
    }

    const nextTaskMessage = describeTaskTransition(prev, snapshot);
    if (nextTaskMessage) {
      setTaskStatusMessage(nextTaskMessage);
    }

    const collectionToast = deriveResourceCollectionToast(prev, snapshot);
    if (collectionToast && !isVillageViewActive) {
      showToast(collectionToast);
    }

    const nextDayCycleMessage = describeDayCycleTransition(prev, snapshot);
    if (nextDayCycleMessage) {
      const isDawnWarning = snapshot.day === prev.day;
      if (isDawnWarning) {
        if (lastAnnouncedWarningDayRef.current !== snapshot.day) {
          lastAnnouncedWarningDayRef.current = snapshot.day;
          setDayCycleStatusMessage(nextDayCycleMessage);
        }
      } else {
        lastAnnouncedWarningDayRef.current = null;
        setDayCycleStatusMessage(nextDayCycleMessage);
      }
    }

    if (nextFeedbackSeq > prevFeedbackSeq && snapshot.lastPlacementFeedback) {
      setPlacementStatusMessage(snapshot.lastPlacementFeedback.message);
      return;
    }

    if (snapshot.placementActive && !prev.placementActive) {
      // Clear the view and hand the keyboard to the map, so arrow keys move the building.
      setOpenPanel(null);
      gameContainer.current?.focus({ preventScroll: true });
      const previewMsg = snapshot.placementPreview?.message;
      setPlacementStatusMessage(
        previewMsg ? `Placement mode active. ${previewMsg}` : 'Placement mode active.',
      );
      return;
    }

    if (!snapshot.placementActive && prev.placementActive) {
      setPlacementStatusMessage(PLACEMENT_EXIT_MESSAGE);
      return;
    }

    if (
      snapshot.placementActive &&
      snapshot.placementPreview &&
      (snapshot.placementPreview.origin.col !== prev.placementPreview?.origin.col ||
        snapshot.placementPreview.origin.row !== prev.placementPreview?.origin.row ||
        snapshot.placementPreview.valid !== prev.placementPreview?.valid ||
        snapshot.placementPreview.message !== prev.placementPreview?.message)
    ) {
      setPlacementStatusMessage(snapshot.placementPreview.message);
    }
  }, [snapshot]);

  const showToast = (message: string) => {
    toastSeqRef.current += 1;
    setToast({ sequence: toastSeqRef.current, message });
  };

  useEffect(() => {
    const messages = [
      placementStatusMessage,
      dayCycleStatusMessage,
      chapterFeedback.message,
      taskStatusMessage,
    ];
    const shown = shownMessagesRef.current;
    shownMessagesRef.current = messages;
    if (!shown || isVillageViewActive) return;
    const changed = messages.find(
      (message, index) =>
        message !== shown[index] &&
        !QUIET_MESSAGES.has(message) &&
        // The placement bar already shows these messages.
        !(index === 0 && snapshot.placementActive),
    );
    if (changed) {
      const visualToast = formatVisualToastMessage(changed);
      if (visualToast) {
        showToast(visualToast);
      }
    }
  }, [
    placementStatusMessage,
    dayCycleStatusMessage,
    chapterFeedback.message,
    taskStatusMessage,
    snapshot.placementActive,
    isVillageViewActive,
  ]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    controllerRef.current?.setVillageViewMode(isVillageViewActive);
  }, [isVillageViewActive]);

  useEffect(() => {
    if (villageViewActive && snapshot.placementActive) {
      setVillageViewActive(false);
    }
  }, [villageViewActive, snapshot.placementActive]);

  useEffect(() => {
    if (isVillageViewActive) {
      restoreButtonRef.current?.focus({ preventScroll: true });
      return;
    }
    const target = pendingRestoreFocusRef.current;
    if (!target) return;
    pendingRestoreFocusRef.current = null;
    if (target === 'canvas') {
      gameContainer.current?.focus({ preventScroll: true });
    } else {
      hideHudButtonRef.current?.focus({ preventScroll: true });
    }
  }, [isVillageViewActive]);

  useEffect(() => {
    if (!isVillageViewActive) return;
    return attachVillageViewEscapeListener(window, () => {
      const result = requestExitVillageView(true);
      pendingRestoreFocusRef.current = resolveRestoreFocusTarget(
        'escape',
        document.activeElement === gameContainer.current,
      );
      if (result.announcement) {
        setVillageViewStatusMessage(result.announcement);
      }
      setVillageViewActive(false);
    });
  }, [isVillageViewActive]);

  const selectedInspection = useMemo(
    () =>
      inspectCellWithPlacedBuildings(
        sampleMap,
        snapshot.placedBuildings,
        snapshot.selectedCell,
        snapshot.foodPlotCell,
      ),
    [sampleMap, snapshot.placedBuildings, snapshot.selectedCell, snapshot.foodPlotCell],
  );

  const hoveredInspection = useMemo(
    () =>
      snapshot.hoveredCell
        ? inspectCellWithPlacedBuildings(
            sampleMap,
            snapshot.placedBuildings,
            snapshot.hoveredCell,
            snapshot.foodPlotCell,
          )
        : null,
    [sampleMap, snapshot.placedBuildings, snapshot.hoveredCell, snapshot.foodPlotCell],
  );

  const chapterUi = useMemo(
    () => deriveFirstChapterUiState(snapshot, chapterFailure),
    [snapshot, chapterFailure],
  );
  const secondChapterUi = useMemo(
    () => deriveSecondChapterUiState(snapshot),
    [snapshot],
  );

  useEffect(() => {
    const container = villagerRosterRef.current;
    if (!container) return;
    const updateScrollable = () => {
      setRosterCanScroll(container.scrollHeight > container.clientHeight + 2);
    };
    updateScrollable();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollable);
    observer.observe(container);
    return () => {
      observer.disconnect();
    };
  }, [snapshot.villagers.length, openPanel]);

  useEffect(() => {
    const selectedId = snapshot.selectedVillagerId;
    const container = villagerRosterRef.current;
    if (!selectedId || !container) return;
    const card = villagerCardRefs.current.get(selectedId);
    if (!card) return;
    const containerTop = container.scrollTop;
    const containerBottom = containerTop + container.clientHeight;
    const cardTop = card.offsetTop;
    const cardBottom = cardTop + card.offsetHeight;
    if (cardTop < containerTop) {
      container.scrollTop = cardTop;
    } else if (cardBottom > containerBottom) {
      container.scrollTop = cardBottom - container.clientHeight;
    }
  }, [snapshot.selectedVillagerId, openPanel]);

  const dayCycleUi = useMemo(() => deriveDayCycleUiState(snapshot), [snapshot]);
  const placementUi = useMemo(() => derivePlacementUiState(snapshot), [snapshot]);
  const saveUi = useMemo(() => deriveSaveUiViewModel(saveUiState), [saveUiState]);

  const selectedVillager = useMemo(
    () =>
      snapshot.selectedVillagerId !== null
        ? snapshot.villagers.find((item) => item.id === snapshot.selectedVillagerId) ?? null
        : null,
    [snapshot.selectedVillagerId, snapshot.villagers],
  );

  const idleVillagerCount = useMemo(
    () => snapshot.villagers.filter((item) => !item.hasActiveTask).length,
    [snapshot.villagers],
  );

  const sequentialTarget = useMemo(
    () =>
      deriveSequentialVillagerTarget(
        snapshot.villagers,
        snapshot.selectedVillagerId,
      ),
    [snapshot.villagers, snapshot.selectedVillagerId],
  );

  const selectedSwatchIndex = useMemo(() => {
    if (!selectedVillager) return 1;
    const cycleMatch = /^villager-(\d+)$/.exec(selectedVillager.id);
    return cycleMatch ? ((Number.parseInt(cycleMatch[1], 10) - 1) % 3) + 1 : 1;
  }, [selectedVillager]);

  const gatheringVillagers = useMemo(
    () =>
      snapshot.villagers.filter(
        (item) =>
          item.activity === 'gathering-water' ||
          item.activity === 'gathering-stone' ||
          item.activity === 'tending-plot' ||
          item.activity === 'constructing',
      ),
    [snapshot.villagers],
  );

  const openConstructionSitesCount = useMemo(
    () =>
      snapshot.constructionSites.filter(
        (site) => site.status === 'under-construction' && site.assignedBuilderId === null,
      ).length,
    [snapshot.constructionSites],
  );

  const taskHint = useMemo(
    () => deriveVillagerTaskHint(snapshot, selectedVillager),
    [snapshot, selectedVillager],
  );

  const zoomPercent = Math.round(snapshot.zoom * 100);
  const isAtMinZoom = snapshot.zoom <= snapshot.minZoom + 0.01;
  const isAtMaxZoom = snapshot.zoom >= snapshot.maxZoom - 0.01;

  const recordChapterFailure = (message: string) => {
    if (snapshot.firstChapter.mode !== 'active') return;
    chapterFailureSeqRef.current += 1;
    setChapterFailure({
      sequence: chapterFailureSeqRef.current,
      message,
    });
  };

  const handleClosePanel = () => {
    if (openPanel) {
      pendingPanelFocusReturnRef.current = openPanel;
    }
    setOpenPanel(null);
  };

  useEffect(() => {
    if (openPanel) {
      focusDrawerOnOpen(drawerRef.current, drawerCloseButtonRef.current);
      return;
    }
    const returnPanel = pendingPanelFocusReturnRef.current;
    if (returnPanel) {
      pendingPanelFocusReturnRef.current = null;
      restoreOpenerFocusAfterClose(panelOpenerRefs.current.get(returnPanel));
    }
  }, [openPanel]);

  useEffect(() => {
    if (!openPanel || isVillageViewActive) return;
    return attachPanelEscapeListener(
      window,
      () => openPanel !== null,
      () => isVillageViewActive,
      () => {
        pendingPanelFocusReturnRef.current = openPanel;
        setOpenPanel(null);
      },
    );
  }, [openPanel, isVillageViewActive]);

  const handleToggleFullscreen = () => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    change.catch(() => showToast('This browser did not allow full screen.'));
  };

  const handleEnterVillageView = () => {
    const result = requestEnterVillageView(snapshot.placementActive);
    setVillageViewStatusMessage(result.announcement);
    if (result.deferred) {
      showToast(result.announcement);
      return;
    }
    setOpenPanel(null);
    setToast(null);
    setHasToggledVillageView(true);
    setVillageViewActive(true);
  };

  const handleExitVillageView = (source: 'button' | 'escape' = 'button') => {
    const result = requestExitVillageView(isVillageViewActive);
    if (!result.changed) return;
    pendingRestoreFocusRef.current = resolveRestoreFocusTarget(
      source,
      document.activeElement === gameContainer.current,
    );
    if (result.announcement) {
      setVillageViewStatusMessage(result.announcement);
    }
    setVillageViewActive(false);
  };

  const handleToggleSound = () => {
    setSoundPrefs((prev) => {
      const next: SoundPreferences = { ...prev, enabled: !prev.enabled };
      saveSoundPreferences(next);
      audioEngineRef.current?.setPreferences(next);
      if (next.enabled) {
        audioEngineRef.current?.unlock();
      }
      return next;
    });
  };

  const handleVolumeChange = (nextPercent: number) => {
    const nextVolume = clampSoundVolume(nextPercent / 100);
    setSoundPrefs((prev) => {
      const next: SoundPreferences = { ...prev, volume: nextVolume };
      saveSoundPreferences(next);
      audioEngineRef.current?.setPreferences(next);
      if (next.enabled) {
        audioEngineRef.current?.unlock();
      }
      return next;
    });
  };

  const handleSkipFirstChapter = () => {
    setChapterFailure(null);
    controllerRef.current?.skipFirstChapter();
  };

  const handleResumeFirstChapter = () => {
    setChapterFailure(null);
    controllerRef.current?.resumeFirstChapter();
  };

  const handleSkipSecondChapter = () => {
    controllerRef.current?.skipSecondChapter();
  };

  const handleResumeSecondChapter = () => {
    controllerRef.current?.resumeSecondChapter();
  };

  const handleSelectNextVillager = () => {
    const controller = controllerRef.current;
    if (!controller || !sequentialTarget.nextVillagerId) return;
    setChapterFailure(null);
    controller.selectVillager(sequentialTarget.nextVillagerId);
  };

  const handleSelectRosterVillager = (villagerId: string) => {
    const controller = controllerRef.current;
    if (!controller) return;
    setChapterFailure(null);
    if (snapshot.selectedVillagerId === villagerId) {
      controller.deselectVillager();
    } else {
      controller.selectVillager(villagerId);
      if (window.matchMedia('(max-width: 760px), (max-height: 520px)').matches) {
        // On a phone the list covers the map, so show the villager and their jobs instead.
        setOpenPanel(null);
        gameContainer.current?.focus({ preventScroll: true });
      }
    }
  };

  const handleAssignGatherWater = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignGatherWaterTask();
    setTaskStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleAssignGatherStone = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignGatherStoneTask();
    setTaskStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleAssignTendPlot = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignTendPlotTask();
    setTaskStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleStopWorking = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.stopWorkingTask();
    setTaskStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleAssignConstructSite = (buildingId?: string) => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignConstructBuildingTask(undefined, buildingId);
    setTaskStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleStartBuildingPlacement = (kind: BuildingKind) => {
    const controller = controllerRef.current;
    if (!controller) return;
    setChapterFailure(null);
    const defaultOrigin =
      kind === GROWING_FIELD_KIND
        ? { col: 10, row: 13 }
        : snapshot.selectedCell;
    controller.enterPlacementMode(defaultOrigin, kind);
  };

  const handleTogglePlacementMode = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    setChapterFailure(null);
    if (snapshot.placementActive) {
      controller.exitPlacementMode();
    } else {
      controller.enterPlacementMode(undefined, snapshot.placementKind);
    }
  };

  const handleConfirmPlacement = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.confirmPlacement();
    setPlacementStatusMessage(result.message);
    if (result.ok) {
      setChapterFailure(null);
    } else {
      recordChapterFailure(result.message);
    }
  };

  const handleSaveVillage = async () => {
    const controller = controllerRef.current;
    if (!controller || saveBusyRef.current) return;
    saveBusyRef.current = true;
    const snapshotState = saveUiState;
    setSaveUiState((prev) => ({
      ...prev,
      busy: 'saving',
      statusMessage: 'Saving village to local browser storage…',
      feedbackTone: 'neutral',
    }));
    try {
      const nextState = await performSaveVillage(saveStore, controller, snapshotState);
      setSaveUiState(nextState);
      if (nextState.statusMessage) showToast(nextState.statusMessage);
    } finally {
      saveBusyRef.current = false;
    }
  };

  const handleLoadVillage = async () => {
    const controller = controllerRef.current;
    if (!controller || saveBusyRef.current) return;
    saveBusyRef.current = true;
    setSaveUiState((prev) => ({
      ...prev,
      busy: 'loading',
      statusMessage: 'Loading saved village from local browser storage…',
      feedbackTone: 'neutral',
    }));
    try {
      const nextState = await performLoadVillage(saveStore, controller);
      setSaveUiState(nextState);
      if (nextState.statusMessage) showToast(nextState.statusMessage);
    } finally {
      saveBusyRef.current = false;
    }
  };

  const handleRetrySaveCheck = async () => {
    if (saveBusyRef.current) return;
    saveBusyRef.current = true;
    setSaveUiState((prev) => ({
      ...prev,
      busy: 'checking',
      statusMessage: 'Checking local browser save storage…',
      feedbackTone: 'neutral',
    }));
    try {
      const nextState = await inspectStoredVillageSave(saveStore, sampleMap);
      setSaveUiState(nextState);
    } finally {
      saveBusyRef.current = false;
    }
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    if (!controller) return;

    if (isVillageViewActive) {
      const result = handleVillageViewCanvasKeyDown(
        event.key,
        event.shiftKey,
        event.metaKey || event.ctrlKey || event.altKey,
        controller,
        () => handleExitVillageView('escape'),
      );
      if (result.handled) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }

    const placementResult = handlePlacementKeyboardCommand(
      event.key,
      event.shiftKey,
      snapshot,
      controller,
    );
    if (placementResult.handled) {
      event.preventDefault();
      if (placementResult.announcement) {
        setPlacementStatusMessage(placementResult.announcement);
        if (placementResult.failed) {
          recordChapterFailure(placementResult.announcement);
        } else {
          setChapterFailure(null);
        }
      }
      return;
    }

    const taskResult = handleTaskKeyboardCommand(
      event.key,
      event.metaKey || event.ctrlKey || event.altKey,
      controller,
    );
    if (taskResult.handled) {
      event.preventDefault();
      if (taskResult.announcement) {
        setTaskStatusMessage(taskResult.announcement);
        if (taskResult.failed) {
          recordChapterFailure(taskResult.announcement);
        } else {
          setChapterFailure(null);
        }
      }
      return;
    }

    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        if (event.shiftKey) {
          controller.panDirection('up');
        } else {
          controller.moveSelection('north');
        }
        break;
      case 'ArrowDown':
        event.preventDefault();
        if (event.shiftKey) {
          controller.panDirection('down');
        } else {
          controller.moveSelection('south');
        }
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (event.shiftKey) {
          controller.panDirection('left');
        } else {
          controller.moveSelection('west');
        }
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (event.shiftKey) {
          controller.panDirection('right');
        } else {
          controller.moveSelection('east');
        }
        break;
      case 'w':
      case 'W':
        event.preventDefault();
        controller.panDirection('up');
        break;
      case 's':
      case 'S':
        event.preventDefault();
        controller.panDirection('down');
        break;
      case 'a':
      case 'A':
        event.preventDefault();
        controller.panDirection('left');
        break;
      case 'd':
      case 'D':
        event.preventDefault();
        controller.panDirection('right');
        break;
      case 'v':
      case 'V':
        event.preventDefault();
        controller.selectVillager();
        break;
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9': {
        event.preventDefault();
        const targetId = `villager-${event.key}`;
        if (snapshot.villagers.some((item) => item.id === targetId)) {
          controller.selectVillager(targetId);
        }
        break;
      }
      case 'Escape':
        if (snapshot.selectedVillagerId !== null) {
          event.preventDefault();
          controller.deselectVillager();
        }
        break;
      case '+':
      case '=':
        event.preventDefault();
        controller.zoomIn();
        break;
      case '-':
      case '_':
        event.preventDefault();
        controller.zoomOut();
        break;
      case '0':
      case 'Home':
        event.preventDefault();
        controller.resetView();
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        controller.focusSelected();
        break;
      default:
        break;
    }
  };

  const goalCard = secondChapterUi.visible
    ? {
        badgeClass:
          secondChapterUi.mode === 'completed'
            ? 'status-badge-walkable'
            : secondChapterUi.mode === 'skipped'
              ? 'status-badge-inactive'
              : 'status-badge-warning',
        badgeIcon:
          secondChapterUi.mode === 'completed'
            ? '✓'
            : secondChapterUi.mode === 'skipped'
              ? '○'
              : '▸',
        badgeText: secondChapterUi.headerBadgeText,
        mode: secondChapterUi.mode,
        activeStep: secondChapterUi.mode === 'active' ? secondChapterUi.activeStep : null,
        chapterTitle: 'A growing village',
        summary: secondChapterUi.summaryText,
        onSkip: handleSkipSecondChapter,
        onResume: handleResumeSecondChapter,
      }
    : {
        badgeClass: `status-badge-${chapterUi.headerBadgeTone}`,
        badgeIcon: chapterUi.headerBadgeIcon,
        badgeText: chapterUi.headerBadgeText,
        mode: chapterUi.mode,
        activeStep: chapterUi.mode === 'active' ? chapterUi.activeStep : null,
        chapterTitle: 'First village chapter',
        summary: chapterUi.summaryText,
        onSkip: handleSkipFirstChapter,
        onResume: handleResumeFirstChapter,
      };

  const selectedTileAnnouncement = selectedInspection
    ? [
        `Selected: Col ${snapshot.selectedCell.col}, Row ${snapshot.selectedCell.row}`,
        selectedInspection.walkable ? 'Walkable' : 'Blocked',
        selectedInspection.terrainLabel,
        selectedInspection.terraceBandLabel,
        selectedInspection.placedBuilding?.label ?? selectedInspection.prop?.label,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const renderMapCallout = () => {
    if (previewError) return null;
        const hasChapterCallout =
          chapterUi.mode === 'active' &&
          chapterUi.activeStep !== null &&
          chapterUi.calloutText !== null;
        const dawnWarning = dayCycleUi.upcomingShortageWarning;
        if (dawnWarning && (!hasChapterCallout || chapterUi.isShortageCallout)) {
          return (
            <p className="dawn-warning-overlay">
              <HudIcon name="alert" size={15} className="warning-icon" />
              <span className="dawn-warning-full">{dawnWarning}</span>
              <span className="dawn-warning-compact">
                {dayCycleUi.compactUpcomingShortageWarning ?? dawnWarning}
              </span>
            </p>
          );
        }
        if (hasChapterCallout && chapterUi.calloutText) {
          return (
            <p
              className={
                chapterUi.calloutTone === 'failure'
                  ? 'chapter-callout map-callout-overlay chapter-callout-failure'
                  : chapterUi.calloutTone === 'blocked'
                    ? 'chapter-callout map-callout-overlay chapter-callout-blocked'
                    : 'chapter-callout map-callout-overlay chapter-callout-in-progress'
              }
            >
              <span aria-hidden="true">{chapterUi.calloutIcon}</span>{' '}
              <span>{chapterUi.calloutText}</span>
            </p>
          );
        }
        return null;
  };

  const renderPanel = (panel: HudPanelId) => {
    switch (panel) {
      case 'goals':
        return (
          <>
                {secondChapterUi.visible ? (
                  <section
                    className="chapter-panel second-chapter-panel"
                    aria-labelledby="second-chapter-heading"
                  >
                    <div className="chapter-header">
                      <div className="chapter-identity">
                        <h3 id="second-chapter-heading" className="villager-name">
                          A growing village
                        </h3>
                        <span
                          className={
                            secondChapterUi.mode === 'completed'
                              ? 'status-badge status-badge-walkable'
                              : secondChapterUi.mode === 'skipped'
                                ? 'status-badge status-badge-inactive'
                                : 'status-badge status-badge-warning'
                          }
                        >
                          <span aria-hidden="true">
                            {secondChapterUi.mode === 'completed'
                              ? '✓'
                              : secondChapterUi.mode === 'skipped'
                                ? '○'
                                : '▸'}
                          </span>
                          <span>
                            {secondChapterUi.completedCount} / {secondChapterUi.totalCount}
                          </span>
                        </span>
                      </div>
                    </div>
                    <ol className="chapter-steps" aria-label="A growing village goals">
                      {secondChapterUi.steps.map((step) => (
                        <li
                          key={step.id}
                          className={
                            step.status === 'completed'
                              ? 'chapter-step chapter-step-completed'
                              : step.status === 'active'
                                ? 'chapter-step chapter-step-active'
                                : 'chapter-step'
                          }
                        >
                          <span className="chapter-step-name">
                            <span aria-hidden="true">{step.statusIcon}</span>{' '}
                            <span>
                              {step.stepNumber}. {step.title}
                            </span>
                          </span>
                          <span className="chapter-step-progress">{step.progressLabel}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                ) : null}
                <section
                  className="chapter-panel"
                  aria-labelledby="chapter-panel-heading"
                >
                  <div className="chapter-header">
                    <div className="chapter-identity">
                      <h3 id="chapter-panel-heading" className="villager-name">
                        First village chapter
                      </h3>
                      <span
                        className={
                          chapterUi.headerBadgeTone === 'walkable'
                            ? 'status-badge status-badge-walkable'
                            : chapterUi.headerBadgeTone === 'warning'
                              ? 'status-badge status-badge-warning'
                              : chapterUi.headerBadgeTone === 'blocked'
                                ? 'status-badge status-badge-blocked'
                                : 'status-badge status-badge-inactive'
                        }
                      >
                        <span aria-hidden="true">{chapterUi.headerBadgeIcon}</span>
                        <span>{chapterUi.headerBadgeText}</span>
                      </span>
                    </div>
                  </div>

                  {chapterUi.mode === 'active' ? (
                    <>
                      <div className="task-progress-row">
                        <span className="task-progress-owner">Chapter progress</span>
                        <div
                          className="task-progress-track"
                          role="progressbar"
                          aria-label="First village chapter progress"
                          aria-valuemin={0}
                          aria-valuemax={chapterUi.totalCount}
                          aria-valuenow={chapterUi.completedCount}
                        >
                          <div
                            className="task-progress-fill"
                            style={{ width: `${chapterUi.progressPercent}%` }}
                          />
                        </div>
                        <span className="task-progress-label">
                          {chapterUi.completedCount} / {chapterUi.totalCount}
                        </span>
                      </div>

                      <ol className="chapter-steps" aria-label="Chapter objectives">
                        {chapterUi.steps.map((step) => (
                          <li
                            key={step.id}
                            className={
                              step.status === 'completed'
                                ? 'chapter-step chapter-step-completed'
                                : step.status === 'active'
                                  ? 'chapter-step chapter-step-active'
                                  : 'chapter-step chapter-step-upcoming'
                            }
                            aria-current={step.status === 'active' ? 'step' : undefined}
                          >
                            <span className="chapter-step-name">
                              <span aria-hidden="true">{step.statusIcon}</span>{' '}
                              <span>
                                {step.stepNumber}. {step.title}
                              </span>
                            </span>
                            <span className="chapter-step-progress">{step.progressLabel}</span>
                          </li>
                        ))}
                      </ol>
                    </>
                  ) : (
                    <p className="chapter-summary">{chapterUi.summaryText}</p>
                  )}

                  {chapterUi.mode === 'completed' ? (
                    <details className="chapter-recap">
                      <summary className="chapter-recap-summary">
                        Completed chapter goals ({chapterUi.completedCount} /{' '}
                        {chapterUi.totalCount})
                      </summary>
                      <ol className="chapter-steps" aria-label="Completed chapter objectives">
                        {chapterUi.steps.map((step) => (
                          <li
                            key={step.id}
                            className="chapter-step chapter-step-completed"
                          >
                            <span className="chapter-step-name">
                              <span aria-hidden="true">{step.statusIcon}</span>{' '}
                              <span>
                                {step.stepNumber}. {step.title}
                              </span>
                            </span>
                            <span className="chapter-step-progress">{step.progressLabel}</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  ) : null}

                  <p
                    className={
                      chapterFeedback.tone === 'failure'
                        ? 'chapter-feedback chapter-feedback-failure'
                        : chapterFeedback.tone === 'blocked'
                          ? 'chapter-feedback chapter-feedback-blocked'
                          : chapterFeedback.tone === 'completed'
                            ? 'chapter-feedback chapter-feedback-completed'
                            : 'chapter-feedback'
                    }
                  >
                    {chapterFeedback.message}
                  </p>
                </section>
          </>
        );
      case 'day':
        return (
                <section
                  className="rhythm-panel"
                  aria-labelledby="rhythm-panel-heading"
                >
                  <div className="rhythm-header">
                    <div className="rhythm-identity">
                      <h3 id="rhythm-panel-heading" className="villager-name">
                        Daily rhythm &amp; upkeep
                      </h3>
                      <span className="status-badge status-badge-walkable">
                        <span aria-hidden="true">◷</span>
                        <span>
                          {dayCycleUi.dayLabel} · {dayCycleUi.phaseLabel} (
                          {dayCycleUi.phaseDescription})
                        </span>
                      </span>
                      <span
                        className={
                          dayCycleUi.upkeepBadgeTone === 'warning'
                            ? 'status-badge status-badge-warning'
                            : dayCycleUi.upkeepBadgeTone === 'walkable'
                              ? 'status-badge status-badge-walkable'
                              : 'status-badge status-badge-inactive'
                        }
                      >
                        <span aria-hidden="true">{dayCycleUi.upkeepBadgeIcon}</span>
                        <span>{dayCycleUi.upkeepBadgeText}</span>
                      </span>
                      {dayCycleUi.isTired ? (
                        <span className="status-badge status-badge-warning">
                          <span aria-hidden="true">!</span>
                          <span>Tired · 2× slower work</span>
                        </span>
                      ) : null}
                    </div>
                    <span className="rhythm-rule">{dayCycleUi.upkeepRuleLabel}</span>
                  </div>

                  {dayCycleUi.upcomingShortageWarning ? (
                    <p className="dawn-warning-banner">
                      <span aria-hidden="true">!</span>{' '}
                      <span>{dayCycleUi.upcomingShortageWarning}</span>
                    </p>
                  ) : null}

                  <div className="task-progress-row">
                    <span className="task-progress-owner">Day progress</span>
                    <div
                      className="task-progress-track"
                      role="progressbar"
                      aria-label="Current day progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={dayCycleUi.dayProgressPercent}
                    >
                      <div
                        className="task-progress-fill day-progress-fill"
                        style={{ width: `${dayCycleUi.dayProgressPercent}%` }}
                      />
                    </div>
                    <span className="task-progress-label">
                      {dayCycleUi.dayProgressPercent}%
                    </span>
                  </div>

                  <div className="day-phase-strip" aria-label="Time of day phases">
                    {DAY_PHASE_ORDER.map((phase) => {
                      const isActive = snapshot.dayPhase === phase;
                      return (
                        <span
                          key={phase}
                          className={
                            isActive
                              ? 'day-phase-chip day-phase-chip-active'
                              : 'day-phase-chip'
                          }
                        >
                          <span aria-hidden="true">{isActive ? '●' : '○'}</span>
                          <span>{formatDayPhaseLabel(phase)}</span>
                        </span>
                      );
                    })}
                  </div>

                  <p className="rhythm-summary">{dayCycleUi.summaryText}</p>
                  {snapshot.familyStatus.statusMessage ? (
                    <p className="rhythm-summary family-status-summary">
                      {snapshot.familyStatus.statusMessage}
                    </p>
                  ) : null}

                  <p
                    className={
                      dayCycleUi.hasActiveShortage
                        ? 'rhythm-feedback rhythm-feedback-warning'
                        : 'rhythm-feedback'
                    }
                  >
                    {dayCycleStatusMessage}
                  </p>
                </section>
        );
      case 'villagers':
        return (
                <section
                  className="villager-panel"
                  aria-labelledby="villager-panel-heading"
                >
                  <div className="villager-header">
                    <div className="villager-identity">
                      <h3 id="villager-panel-heading" className="villager-name">
                        Villagers ({snapshot.villagers.length}), {idleVillagerCount} idle
                      </h3>
                      <span
                        className={
                          snapshot.availableWellWorkPositions > 0
                            ? 'status-badge status-badge-walkable'
                            : 'status-badge status-badge-blocked'
                        }
                      >
                        <span aria-hidden="true">
                          {snapshot.availableWellWorkPositions > 0 ? '●' : '✕'}
                        </span>
                        <span>
                          Well spots: {snapshot.availableWellWorkPositions} /{' '}
                          {snapshot.totalWellWorkPositions} open
                        </span>
                      </span>
                      <span
                        className={
                          snapshot.availableStoneWorkPositions > 0
                            ? 'status-badge status-badge-walkable'
                            : 'status-badge status-badge-blocked'
                        }
                      >
                        <span aria-hidden="true">
                          {snapshot.availableStoneWorkPositions > 0 ? '●' : '✕'}
                        </span>
                        <span>
                          Stone spot: {snapshot.availableStoneWorkPositions} /{' '}
                          {snapshot.totalStoneWorkPositions} open
                        </span>
                      </span>
                      <span
                        className={
                          snapshot.isPlotWaitingForWater
                            ? 'status-badge status-badge-warning'
                            : snapshot.availableFoodWorkPositions > 0
                              ? 'status-badge status-badge-walkable'
                              : 'status-badge status-badge-blocked'
                        }
                      >
                        <span aria-hidden="true">
                          {snapshot.isPlotWaitingForWater
                            ? '!'
                            : snapshot.availableFoodWorkPositions > 0
                              ? '●'
                              : '✕'}
                        </span>
                        <span>
                          {snapshot.isPlotWaitingForWater
                            ? 'Plot: Waiting for water'
                            : `Plot spot: ${snapshot.availableFoodWorkPositions} / ${snapshot.totalFoodWorkPositions} open`}
                        </span>
                      </span>
                      {snapshot.unfinishedSiteCount > 0 ? (
                        <span
                          className={
                            openConstructionSitesCount > 0
                              ? 'status-badge status-badge-walkable'
                              : 'status-badge status-badge-blocked'
                          }
                        >
                          <span aria-hidden="true">
                            {openConstructionSitesCount > 0 ? '●' : '✕'}
                          </span>
                          <span>
                            Build sites: {openConstructionSitesCount} /{' '}
                            {snapshot.unfinishedSiteCount} open
                          </span>
                        </span>
                      ) : null}
                    </div>
                    <p className="villager-activity">
                      {selectedVillager
                        ? `${selectedVillager.label}: ${formatActivityLabel(selectedVillager)}`
                        : 'No villager selected'}
                    </p>
                  </div>

                  <div className="villager-roster-wrap">
                    <div
                      ref={villagerRosterRef}
                      className="villager-roster"
                      role="group"
                      aria-label="Select villager"
                    >
                      {snapshot.villagers.map((villager) => {
                        const isSelected = snapshot.selectedVillagerId === villager.id;
                        const isIdle = !villager.hasActiveTask;
                        const cycleMatch = /^villager-(\d+)$/.exec(villager.id);
                        const swatchIndex = cycleMatch
                          ? ((Number.parseInt(cycleMatch[1], 10) - 1) % 3) + 1
                          : 1;
                        return (
                          <button
                            key={villager.id}
                            ref={(el) => {
                              if (el) {
                                villagerCardRefs.current.set(villager.id, el);
                              } else {
                                villagerCardRefs.current.delete(villager.id);
                              }
                            }}
                            type="button"
                            className={
                              isSelected
                                ? 'control-button villager-card villager-card-selected'
                                : isIdle
                                  ? 'control-button villager-card villager-card-idle'
                                  : 'control-button villager-card'
                            }
                            aria-pressed={isSelected}
                            onClick={() => handleSelectRosterVillager(villager.id)}
                          >
                            <span
                              className={`villager-swatch villager-swatch-villager-${swatchIndex}`}
                              aria-hidden="true"
                            />
                            <span className="villager-card-text">
                              <span className="villager-card-title">
                                <span aria-hidden="true">{isSelected ? '✓' : '○'}</span>{' '}
                                {villager.label}
                                {isIdle ? (
                                  <span className="villager-idle-badge">Idle</span>
                                ) : null}
                              </span>
                              <span className="villager-card-status">
                                {formatShortActivity(villager)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {rosterCanScroll ? (
                      <p className="villager-roster-scroll-hint">
                        Scroll list to see all {snapshot.villagers.length} villagers
                      </p>
                    ) : null}
                  </div>

                  {gatheringVillagers.length > 0 ? (
                    <div className="gathering-progress-list">
                      {gatheringVillagers.map((villager) => {
                        const percent = Math.round(villager.gatheringProgress * 100);
                        const isStone = villager.activity === 'gathering-stone';
                        const isFood = villager.activity === 'tending-plot';
                        const isConstructing = villager.activity === 'constructing';
                        const taskWord = isStone
                          ? 'Stone'
                          : isFood
                            ? 'Food'
                            : isConstructing
                              ? 'Build'
                              : 'Water';
                        const ariaTaskLabel = isStone
                          ? 'stone gathering'
                          : isFood
                            ? 'growing-plot tending'
                            : isConstructing
                              ? 'construction'
                              : 'water gathering';
                        return (
                          <div key={villager.id} className="task-progress-row">
                            <span className="task-progress-owner">
                              {villager.label} · {taskWord}
                            </span>
                            <div
                              className="task-progress-track"
                              role="progressbar"
                              aria-label={`${villager.label} ${ariaTaskLabel} progress`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={percent}
                            >
                              <div
                                className={
                                  isStone
                                    ? 'task-progress-fill task-progress-fill-stone'
                                    : isFood
                                      ? 'task-progress-fill task-progress-fill-food'
                                      : isConstructing
                                        ? 'task-progress-fill task-progress-fill-build'
                                        : 'task-progress-fill'
                                }
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                            <span className="task-progress-label">{percent}%</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  <p id="villager-task-hint" className="task-hint">
                    {taskHint}
                  </p>

                  <p className="task-feedback">
                    {taskStatusMessage}
                  </p>
                </section>
        );
      case 'build':
        return (
                <section
                  className="placement-panel"
                  aria-labelledby="placement-panel-heading"
                >
                  <div className="placement-header">
                    <div className="placement-identity">
                      <h3 id="placement-panel-heading" className="villager-name">
                        Building placement &amp; construction
                      </h3>
                      <span
                        className={
                          placementUi.badgeTone === 'valid'
                            ? 'status-badge status-badge-walkable'
                            : placementUi.badgeTone === 'insufficient-stone'
                              ? 'status-badge status-badge-warning'
                              : placementUi.badgeTone === 'invalid'
                                ? 'status-badge status-badge-blocked'
                                : 'status-badge status-badge-inactive'
                        }
                      >
                        <span aria-hidden="true">{placementUi.badgeIcon}</span>
                        <span>{placementUi.badgeText}</span>
                      </span>
                      <span
                        className={
                          placementUi.hasEnoughStone
                            ? 'status-badge status-badge-walkable'
                            : 'status-badge status-badge-warning'
                        }
                      >
                        <span aria-hidden="true">
                          {placementUi.hasEnoughStone ? '✓' : '!'}
                        </span>
                        <span>{placementUi.stoneCostLabel}</span>
                      </span>
                    </div>
                    <span className="placement-count">
                      In progress: {snapshot.unfinishedSiteCount} · Built:{' '}
                      {snapshot.completedBuildingCount}
                    </span>
                  </div>

                  <p className="placement-summary">{placementUi.candidateSummary}</p>
                  {snapshot.familyStatus.noMoreFamiliesWaiting ? (
                    <p className="placement-summary">No more families are waiting</p>
                  ) : null}

                  <div
                    className="placement-actions build-menu"
                    role="group"
                    aria-label="Choose a building to place"
                  >
                    {!snapshot.placementActive ? (
                      BUILDING_KINDS.map((kind) => {
                        const spec = BUILDING_SPECS[kind];
                        const existingCount = snapshot.placedBuildings.filter(
                          (b) => b.kind === kind,
                        ).length;
                        const atLimit = spec.limit !== null && existingCount >= spec.limit;
                        const limitLabel =
                          spec.limit !== null
                            ? `${existingCount} / ${spec.limit}`
                            : snapshot.familyStatus.noMoreFamiliesWaiting
                              ? 'No more families waiting'
                              : `${existingCount} built`;
                        return (
                          <button
                            key={kind}
                            type="button"
                            className="control-button build-menu-item"
                            aria-describedby="placement-live-status"
                            disabled={atLimit}
                            onClick={() => handleStartBuildingPlacement(kind)}
                          >
                            <span className="build-menu-item-title">
                              <strong>{spec.shortName}</strong>{' '}
                              <span>
                                ({spec.footprintSize.cols}×{spec.footprintSize.rows} ·{' '}
                                {spec.stoneCost} stone · {limitLabel})
                              </span>
                            </span>
                            <span className="build-menu-item-desc">{spec.description}</span>
                          </button>
                        );
                      })
                    ) : (
                      <p className="placement-summary">
                        Placing a building. Confirm or cancel with the buttons at the bottom of the
                        screen.
                      </p>
                    )}
                  </div>

                  <p
                    id="placement-live-status"
                    className={
                      placementUi.badgeTone === 'invalid' ||
                      placementUi.badgeTone === 'insufficient-stone' ||
                      (!snapshot.placementActive &&
                        snapshot.lastPlacementFeedback?.outcome === 'rejected')
                        ? 'placement-feedback placement-feedback-invalid'
                        : placementUi.badgeTone === 'valid' ||
                            (!snapshot.placementActive &&
                              snapshot.lastPlacementFeedback?.outcome === 'placed')
                          ? 'placement-feedback placement-feedback-valid'
                          : 'placement-feedback'
                    }
                  >
                    {placementStatusMessage}
                  </p>

                  {snapshot.constructionSites.length > 0 ? (
                    <ul
                      className="construction-site-list"
                      aria-label="Construction sites and placed structures"
                    >
                      {snapshot.constructionSites.map((site) => {
                        const percent = Math.round(site.progress * 100);
                        const isCompleted = site.status === 'completed';
                        const builderText = isCompleted
                          ? 'Status: Completed structure'
                          : site.assignedBuilderLabel
                            ? `Builder: ${site.assignedBuilderLabel} (${site.builderPhase === 'constructing' ? 'building' : 'walking'} at Col ${site.workCell.col}, Row ${site.workCell.row})`
                            : `Builder: Unassigned · Work spot: Col ${site.workCell.col}, Row ${site.workCell.row}`;

                        return (
                          <li key={site.id} className="construction-site-card">
                            <div className="construction-site-top">
                              <div className="construction-site-title">
                                <strong>{site.label}</strong>
                                <span className="construction-site-coords">
                                  Col {site.origin.col}, Row {site.origin.row}
                                </span>
                              </div>
                              <span
                                className={
                                  isCompleted
                                    ? 'status-badge status-badge-walkable'
                                    : site.assignedBuilderId
                                      ? 'status-badge status-badge-warning'
                                      : 'status-badge status-badge-inactive'
                                }
                              >
                                <span aria-hidden="true">
                                  {isCompleted ? '✓' : site.assignedBuilderId ? '●' : '○'}
                                </span>
                                <span>
                                  {isCompleted
                                    ? 'Completed'
                                    : site.assignedBuilderId
                                      ? 'Building'
                                      : 'Needs builder'}
                                </span>
                              </span>
                            </div>

                            <p className="construction-site-meta">{builderText}</p>
                            {site.familyMessage ? (
                              <p className="construction-site-meta">{site.familyMessage}</p>
                            ) : null}

                            {!isCompleted ? (
                              <div className="construction-site-controls">
                                <div className="task-progress-row construction-site-progress">
                                  <div
                                    className="task-progress-track"
                                    role="progressbar"
                                    aria-label={`${site.label} construction progress`}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={percent}
                                  >
                                    <div
                                      className="task-progress-fill task-progress-fill-build"
                                      style={{ width: `${percent}%` }}
                                    />
                                  </div>
                                  <span className="task-progress-label">{percent}%</span>
                                </div>

                                <button
                                  type="button"
                                  className="control-button"
                                  aria-label={
                                    selectedVillager !== null &&
                                    selectedVillager.id === site.assignedBuilderId
                                      ? `${selectedVillager.label} assigned to ${site.label} at Col ${site.origin.col}, Row ${site.origin.row}`
                                      : `Assign builder to ${site.label} at Col ${site.origin.col}, Row ${site.origin.row}`
                                  }
                                  disabled={
                                    selectedVillager !== null &&
                                    selectedVillager.id === site.assignedBuilderId
                                  }
                                  onClick={() => handleAssignConstructSite(site.id)}
                                >
                                  {selectedVillager !== null &&
                                  selectedVillager.id === site.assignedBuilderId
                                    ? `${selectedVillager.label} assigned`
                                    : 'Assign builder'}
                                </button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </section>
        );
      case 'menu':
        return (
          <>
            <AppearanceSection
              preference={themePreference}
              resolvedTheme={resolvedTheme}
              onChange={setThemePreference}
            />

                <section
                  className="save-panel"
                  aria-labelledby="save-panel-heading"
                >
                  <div className="save-header">
                    <div className="save-identity">
                      <h3 id="save-panel-heading" className="villager-name">
                        Local village save
                      </h3>
                      <span
                        className={
                          saveUi.badgeTone === 'walkable'
                            ? 'status-badge status-badge-walkable'
                            : saveUi.badgeTone === 'warning'
                              ? 'status-badge status-badge-warning'
                              : saveUi.badgeTone === 'blocked'
                                ? 'status-badge status-badge-blocked'
                                : 'status-badge status-badge-inactive'
                        }
                      >
                        <span aria-hidden="true">{saveUi.badgeIcon}</span>
                        <span>{saveUi.badgeText}</span>
                      </span>
                    </div>
                  </div>

                  <p className="save-summary">{saveUi.summaryText}</p>

                  <div
                    className="save-actions"
                    role="group"
                    aria-label="Local save and load controls"
                  >
                    <button
                      type="button"
                      className="control-button control-button-primary"
                      disabled={!saveUi.canSave || Boolean(previewError)}
                      aria-describedby="save-live-status"
                      onClick={() => void handleSaveVillage()}
                    >
                      {saveUiState.busy === 'saving' ? 'Saving…' : 'Save village'}
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      disabled={!saveUi.canLoad || Boolean(previewError)}
                      aria-describedby="save-live-status"
                      onClick={() => void handleLoadVillage()}
                    >
                      {saveUiState.busy === 'loading' ? 'Loading…' : 'Load saved village'}
                    </button>
                    {saveUiState.availability === 'error' ? (
                      <button
                        type="button"
                        className="control-button"
                        disabled={!saveUi.canRetryCheck || Boolean(previewError)}
                        aria-describedby="save-live-status"
                        onClick={() => void handleRetrySaveCheck()}
                      >
                        {saveUiState.busy === 'checking' ? 'Checking…' : 'Retry storage check'}
                      </button>
                    ) : null}
                  </div>

                  <p
                    id="save-live-status"
                    className={
                      saveUi.feedbackTone === 'success'
                        ? 'save-feedback save-feedback-success'
                        : saveUi.feedbackTone === 'error'
                          ? 'save-feedback save-feedback-error'
                          : 'save-feedback'
                    }
                  >
                    {saveUiState.statusMessage}
                  </p>
                </section>

            <section className="menu-section" aria-labelledby="sound-heading">
              <h3 id="sound-heading" className="villager-name">
                Sound
              </h3>
              <div className="sound-bar" role="group" aria-label="Village sound controls">
                <button
                  type="button"
                  className={
                    soundPrefs.enabled
                      ? 'control-button sound-toggle sound-toggle-on'
                      : 'control-button sound-toggle'
                  }
                  aria-pressed={soundPrefs.enabled}
                  onClick={handleToggleSound}
                >
                  <span aria-hidden="true">{soundPrefs.enabled ? '♪' : '✕'}</span>
                  <span>{soundPrefs.enabled ? 'Sound on' : 'Sound off'}</span>
                </button>
                <label className="sound-volume-label" htmlFor="village-volume-slider">
                  <span>Volume</span>
                  <input
                    id="village-volume-slider"
                    className="sound-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(soundPrefs.volume * 100)}
                    aria-label="Village sound volume"
                    onChange={(event) => handleVolumeChange(Number(event.target.value))}
                  />
                  <span className="sound-volume-readout">
                    {Math.round(soundPrefs.volume * 100)}%
                  </span>
                </label>
              </div>
            </section>

            <section className="menu-section" aria-labelledby="map-tools-heading">
              <h3 id="map-tools-heading" className="villager-name">
                Map tools
              </h3>
                <div className="map-status">
                  <div className="status-selected">
                    <div className="status-primary">
                      <span className="status-coords">
                        Selected: Col {snapshot.selectedCell.col}, Row {snapshot.selectedCell.row}
                      </span>
                      {selectedInspection ? (
                        <span
                          className={
                            selectedInspection.walkable
                              ? 'status-badge status-badge-walkable'
                              : 'status-badge status-badge-blocked'
                          }
                        >
                          <span aria-hidden="true">
                            {selectedInspection.walkable ? '✓' : '✕'}
                          </span>
                          <span>{selectedInspection.walkable ? 'Walkable' : 'Blocked'}</span>
                        </span>
                      ) : null}
                    </div>

                    {selectedInspection ? (
                      <p className="status-detail">
                        <span>
                          {selectedInspection.terrainLabel} · {selectedInspection.terraceBandLabel}
                        </span>
                        {selectedInspection.prop ? (
                          <span className="status-prop">
                            {' '}
                            · {selectedInspection.prop.label} (
                            {selectedInspection.prop.footprint.cols}×
                            {selectedInspection.prop.footprint.rows} footprint)
                          </span>
                        ) : null}
                        {selectedInspection.placedBuilding ? (
                          <span className="status-prop">
                            {' '}
                            · {selectedInspection.placedBuilding.label} (
                            {selectedInspection.placedBuilding.footprint.cols}×
                            {selectedInspection.placedBuilding.footprint.rows} footprint,{' '}
                            {selectedInspection.placedBuilding.status === 'completed'
                              ? 'Completed'
                              : `Under construction ${Math.round(
                                  (selectedInspection.placedBuilding.workTicksCompleted /
                                    selectedInspection.placedBuilding.workTicksRequired) *
                                    100,
                                )}%`}
                            )
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </div>

                  <p className="status-hover">
                    {hoveredInspection
                      ? `Hovered: Col ${hoveredInspection.cell.col}, Row ${hoveredInspection.cell.row} — ${hoveredInspection.terrainLabel}`
                      : 'Hovered: Pointer outside map'}
                  </p>
                </div>

                <div className="map-controls" role="group" aria-label="Map navigation controls">
                  <div className="control-cluster" role="group" aria-label="Camera pan controls">
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.panDirection('left')}
                      aria-label="Pan camera left"
                    >
                      Pan left
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.panDirection('up')}
                      aria-label="Pan camera up"
                    >
                      Pan up
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.panDirection('down')}
                      aria-label="Pan camera down"
                    >
                      Pan down
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.panDirection('right')}
                      aria-label="Pan camera right"
                    >
                      Pan right
                    </button>
                  </div>

                  <div className="control-cluster" role="group" aria-label="Camera zoom controls">
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.zoomOut()}
                      disabled={isAtMinZoom}
                      aria-label="Zoom out"
                    >
                      Zoom −
                    </button>
                    <span className="zoom-readout" aria-label={`Zoom level ${zoomPercent} percent`}>
                      {zoomPercent}%
                    </span>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.zoomIn()}
                      disabled={isAtMaxZoom}
                      aria-label="Zoom in"
                    >
                      Zoom +
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.resetView()}
                    >
                      Reset view
                    </button>
                  </div>

                  <div className="control-cluster" role="group" aria-label="Tile selection controls">
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.moveSelection('north')}
                      aria-label="Select tile north"
                    >
                      North
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.moveSelection('west')}
                      aria-label="Select tile west"
                    >
                      West
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.moveSelection('south')}
                      aria-label="Select tile south"
                    >
                      South
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.moveSelection('east')}
                      aria-label="Select tile east"
                    >
                      East
                    </button>
                    <button
                      type="button"
                      className="control-button"
                      onClick={() => controllerRef.current?.focusSelected()}
                    >
                      Center tile
                    </button>
                  </div>
                </div>
            </section>

            <section className="menu-section help-section" aria-labelledby="help-heading">
              <h3 id="help-heading" className="villager-name">
                How to play
              </h3>
              <p>
                Follow the goal at the top of the screen, or use Skip guide to play freely. Click a
                villager and choose a job. Each day uses 1 food per villager, plus 1 water per
                villager once goals 1–6 are met.
              </p>
              <p>
                Finished Highland Houses bring families of 2 at good dawns, up to 9 villagers. A
                Rain Cistern adds 6 water every dawn. Growing fields go on the terraced farmland,
                rows 12–15.
              </p>
              <p>These keys work after you click the map or move to it with Tab:</p>
              <dl className="key-list">
                {KEY_HELP.map(([keys, action]) => (
                  <div key={keys}>
                    <dt>{keys}</dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
              <p>
                Drag to move the map, and scroll or pinch to zoom. Your save stays in this browser.
              </p>
              <p className="help-credit">
                Inspired by the landscapes and life of Yemen’s western highlands.{' '}
                {chapterUi.sitePhaseBadgeText}.
              </p>
            </section>
          </>
        );
    }
  };

  return (
    <main className="game-screen">
      <h1 className="sr-only">Yemeni Highland Village</h1>

      <div className="game-frame">
        <div
          ref={gameContainer}
          className={snapshot.placementActive ? 'game-canvas game-canvas-placing' : 'game-canvas'}
          hidden={Boolean(previewError)}
          tabIndex={previewError ? undefined : 0}
          role="region"
          aria-label="Interactive 16 by 16 isometric village map"
          aria-describedby="map-controls-help"
          onKeyDown={handleCanvasKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.focus({ preventScroll: true });
          }}
        />
        {previewError ? (
          <p className="game-fallback" role="status">
            {previewError}
          </p>
        ) : null}
      </div>
      <p id="map-controls-help" className="sr-only">
        Press V or 1 to 9 to select a villager, then G for water, T for stone, F for a field, or C
        to build. Arrow keys move the selected tile and Shift with an arrow key moves the map. The
        menu lists every key.
      </p>

      {isVillageViewActive ? (
        <div className="hud hud-village-view">
          <button
            ref={restoreButtonRef}
            type="button"
            className="control-button hud-icon-button village-view-restore hud-fade-in"
            aria-label={VILLAGE_VIEW_EXIT_LABEL}
            title={VILLAGE_VIEW_EXIT_LABEL}
            onClick={() => handleExitVillageView('button')}
          >
            <HudIcon name="eye" />
          </button>
        </div>
      ) : (
        <div
          className={[
            'hud',
            openPanel ? 'hud-panel-open' : '',
            hasToggledVillageView ? 'hud-fade-in' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && openPanel) {
              event.stopPropagation();
              handleClosePanel();
            }
          }}
        >
        <div className="hud-top">
          <div className="hud-top-left">
            <div className="hud-status-ribbon" role="group" aria-label="Village day and supplies">
              <button
                ref={(el) => {
                  if (el) panelOpenerRefs.current.set('day', el);
                  else panelOpenerRefs.current.delete('day');
                }}
                type="button"
                className={
                  openPanel === 'day'
                    ? 'control-button resource-counter day-counter status-day-button status-day-button-open'
                    : 'control-button resource-counter day-counter status-day-button'
                }
                aria-expanded={openPanel === 'day'}
                aria-controls={openPanel === 'day' ? 'hud-drawer' : undefined}
                aria-label={`Village day and phase: ${dayCycleUi.dayLabel}, ${dayCycleUi.phaseLabel}. Open day details`}
                onClick={() => setOpenPanel((prev) => (prev === 'day' ? null : 'day'))}
              >
                <HudIcon
                  name={
                    snapshot.dayPhase === 'night'
                      ? 'moon'
                      : snapshot.dayPhase === 'evening'
                        ? 'eveningSun'
                        : 'sun'
                  }
                  size={17}
                  className="resource-icon day-counter-icon"
                />
                <span>{dayCycleUi.dayLabel} ·</span>
                <strong className="resource-value">{dayCycleUi.phaseLabel}</strong>
                <HudIcon
                  name={openPanel === 'day' ? 'up' : 'down'}
                  size={14}
                  className="day-counter-chevron"
                />
              </button>
              <div className="hud-resources" role="group" aria-label="Village supplies">
                <div
                  className={
                    dayCycleUi.hasActiveShortage &&
                    snapshot.isWaterUpkeepActive &&
                    snapshot.waterCount < snapshot.dailyWaterRequired
                      ? 'resource-counter resource-counter-shortage'
                      : 'resource-counter'
                  }
                  aria-label={
                    dayCycleUi.waterDaysRemaining !== null
                      ? `Village water count: ${snapshot.waterCount}, lasts ${dayCycleUi.waterDaysRemaining} ${dayCycleUi.waterDaysRemaining === 1 ? 'day' : 'days'}${
                          dayCycleUi.hasActiveShortage &&
                          snapshot.isWaterUpkeepActive &&
                          snapshot.waterCount < snapshot.dailyWaterRequired
                            ? ' (water shortage)'
                            : ''
                        }`
                      : `Village water count: ${snapshot.waterCount}`
                  }
                >
                  <HudIcon
                    name="waterVessel"
                    size={17}
                    className="resource-icon resource-icon-water"
                  />
                  <span className="resource-name">Water:</span>
                  <strong className="resource-value">{snapshot.waterCount}</strong>
                  {dayCycleUi.waterDaysRemaining !== null ? (
                    <span className="resource-days">
                      ({dayCycleUi.waterDaysRemaining}d)
                    </span>
                  ) : null}
                  {dayCycleUi.hasActiveShortage &&
                  snapshot.isWaterUpkeepActive &&
                  snapshot.waterCount < snapshot.dailyWaterRequired ? (
                    <HudIcon name="alert" size={14} className="resource-alert" />
                  ) : null}
                </div>
                <div
                  className="resource-counter resource-counter-stone"
                  aria-label={`Village stone count: ${snapshot.stoneCount}`}
                >
                  <HudIcon
                    name="stoneBlocks"
                    size={17}
                    className="resource-icon resource-icon-stone"
                  />
                  <span className="resource-name">Stone:</span>
                  <strong className="resource-value">{snapshot.stoneCount}</strong>
                </div>
                <div
                  className={
                    dayCycleUi.hasActiveShortage &&
                    snapshot.foodCount < snapshot.dailyFoodRequired
                      ? 'resource-counter resource-counter-food resource-counter-shortage'
                      : 'resource-counter resource-counter-food'
                  }
                  aria-label={`Village food count: ${snapshot.foodCount}, lasts ${dayCycleUi.foodDaysRemaining} ${dayCycleUi.foodDaysRemaining === 1 ? 'day' : 'days'}${
                    dayCycleUi.hasActiveShortage &&
                    snapshot.foodCount < snapshot.dailyFoodRequired
                      ? ' (food shortage)'
                      : ''
                  }`}
                >
                  <HudIcon
                    name="grainSheaf"
                    size={17}
                    className="resource-icon resource-icon-food"
                  />
                  <span className="resource-name">Food:</span>
                  <strong className="resource-value">{snapshot.foodCount}</strong>
                  <span className="resource-days">({dayCycleUi.foodDaysRemaining}d)</span>
                  {dayCycleUi.hasActiveShortage &&
                  snapshot.foodCount < snapshot.dailyFoodRequired ? (
                    <HudIcon name="alert" size={14} className="resource-alert" />
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hud-left-edge">
          <div className="hud-left-row">
            <button
              ref={(el) => {
                if (el) panelOpenerRefs.current.set('goals', el);
                else panelOpenerRefs.current.delete('goals');
              }}
              type="button"
              className={
                openPanel === 'goals'
                  ? 'edge-tile edge-tile-active'
                  : 'edge-tile'
              }
              aria-expanded={openPanel === 'goals'}
              aria-controls={openPanel === 'goals' ? 'hud-drawer' : undefined}
              aria-label={`Goals: ${goalCard.badgeText}`}
              onClick={() => setOpenPanel((prev) => (prev === 'goals' ? null : 'goals'))}
            >
              <HudIcon name="scrollGoal" size={23} />
              <span className="edge-tile-label">Goals</span>
              <span className="edge-badge edge-badge-goal">
                {secondChapterUi.visible
                  ? `${secondChapterUi.completedCount}/${secondChapterUi.totalCount}`
                  : chapterUi.mode === 'completed'
                    ? '✓'
                    : `${chapterUi.completedCount}/${chapterUi.totalCount}`}
              </span>
            </button>

            {goalCard.mode === 'active' && goalCard.activeStep ? (
              <section
                className={
                  goalExpanded
                    ? 'chapter-banner objective-chip objective-chip-expanded'
                    : 'chapter-banner objective-chip'
                }
                aria-labelledby="chapter-banner-heading"
              >
                <div className="chapter-banner-header">
                  <h2 id="chapter-banner-heading" className="chapter-banner-title">
                    {goalCard.activeStep.title}
                  </h2>
                  <button
                    type="button"
                    className="control-button hud-icon-button goal-toggle"
                    aria-expanded={goalExpanded}
                    aria-controls="goal-details"
                    aria-label="Goal details"
                    onClick={() => setGoalExpanded((prev) => !prev)}
                  >
                    <HudIcon name={goalExpanded ? 'up' : 'down'} size={16} />
                  </button>
                </div>
                <div id="goal-details" className="goal-details" hidden={!goalExpanded}>
                  <p className="chapter-active-progress">
                    <span aria-hidden="true">{goalCard.badgeIcon}</span>{' '}
                    <span>{`Goal ${goalCard.activeStep.stepNumber}`}</span> ·{' '}
                    <span>{goalCard.badgeText}</span> ·{' '}
                    <span>{goalCard.activeStep.progressLabel}</span>
                  </p>
                  <p className="chapter-instruction">{goalCard.activeStep.instruction}</p>
                  <button type="button" className="control-button" onClick={goalCard.onSkip}>
                    Skip guide
                  </button>
                </div>
              </section>
            ) : null}
          </div>

          <div className="hud-left-row hud-left-row-villagers">
            <button
              ref={(el) => {
                if (el) panelOpenerRefs.current.set('villagers', el);
                else panelOpenerRefs.current.delete('villagers');
              }}
              type="button"
              className={
                openPanel === 'villagers'
                  ? 'edge-tile edge-tile-active'
                  : 'edge-tile'
              }
              aria-expanded={openPanel === 'villagers'}
              aria-controls={openPanel === 'villagers' ? 'hud-drawer' : undefined}
              aria-label={
                idleVillagerCount > 0
                  ? `Villagers, ${idleVillagerCount} idle`
                  : 'Villagers'
              }
              onClick={() =>
                setOpenPanel((prev) => (prev === 'villagers' ? null : 'villagers'))
              }
            >
              <HudIcon name="villagerPortrait" size={23} />
              <span className="edge-tile-label">Villagers</span>
              {idleVillagerCount > 0 ? (
                <span className="edge-badge">
                  {idleVillagerCount}
                  <span className="sr-only"> idle</span>
                </span>
              ) : null}
            </button>

            <div className="hud-goal-callout">{renderMapCallout()}</div>
          </div>
        </div>

        <div className="hud-bottom-center">
          {toast ? (
            <p key={toast.sequence} className="hud-toast" aria-hidden="true">
              {toast.message}
            </p>
          ) : null}

          {snapshot.placementActive ? (
            <section className="action-bar placement-bar" aria-label="Building placement">
              <p
                id="placement-bar-status"
                className={
                  placementUi.badgeTone === 'valid'
                    ? 'placement-feedback placement-feedback-valid'
                    : 'placement-feedback placement-feedback-invalid'
                }
              >
                <strong>{BUILDING_SPECS[snapshot.placementKind].shortName}:</strong>{' '}
                {snapshot.placementPreview?.message ?? placementStatusMessage}
              </p>
              <div className="action-buttons placement-bar-actions">
                <button
                  type="button"
                  className="control-button control-button-primary"
                  disabled={!placementUi.canConfirm}
                  aria-describedby="placement-bar-status"
                  onClick={handleConfirmPlacement}
                >
                  Confirm placement
                </button>
                <button
                  type="button"
                  className="control-button"
                  onClick={handleTogglePlacementMode}
                >
                  Cancel placement
                </button>
              </div>
            </section>
          ) : selectedVillager ? (
            <VillagerActionTray
              villager={selectedVillager}
              swatchIndex={selectedSwatchIndex}
              sequentialTarget={sequentialTarget}
              onGatherWater={handleAssignGatherWater}
              onGatherStone={handleAssignGatherStone}
              onTendPlot={handleAssignTendPlot}
              onBuildSite={() => handleAssignConstructSite()}
              onStopWorking={handleStopWorking}
              onSelectNext={handleSelectNextVillager}
              onDeselect={() => controllerRef.current?.deselectVillager()}
            />
          ) : null}
        </div>

        <div className="hud-bottom-right">
          <button
            ref={(el) => {
              if (el) panelOpenerRefs.current.set('build', el);
              else panelOpenerRefs.current.delete('build');
            }}
            type="button"
            className={openPanel === 'build' ? 'build-fab build-fab-active' : 'build-fab'}
            aria-expanded={openPanel === 'build'}
            aria-controls={openPanel === 'build' ? 'hud-drawer' : undefined}
            aria-label="Build highland structures"
            onClick={() => setOpenPanel((prev) => (prev === 'build' ? null : 'build'))}
          >
            <HudIcon name="towerHouse" size={30} />
            <span className="build-fab-label">Build</span>
          </button>
        </div>

        <div className="hud-top-right">
          <button
            ref={(el) => {
              if (el) panelOpenerRefs.current.set('menu', el);
              else panelOpenerRefs.current.delete('menu');
            }}
            type="button"
            className={
              openPanel === 'menu'
                ? 'control-button hud-icon-button hud-menu-button hud-menu-button-open'
                : 'control-button hud-icon-button hud-menu-button'
            }
            aria-expanded={openPanel === 'menu'}
            aria-controls={openPanel === 'menu' ? 'hud-drawer' : undefined}
            aria-label="Menu"
            title="Menu"
            onClick={() => setOpenPanel((prev) => (prev === 'menu' ? null : 'menu'))}
          >
            <HudIcon name="menu" size={20} />
          </button>
        </div>

        <div className="hud-right-edge">
          <div className="hud-tools" role="group" aria-label="View and audio controls">
            <button
              type="button"
              className="control-button hud-icon-button"
              aria-pressed={soundPrefs.enabled}
              aria-label="Sound"
              title={soundPrefs.enabled ? 'Sound on' : 'Sound off'}
              onClick={handleToggleSound}
            >
              <HudIcon name={soundPrefs.enabled ? 'sound' : 'muted'} />
            </button>
            <button
              ref={hideHudButtonRef}
              type="button"
              className="control-button hud-icon-button"
              aria-label={villageViewControl.label}
              title={villageViewControl.title}
              aria-disabled={villageViewControl.ariaDisabled || undefined}
              onClick={handleEnterVillageView}
            >
              <HudIcon name="eyeOff" />
            </button>
            {canUseFullscreen ? (
              <button
                type="button"
                className="control-button hud-icon-button"
                aria-label={isFullscreen ? 'Leave full screen' : 'Full screen'}
                title={isFullscreen ? 'Leave full screen' : 'Full screen'}
                onClick={handleToggleFullscreen}
              >
                <HudIcon name={isFullscreen ? 'shrink' : 'expand'} />
              </button>
            ) : null}
          </div>

          <div className="hud-zoom" role="group" aria-label="Zoom">
            <button
              type="button"
              className="control-button hud-icon-button"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={isAtMaxZoom}
              onClick={() => controllerRef.current?.zoomIn()}
            >
              <HudIcon name="plus" />
            </button>
            <button
              type="button"
              className="control-button hud-icon-button"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={isAtMinZoom}
              onClick={() => controllerRef.current?.zoomOut()}
            >
              <HudIcon name="minus" />
            </button>
            <button
              type="button"
              className="control-button hud-icon-button"
              aria-label="Reset view"
              title="Reset view"
              onClick={() => controllerRef.current?.resetView()}
            >
              <HudIcon name="center" />
            </button>
          </div>
        </div>

        {openPanel ? (
          <aside
            ref={drawerRef}
            id="hud-drawer"
            tabIndex={-1}
            className={
              openPanel === 'goals' || openPanel === 'villagers' || openPanel === 'day'
                ? 'hud-drawer hud-drawer-left'
                : 'hud-drawer hud-drawer-right'
            }
            aria-label={HUD_PANELS.find((panel) => panel.id === openPanel)?.label}
          >
            <div className="drawer-header">
              <h2>{HUD_PANELS.find((panel) => panel.id === openPanel)?.label}</h2>
              <button
                ref={drawerCloseButtonRef}
                type="button"
                className="control-button hud-icon-button"
                aria-label="Close panel"
                title="Close panel"
                onClick={handleClosePanel}
              >
                <HudIcon name="close" />
              </button>
            </div>
            <div key={openPanel} className="drawer-body">
              {renderPanel(openPanel)}
            </div>
          </aside>
        ) : null}
      </div>
      )}

      {/* Always present, so screen readers hear every message even while its panel is closed. */}
      <div className="sr-only">
        {[
          villageViewStatusMessage,
          chapterFeedback.message,
          dayCycleStatusMessage,
          taskStatusMessage,
          placementStatusMessage,
          saveUiState.statusMessage,
          selectedTileAnnouncement,
        ].map((message, index) => (
          <p key={index} role="status" aria-live="polite">
            {message}
          </p>
        ))}
      </div>
    </main>
  );
}
