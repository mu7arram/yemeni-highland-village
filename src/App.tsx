import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createGame } from './game/createGame';
import type { MapController, MapSnapshot, VillagerSnapshot } from './game/mapBridge';
import {
  DEFAULT_VILLAGER_SPECS,
  DEFAULT_WELL_WORK_CELLS,
} from './sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM, type CardinalDirection } from './world/iso';
import {
  DEFAULT_SELECTED_CELL,
  createSampleMap,
} from './world/sampleMap';
import {
  PLACEMENT_EXIT_MESSAGE,
  PLACEMENT_IDLE_MESSAGE,
  derivePlacementUiState,
  handlePlacementKeyboardCommand,
  inspectCellWithPlacedBuildings,
} from './ui/placementUi';

const INITIAL_FACINGS: readonly CardinalDirection[] = ['east', 'south', 'west'];

const INITIAL_VILLAGERS: readonly VillagerSnapshot[] = DEFAULT_VILLAGER_SPECS.map(
  (spec, index) => ({
    id: spec.id,
    label: spec.label,
    currentCell: spec.route[0],
    facing: INITIAL_FACINGS[index] ?? 'east',
    activity: 'walking-route',
    hasActiveTask: false,
    gatheringProgress: 0,
    assignedWorkCell: null,
  }),
);

const INITIAL_SNAPSHOT: MapSnapshot = {
  selectedCell: DEFAULT_SELECTED_CELL,
  hoveredCell: null,
  selectedVillagerId: null,
  villagers: INITIAL_VILLAGERS,
  waterCount: 0,
  completedWaterTasks: 0,
  availableWellWorkPositions: DEFAULT_WELL_WORK_CELLS.length,
  totalWellWorkPositions: DEFAULT_WELL_WORK_CELLS.length,
  placementActive: false,
  placementPreview: null,
  placedBuildings: [],
  lastPlacementFeedback: null,
  zoom: 0.75,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  viewportWidth: 960,
  viewportHeight: 540,
};

function formatShortActivity(villager: VillagerSnapshot): string {
  switch (villager.activity) {
    case 'walking-route':
      return 'Walking';
    case 'moving-to-well':
      return 'To well';
    case 'gathering-water':
      return `Gathering ${Math.round(villager.gatheringProgress * 100)}%`;
    case 'returning-to-route':
      return 'Returning';
  }
}

function formatActivityLabel(villager: VillagerSnapshot): string {
  switch (villager.activity) {
    case 'walking-route':
      return `Walking idle route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
    case 'moving-to-well':
      return villager.assignedWorkCell
        ? `Walking to village well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row})`
        : 'Walking to village well';
    case 'gathering-water': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return villager.assignedWorkCell
        ? `Gathering water at well (Col ${villager.assignedWorkCell.col}, Row ${villager.assignedWorkCell.row}) · ${percent}%`
        : `Gathering water at village well · ${percent}%`;
    }
    case 'returning-to-route':
      return `Returning to idle route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
  }
}

