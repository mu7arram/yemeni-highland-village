import type { BuildingConstructionStatus } from '../sim/construction';
import {
  isInBounds,
  type CardinalDirection,
  type GridCell,
  type WorldPoint,
} from '../world/iso';
import { getCellAt, type MapProp, type SampleMap } from '../world/sampleMap';

export type VillageAssetKey =
  | 'villager-1'
  | 'villager-2'
  | 'villager-3'
  | 'dwelling-completed'
  | 'dwelling-construction'
  | 'cultivated-plot'
  | 'village-ground'
  | 'outer-land'
  | 'terrace-walls'
  | 'tree-juniper-a'
  | 'tree-juniper-b'
  | 'tree-olive'
  | 'boulder'
  | 'grain-store'
  | 'village-well'
  | 'rain-cistern';

export interface VillageAssetSpec {
  readonly key: VillageAssetKey;
  readonly path: string;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  /** Side of one square frame, for pictures that pack several pieces in a sheet. */
  readonly frameSize?: number;
}

/** Side of one packed terrace wall piece, in picture pixels. */
const WALL_FRAME_PX = 256;

/** Picture pixels per world pixel in the terrace wall sheet. */
const WALL_PX_PER_WORLD_PX = 1.875;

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
  {
    key: 'village-ground',
    path: 'assets/village/village-ground.webp',
    displayWidth: 2048,
    displayHeight: 1024,
    originX: 0.5,
    originY: 0.5,
    pixelWidth: 4096,
    pixelHeight: 2048,
  },
  {
    key: 'outer-land',
    path: 'assets/village/outer-land.webp',
    displayWidth: 5120,
    displayHeight: 2560,
    originX: 0.5,
    originY: 0.5,
    pixelWidth: 4096,
    pixelHeight: 2048,
  },
  {
    key: 'terrace-walls',
    path: 'assets/village/terrace-walls.webp',
    displayWidth: WALL_FRAME_PX / WALL_PX_PER_WORLD_PX,
    displayHeight: WALL_FRAME_PX / WALL_PX_PER_WORLD_PX,
    originX: 0.5,
    originY: 0.5,
    pixelWidth: 1024,
    pixelHeight: 1024,
    frameSize: WALL_FRAME_PX,
  },
  {
    key: 'tree-juniper-a',
    path: 'assets/village/tree-juniper-a.webp',
    displayWidth: 205,
    displayHeight: 205,
    originX: 0.5,
    originY: 0.885,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'tree-juniper-b',
    path: 'assets/village/tree-juniper-b.webp',
    displayWidth: 200,
    displayHeight: 200,
    originX: 0.5,
    originY: 0.885,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'tree-olive',
    path: 'assets/village/tree-olive.webp',
    displayWidth: 200,
    displayHeight: 200,
    originX: 0.5,
    originY: 0.85,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'boulder',
    path: 'assets/village/boulder.webp',
    displayWidth: 150,
    displayHeight: 150,
    originX: 0.5,
    originY: 0.64,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'grain-store',
    path: 'assets/village/grain-store.webp',
    displayWidth: 145,
    displayHeight: 145,
    originX: 0.49,
    originY: 0.56,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'village-well',
    path: 'assets/village/village-well.webp',
    displayWidth: 150,
    displayHeight: 150,
    originX: 0.5,
    originY: 0.62,
    pixelWidth: 512,
    pixelHeight: 512,
  },
  {
    key: 'rain-cistern',
    path: 'assets/village/rain-cistern.webp',
    displayWidth: 118,
    displayHeight: 118,
    originX: 0.5,
    originY: 0.62,
    pixelWidth: 512,
    pixelHeight: 512,
  },
];

export const VILLAGER_1_WALK_ATLAS_KEY = 'villager-1-walk-atlas' as const;

export interface VillageAtlasSpec {
  readonly key: typeof VILLAGER_1_WALK_ATLAS_KEY;
  readonly texturePath: string;
  readonly atlasPath: string;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly frameSize: number;
  readonly frameCount: number;
}

