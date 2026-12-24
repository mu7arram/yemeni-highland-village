import { describe, expect, it } from 'vitest';
import {
  VILLAGE_ASSET_BY_KEY,
  VILLAGE_ASSET_SPECS,
  getBuildingAssetSpec,
  getVillagerAssetKey,
  resolveVillageAssetUrl,
  shouldFlipVillagerSprite,
} from './villageAssets';

describe('villageAssets catalog', () => {
  it('defines all six approved WebP runtime assets with valid origins and dimensions', () => {
    expect(VILLAGE_ASSET_SPECS).toHaveLength(6);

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
});
