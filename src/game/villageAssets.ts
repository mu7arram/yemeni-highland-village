import type { BuildingConstructionStatus } from '../sim/construction';
import type { CardinalDirection } from '../world/iso';

export type VillageAssetKey =
  | 'villager-1'
  | 'villager-2'
  | 'villager-3'
  | 'dwelling-completed'
  | 'dwelling-construction'
  | 'cultivated-plot';

export interface VillageAssetSpec {
  readonly key: VillageAssetKey;
  readonly path: string;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
}

/** Approved runtime WebP sprite specifications aligned to the 2:1 isometric grid. */
export const VILLAGE_ASSET_SPECS: readonly VillageAssetSpec[] = [
  {
    key: 'villager-1',
    path: 'assets/village/villager-1.webp',
    displayWidth: 54,
    displayHeight: 54,
    originX: 0.504,
    originY: 0.895,
    pixelWidth: 256,
    pixelHeight: 256,
  },
  {
    key: 'villager-2',
    path: 'assets/village/villager-2.webp',
    displayWidth: 54,
    displayHeight: 54,
    originX: 0.504,
    originY: 0.895,
    pixelWidth: 256,
    pixelHeight: 256,
  },
  {
    key: 'villager-3',
    path: 'assets/village/villager-3.webp',
    displayWidth: 54,
    displayHeight: 54,
    originX: 0.504,
    originY: 0.895,
    pixelWidth: 256,
    pixelHeight: 256,
  },
  {
    key: 'dwelling-completed',
    path: 'assets/village/dwelling-completed.webp',
    displayWidth: 376,
    displayHeight: 376,
    originX: 0.499,
    originY: 0.743,
    pixelWidth: 1024,
    pixelHeight: 1024,
  },
  {
    key: 'dwelling-construction',
    path: 'assets/village/dwelling-construction.webp',
    displayWidth: 276,
    displayHeight: 276,
    originX: 0.5,
    originY: 0.548,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'cultivated-plot',
    path: 'assets/village/cultivated-plot.webp',
    displayWidth: 136,
    displayHeight: 136,
    originX: 0.5,
    originY: 0.533,
    pixelWidth: 512,
    pixelHeight: 512,
  },
];

export const VILLAGE_ASSET_BY_KEY: Record<VillageAssetKey, VillageAssetSpec> = {
  'villager-1': VILLAGE_ASSET_SPECS[0],
  'villager-2': VILLAGE_ASSET_SPECS[1],
  'villager-3': VILLAGE_ASSET_SPECS[2],
  'dwelling-completed': VILLAGE_ASSET_SPECS[3],
  'dwelling-construction': VILLAGE_ASSET_SPECS[4],
  'cultivated-plot': VILLAGE_ASSET_SPECS[5],
};

/** Resolves a public runtime asset path against the configured Vite base URL. */
export function resolveVillageAssetUrl(
  path: string,
  baseUrl = import.meta.env.BASE_URL ?? '/',
): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const normalizedPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
}

/** Maps a simulation villager identifier to its approved sprite asset key, cycling through the 3 approved pictures. */
export function getVillagerAssetKey(villagerId: string): VillageAssetKey | null {
  const match = /^villager-(\d+)$/.exec(villagerId);
  if (!match) {
    return null;
  }
  const num = Number.parseInt(match[1], 10);
  if (!Number.isInteger(num) || num < 1) {
    return null;
  }
  const cycleIndex = ((num - 1) % 3) + 1;
  return `villager-${cycleIndex}` as VillageAssetKey;
}

/** Returns true when the default front-right villager pose should mirror horizontally. */
export function shouldFlipVillagerSprite(facing: CardinalDirection): boolean {
  return facing === 'west' || facing === 'south';
}

/** Selects the approved 2x2 building sprite spec matching construction status. */
export function getBuildingAssetSpec(
  status: BuildingConstructionStatus,
): VillageAssetSpec {
  return status === 'completed'
    ? VILLAGE_ASSET_BY_KEY['dwelling-completed']
    : VILLAGE_ASSET_BY_KEY['dwelling-construction'];
}
