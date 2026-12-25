import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_SIZE, MAX_ZOOM, MIN_ZOOM, gridToWorld } from '../world/iso';
import { SURROUNDING_ITEMS, getMinZoomForViewport } from './surroundings';
import { VILLAGE_ASSET_BY_KEY } from './villageAssets';

describe('village surroundings', () => {
  it('keeps every scenery item outside the village and on the painted land', () => {
    const land = VILLAGE_ASSET_BY_KEY['outer-land'];
    for (const item of SURROUNDING_ITEMS) {
      const outside =
        item.col < -1.5 ||
        item.row < -1.5 ||
        item.col > DEFAULT_MAP_SIZE.cols + 0.5 ||
        item.row > DEFAULT_MAP_SIZE.rows + 0.5;
      expect(outside).toBe(true);

      const world = gridToWorld(item);
      expect(Math.abs(world.x)).toBeLessThan(land.displayWidth * 0.36);
      expect(Math.abs(world.y - 480)).toBeLessThan(land.displayHeight * 0.36);
    }
  });

  it('keeps the normal zoom range on common screens and raises it on very large ones', () => {
    expect(getMinZoomForViewport(375, 667, MIN_ZOOM, MAX_ZOOM)).toBe(MIN_ZOOM);
    expect(getMinZoomForViewport(1920, 1080, MIN_ZOOM, MAX_ZOOM)).toBe(MIN_ZOOM);
    const large = getMinZoomForViewport(3840, 2160, MIN_ZOOM, MAX_ZOOM);
    expect(large).toBeGreaterThan(MIN_ZOOM);
    expect(3840 / large).toBeLessThanOrEqual(
      VILLAGE_ASSET_BY_KEY['outer-land'].displayWidth,
    );
    expect(getMinZoomForViewport(20000, 2160, MIN_ZOOM, MAX_ZOOM)).toBe(MAX_ZOOM);
  });
});
