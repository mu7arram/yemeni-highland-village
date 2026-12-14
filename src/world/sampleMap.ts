import {
  DEFAULT_MAP_SIZE,
  getFootprintCells,
  isInBounds,
  type Footprint,
  type GridCell,
  type MapSize,
} from './iso';

export type TerrainKind =
  | 'highland-soil'
  | 'terrace-soil'
  | 'clearing'
  | 'path'
  | 'terrace-wall';

export type TerraceBand = 'upper' | 'middle' | 'lower';

export type PropKind =
  | 'stone-house'
  | 'granary'
  | 'well'
  | 'terrace-tree'
  | 'boulder'
  | 'growing-plot';

export interface MapCell {
  readonly col: number;
  readonly row: number;
  readonly terrain: TerrainKind;
  readonly terraceBand: TerraceBand;
  readonly walkable: boolean;
}

export interface MapProp {
  readonly id: string;
  readonly kind: PropKind;
  readonly label: string;
  readonly footprint: Footprint;
  readonly blocksMovement: boolean;
  readonly visualHeight: number;
}

export interface SampleMap {
  readonly size: MapSize;
  readonly cells: readonly MapCell[];
  readonly props: readonly MapProp[];
}

export interface CellInspection {
  readonly cell: GridCell;
  readonly terrain: TerrainKind;
  readonly terrainLabel: string;
  readonly terraceBand: TerraceBand;
  readonly terraceBandLabel: string;
  readonly walkable: boolean;
  readonly prop: MapProp | null;
}

export const DEFAULT_SELECTED_CELL: GridCell = { col: 7, row: 7 };

const TERRAIN_LABELS: Record<TerrainKind, string> = {
  'highland-soil': 'Highland earth',
  'terrace-soil': 'Terraced farmland',
  clearing: 'Village clearing',
  path: 'Stone footpath',
  'terrace-wall': 'Terrace retaining wall',
};

const TERRACE_BAND_LABELS: Record<TerraceBand, string> = {
  upper: 'Upper terrace',
  middle: 'Middle plateau',
  lower: 'Lower terrace',
};

