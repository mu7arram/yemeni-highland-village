import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_SIZE,
  HALF_TILE_HEIGHT,
  HALF_TILE_WIDTH,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_HEIGHT,
  TILE_WIDTH,
  clampCameraCenter,
  clampCell,
  clampZoom,
  getDepthKey,
  getFootprintAnchor,
  getFootprintAnchorWorld,
  getFootprintCells,
  getMapWorldBounds,
  getTileDiamond,
  gridToScreen,
  gridToWorld,
  isInBounds,
  screenToCell,
  screenToGrid,
  screenToWorld,
  stepCell,
  worldToCell,
  worldToGrid,
  worldToScreen,
  type CameraTransform,
  type CardinalDirection,
} from './iso';

describe('isometric coordinate projection', () => {
  it('uses a 2:1 128x64 diamond tile', () => {
    expect(TILE_WIDTH).toBe(128);
    expect(TILE_HEIGHT).toBe(64);
    expect(TILE_WIDTH / TILE_HEIGHT).toBe(2);

    const [top, right, bottom, left] = getTileDiamond({ col: 0, row: 0 });
    expect(top).toEqual({ x: 0, y: -HALF_TILE_HEIGHT });
    expect(right).toEqual({ x: HALF_TILE_WIDTH, y: 0 });
    expect(bottom).toEqual({ x: 0, y: HALF_TILE_HEIGHT });
    expect(left).toEqual({ x: -HALF_TILE_WIDTH, y: 0 });
    expect(right.x - left.x).toBe(TILE_WIDTH);
    expect(bottom.y - top.y).toBe(TILE_HEIGHT);
  });

  it('round-trips grid <-> world coordinates cleanly', () => {
    const samples = [
      { col: 0, row: 0 },
      { col: 15, row: 0 },
      { col: 0, row: 15 },
      { col: 15, row: 15 },
      { col: 7, row: 7 },
      { col: 3.25, row: 8.75 },
    ];

    for (const grid of samples) {
      const world = gridToWorld(grid);
      const back = worldToGrid(world);
      expect(back.col).toBeCloseTo(grid.col, 10);
      expect(back.row).toBeCloseTo(grid.row, 10);
    }
  });

  it('maps interior points offset toward all four tile vertices to the owning cell', () => {
    const target = { col: 4, row: 9 };
    const center = gridToWorld(target);
    const interiorOffsets = [
      { x: 0, y: 0 },
      { x: 0, y: -28 },
      { x: 0, y: 28 },
      { x: 56, y: 0 },
      { x: -56, y: 0 },
    ];

    for (const offset of interiorOffsets) {
      const cell = worldToCell({
        x: center.x + offset.x,
        y: center.y + offset.y,
      });
      expect(cell).toEqual(target);
      expect(Object.is(cell.col, -0)).toBe(false);
      expect(Object.is(cell.row, -0)).toBe(false);
    }
  });

  it('round-trips grid <-> screen and world <-> screen across zooms and viewports', () => {
    const cameras: CameraTransform[] = [
      { scrollX: -640, scrollY: 120, zoom: 0.5, viewportWidth: 1280, viewportHeight: 720 },
      { scrollX: -500, scrollY: 150, zoom: 1, viewportWidth: 1280, viewportHeight: 720 },
      { scrollX: -120, scrollY: 360, zoom: 1.5, viewportWidth: 320, viewportHeight: 220 },
    ];

    const cells = [
      { col: 0, row: 0 },
      { col: 7, row: 7 },
      { col: 15, row: 0 },
      { col: 0, row: 15 },
      { col: 15, row: 15 },
    ];

    for (const camera of cameras) {
      for (const cell of cells) {
        const screen = gridToScreen(cell, camera);
        const world = gridToWorld(cell);
        expect(worldToScreen(world, camera)).toEqual(screen);

        const worldBack = screenToWorld(screen, camera);
        expect(worldBack.x).toBeCloseTo(world.x, 8);
        expect(worldBack.y).toBeCloseTo(world.y, 8);

        const gridBack = screenToGrid(screen, camera);
        expect(gridBack.col).toBeCloseTo(cell.col, 8);
        expect(gridBack.row).toBeCloseTo(cell.row, 8);

        expect(screenToCell(screen, camera)).toEqual(cell);
      }
    }
  });

  it('steps accurately along all four cardinal grid directions', () => {
    const origin = { col: 7, row: 7 };
    const originWorld = gridToWorld(origin);

    const north = stepCell(origin, 'north');
    expect(north).toEqual({ col: 7, row: 6 });
    expect(gridToWorld(north)).toEqual({
      x: originWorld.x + HALF_TILE_WIDTH,
      y: originWorld.y - HALF_TILE_HEIGHT,
    });

    const east = stepCell(origin, 'east');
    expect(east).toEqual({ col: 8, row: 7 });
    expect(gridToWorld(east)).toEqual({
      x: originWorld.x + HALF_TILE_WIDTH,
      y: originWorld.y + HALF_TILE_HEIGHT,
    });

    const south = stepCell(origin, 'south');
    expect(south).toEqual({ col: 7, row: 8 });
    expect(gridToWorld(south)).toEqual({
      x: originWorld.x - HALF_TILE_WIDTH,
      y: originWorld.y + HALF_TILE_HEIGHT,
    });

    const west = stepCell(origin, 'west');
    expect(west).toEqual({ col: 6, row: 7 });
    expect(gridToWorld(west)).toEqual({
      x: originWorld.x - HALF_TILE_WIDTH,
      y: originWorld.y - HALF_TILE_HEIGHT,
    });

    const opposites: Array<[CardinalDirection, CardinalDirection]> = [
      ['north', 'south'],
      ['east', 'west'],
    ];
    for (const [forward, backward] of opposites) {
      expect(stepCell(stepCell(origin, forward), backward)).toEqual(origin);
    }
  });

  it('validates and clamps 16x16 map bounds', () => {
    expect(DEFAULT_MAP_SIZE).toEqual({ cols: 16, rows: 16 });
    expect(isInBounds({ col: 0, row: 0 }, DEFAULT_MAP_SIZE)).toBe(true);
    expect(isInBounds({ col: 15, row: 15 }, DEFAULT_MAP_SIZE)).toBe(true);
    expect(isInBounds({ col: -1, row: 0 }, DEFAULT_MAP_SIZE)).toBe(false);
    expect(isInBounds({ col: 0, row: -1 }, DEFAULT_MAP_SIZE)).toBe(false);
    expect(isInBounds({ col: 16, row: 0 }, DEFAULT_MAP_SIZE)).toBe(false);
    expect(isInBounds({ col: 0, row: 16 }, DEFAULT_MAP_SIZE)).toBe(false);
    expect(isInBounds({ col: 1.5, row: 2 }, DEFAULT_MAP_SIZE)).toBe(false);

    expect(clampCell({ col: -4, row: 20 }, DEFAULT_MAP_SIZE)).toEqual({ col: 0, row: 15 });
    expect(clampCell({ col: 18, row: -2 }, DEFAULT_MAP_SIZE)).toEqual({ col: 15, row: 0 });
  });

  it('computes map world bounds and clamps camera zoom and center', () => {
    const bounds = getMapWorldBounds(DEFAULT_MAP_SIZE);
    expect(bounds.width).toBe(2048);
    expect(bounds.height).toBe(1024);
    expect(bounds.centerX).toBe(0);
    expect(bounds.centerY).toBe(480);

    expect(clampZoom(0.1)).toBe(MIN_ZOOM);
    expect(clampZoom(3)).toBe(MAX_ZOOM);
    expect(clampZoom(0.85)).toBe(0.85);

    const clampedIn = clampCameraCenter(
      { x: 5000, y: -5000 },
      bounds,
      800,
      450,
      1.2,
    );
    expect(clampedIn.x).toBeLessThan(bounds.maxX);
    expect(clampedIn.y).toBeGreaterThan(bounds.minY);

    const centeredWide = clampCameraCenter(
      { x: 400, y: 700 },
      bounds,
      3000,
      2000,
      0.5,
    );
    expect(centeredWide).toEqual({ x: bounds.centerX, y: bounds.centerY });
  });

  it('computes footprint anchors and deterministic depth ordering', () => {
    const footprint = { col: 2, row: 5, cols: 2, rows: 2 };
    expect(getFootprintCells(footprint)).toEqual([
      { col: 2, row: 5 },
      { col: 3, row: 5 },
      { col: 2, row: 6 },
      { col: 3, row: 6 },
    ]);

    const anchor = getFootprintAnchor(footprint);
    expect(anchor).toEqual({ col: 2.5, row: 5.5 });
    const anchorWorld = getFootprintAnchorWorld(footprint);
    expect(anchorWorld).toEqual(gridToWorld({ col: 2.5, row: 5.5 }));

    const northAnchor = gridToWorld({ col: 3, row: 2 });
    const midAnchor = gridToWorld({ col: 6, row: 6 });
    const southAnchor = gridToWorld({ col: 11, row: 13 });

    expect(getDepthKey(northAnchor)).toBeLessThan(getDepthKey(midAnchor));
    expect(getDepthKey(midAnchor)).toBeLessThan(getDepthKey(southAnchor));
    expect(getDepthKey(midAnchor, 0)).toBeLessThan(getDepthKey(midAnchor, 1));
  });
});

