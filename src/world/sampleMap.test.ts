import { describe, expect, it } from 'vitest';
import { getFootprintCells, isInBounds } from './iso';
import {
  DEFAULT_SELECTED_CELL,
  createSampleMap,
  describeCell,
  getCellAt,
  getPropAtCell,
  withGrowingPlotAt,
  withoutMapProp,
  type TerrainKind,
} from './sampleMap';

describe('16x16 sample highland map', () => {
  it('builds a 16x16 flat grid with distinct terrain areas', () => {
    const map = createSampleMap();
    expect(map.size).toEqual({ cols: 16, rows: 16 });
    expect(map.cells).toHaveLength(256);

    const terrains = new Set<TerrainKind>(map.cells.map((cell) => cell.terrain));
    expect(terrains).toEqual(
      new Set<TerrainKind>([
        'highland-soil',
        'terrace-soil',
        'clearing',
        'path',
        'terrace-wall',
      ]),
    );
  });

  it('blocks terrace walls while keeping footpath and open clearing cells walkable', () => {
    const map = createSampleMap();
    const wallCell = getCellAt(map, { col: 3, row: 4 });
    expect(wallCell?.terrain).toBe('terrace-wall');
    expect(wallCell?.walkable).toBe(false);

    const pathCell = getCellAt(map, DEFAULT_SELECTED_CELL);
    expect(pathCell?.terrain).toBe('path');
    expect(pathCell?.walkable).toBe(true);

    const clearingCell = getCellAt(map, { col: 9, row: 6 });
    expect(clearingCell?.terrain).toBe('clearing');
    expect(clearingCell?.walkable).toBe(true);
  });

  it('keeps prop footprints within bounds, non-overlapping, and off walls/paths', () => {
    const map = createSampleMap();
    const occupied = new Set<string>();

    for (const prop of map.props) {
      for (const cell of getFootprintCells(prop.footprint)) {
        expect(isInBounds(cell, map.size)).toBe(true);
        const key = `${cell.col},${cell.row}`;
        expect(occupied.has(key)).toBe(false);
        occupied.add(key);

        const mapCell = getCellAt(map, cell);
        expect(mapCell?.terrain).not.toBe('terrace-wall');
        expect(mapCell?.terrain).not.toBe('path');
        if (prop.blocksMovement) {
          expect(mapCell?.walkable).toBe(false);
        }
      }
    }
  });

  it('describes multi-tile prop cells and rejects out-of-bounds queries', () => {
    const map = createSampleMap();
    const houseInspection = describeCell(map, { col: 3, row: 6 });
    expect(houseInspection).not.toBeNull();
    expect(houseInspection?.prop?.id).toBe('house-north-west');
    expect(houseInspection?.walkable).toBe(false);
    expect(getPropAtCell(map, { col: 2, row: 5 })?.id).toBe('house-north-west');

    expect(describeCell(map, { col: -1, row: 0 })).toBeNull();
    expect(describeCell(map, { col: 16, row: 15 })).toBeNull();
  });

  it('includes illustrated stone houses and growing plot without placeholder labels while preserving landmark placeholders', () => {
    const map = createSampleMap();
    const plotInspection = describeCell(map, { col: 5, row: 13 });
    expect(plotInspection).not.toBeNull();
    expect(plotInspection?.terrain).toBe('terrace-soil');
    expect(plotInspection?.terraceBand).toBe('lower');
    expect(plotInspection?.walkable).toBe(false);
    expect(plotInspection?.prop).toEqual({
      id: 'growing-plot',
      kind: 'growing-plot',
      label: 'Growing Plot',
      footprint: { col: 5, row: 13, cols: 1, rows: 1 },
      blocksMovement: true,
      visualHeight: 10,
    });

    expect(describeCell(map, { col: 2, row: 5 })?.prop?.label).toBe('Stone House');
    expect(describeCell(map, { col: 11, row: 5 })?.prop?.label).toBe('Stone House');
    expect(describeCell(map, { col: 6, row: 6 })?.prop?.label).toBe('Village Well');
    expect(describeCell(map, { col: 3, row: 9 })?.prop?.label).toBe('Grain Store');
    expect(describeCell(map, { col: 14, row: 1 })?.prop?.label).toBe('Limestone Boulder');

    expect(map.props.some((prop) => prop.label.includes('Placeholder'))).toBe(false);

    const workCell = getCellAt(map, { col: 6, row: 13 });
    expect(workCell?.terrain).toBe('terrace-soil');
    expect(workCell?.walkable).toBe(true);
  });

  it('derives maps without a prop or with a relocated growing plot cleanly', () => {
    const map = createSampleMap();
    expect(withoutMapProp(map, 'non-existent')).toBe(map);
    expect(withGrowingPlotAt(map, { col: 5, row: 13 })).toBe(map);

    const v1Map = withoutMapProp(map, 'growing-plot');
    expect(getPropAtCell(v1Map, { col: 5, row: 13 })).toBeNull();
    expect(getCellAt(v1Map, { col: 5, row: 13 })?.walkable).toBe(true);
    expect(withGrowingPlotAt(v1Map, { col: 10, row: 13 })).toBe(v1Map);

    const relocated = withGrowingPlotAt(map, { col: 10, row: 13 });
    expect(getPropAtCell(relocated, { col: 5, row: 13 })).toBeNull();
    expect(getCellAt(relocated, { col: 5, row: 13 })?.walkable).toBe(true);
    expect(getPropAtCell(relocated, { col: 10, row: 13 })?.id).toBe('growing-plot');
    expect(getCellAt(relocated, { col: 10, row: 13 })?.walkable).toBe(false);
  });
});