const SAMPLE_PROPS: readonly MapProp[] = [
  {
    id: 'house-north-west',
    kind: 'stone-house',
    label: 'Stone House (Placeholder)',
    footprint: { col: 2, row: 5, cols: 2, rows: 2 },
    blocksMovement: true,
    visualHeight: 54,
  },
  {
    id: 'house-north-east',
    kind: 'stone-house',
    label: 'Stone House (Placeholder)',
    footprint: { col: 11, row: 5, cols: 2, rows: 2 },
    blocksMovement: true,
    visualHeight: 48,
  },
  {
    id: 'granary-south-west',
    kind: 'granary',
    label: 'Granary (Placeholder)',
    footprint: { col: 3, row: 9, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 28,
  },
  {
    id: 'village-well',
    kind: 'well',
    label: 'Village Well (Placeholder)',
    footprint: { col: 6, row: 6, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 16,
  },
  {
    id: 'tree-upper-west',
    kind: 'terrace-tree',
    label: 'Highland Tree (Placeholder)',
    footprint: { col: 3, row: 2, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 38,
  },
  {
    id: 'tree-upper-east',
    kind: 'terrace-tree',
    label: 'Highland Tree (Placeholder)',
    footprint: { col: 12, row: 2, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 36,
  },
  {
    id: 'tree-lower-west',
    kind: 'terrace-tree',
    label: 'Highland Tree (Placeholder)',
    footprint: { col: 4, row: 13, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 34,
  },
  {
    id: 'tree-lower-east',
    kind: 'terrace-tree',
    label: 'Highland Tree (Placeholder)',
    footprint: { col: 11, row: 13, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 36,
  },
  {
    id: 'boulder-upper',
    kind: 'boulder',
    label: 'Limestone Boulder (Placeholder)',
    footprint: { col: 14, row: 1, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 16,
  },
  {
    id: 'boulder-lower',
    kind: 'boulder',
    label: 'Limestone Boulder (Placeholder)',
    footprint: { col: 2, row: 14, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 14,
  },
  {
    id: 'growing-plot',
    kind: 'growing-plot',
    label: 'Growing Plot (Placeholder)',
    footprint: { col: 5, row: 13, cols: 1, rows: 1 },
    blocksMovement: true,
    visualHeight: 10,
  },
];

function getTerraceBand(row: number): TerraceBand {
  if (row <= 3) return 'upper';
  if (row <= 10) return 'middle';
  return 'lower';
}

function getBaseTerrain(col: number, row: number): TerrainKind {
  const isPathCol = col === 7 || col === 8;
  const isPathSpur = row === 7 && ((col >= 2 && col <= 6) || (col >= 9 && col <= 13));
  if (isPathCol || isPathSpur) {
    return 'path';
  }

  const isWallRow = row === 4 || row === 11;
  if (isWallRow && col >= 1 && col <= 14) {
    return 'terrace-wall';
  }

  if (col >= 5 && col <= 10 && row >= 5 && row <= 9) {
    return 'clearing';
  }

  if (row >= 12) {
    return 'terrace-soil';
  }

  return 'highland-soil';
}

function cellKey(cell: GridCell): string {
  return `${cell.col},${cell.row}`;
}

function buildSampleMapCells(
  size: MapSize,
  props: readonly MapProp[],
): readonly MapCell[] {
  const blockedByProp = new Set<string>();

  for (const prop of props) {
    if (!prop.blocksMovement) continue;
    for (const cell of getFootprintCells(prop.footprint)) {
      blockedByProp.add(cellKey(cell));
    }
  }

  const cells: MapCell[] = [];
  for (let row = 0; row < size.rows; row += 1) {
    for (let col = 0; col < size.cols; col += 1) {
      const terrain = getBaseTerrain(col, row);
      const terraceBand = getTerraceBand(row);
      const walkable = terrain !== 'terrace-wall' && !blockedByProp.has(`${col},${row}`);
      cells.push({
        col,
        row,
        terrain,
        terraceBand,
        walkable,
      });
    }
  }

  return cells;
}

/** Builds the 16x16 sample highland village map on a flat navigation grid. */
export function createSampleMap(): SampleMap {
  const size = DEFAULT_MAP_SIZE;
  return {
    size,
    cells: buildSampleMapCells(size, SAMPLE_PROPS),
    props: SAMPLE_PROPS,
  };
}

/** Returns a derived map with the matching prop removed and cell walkability recomputed. */
export function withoutMapProp(map: SampleMap, propId: string): SampleMap {
  const hasProp = map.props.some((prop) => prop.id === propId);
  if (!hasProp) {
    return map;
  }
  const props = map.props.filter((prop) => prop.id !== propId);
  return {
    size: map.size,
    cells: buildSampleMapCells(map.size, props),
    props,
  };
}

/**
 * Returns a derived map with the designated growing-plot prop relocated to `plotCell`
 * and cell walkability recomputed (or returns `map` unchanged if missing or already placed there).
 */
export function withGrowingPlotAt(
  map: SampleMap,
  plotCell: GridCell,
  propId = 'growing-plot',
): SampleMap {
  const existingIndex = map.props.findIndex(
    (prop) => prop.id === propId && prop.kind === 'growing-plot',
  );
  if (existingIndex < 0) {
    return map;
  }

  const existing = map.props[existingIndex];
  if (
    existing.footprint.col === plotCell.col &&
    existing.footprint.row === plotCell.row &&
    existing.footprint.cols === 1 &&
    existing.footprint.rows === 1
  ) {
    return map;
  }

  const updatedProp: MapProp = {
    ...existing,
    footprint: {
      col: plotCell.col,
      row: plotCell.row,
      cols: 1,
      rows: 1,
    },
  };
  const props = map.props.map((prop, index) =>
    index === existingIndex ? updatedProp : prop,
  );
  return {
    size: map.size,
    cells: buildSampleMapCells(map.size, props),
    props,
  };
}

/** Looks up the cell data at a grid coordinate, or null if out of bounds. */
export function getCellAt(map: SampleMap, cell: GridCell): MapCell | null {
  if (!isInBounds(cell, map.size)) {
    return null;
  }
  return map.cells[cell.row * map.size.cols + cell.col] ?? null;
}

/** Finds any prop whose footprint covers the given cell. */
export function getPropAtCell(map: SampleMap, cell: GridCell): MapProp | null {
  for (const prop of map.props) {
    const { col, row, cols, rows } = prop.footprint;
    if (
      cell.col >= col &&
      cell.col < col + cols &&
      cell.row >= row &&
      cell.row < row + rows
    ) {
      return prop;
    }
  }
  return null;
}

/** Returns user-facing inspection metadata for a grid cell. */
export function describeCell(map: SampleMap, cell: GridCell): CellInspection | null {
  const mapCell = getCellAt(map, cell);
  if (!mapCell) {
    return null;
  }

  return {
    cell: { col: mapCell.col, row: mapCell.row },
    terrain: mapCell.terrain,
    terrainLabel: TERRAIN_LABELS[mapCell.terrain],
    terraceBand: mapCell.terraceBand,
    terraceBandLabel: TERRACE_BAND_LABELS[mapCell.terraceBand],
    walkable: mapCell.walkable,
    prop: getPropAtCell(map, mapCell),
  };
}

