import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import {
  VILLAGE_ASSET_BY_KEY,
  VILLAGE_ASSET_SPECS,
  getBuildingAssetSpec,
  getPropPicture,
  getVillagerAssetKey,
  getWallPieceFrame,
  isVillagerBehindTree,
  resolveVillageAssetUrl,
  shouldFlipVillagerSprite,
} from './villageAssets';

describe('villageAssets catalog', () => {
  it('defines all fifteen approved WebP runtime assets with valid origins and dimensions', () => {
    expect(VILLAGE_ASSET_SPECS).toHaveLength(15);

    for (const spec of VILLAGE_ASSET_SPECS) {
      expect(spec.path).toMatch(/^assets\/village\/[a-z0-9-]+\.webp$/);
      expect(spec.displayWidth).toBeGreaterThan(0);
      expect(spec.displayHeight).toBeGreaterThan(0);
      expect(spec.pixelWidth).toBeGreaterThan(0);
      expect(spec.pixelHeight).toBeGreaterThan(0);
      expect(spec.originX).toBeGreaterThan(0);
      expect(spec.originX).toBeLessThan(1);
      expect(spec.originY).toBeGreaterThan(0);
      expect(spec.originY).toBeLessThan(1);
      expect(VILLAGE_ASSET_BY_KEY[spec.key]).toBe(spec);
    }
  });

  it('resolves asset URLs cleanly for root and subpath Vite base URLs', () => {
    expect(resolveVillageAssetUrl('assets/village/villager-1.webp', '/')).toBe(
      '/assets/village/villager-1.webp',
    );
    expect(resolveVillageAssetUrl('/assets/village/villager-1.webp', '/village')).toBe(
      '/village/assets/village/villager-1.webp',
    );
    expect(resolveVillageAssetUrl('assets/village/cultivated-plot.webp', '/village/')).toBe(
      '/village/assets/village/cultivated-plot.webp',
    );
  });

  it('maps villager identifiers and cardinal facing flips deterministically', () => {
    expect(getVillagerAssetKey('villager-1')).toBe('villager-1');
    expect(getVillagerAssetKey('villager-2')).toBe('villager-2');
    expect(getVillagerAssetKey('villager-3')).toBe('villager-3');
    expect(getVillagerAssetKey('villager-4')).toBe('villager-1');
    expect(getVillagerAssetKey('villager-9')).toBe('villager-3');
    expect(getVillagerAssetKey('not-a-villager')).toBeNull();

    expect(shouldFlipVillagerSprite('east')).toBe(false);
    expect(shouldFlipVillagerSprite('north')).toBe(false);
    expect(shouldFlipVillagerSprite('south')).toBe(true);
    expect(shouldFlipVillagerSprite('west')).toBe(true);
  });

  it('selects matching 2x2 building specs for unfinished and completed construction states', () => {
    expect(getBuildingAssetSpec('under-construction')).toBe(
      VILLAGE_ASSET_BY_KEY['dwelling-construction'],
    );
    expect(getBuildingAssetSpec('completed')).toBe(
      VILLAGE_ASSET_BY_KEY['dwelling-completed'],
    );
  });

  it('maps landmarks to their approved pictures and leaves the plot to its own visual', () => {
    expect(getPropPicture({ id: 'village-well', kind: 'well' })).toEqual({
      assetKey: 'village-well',
      displayWidth: 150,
    });
    expect(getPropPicture({ id: 'tree-lower-east', kind: 'terrace-tree' })?.assetKey).toBe(
      'tree-juniper-b',
    );
    expect(getPropPicture({ id: 'growing-plot', kind: 'growing-plot' })).toBeNull();
  });

  it('continues the stone pattern along each wall and closes only its east ends', () => {
    const map = createSampleMap();
    const frames = (row: number, cols: number[]) =>
      cols.map((col) => getWallPieceFrame(map, { col, row }));

    expect(frames(4, [1, 2, 3, 4, 5, 6])).toEqual([1, 2, 3, 0, 1, 10]);
    expect(frames(4, [9, 10, 11, 12, 13, 14])).toEqual([1, 2, 3, 0, 1, 10]);
    expect(frames(11, [1, 5, 6, 9, 14])).toEqual([5, 5, 14, 5, 14]);
  });

  it('counts a villager as behind a tree only within the painted canopy', () => {
    const tree = { x: 0, y: 0 };
    const behind = (x: number, y: number) =>
      isVillagerBehindTree('tree-olive', 200, tree, { x, y });

    expect(behind(0, -64)).toBe(true);
    expect(behind(60, -40)).toBe(true);
    expect(behind(120, -40)).toBe(false);
    expect(behind(0, -160)).toBe(false);
    expect(behind(0, 32)).toBe(false);
    expect(isVillagerBehindTree('boulder', 150, tree, { x: 0, y: -10 })).toBe(false);
  });
});
