import { describe, expect, it } from 'vitest';
import atlasJson from '../../public/assets/village/villager-1-walk-atlas.json';
import { createSampleMap } from '../world/sampleMap';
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
} from './villageAssets';

describe('villageAssets catalog', () => {
  it('defines all sixteen approved WebP runtime assets with valid origins and dimensions', () => {
    expect(VILLAGE_ASSET_SPECS).toHaveLength(16);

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

  it('registers the promoted Villager 1 walk atlas with clean metadata and valid frame bounds', () => {
    expect(VILLAGER_1_WALK_ATLAS_SPEC.key).toBe(VILLAGER_1_WALK_ATLAS_KEY);
    expect(VILLAGER_1_WALK_ATLAS_SPEC.texturePath).toBe(
      'assets/village/villager-1-walk-atlas.webp',
    );
    expect(VILLAGER_1_WALK_ATLAS_SPEC.atlasPath).toBe(
      'assets/village/villager-1-walk-atlas.json',
    );
    expect(VILLAGER_1_WALK_ATLAS_SPEC.displayWidth).toBe(54);
    expect(VILLAGER_1_WALK_ATLAS_SPEC.displayHeight).toBe(54);
    expect(VILLAGER_1_WALK_ATLAS_SPEC.originX).toBe(0.504);
    expect(VILLAGER_1_WALK_ATLAS_SPEC.originY).toBe(0.895);

    expect(atlasJson.meta).toEqual({
      image: 'villager-1-walk-atlas.webp',
      format: 'RGBA8888',
      size: { w: 1302, h: 1302 },
      scale: '1',
    });

    const frames = Object.entries(atlasJson.frames);
    expect(frames).toHaveLength(VILLAGER_1_WALK_ATLAS_SPEC.frameCount);
    const frameSet = new Set(frames.map(([name]) => name));
    for (const required of [
      'front_idle',
      'front_antic_0',
      'front_antic_1',
      'front_step0_0',
      'front_step0_7',
      'front_walk_00',
      'front_walk_19',
      'turn_se_ne_0',
      'turn_se_ne_7',
      'rear_ne_idle',
      'rear_ne_walk_00',
      'rear_ne_walk_19',
      'turn_ne_nw_0',
      'turn_ne_nw_7',
      'rear_nw_idle',
      'rear_nw_walk_00',
      'rear_nw_walk_19',
      'rear_nw_stop_0',
      'rear_nw_stop_7',
      'rear_nw_settle_0',
      'rear_nw_settle_2',
    ]) {
      expect(frameSet.has(required), required).toBe(true);
    }

    for (const [name, entry] of frames) {
      const { x, y, w, h } = entry.frame;
      expect(x, `${name}.x`).toBeGreaterThanOrEqual(0);
      expect(y, `${name}.y`).toBeGreaterThanOrEqual(0);
      expect(w, `${name}.w`).toBe(128);
      expect(h, `${name}.h`).toBe(128);
      expect(x + w, `${name}.right`).toBeLessThanOrEqual(1302);
      expect(y + h, `${name}.bottom`).toBeLessThanOrEqual(1302);
      expect(entry.pivot, `${name}.pivot`).toEqual({ x: 0.504, y: 0.895 });
      expect('meta' in entry, `${name} should not contain study meta`).toBe(false);
    }
  });
});
