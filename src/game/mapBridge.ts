import type { CardinalDirection, GridCell } from '../world/iso';

export type PanDirection = 'up' | 'down' | 'left' | 'right';

export interface MapSnapshot {
  readonly selectedCell: GridCell;
  readonly hoveredCell: GridCell | null;
  readonly zoom: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export interface MapController {
  panDirection(direction: PanDirection): void;
  zoomIn(): void;
  zoomOut(): void;
  resetView(): void;
  selectCell(cell: GridCell): void;
  moveSelection(direction: CardinalDirection): void;
  focusSelected(): void;
  destroy(): void;
}

