import { isInBounds, type GridCell } from '../world/iso';
import { getCellAt, type MapProp, type SampleMap } from '../world/sampleMap';

/** Identifier of the designated upper limestone boulder stone source on the sample map. */
export const STONE_PROP_ID = 'boulder-upper';

/** Single-capacity walkable work cell directly south of the upper limestone boulder. */
export const DEFAULT_STONE_WORK_CELL: GridCell = { col: 14, row: 2 };

/** Fixed simulation ticks spent gathering stone at the boulder (120 * 20 ms = 2.4 s). */
export const DEFAULT_STONE_GATHER_TICKS = 120;

/** Finds the designated boulder prop on the map matching the given identifier and `kind === 'boulder'`. */
export function findStoneProp(
  map: SampleMap,
  stonePropId = STONE_PROP_ID,
): MapProp | null {
  for (const prop of map.props) {
    if (prop.id === stonePropId && prop.kind === 'boulder') {
      return prop;
    }
  }
  return null;
}

/** Checks that a work cell is in bounds, walkable, and cardinally adjacent to the stone source cell. */
export function isStoneAdjacentWorkCell(
  map: SampleMap,
  stoneCell: GridCell,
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
    Math.abs(workCell.col - stoneCell.col) + Math.abs(workCell.row - stoneCell.row);
  return manhattanDistance === 1;
}
