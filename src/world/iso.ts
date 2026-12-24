/** Shared 2:1 isometric projection, bounds, and camera clamping utilities. */

export const TILE_WIDTH = 128;
export const TILE_HEIGHT = 64;
export const HALF_TILE_WIDTH = TILE_WIDTH / 2;
export const HALF_TILE_HEIGHT = TILE_HEIGHT / 2;

export const DEFAULT_MAP_SIZE: MapSize = { cols: 16, rows: 16 };

export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 1.6;
export const ZOOM_STEP = 0.15;

export interface GridPoint {
  readonly col: number;
  readonly row: number;
}

export interface GridCell {
  readonly col: number;
  readonly row: number;
}

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapSize {
  readonly cols: number;
  readonly rows: number;
}

export type CardinalDirection = 'north' | 'east' | 'south' | 'west';

export const CARDINAL_DIRECTIONS: Record<CardinalDirection, GridPoint> = {
  north: { col: 0, row: -1 },
  east: { col: 1, row: 0 },
  south: { col: 0, row: 1 },
  west: { col: -1, row: 0 },
};

export interface CameraTransform {
  readonly scrollX: number;
  readonly scrollY: number;
  readonly zoom: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export interface Footprint {
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

/** Converts a logical isometric grid point to 2D world coordinates. */
export function gridToWorld(grid: GridPoint): WorldPoint {
  return {
    x: normalizeZero((grid.col - grid.row) * HALF_TILE_WIDTH),
    y: normalizeZero((grid.col + grid.row) * HALF_TILE_HEIGHT),
  };
}

/** Converts 2D world coordinates back to continuous isometric grid coordinates. */
export function worldToGrid(world: WorldPoint): GridPoint {
  const xHalf = world.x / HALF_TILE_WIDTH;
  const yHalf = world.y / HALF_TILE_HEIGHT;
  return {
    col: normalizeZero((xHalf + yHalf) / 2),
    row: normalizeZero((yHalf - xHalf) / 2),
  };
}

/** Rounds a world position to the nearest integer isometric cell. */
export function worldToCell(world: WorldPoint): GridCell {
  const grid = worldToGrid(world);
  return {
    col: normalizeZero(Math.round(grid.col)),
    row: normalizeZero(Math.round(grid.row)),
  };
}

/** Projects a world coordinate into viewport screen coordinates. */
export function worldToScreen(world: WorldPoint, camera: CameraTransform): ScreenPoint {
  const centerX = camera.scrollX + camera.viewportWidth / 2;
  const centerY = camera.scrollY + camera.viewportHeight / 2;
  return {
    x: normalizeZero((world.x - centerX) * camera.zoom + camera.viewportWidth / 2),
    y: normalizeZero((world.y - centerY) * camera.zoom + camera.viewportHeight / 2),
  };
}

/** Converts a viewport screen coordinate into 2D world coordinates. */
export function screenToWorld(screen: ScreenPoint, camera: CameraTransform): WorldPoint {
  const centerX = camera.scrollX + camera.viewportWidth / 2;
  const centerY = camera.scrollY + camera.viewportHeight / 2;
  return {
    x: normalizeZero((screen.x - camera.viewportWidth / 2) / camera.zoom + centerX),
    y: normalizeZero((screen.y - camera.viewportHeight / 2) / camera.zoom + centerY),
  };
}

/** Projects a grid point into viewport screen coordinates. */
export function gridToScreen(grid: GridPoint, camera: CameraTransform): ScreenPoint {
  return worldToScreen(gridToWorld(grid), camera);
}

/** Converts a viewport screen coordinate into continuous isometric grid coordinates. */
export function screenToGrid(screen: ScreenPoint, camera: CameraTransform): GridPoint {
  return worldToGrid(screenToWorld(screen, camera));
}

/** Converts a viewport screen coordinate to the nearest integer isometric cell. */
export function screenToCell(screen: ScreenPoint, camera: CameraTransform): GridCell {
  return worldToCell(screenToWorld(screen, camera));
}

/** Returns the four diamond corners [top, right, bottom, left] in world space. */
export function getTileDiamond(
  cell: GridCell,
): readonly [WorldPoint, WorldPoint, WorldPoint, WorldPoint] {
  const center = gridToWorld(cell);
  return [
    { x: center.x, y: normalizeZero(center.y - HALF_TILE_HEIGHT) },
    { x: normalizeZero(center.x + HALF_TILE_WIDTH), y: center.y },
    { x: center.x, y: normalizeZero(center.y + HALF_TILE_HEIGHT) },
    { x: normalizeZero(center.x - HALF_TILE_WIDTH), y: center.y },
  ];
}

/** Checks whether an integer cell falls within the map dimensions. */
export function isInBounds(cell: GridCell, size: MapSize): boolean {
  return (
    Number.isInteger(cell.col) &&
    Number.isInteger(cell.row) &&
    cell.col >= 0 &&
    cell.col < size.cols &&
    cell.row >= 0 &&
    cell.row < size.rows
  );
}

/** Clamps a cell coordinate to stay within map bounds. */
export function clampCell(cell: GridCell, size: MapSize): GridCell {
  return {
    col: normalizeZero(Math.max(0, Math.min(size.cols - 1, Math.round(cell.col)))),
    row: normalizeZero(Math.max(0, Math.min(size.rows - 1, Math.round(cell.row)))),
  };
}

/** Steps one tile in a cardinal grid direction without clamping. */
export function stepCell(cell: GridCell, direction: CardinalDirection): GridCell {
  const delta = CARDINAL_DIRECTIONS[direction];
  return {
    col: normalizeZero(cell.col + delta.col),
    row: normalizeZero(cell.row + delta.row),
  };
}

/** Lists every integer cell covered by a rectangular grid footprint. */
export function getFootprintCells(footprint: Footprint): GridCell[] {
  const cells: GridCell[] = [];
  for (let rowOffset = 0; rowOffset < footprint.rows; rowOffset += 1) {
    for (let colOffset = 0; colOffset < footprint.cols; colOffset += 1) {
      cells.push({
        col: footprint.col + colOffset,
        row: footprint.row + rowOffset,
      });
    }
  }
  return cells;
}

/** Returns the ground-contact grid anchor for a footprint. */
export function getFootprintAnchor(footprint: Footprint): GridPoint {
  return {
    col: normalizeZero(footprint.col + (footprint.cols - 1) / 2),
    row: normalizeZero(footprint.row + (footprint.rows - 1) / 2),
  };
}

/** Returns the ground-contact world anchor for a footprint. */
export function getFootprintAnchorWorld(footprint: Footprint): WorldPoint {
  return gridToWorld(getFootprintAnchor(footprint));
}

/** Computes a deterministic ground-anchor depth key for painter's order sorting. */
export function getDepthKey(anchorWorld: WorldPoint, subOrder = 0): number {
  return 1000 + anchorWorld.y + subOrder;
}

/** Computes the outer diamond bounding box of a rectangular isometric map in world space. */
export function getMapWorldBounds(size: MapSize): WorldBounds {
  const minX = normalizeZero(-size.rows * HALF_TILE_WIDTH);
  const maxX = normalizeZero(size.cols * HALF_TILE_WIDTH);
  const minY = normalizeZero(-HALF_TILE_HEIGHT);
  const maxY = normalizeZero((size.cols + size.rows - 1) * HALF_TILE_HEIGHT);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: normalizeZero((minX + maxX) / 2),
    centerY: normalizeZero((minY + maxY) / 2),
  };
}

/** Clamps camera zoom to the supported range. */
export function clampZoom(
  zoom: number,
  minZoom = MIN_ZOOM,
  maxZoom = MAX_ZOOM,
): number {
  return Math.max(minZoom, Math.min(maxZoom, zoom));
}

/** Clamps the camera world center so the viewport stays within padded map bounds. */
export function clampCameraCenter(
  center: WorldPoint,
  bounds: WorldBounds,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number,
  padding: WorldPoint = { x: 96, y: 96 },
): WorldPoint {
  const safeZoom = Math.max(0.01, zoom);
  const paddedMinX = bounds.minX - padding.x;
  const paddedMaxX = bounds.maxX + padding.x;
  const paddedMinY = bounds.minY - padding.y;
  const paddedMaxY = bounds.maxY + padding.y;

  const halfViewW = viewportWidth / (2 * safeZoom);
  const halfViewH = viewportHeight / (2 * safeZoom);

  const clampedX =
    halfViewW * 2 >= paddedMaxX - paddedMinX
      ? bounds.centerX
      : Math.max(paddedMinX + halfViewW, Math.min(paddedMaxX - halfViewW, center.x));

  const clampedY =
    halfViewH * 2 >= paddedMaxY - paddedMinY
      ? bounds.centerY
      : Math.max(paddedMinY + halfViewH, Math.min(paddedMaxY - halfViewH, center.y));

  return {
    x: normalizeZero(clampedX),
    y: normalizeZero(clampedY),
  };
}

