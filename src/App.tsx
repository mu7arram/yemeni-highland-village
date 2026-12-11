import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createGame } from './game/createGame';
import type { MapController, MapSnapshot } from './game/mapBridge';
import { MAX_ZOOM, MIN_ZOOM } from './world/iso';
import {
  DEFAULT_SELECTED_CELL,
  createSampleMap,
  describeCell,
} from './world/sampleMap';

const INITIAL_SNAPSHOT: MapSnapshot = {
  selectedCell: DEFAULT_SELECTED_CELL,
  hoveredCell: null,
  zoom: 0.75,
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  viewportWidth: 960,
  viewportHeight: 540,
};

export default function App() {
  const sampleMap = useMemo(() => createSampleMap(), []);
  const gameContainer = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapController | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<MapSnapshot>(INITIAL_SNAPSHOT);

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

  const selectedInspection = useMemo(
    () => describeCell(sampleMap, snapshot.selectedCell),
    [sampleMap, snapshot.selectedCell],
  );

  const hoveredInspection = useMemo(
    () => (snapshot.hoveredCell ? describeCell(sampleMap, snapshot.hoveredCell) : null),
    [sampleMap, snapshot.hoveredCell],
  );

  const zoomPercent = Math.round(snapshot.zoom * 100);
  const isAtMinZoom = snapshot.zoom <= snapshot.minZoom + 0.01;
  const isAtMaxZoom = snapshot.zoom >= snapshot.maxZoom - 0.01;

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
        <span className="phase-badge">Cycle 1 · Map foundation</span>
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
              <p className="eyebrow">Interactive map foundation</p>
              <h2 id="world-heading">The highland village</h2>
            </div>
            <span className="preview-label">16×16 isometric map</span>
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
            Drag or use WASD / Shift+Arrows to pan, scroll, pinch, or press + / − to zoom,
            click or tap tiles (or press Arrow keys while the map is focused) to inspect cells,
            and press 0 to reset. Uses geometric placeholders; villager selection, tasks, and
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
