import type { WorldPoint } from '../world/iso';
import type { VillageAssetKey } from './villageAssets';

/**
 * How far past the village edge the camera may move, in world pixels. The space is
 * a steady size on screen, so at any zoom every corner of the village can be moved
 * clear of the controls laid over the map.
 */
export function getCameraPadding(zoom: number): WorldPoint {
  return {
    x: Math.min(900, 420 / zoom),
    y: Math.min(600, 270 / zoom),
  };
}

/** Widest and tallest world area the camera may show before the outer land runs out. */
const MAX_VIEW_WORLD_WIDTH = 4600;
const MAX_VIEW_WORLD_HEIGHT = 2500;

/** Smallest zoom that keeps a large window filled with land instead of empty mist. */
export function getMinZoomForViewport(
  viewportWidth: number,
  viewportHeight: number,
  minZoom: number,
  maxZoom: number,
): number {
  const needed = Math.max(
    minZoom,
    viewportWidth / MAX_VIEW_WORLD_WIDTH,
    viewportHeight / MAX_VIEW_WORLD_HEIGHT,
  );
  return Math.min(maxZoom, needed);
}

export interface SurroundingItem {
  readonly assetKey: VillageAssetKey;
  readonly col: number;
  readonly row: number;
  readonly displayWidth: number;
}

/**
 * Scenery standing on the outer land. It is only for looks: it lies outside the
 * playable map, so villagers never reach it and saves never record it.
 */
export const SURROUNDING_ITEMS: readonly SurroundingItem[] = [
  // Behind the village
  { assetKey: 'tree-juniper-a', col: 1.6, row: -2.4, displayWidth: 200 },
  { assetKey: 'boulder', col: 4.4, row: -1.8, displayWidth: 110 },
  { assetKey: 'tree-juniper-b', col: 11.5, row: -2.7, displayWidth: 190 },
  { assetKey: 'tree-olive', col: 14.6, row: -3.3, displayWidth: 180 },
  { assetKey: 'tree-juniper-a', col: -3.2, row: -3.4, displayWidth: 205 },
  { assetKey: 'tree-juniper-b', col: -5.2, row: -1.2, displayWidth: 185 },
  { assetKey: 'boulder', col: 10.2, row: -7.4, displayWidth: 140 },
  { assetKey: 'tree-olive', col: 5.2, row: -12.6, displayWidth: 185 },
  // West side
  { assetKey: 'tree-olive', col: -2.6, row: 2.2, displayWidth: 190 },
  { assetKey: 'boulder', col: -4.4, row: 6.1, displayWidth: 140 },
  { assetKey: 'tree-juniper-a', col: -2.7, row: 8.6, displayWidth: 195 },
  { assetKey: 'tree-juniper-b', col: -8.3, row: 2.4, displayWidth: 200 },
  { assetKey: 'tree-olive', col: -7.8, row: 8.3, displayWidth: 180 },
  { assetKey: 'tree-olive', col: -5.4, row: 14.6, displayWidth: 190 },
  // East side
  { assetKey: 'boulder', col: 18.2, row: 1.3, displayWidth: 120 },
  { assetKey: 'tree-juniper-b', col: 19.4, row: -1.4, displayWidth: 200 },
  { assetKey: 'tree-olive', col: 19.2, row: 6.9, displayWidth: 190 },
  { assetKey: 'tree-juniper-a', col: 23.4, row: 2.3, displayWidth: 200 },
  { assetKey: 'boulder', col: 22.6, row: 8.7, displayWidth: 150 },
  { assetKey: 'tree-juniper-a', col: 20.4, row: 13.6, displayWidth: 185 },
  // In front of the village, far enough away to leave the last field in view
  { assetKey: 'tree-olive', col: 1.4, row: 22.4, displayWidth: 190 },
  { assetKey: 'boulder', col: 5.2, row: 20.6, displayWidth: 120 },
  { assetKey: 'tree-juniper-b', col: -3.6, row: 20.8, displayWidth: 190 },
  { assetKey: 'tree-olive', col: 13.4, row: 21.4, displayWidth: 185 },
  { assetKey: 'tree-juniper-a', col: 20.6, row: 18.4, displayWidth: 195 },
];
