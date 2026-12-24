import { isInBounds, type GridCell } from '../world/iso';
import { getCellAt, type MapProp, type SampleMap } from '../world/sampleMap';

/** Identifier of the designated neutral geometric growing plot on the sample map. */
export const FOOD_PLOT_PROP_ID = 'growing-plot';

/** Default lower-terrace location of the designated growing plot on a fresh map. */
export const DEFAULT_FOOD_PLOT_CELL: GridCell = { col: 5, row: 13 };

/** Single-capacity walkable work cell directly east of the growing plot, connected to the central footpath. */
export const DEFAULT_FOOD_WORK_CELL: GridCell = { col: 6, row: 13 };

/** Pair of growing-plot location and adjacent walkable work cell used for migration fallback. */
export interface FoodPlotPlacementCandidate {
  readonly plotCell: GridCell;
  readonly workCell: GridCell;
}

/**
 * Deterministic candidate growing-plot / work-cell pairs tried in order when migrating
 * schema v1 saves whose existing buildings or routes conflict with `(5, 13)` / `(6, 13)`.
 * The trailing upper-east spots lie completely outside all valid v1 2×2 building footprints
 * and active construction work positions.
 */
export const FOOD_PLOT_MIGRATION_CANDIDATES: readonly FoodPlotPlacementCandidate[] = [
  { plotCell: DEFAULT_FOOD_PLOT_CELL, workCell: DEFAULT_FOOD_WORK_CELL },
  { plotCell: { col: 10, row: 13 }, workCell: { col: 9, row: 13 } },
  { plotCell: { col: 10, row: 12 }, workCell: { col: 9, row: 12 } },
  { plotCell: { col: 9, row: 12 }, workCell: { col: 8, row: 12 } },
  { plotCell: { col: 10, row: 14 }, workCell: { col: 9, row: 14 } },
  { plotCell: { col: 9, row: 14 }, workCell: { col: 8, row: 14 } },
  { plotCell: { col: 15, row: 2 }, workCell: { col: 15, row: 3 } },
  { plotCell: { col: 15, row: 1 }, workCell: { col: 15, row: 2 } },
  { plotCell: { col: 15, row: 0 }, workCell: { col: 15, row: 1 } },
];

/** Fixed simulation ticks spent tending the growing plot per harvest cycle (300 * 20 ms = 6.0 s). */
export const DEFAULT_FOOD_TEND_TICKS = 300;

/** Shared village water consumed when each growing-plot round begins (not refunded if stopped). */
export const FOOD_ROUND_WATER_COST = 1;

/** Fixed food yield added to shared village stock once per completed tending cycle. */
export const DEFAULT_FOOD_HARVEST_YIELD = 2;

/** Finds the designated growing-plot prop matching the given identifier and `kind === 'growing-plot'`. */
export function findFoodPlotProp(
  map: SampleMap,
  foodPlotPropId = FOOD_PLOT_PROP_ID,
): MapProp | null {
  for (const prop of map.props) {
    if (prop.id === foodPlotPropId && prop.kind === 'growing-plot') {
      return prop;
    }
  }
  return null;
}

/** Checks that a work cell is in bounds, walkable, and cardinally adjacent to the growing plot cell. */
export function isFoodPlotAdjacentWorkCell(
  map: SampleMap,
  plotCell: GridCell,
  workCell: GridCell,
): boolean {
  if (!isInBounds(workCell, map.size)) {
    return false;
  }
  const mapCell = getCellAt(map, workCell);
  if (!mapCell || !mapCell.walkable) {
    return false;
  }
  const manhattanDistance =
    Math.abs(workCell.col - plotCell.col) + Math.abs(workCell.row - plotCell.row);
  return manhattanDistance === 1;
}
