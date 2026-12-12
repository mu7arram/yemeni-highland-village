import type { WorldPoint } from '../world/iso';

/** Pure pointer interaction state helpers for tap selection, drag, and pinch cleanup. */

export const DRAG_THRESHOLD_PX = 6;

export interface ActivePointerState {
  readonly x: number;
  readonly y: number;
}

export interface DragState {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
  dragged: boolean;
}

export interface PinchState {
  readonly distance: number;
  readonly midX: number;
  readonly midY: number;
}

export interface PointerInteractionState {
  readonly activePointers: Map<number, ActivePointerState>;
  readonly dragState: DragState | null;
  readonly pinchState: PinchState | null;
}

export interface PointerEndInput {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly isOutside: boolean;
  readonly wasCanceled: boolean;
}

export interface PointerEndResult {
  readonly shouldSelect: boolean;
  readonly dragState: DragState | null;
  readonly pinchState: PinchState | null;
}

/**
 * Resolves tile-selection eligibility and clears pointer/drag/pinch tracking
 * when a pointer ends normally, exits the canvas, or is canceled (`touchcancel`).
 */
export function completePointerInteraction(
  state: PointerInteractionState,
  end: PointerEndInput,
  dragThreshold = DRAG_THRESHOLD_PX,
): PointerEndResult {
  const { activePointers, dragState, pinchState } = state;

  const shouldSelect =
    !end.isOutside &&
    !end.wasCanceled &&
    dragState !== null &&
    end.pointerId === dragState.pointerId &&
    !dragState.dragged &&
    Math.hypot(end.x - dragState.startX, end.y - dragState.startY) <= dragThreshold;

  activePointers.delete(end.pointerId);

  const nextPinchState =
    end.wasCanceled || activePointers.size < 2 ? null : pinchState;
  const nextDragState =
    dragState?.pointerId === end.pointerId ? null : dragState;

  return {
    shouldSelect,
    dragState: nextDragState,
    pinchState: nextPinchState,
  };
}

/**
 * Checks whether a world-space pointer click falls inside the ground-anchored
 * geometric villager visual footprint.
 */
export function isWorldPointOnVillager(
  pointerWorld: WorldPoint,
  villagerWorld: WorldPoint,
): boolean {
  return (
    Math.abs(pointerWorld.x - villagerWorld.x) <= 20 &&
    pointerWorld.y >= villagerWorld.y - 38 &&
    pointerWorld.y <= villagerWorld.y + 10
  );
}

