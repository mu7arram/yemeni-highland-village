import { describe, expect, it } from 'vitest';
import {
  completePointerInteraction,
  isWorldPointOnVillager,
  pickVillagerAtWorldPoint,
  type ActivePointerState,
  type DragState,
  type PinchState,
} from './pointerInput';

describe('pointer interaction completion and cancellation', () => {
  it('allows tile selection for an uncanceled, un-dragged pointer inside the canvas', () => {
    const activePointers = new Map<number, ActivePointerState>([
      [1, { x: 200, y: 150 }],
    ]);
    const dragState: DragState = {
      pointerId: 1,
      startX: 200,
      startY: 150,
      lastX: 200,
      lastY: 150,
      dragged: false,
    };

    const result = completePointerInteraction(
      { activePointers, dragState, pinchState: null },
      { pointerId: 1, x: 202, y: 152, isOutside: false, wasCanceled: false },
    );

    expect(result.shouldSelect).toBe(true);
    expect(result.dragState).toBeNull();
    expect(result.pinchState).toBeNull();
    expect(activePointers.size).toBe(0);
  });

  it('never selects a tile when the pointer was canceled and clears pointer/drag state', () => {
    const activePointers = new Map<number, ActivePointerState>([
      [1, { x: 200, y: 150 }],
    ]);
    const dragState: DragState = {
      pointerId: 1,
      startX: 200,
      startY: 150,
      lastX: 200,
      lastY: 150,
      dragged: false,
    };

    const result = completePointerInteraction(
      { activePointers, dragState, pinchState: null },
      { pointerId: 1, x: 200, y: 150, isOutside: false, wasCanceled: true },
    );

    expect(result.shouldSelect).toBe(false);
    expect(result.dragState).toBeNull();
    expect(result.pinchState).toBeNull();
    expect(activePointers.has(1)).toBe(false);
  });

  it('clears pinch and active pointer state when a pointer is canceled during multi-touch', () => {
    const activePointers = new Map<number, ActivePointerState>([
      [1, { x: 100, y: 120 }],
      [2, { x: 220, y: 180 }],
    ]);
    const pinchState: PinchState = {
      distance: 134.16,
      midX: 160,
      midY: 150,
    };

    const result = completePointerInteraction(
      { activePointers, dragState: null, pinchState },
      { pointerId: 2, x: 220, y: 180, isOutside: true, wasCanceled: true },
    );

    expect(result.shouldSelect).toBe(false);
    expect(result.dragState).toBeNull();
    expect(result.pinchState).toBeNull();
    expect(activePointers.has(2)).toBe(false);
    expect(activePointers.has(1)).toBe(true);
  });

  it('does not select when pointer ends outside the canvas or exceeds the drag threshold', () => {
    const activeOutside = new Map<number, ActivePointerState>([[1, { x: 100, y: 100 }]]);
    const outsideDrag: DragState = {
      pointerId: 1,
      startX: 100,
      startY: 100,
      lastX: 100,
      lastY: 100,
      dragged: false,
    };

    const outsideResult = completePointerInteraction(
      { activePointers: activeOutside, dragState: outsideDrag, pinchState: null },
      { pointerId: 1, x: 100, y: 100, isOutside: true, wasCanceled: false },
    );

    expect(outsideResult.shouldSelect).toBe(false);
    expect(outsideResult.dragState).toBeNull();
    expect(activeOutside.size).toBe(0);

    const activeMoved = new Map<number, ActivePointerState>([[1, { x: 112, y: 100 }]]);
    const movedDrag: DragState = {
      pointerId: 1,
      startX: 100,
      startY: 100,
      lastX: 112,
      lastY: 100,
      dragged: false,
    };

    const movedResult = completePointerInteraction(
      { activePointers: activeMoved, dragState: movedDrag, pinchState: null },
      { pointerId: 1, x: 112, y: 100, isOutside: false, wasCanceled: false },
    );

    expect(movedResult.shouldSelect).toBe(false);
    expect(movedResult.dragState).toBeNull();
    expect(activeMoved.size).toBe(0);
  });

  it('matches world-space clicks on the ground-anchored villager body and rejects distant clicks', () => {
    const villagerWorld = { x: 128, y: 384 };

    expect(isWorldPointOnVillager({ x: 128, y: 384 }, villagerWorld)).toBe(true);
    expect(isWorldPointOnVillager({ x: 128, y: 356 }, villagerWorld)).toBe(true);
    expect(isWorldPointOnVillager({ x: 146, y: 372 }, villagerWorld)).toBe(true);
    expect(isWorldPointOnVillager({ x: 155, y: 384 }, villagerWorld)).toBe(false);
    expect(isWorldPointOnVillager({ x: 128, y: 340 }, villagerWorld)).toBe(false);
    expect(isWorldPointOnVillager({ x: 128, y: 400 }, villagerWorld)).toBe(false);
  });

  it('picks the frontmost matching villager deterministically among multiple candidates', () => {
    const candidates = [
      {
        id: 'villager-1',
        worldPosition: { x: 0, y: 320 },
        currentCell: { col: 5, row: 5 },
      },
      {
        id: 'villager-2',
        worldPosition: { x: 12, y: 344 },
        currentCell: { col: 6, row: 5 },
      },
      {
        id: 'villager-3',
        worldPosition: { x: -128, y: 576 },
        currentCell: { col: 8, row: 10 },
      },
    ];

    // Direct click on villager-3
    expect(
      pickVillagerAtWorldPoint({ x: -128, y: 560 }, { col: 8, row: 10 }, candidates)?.id,
    ).toBe('villager-3');

    // Overlapping hitboxes between villager-1 (y=320) and villager-2 (y=344) -> frontmost y wins
    expect(
      pickVillagerAtWorldPoint({ x: 6, y: 318 }, { col: 5, row: 5 }, candidates)?.id,
    ).toBe('villager-2');

    // Empty tile click returns null
    expect(
      pickVillagerAtWorldPoint({ x: 256, y: 256 }, { col: 2, row: 2 }, candidates),
    ).toBeNull();
  });
});
