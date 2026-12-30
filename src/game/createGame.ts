import * as Phaser from 'phaser';
import type { CardinalDirection, GridCell } from '../world/iso';
import type { SampleMap } from '../world/sampleMap';
import { IsometricMapScene } from './isometricMapScene';
import type { MapController, MapSnapshot, PanDirection } from './mapBridge';

export interface CreateGameOptions {
  readonly map: SampleMap;
  readonly onSnapshot: (snapshot: MapSnapshot) => void;
}

function applyCanvasAttributes(canvas: HTMLCanvasElement): void {
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Interactive 16 by 16 isometric map of the Yemeni Highland Village with hand-painted ground, terrace walls, trees, landmarks, dwellings, and villagers. Use the map, villager task controls, placement controls, or keyboard keys.',
  );
}

/** Creates the container-responsive Phaser 4 isometric map instance and returns its controller. */
export function createGame(
  parent: HTMLElement,
  options: CreateGameOptions,
): MapController {
  const scene = new IsometricMapScene(options.map, options.onSnapshot);
  const initialWidth = Math.max(1, Math.round(parent.clientWidth)) || 960;
  const initialHeight = Math.max(1, Math.round(parent.clientHeight)) || 540;

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: initialWidth,
    height: initialHeight,
    backgroundColor: '#e5dcc8',
    render: {
      mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
    },
    scene: [scene],
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
  });

  if (game.canvas) {
    applyCanvasAttributes(game.canvas);
  } else {
    game.events.once(Phaser.Core.Events.BOOT, () => {
      if (game.canvas) {
        applyCanvasAttributes(game.canvas);
      }
    });
  }

  let lastWidth = initialWidth;
  let lastHeight = initialHeight;

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          const entry = entries[0];
          const nextWidth = Math.max(
            1,
            Math.round(entry?.contentRect.width ?? parent.clientWidth),
          );
          const nextHeight = Math.max(
            1,
            Math.round(entry?.contentRect.height ?? parent.clientHeight),
          );
          if (nextWidth !== lastWidth || nextHeight !== lastHeight) {
            lastWidth = nextWidth;
            lastHeight = nextHeight;
            game.scale.resize(nextWidth, nextHeight);
          }
        })
      : null;

  resizeObserver?.observe(parent);

  const preventPageScrollOnWheel = (event: WheelEvent) => {
    event.preventDefault();
  };
  parent.addEventListener('wheel', preventPageScrollOnWheel, { passive: false });

  return {
    panDirection: (direction: PanDirection) => scene.panDirection(direction),
    zoomIn: () => scene.zoomIn(),
    zoomOut: () => scene.zoomOut(),
    resetView: () => scene.resetView(),
    selectCell: (cell: GridCell) => scene.selectCell(cell),
    moveSelection: (direction: CardinalDirection) => scene.moveSelection(direction),
    focusSelected: () => scene.focusSelected(),
    selectVillager: (villagerId?: string) => scene.selectVillager(villagerId),
    deselectVillager: () => scene.deselectVillager(),
    assignGatherWaterTask: (villagerId?: string) =>
      scene.assignGatherWaterTask(villagerId),
    assignGatherStoneTask: (villagerId?: string) =>
      scene.assignGatherStoneTask(villagerId),
    assignTendPlotTask: (villagerId?: string, fieldId?: string) =>
      scene.assignTendPlotTask(villagerId, fieldId),
    stopTendPlotTask: (villagerId?: string) =>
      scene.stopTendPlotTask(villagerId),
    stopWorkingTask: (villagerId?: string) =>
      scene.stopWorkingTask(villagerId),
    assignConstructBuildingTask: (villagerId?: string, buildingId?: string) =>
      scene.assignConstructBuildingTask(villagerId, buildingId),
    enterPlacementMode: (origin?: GridCell, kind?: Parameters<MapController['enterPlacementMode']>[1]) =>
      scene.enterPlacementMode(origin, kind),
    exitPlacementMode: () => scene.exitPlacementMode(),
    setPlacementCandidate: (origin: GridCell) => scene.setPlacementCandidate(origin),
    confirmPlacement: () => scene.confirmPlacement(),
    skipFirstChapter: () => scene.skipFirstChapter(),
    resumeFirstChapter: () => scene.resumeFirstChapter(),
    skipSecondChapter: () => scene.skipSecondChapter(),
    resumeSecondChapter: () => scene.resumeSecondChapter(),
    setVillageViewMode: (active: boolean) => scene.setVillageViewMode(active),
    refreshBounds: () => {
      game.scale.updateBounds();
    },
    exportSave: (savedAt?: string) => scene.exportSave(savedAt),
    loadSave: (raw: unknown) => scene.loadSave(raw),
    destroy: () => {
      resizeObserver?.disconnect();
      parent.removeEventListener('wheel', preventPageScrollOnWheel);
      game.destroy(true);
    },
  };
}