function formatJoinedLabels(labels: readonly string[]): string {
  if (labels.length === 0) return 'Villager';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

export default function App() {
  const sampleMap = useMemo(() => createSampleMap(), []);
  const gameContainer = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapController | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MapSnapshot>(INITIAL_SNAPSHOT);
  const [taskStatusMessage, setTaskStatusMessage] = useState<string>(
    'Select Villager 1, Villager 2, or Villager 3 to assign a water-gathering task at the village well.',
  );
  const [placementStatusMessage, setPlacementStatusMessage] = useState<string>(
    PLACEMENT_IDLE_MESSAGE,
  );
  const prevSnapshotRef = useRef<MapSnapshot>(INITIAL_SNAPSHOT);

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
    const prev = prevSnapshotRef.current;
    prevSnapshotRef.current = snapshot;

    const prevById = new Map(prev.villagers.map((item) => [item.id, item]));

    if (snapshot.waterCount > prev.waterCount) {
      const completedLabels = snapshot.villagers
        .filter((item) => prevById.get(item.id)?.activity === 'gathering-water' && item.activity !== 'gathering-water')
        .map((item) => item.label);
      const who = formatJoinedLabels(completedLabels);
      const verb = completedLabels.length > 1 ? 'are returning' : 'is returning';
      setTaskStatusMessage(
        `Water gathered! Water count is now ${snapshot.waterCount}. ${who} ${verb} to the village route.`,
      );
      return;
    }

    const startedMoving = snapshot.villagers.find(
      (item) =>
        item.activity === 'moving-to-well' &&
        prevById.get(item.id)?.activity !== 'moving-to-well',
    );
    if (startedMoving) {
      const spot = startedMoving.assignedWorkCell
        ? ` (Col ${startedMoving.assignedWorkCell.col}, Row ${startedMoving.assignedWorkCell.row})`
        : '';
      setTaskStatusMessage(
        `${startedMoving.label} is walking to the village well${spot} to gather water.`,
      );
      return;
    }

    const startedGathering = snapshot.villagers.find(
      (item) =>
        item.activity === 'gathering-water' &&
        prevById.get(item.id)?.activity !== 'gathering-water',
    );
    if (startedGathering) {
      setTaskStatusMessage(`${startedGathering.label} reached the well and is gathering water.`);
      return;
    }

    if (snapshot.selectedVillagerId !== prev.selectedVillagerId) {
      if (snapshot.selectedVillagerId !== null) {
        const selected = snapshot.villagers.find(
          (item) => item.id === snapshot.selectedVillagerId,
        );
        if (selected) {
          setTaskStatusMessage(
            `${selected.label} selected. Use Gather water or press G to collect water from the well.`,
          );
        }
      } else {
        setTaskStatusMessage('Villager deselected.');
      }
    }

    const prevFeedbackSeq = prev.lastPlacementFeedback?.sequence ?? 0;
    const nextFeedbackSeq = snapshot.lastPlacementFeedback?.sequence ?? 0;
    if (nextFeedbackSeq > prevFeedbackSeq && snapshot.lastPlacementFeedback) {
      setPlacementStatusMessage(snapshot.lastPlacementFeedback.message);
      return;
    }

    if (snapshot.placementActive && !prev.placementActive) {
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

  const selectedInspection = useMemo(
    () =>
      inspectCellWithPlacedBuildings(
        sampleMap,
        snapshot.placedBuildings,
        snapshot.selectedCell,
      ),
    [sampleMap, snapshot.placedBuildings, snapshot.selectedCell],
  );

  const hoveredInspection = useMemo(
    () =>
      snapshot.hoveredCell
        ? inspectCellWithPlacedBuildings(
            sampleMap,
            snapshot.placedBuildings,
            snapshot.hoveredCell,
          )
        : null,
    [sampleMap, snapshot.placedBuildings, snapshot.hoveredCell],
  );

  const placementUi = useMemo(() => derivePlacementUiState(snapshot), [snapshot]);

  const selectedVillager = useMemo(
    () =>
      snapshot.selectedVillagerId !== null
        ? snapshot.villagers.find((item) => item.id === snapshot.selectedVillagerId) ?? null
        : null,
    [snapshot.selectedVillagerId, snapshot.villagers],
  );

  const gatheringVillagers = useMemo(
    () => snapshot.villagers.filter((item) => item.activity === 'gathering-water'),
    [snapshot.villagers],
  );

  const canAssignGatherWater =
    selectedVillager !== null && !selectedVillager.hasActiveTask;

  const zoomPercent = Math.round(snapshot.zoom * 100);
  const isAtMinZoom = snapshot.zoom <= snapshot.minZoom + 0.01;
  const isAtMaxZoom = snapshot.zoom >= snapshot.maxZoom - 0.01;

  const handleSelectRosterVillager = (villagerId: string) => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (snapshot.selectedVillagerId === villagerId) {
      controller.deselectVillager();
    } else {
      controller.selectVillager(villagerId);
    }
  };

  const handleAssignGatherWater = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignGatherWaterTask();
    setTaskStatusMessage(result.message);
  };

  const handleTogglePlacementMode = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (snapshot.placementActive) {
      controller.exitPlacementMode();
    } else {
      controller.enterPlacementMode();
    }
  };

  const handleConfirmPlacement = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.confirmPlacement();
    setPlacementStatusMessage(result.message);
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    if (!controller) return;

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
        event.preventDefault();
        controller.selectVillager('villager-1');
        break;
      case '2':
        event.preventDefault();
        controller.selectVillager('villager-2');
        break;
      case '3':
        event.preventDefault();
        controller.selectVillager('villager-3');
        break;
      case 'g':
      case 'G': {
        event.preventDefault();
        const result = controller.assignGatherWaterTask();
        setTaskStatusMessage(result.message);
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

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="Yemeni Highland Village home">
          <span className="wordmark-mark" aria-hidden="true">Y</span>
          <span>Yemeni Highland Village</span>
        </a>
        <span className="phase-badge">Cycle 1 · Building placement</span>
      </header>

      <main id="home" className="page-content">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">A small world in the making</p>
          <h1 id="page-title">A village takes shape, one gentle task at a time.</h1>
          <p className="intro-copy">
            A cozy isometric village-building game inspired by Yemen’s western highlands.
          </p>
        </section>

        <section className="world-panel" aria-labelledby="world-heading">
          <div className="world-panel-heading">
            <div>
              <p className="eyebrow">First playable task loop</p>
              <h2 id="world-heading">The highland village</h2>
            </div>
            <div className="panel-badges">
              <div
                className="resource-counter"
                aria-label={`Village water count: ${snapshot.waterCount}`}
              >
                <svg
                  className="resource-icon"
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  aria-hidden="true"
                >
                  <path
                    d="M8 1.5C8 1.5 3.2 7 3.2 10.2a4.8 4.8 0 0 0 9.6 0C12.8 7 8 1.5 8 1.5Z"
                    fill="currentColor"
                  />
                </svg>
                <span>Water:</span>
                <strong className="resource-value">{snapshot.waterCount}</strong>
              </div>
              <span className="preview-label">16×16 isometric map</span>
            </div>
          </div>

          <div className="game-frame">
            <div
              ref={gameContainer}
              className={
                snapshot.placementActive
                  ? 'game-canvas game-canvas-placing'
                  : 'game-canvas'
              }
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

          <div className="map-hud">
            <section
              className="villager-panel"
              aria-labelledby="villager-panel-heading"
            >
              <div className="villager-header">
                <div className="villager-identity">
                  <h3 id="villager-panel-heading" className="villager-name">
                    Villagers ({snapshot.villagers.length})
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
                </div>
                <p className="villager-activity">
                  {selectedVillager
                    ? `${selectedVillager.label}: ${formatActivityLabel(selectedVillager)}`
                    : 'No villager selected'}
                </p>
              </div>

              <div
                className="villager-roster"
                role="group"
                aria-label="Select villager"
              >
                {snapshot.villagers.map((villager) => {
                  const isSelected = snapshot.selectedVillagerId === villager.id;
                  return (
                    <button
                      key={villager.id}
                      type="button"
                      className={
                        isSelected
                          ? 'control-button villager-card villager-card-selected'
                          : 'control-button villager-card'
                      }
                      aria-pressed={isSelected}
                      onClick={() => handleSelectRosterVillager(villager.id)}
                    >
                      <span
                        className={`villager-swatch villager-swatch-${villager.id}`}
                        aria-hidden="true"
                      />
                      <span className="villager-card-text">
                        <span className="villager-card-title">
                          <span aria-hidden="true">{isSelected ? '✓' : '○'}</span>{' '}
                          {villager.label}
                        </span>
                        <span className="villager-card-status">
                          {formatShortActivity(villager)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {gatheringVillagers.length > 0 ? (
                <div className="gathering-progress-list">
                  {gatheringVillagers.map((villager) => {
                    const percent = Math.round(villager.gatheringProgress * 100);
                    return (
                      <div key={villager.id} className="task-progress-row">
                        <span className="task-progress-owner">{villager.label}</span>
                        <div
                          className="task-progress-track"
                          role="progressbar"
                          aria-label={`${villager.label} water gathering progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent}
                        >
                          <div
                            className="task-progress-fill"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <span className="task-progress-label">{percent}%</span>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <div
                className="villager-actions"
                role="group"
                aria-label="Villager task controls"
              >
                <button
                  type="button"
                  className="control-button control-button-primary"
                  disabled={!canAssignGatherWater}
                  aria-describedby="villager-task-hint"
                  onClick={handleAssignGatherWater}
                >
                  Gather water
                </button>
                <button
                  type="button"
                  className="control-button"
                  disabled={selectedVillager === null}
                  onClick={() => controllerRef.current?.deselectVillager()}
                >
                  Deselect villager
                </button>
              </div>

              <p id="villager-task-hint" className="task-hint">
                {selectedVillager
                  ? selectedVillager.hasActiveTask
                    ? `${selectedVillager.label} already has an active water-gathering task.`
                    : snapshot.availableWellWorkPositions === 0
                      ? `Both well work positions are currently occupied. Try assigning ${selectedVillager.label} again once a spot opens.`
                      : `Assign Gather water to send ${selectedVillager.label} to an open work position at the village well.`
                  : 'Select Villager 1, Villager 2, or Villager 3 (click on the map, press V or 1–3, or use the roster) to assign Gather water.'}
              </p>

              <p className="task-feedback" role="status" aria-live="polite">
                {taskStatusMessage}
              </p>
            </section>

            <section
              className="placement-panel"
              aria-labelledby="placement-panel-heading"
            >
              <div className="placement-header">
                <div className="placement-identity">
                  <h3 id="placement-panel-heading" className="villager-name">
                    Building placement
                  </h3>
                  <span
                    className={
                      placementUi.badgeTone === 'valid'
                        ? 'status-badge status-badge-walkable'
                        : placementUi.badgeTone === 'invalid'
                          ? 'status-badge status-badge-blocked'
                          : 'status-badge status-badge-inactive'
                    }
                  >
                    <span aria-hidden="true">{placementUi.badgeIcon}</span>
                    <span>{placementUi.badgeText}</span>
                  </span>
                </div>
                <span className="placement-count">
                  Placed: {snapshot.placedBuildings.length}
                </span>
              </div>

              <p className="placement-summary">{placementUi.candidateSummary}</p>

              <div
                className="placement-actions"
                role="group"
                aria-label="Building placement controls"
              >
                {!snapshot.placementActive ? (
                  <button
                    type="button"
                    className="control-button control-button-primary"
                    aria-describedby="placement-live-status"
                    onClick={handleTogglePlacementMode}
                  >
                    Place structure (2×2)
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="control-button control-button-primary"
                      disabled={!placementUi.canConfirm}
                      aria-describedby="placement-live-status"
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
                  </>
                )}
              </div>

              <p
                id="placement-live-status"
                className={
                  placementUi.badgeTone === 'invalid' ||
                  (!snapshot.placementActive &&
                    snapshot.lastPlacementFeedback?.outcome === 'rejected')
                    ? 'placement-feedback placement-feedback-invalid'
                    : placementUi.badgeTone === 'valid' ||
                        (!snapshot.placementActive &&
                          snapshot.lastPlacementFeedback?.outcome === 'placed')
                      ? 'placement-feedback placement-feedback-valid'
                      : 'placement-feedback'
                }
                role="status"
                aria-live="polite"
              >
                {placementStatusMessage}
              </p>
            </section>

            <div className="map-status">
              <div className="status-selected" role="status" aria-live="polite">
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
                        {selectedInspection.placedBuilding.footprint.rows} footprint)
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
          </div>

          <p id="map-controls-help" className="world-caption">
            Click a villager (or press V to cycle / 1–3 to select directly when the map is focused)
            and press G or Gather water to draw water at one of two well-adjacent work spots.
            Select Place structure (2×2) or press B to preview a 2×2 placeholder building site,
            click or press Enter to place on valid ground, and press Escape to cancel. Drag or
            use WASD / Shift+Arrows to pan, scroll, pinch, or press + / − to zoom, click or
            press Arrow keys to inspect tiles, and press 0 to reset. Uses geometric
            placeholders; building costs, multiple building types, general pathfinding,
            save/load, and production art are not implemented yet.
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <span>Inspired by the landscapes and life of Yemen’s western highlands.</span>
        <span>Early development</span>
      </footer>
    </div>
  );
}