/** Approved Villager 1 walking atlas (100 frames, 128 px per frame, 2 px gutter). */
export const VILLAGER_1_WALK_ATLAS_SPEC: VillageAtlasSpec = {
  key: VILLAGER_1_WALK_ATLAS_KEY,
  texturePath: 'assets/village/villager-1-walk-atlas.webp',
  atlasPath: 'assets/village/villager-1-walk-atlas.json',
  displayWidth: 54,
  displayHeight: 54,
  originX: 0.504,
  originY: 0.895,
  pixelWidth: 1302,
  pixelHeight: 1302,
  frameSize: 128,
  frameCount: 100,
};

export const VILLAGE_ASSET_BY_KEY = Object.fromEntries(
  VILLAGE_ASSET_SPECS.map((spec) => [spec.key, spec]),
) as Record<VillageAssetKey, VillageAssetSpec>;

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

export interface PropPicture {
  readonly assetKey: VillageAssetKey;
  /** Shown width in world pixels; the picture keeps its own proportions. */
  readonly displayWidth: number;
}

const PROP_PICTURE_KEYS: Partial<Record<MapProp['kind'], VillageAssetKey>> = {
  'stone-house': 'dwelling-completed',
  granary: 'grain-store',
  well: 'village-well',
  'terrace-tree': 'tree-olive',
  boulder: 'boulder',
};

/** Props that use a different picture or size from the rest of their kind. */
const PROP_PICTURE_OVERRIDES: Readonly<Record<string, Partial<PropPicture>>> = {
  'tree-upper-west': { assetKey: 'tree-juniper-a' },
  'tree-lower-east': { assetKey: 'tree-juniper-b' },
  'boulder-lower': { displayWidth: 130 },
};

/** Selects the approved picture and shown size for a sample-map landmark. */
export function getPropPicture(prop: Pick<MapProp, 'id' | 'kind'>): PropPicture | null {
  const override = PROP_PICTURE_OVERRIDES[prop.id];
  const assetKey = override?.assetKey ?? PROP_PICTURE_KEYS[prop.kind];
  if (!assetKey) {
    return null;
  }
  return {
    assetKey,
    displayWidth: override?.displayWidth ?? VILLAGE_ASSET_BY_KEY[assetKey].displayWidth,
  };
}

/**
 * Selects the packed terrace wall piece for a map cell. The stone pattern mirrors
 * every two cells, so it repeats every four columns. The lower half of the sheet
 * holds the same pieces with the open east end drawn.
 */
export function getWallPieceFrame(map: SampleMap, cell: GridCell): number {
  const eastCell = { col: cell.col + 1, row: cell.row };
  const continuesEast =
    isInBounds(eastCell, map.size) &&
    getCellAt(map, eastCell)?.terrain === 'terrace-wall';
  return (continuesEast ? 0 : 8) + (cell.row % 2) * 4 + (cell.col % 4);
}

/** Painted part of each tree picture, as fractions of its size. */
const TREE_PICTURE_BOUNDS: Partial<
  Record<
    VillageAssetKey,
    { readonly left: number; readonly top: number; readonly right: number }
  >
> = {
  'tree-juniper-a': { left: 0.24, top: 0.09, right: 0.76 },
  'tree-juniper-b': { left: 0.2, top: 0.09, right: 0.8 },
  'tree-olive': { left: 0.12, top: 0.14, right: 0.87 },
};

/** Approximate half width of the painted villager figure in world pixels. */
const VILLAGER_HALF_WIDTH = 10;

/** Returns true when a tree picture standing at `tree` covers a villager standing at `villager`. */
export function isVillagerBehindTree(
  assetKey: VillageAssetKey,
  displayWidth: number,
  tree: WorldPoint,
  villager: WorldPoint,
): boolean {
  const bounds = TREE_PICTURE_BOUNDS[assetKey];
  if (!bounds || villager.y >= tree.y) {
    return false;
  }
  const spec = VILLAGE_ASSET_BY_KEY[assetKey];
  const left = tree.x + (bounds.left - spec.originX) * displayWidth;
  const right = tree.x + (bounds.right - spec.originX) * displayWidth;
  const top = tree.y + (bounds.top - spec.originY) * displayWidth;
  return (
    villager.x + VILLAGER_HALF_WIDTH > left &&
    villager.x - VILLAGER_HALF_WIDTH < right &&
    villager.y > top
  );
}
