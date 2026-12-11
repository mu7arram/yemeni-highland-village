import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createGame } from './game/createGame';
import type { MapController, MapSnapshot } from './game/mapBridge';
import { DEFAULT_VILLAGER_ROUTE } from './sim/villagerMovement';
import { DEFAULT_WELL_WORK_CELL } from './sim/waterGathering';
import { MAX_ZOOM, MIN_ZOOM } from './world/iso';
import {
  DEFAULT_SELECTED_CELL,
  createSampleMap,
  describeCell,
} from './world/sampleMap';

const INITIAL_SNAPSHOT: MapSnapshot = {
  selectedCell: DEFAULT_SELECTED_CELL,
  hoveredCell: null,
  selectedVillagerId: null,
  villager: {
    id: 'villager-1',
    label: 'Villager 1',
    currentCell: DEFAULT_VILLAGER_ROUTE[0],
    facing: 'east',
    activity: 'walking-route',
    hasActiveTask: false,
    gatheringProgress: 0,
    wellWorkCell: DEFAULT_WELL_WORK_CELL,
  },
  waterCount: 0,
  completedWaterTasks: 0,
  zoom: 0.75,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  viewportWidth: 960,
  viewportHeight: 540,
};

function formatActivityLabel(snapshot: MapSnapshot): string {
  const { villager } = snapshot;
  switch (villager.activity) {
    case 'walking-route':
      return `Walking village route (Col ${villager.currentCell.col}, Row ${villager.currentCell.row})`;
    case 'moving-to-well':
      return `Walking to village well (Col ${villager.wellWorkCell.col}, Row ${villager.wellWorkCell.row})`;
    case 'gathering-water': {
      const percent = Math.round(villager.gatheringProgress * 100);
      return `Gathering water at village well · ${percent}%`;
    }
  }
}

export default function App() {
  const sampleMap = useMemo(() => createSampleMap(), []);
  const gameContainer = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapController | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MapSnapshot>(INITIAL_SNAPSHOT);
  const [taskStatusMessage, setTaskStatusMessage] = useState<string>(
    'Select Villager 1 to assign a water-gathering task at the village well.',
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

    if (snapshot.waterCount > prev.waterCount) {
      setTaskStatusMessage(
        `Water gathered! Water count is now ${snapshot.waterCount}. Villager 1 returned to the village route.`,
      );
      return;
    }

    if (snapshot.villager.activity !== prev.villager.activity) {
      if (snapshot.villager.activity === 'moving-to-well') {
        setTaskStatusMessage('Villager 1 is walking to the village well to gather water.');
        return;
      }
      if (snapshot.villager.activity === 'gathering-water') {
        setTaskStatusMessage('Villager 1 reached the well and is gathering water.');
        return;
      }
    }

    if (snapshot.selectedVillagerId !== prev.selectedVillagerId) {
      if (snapshot.selectedVillagerId !== null) {
        setTaskStatusMessage(
          'Villager 1 selected. Use Gather water or press G to collect water from the well.',
        );
      } else {
        setTaskStatusMessage('Villager 1 deselected.');
      }
    }
  }, [snapshot]);

  const selectedInspection = useMemo(
    () => describeCell(sampleMap, snapshot.selectedCell),
    [sampleMap, snapshot.selectedCell],
  );

  const hoveredInspection = useMemo(
    () => (snapshot.hoveredCell ? describeCell(sampleMap, snapshot.hoveredCell) : null),
    [sampleMap, snapshot.hoveredCell],
  );

  const isVillagerSelected = snapshot.selectedVillagerId === snapshot.villager.id;
  const isGathering = snapshot.villager.activity === 'gathering-water';
  const progressPercent = Math.round(snapshot.villager.gatheringProgress * 100);
  const canAssignGatherWater = isVillagerSelected && !snapshot.villager.hasActiveTask;
  const activityLabel = formatActivityLabel(snapshot);

  const zoomPercent = Math.round(snapshot.zoom * 100);
  const isAtMinZoom = snapshot.zoom <= snapshot.minZoom + 0.01;
  const isAtMaxZoom = snapshot.zoom >= snapshot.maxZoom - 0.01;

  const handleToggleVillagerSelection = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (isVillagerSelected) {
      controller.deselectVillager();
    } else {
      controller.selectVillager();
    }
  };

  const handleAssignGatherWater = () => {
    const controller = controllerRef.current;
    if (!controller) return;
    const result = controller.assignGatherWaterTask();
    setTaskStatusMessage(result.message);
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const controller = controllerRef.current;
    if (!controller) return;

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
      case 'g':
      case 'G': {
        event.preventDefault();
        const result = controller.assignGatherWaterTask();
        setTaskStatusMessage(result.message);
        break;
      }
      case 'Escape':
        if (isVillagerSelected) {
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
        <span className="phase-badge">Cycle 1 · Water-gathering loop</span>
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
              className="game-canvas"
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
                    {snapshot.villager.label}
                  </h3>
                  <span
                    className={
                      isVillagerSelected
                        ? 'status-badge status-badge-selected'
                        : 'status-badge status-badge-unselected'
                    }
                  >
                    <span aria-hidden="true">{isVillagerSelected ? '✓' : '○'}</span>
                    <span>{isVillagerSelected ? 'Selected' : 'Not selected'}</span>
                  </span>
                </div>
                <p className="villager-activity">{activityLabel}</p>
              </div>

              {isGathering ? (
                <div className="task-progress-row">
                  <div
                    className="task-progress-track"
                    role="progressbar"
                    aria-label="Water gathering progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPercent}
                  >
                    <div
                      className="task-progress-fill"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <span className="task-progress-label">{progressPercent}%</span>
                </div>
              ) : null}

              <div
                className="villager-actions"
                role="group"
                aria-label="Villager task controls"
              >
                <button
                  type="button"
                  className="control-button"
                  aria-pressed={isVillagerSelected}
                  onClick={handleToggleVillagerSelection}
                >
                  {isVillagerSelected ? 'Deselect villager' : 'Select villager'}
                </button>
                <button
                  type="button"
                  className="control-button control-button-primary"
                  disabled={!canAssignGatherWater}
                  aria-describedby="villager-task-hint"
                  onClick={handleAssignGatherWater}
                >
                  Gather water
                </button>
              </div>

              <p id="villager-task-hint" className="task-hint">
                {snapshot.villager.hasActiveTask
                  ? 'One water-gathering task runs at a time until the villager finishes at the well.'
                  : isVillagerSelected
                    ? 'Assign Gather water to send Villager 1 along the footpath to the village well.'
                    : 'Select Villager 1 (click the villager, press V on the map, or use Select villager) to unlock Gather water.'}
              </p>

              <p className="task-feedback" role="status" aria-live="polite">
                {taskStatusMessage}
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
            Click the villager (or press V when the map is focused) to select Villager 1 and press
            G or Gather water to draw water at the village well. Drag or use WASD / Shift+Arrows to
            pan, scroll, pinch, or press + / − to zoom, click or press Arrow keys to inspect tiles,
            and press 0 to reset. Uses geometric placeholders; building placement, save/load, and
            production art are not implemented yet.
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
