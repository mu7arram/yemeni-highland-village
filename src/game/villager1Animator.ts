import {
  gridToWorld,
  type CardinalDirection,
  type GridCell,
  type WorldPoint,
} from '../world/iso';
import {
  SIMULATION_TICK_MS,
  getCardinalDirectionBetween,
} from '../sim/villagerMovement';
import type {
  VillageSimulationState,
  VillageVillagerState,
  VillagerActivity,
} from '../sim/waterGathering';

export const VILLAGER_1_ENTITY_ID = 'villager-1' as const;
/** Entity IDs approved to reuse the shared 128 px Villager 1 hybrid 2D walk atlas. */
export const WALK_ATLAS_ELIGIBLE_ENTITY_IDS: ReadonlySet<string> = new Set([
  'villager-1',
  'villager-4',
  'villager-7',
]);

/** Returns true when a villager entity ID is approved for the shared walk atlas. */
export function isWalkAtlasEligibleVillager(villagerId: string): boolean {
  return WALK_ATLAS_ELIGIBLE_ENTITY_IDS.has(villagerId);
}
export const VILLAGER_1_STRIDE_WORLD_PX = 36.0;
export const VILLAGER_1_OPEN_HALF_STEP_WORLD_PX = 9.0;
export const VILLAGER_1_TURN_SPAN_WORLD_PX = 24.0;
export const VILLAGER_1_TURN_HALF_SPAN_WORLD_PX = 12.0;
export const VILLAGER_1_PIVOT_HALF_SPAN_WORLD_PX = 9.0;
export const VILLAGER_1_FRONT_FLIP_HALF_SPAN_WORLD_PX = 6.0;
export const VILLAGER_1_REVERSAL_SPAN_WORLD_PX = 14.0;
export const VILLAGER_1_STOP_SPAN_WORLD_PX = 23.4334;
export const VILLAGER_1_ANTIC_TOTAL_MS = 220;
export const VILLAGER_1_SETTLE_TOTAL_MS = 285;
export const VILLAGER_1_ARRIVAL_TURN_TOTAL_MS = 240;
export const VILLAGER_1_TELEPORT_WORLD_PX = 110.0;
export const ISO_CELL_WORLD_PX = Math.hypot(64, 32);

const STATIONARY_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set([
  'gathering-water',
  'gathering-stone',
  'waiting-for-water',
  'tending-plot',
  'constructing',
]);

const MOVING_TO_WORK_ACTIVITIES: ReadonlySet<VillagerActivity> = new Set([
  'moving-to-well',
  'moving-to-stone',
  'moving-to-plot',
  'moving-to-site',
]);

export interface UpcomingCornerInfo {
  readonly fromDir: CardinalDirection;
  readonly toDir: CardinalDirection;
  readonly distanceToVertexWorldPx: number;
  readonly availableIncomingWorldPx: number;
  readonly availableOutgoingWorldPx: number;
  readonly isWorkArrival?: boolean;
}

export interface Villager1MotionContext {
  readonly isStationary: boolean;
  readonly upcomingCorner: UpcomingCornerInfo | null;
  readonly remainingWestWorkApproachWorldPx: number | null;
  readonly anticLeadInRemainingMs: number | null;
}

export interface Villager1AnimInput {
  readonly worldPos: WorldPoint;
  readonly facing: CardinalDirection;
  readonly isStationary: boolean;
  readonly deltaMs: number;
  readonly reducedMotion: boolean;
  readonly documentHidden: boolean;
  readonly upcomingCorner?: UpcomingCornerInfo | null;
  readonly anticLeadInRemainingMs?: number | null;
  readonly remainingWestWorkApproachWorldPx?: number | null;
}

export type Villager1AnimStateKind =
  | 'idle'
  | 'anticipation'
  | 'opening'
  | 'steady'
  | 'turning'
  | 'stopping'
  | 'reduced-motion';

export interface Villager1AnimOutput {
  readonly frameName: string;
  readonly flipX: boolean;
  readonly walkDistanceWorldPx: number;
  readonly phase: number;
  readonly stateKind: Villager1AnimStateKind;
}

type TurnKind = 'dedicated-8' | 'pivot-3' | 'front-flip' | 'reversal-2';

interface ActiveTurnState {
  readonly kind: TurnKind;
  readonly fromDir: CardinalDirection;
  readonly toDir: CardinalDirection;
  readonly preSpan: number;
  readonly postSpan: number;
  readonly totalSpan: number;
  readonly flipX: boolean;
  readonly frames: readonly string[];
  readonly prefix?: 'turn_se_ne' | 'turn_ne_nw';
  readonly isWorkArrival?: boolean;
  distance: number;
  crossedVertex: boolean;
}

interface AnimatorState {
  initialized: boolean;
  lastX: number;
  lastY: number;
  lastFacing: CardinalDirection;
  wasMoving: boolean;
  walkDistance: number;
  phase: number;
  openingProgress: number;
  inOpening: boolean;
  activeTurn: ActiveTurnState | null;
  stopElapsedMs: number;
  inStopSettle: boolean;
  stopFacing: CardinalDirection;
  inArrivalTurn: boolean;
  arrivalTurnElapsedMs: number;
  arrivalTurnCompletedDir: CardinalDirection | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function circularPhaseDist(a: number, b: number): number {
  const diff = Math.abs((((a - b) % 1) + 1) % 1);
  return Math.min(diff, 1 - diff);
}

function isAdjacentPair(a: GridCell, b: GridCell): boolean {
  return Math.abs(b.col - a.col) + Math.abs(b.row - a.row) === 1;
}

function safeDirection(from: GridCell, to: GridCell): CardinalDirection | null {
  if (!isAdjacentPair(from, to)) return null;
  return getCardinalDirectionBetween(from, to);
}

function isOppositeDirection(a: CardinalDirection, b: CardinalDirection): boolean {
  return (
    (a === 'east' && b === 'west') ||
    (a === 'west' && b === 'east') ||
    (a === 'north' && b === 'south') ||
    (a === 'south' && b === 'north')
  );
}

function idleFrameForDirection(facing: CardinalDirection): {
  readonly frameName: string;
  readonly flipX: boolean;
} {
  if (facing === 'east') return { frameName: 'front_idle', flipX: false };
  if (facing === 'north') return { frameName: 'rear_ne_idle', flipX: false };
  if (facing === 'west') return { frameName: 'rear_nw_idle', flipX: false };
  return { frameName: 'front_idle', flipX: true };
}

function walkFrameForDirection(
  facing: CardinalDirection,
  phase: number,
): { readonly frameName: string; readonly flipX: boolean } {
  const wrapped = ((phase % 1) + 1) % 1;
  const idx = Math.min(19, Math.floor(wrapped * 20));
  const p = pad2(idx);
  if (facing === 'east') return { frameName: `front_walk_${p}`, flipX: false };
  if (facing === 'north') return { frameName: `rear_ne_walk_${p}`, flipX: false };
  if (facing === 'west') return { frameName: `rear_nw_walk_${p}`, flipX: false };
  return { frameName: `front_walk_${p}`, flipX: true };
}

function computeDistanceAlongSegment(
  from: GridCell,
  to: GridCell,
  currentPos: { readonly col: number; readonly row: number },
): number {
  const fromW = gridToWorld(from);
  const toW = gridToWorld(to);
  const curW = gridToWorld(currentPos);
  const total = Math.hypot(toW.x - fromW.x, toW.y - fromW.y);
  const distToEnd = Math.hypot(toW.x - curW.x, toW.y - curW.y);
  return Math.max(0, Math.min(total, distToEnd));
}

function computeOpenPathUpcomingCorner(
  route: readonly GridCell[],
  routeIndex: number,
  currentPos: { readonly col: number; readonly row: number },
  reserveWestStopTail: boolean,
  continuationDir: CardinalDirection | null,
  continuationIsWorkArrival = false,
): UpcomingCornerInfo | null {
  if (route.length < 2 || routeIndex < 0 || routeIndex >= route.length - 1) {
    return null;
  }

  const fromDir = safeDirection(route[routeIndex], route[routeIndex + 1]);
  if (!fromDir) return null;

  // Walk backward to count full incoming straight run length.
  let runStart = routeIndex;
  while (runStart > 0) {
    const prevDir = safeDirection(route[runStart - 1], route[runStart]);
    if (prevDir !== fromDir) break;
    runStart -= 1;
  }

  // Walk forward to find the corner vertex index.
  let vertexIdx = routeIndex + 1;
  let toDir: CardinalDirection | null = null;
  while (vertexIdx < route.length - 1) {
    const nextDir = safeDirection(route[vertexIdx], route[vertexIdx + 1]);
    if (!nextDir) return null;
    if (nextDir !== fromDir) {
      toDir = nextDir;
      break;
    }
    vertexIdx += 1;
  }

  let availableOutgoingCells = 0;
  let endsWestWorkApproach = false;
  let isWorkArrival = false;

  if (toDir !== null) {
    let outIdx = vertexIdx;
    while (outIdx < route.length - 1) {
      const nextDir = safeDirection(route[outIdx], route[outIdx + 1]);
      if (nextDir !== toDir) break;
      availableOutgoingCells += 1;
      outIdx += 1;
    }
    endsWestWorkApproach =
      reserveWestStopTail && toDir === 'west' && outIdx === route.length - 1;
  } else if (continuationDir !== null && continuationDir !== fromDir) {
    toDir = continuationDir;
    isWorkArrival = continuationIsWorkArrival;
    availableOutgoingCells = isWorkArrival ? 0 : 1;
  } else {
    return null;
  }

  const distanceToVertexWorldPx =
    computeDistanceAlongSegment(route[routeIndex], route[routeIndex + 1], currentPos) +
    Math.max(0, vertexIdx - (routeIndex + 1)) * ISO_CELL_WORLD_PX;

  const availableIncomingWorldPx = Math.max(0, (vertexIdx - runStart) * ISO_CELL_WORLD_PX);
  const rawOutgoingWorldPx = availableOutgoingCells * ISO_CELL_WORLD_PX;
  const availableOutgoingWorldPx = endsWestWorkApproach
    ? Math.max(0, rawOutgoingWorldPx - VILLAGER_1_STOP_SPAN_WORLD_PX)
    : rawOutgoingWorldPx;

  return {
    fromDir,
    toDir,
    distanceToVertexWorldPx,
    availableIncomingWorldPx,
    availableOutgoingWorldPx,
    isWorkArrival,
  };
}

function computeLoopUpcomingCorner(
  route: readonly GridCell[],
  routeIndex: number,
  currentPos: { readonly col: number; readonly row: number },
): UpcomingCornerInfo | null {
  const n = route.length;
  if (n < 2) return null;

  const safeIndex = ((routeIndex % n) + n) % n;
  const fromDir = safeDirection(route[safeIndex], route[(safeIndex + 1) % n]);
  if (!fromDir) return null;

  // Walk backward around the loop (bounded by n) to count incoming run length.
  let backSteps = 0;
  let cur = safeIndex;
  while (backSteps < n - 1) {
    const prev = (cur - 1 + n) % n;
    if (safeDirection(route[prev], route[cur]) !== fromDir) break;
    cur = prev;
    backSteps += 1;
  }

  // Walk forward around the loop to find the next direction change.
  let fwdSteps = 0;
  let vertexIdx = (safeIndex + 1) % n;
  let toDir: CardinalDirection | null = null;
  while (fwdSteps < n - 1) {
    const nextDir = safeDirection(route[vertexIdx], route[(vertexIdx + 1) % n]);
    if (!nextDir) return null;
    if (nextDir !== fromDir) {
      toDir = nextDir;
      break;
    }
    vertexIdx = (vertexIdx + 1) % n;
    fwdSteps += 1;
  }
  if (toDir === null) return null;

  // Count outgoing straight run cells.
  let outCells = 0;
  let outIdx = vertexIdx;
  while (outCells < n) {
    const nextDir = safeDirection(route[outIdx], route[(outIdx + 1) % n]);
    if (nextDir !== toDir) break;
    outCells += 1;
    outIdx = (outIdx + 1) % n;
  }

  const distanceToVertexWorldPx =
    computeDistanceAlongSegment(route[safeIndex], route[(safeIndex + 1) % n], currentPos) +
    fwdSteps * ISO_CELL_WORLD_PX;

  return {
    fromDir,
    toDir,
    distanceToVertexWorldPx,
    availableIncomingWorldPx: (backSteps + 1 + fwdSteps) * ISO_CELL_WORLD_PX,
    availableOutgoingWorldPx: outCells * ISO_CELL_WORLD_PX,
  };
}

function computeRemainingWestWorkApproach(
  entry: VillageVillagerState,
): number | null {
  const task = entry.activeTask;
  if (!task || entry.villager.facing !== 'west') return null;
  if (!MOVING_TO_WORK_ACTIVITIES.has(entry.activity)) return null;
  const route = task.route;
  if (route.length < 2) return null;
  const lastIdx = route.length - 1;
  if (task.routeIndex !== lastIdx - 1) return null;
  const prevToLast = route[lastIdx - 1];
  const lastCell = route[lastIdx];
  if (lastCell.col !== prevToLast.col - 1 || lastCell.row !== prevToLast.row) {
    return null;
  }
  const curWorld = gridToWorld(entry.villager.position);
  const destWorld = gridToWorld(lastCell);
  return Math.hypot(destWorld.x - curWorld.x, destWorld.y - curWorld.y);
}

/**
 * Computes predictable stationary lead-in before an automatic eastward departure
 * after construction completes. Repeating resource/food jobs have no predictable
 * lead-in unless the player issues a command, so commands are never delayed.
 */
function computeAnticLeadInRemainingMs(
  sim: VillageSimulationState,
  entry: VillageVillagerState,
): number | null {
  if (entry.activity !== 'constructing' || entry.villager.facing !== 'east') {
    return null;
  }
  const task = entry.activeTask;
  if (!task || task.kind !== 'construct-building') {
    return null;
  }
  const site = sim.buildingPlacement.placedBuildings.find(
    (item) => item.id === task.buildingId,
  );
  if (!site || site.status !== 'under-construction') {
    return null;
  }
  const remainingWorkUnits = site.workTicksRequired - site.workTicksCompleted;
  if (remainingWorkUnits <= 0) {
    return null;
  }

  let departureDir: CardinalDirection | null = null;
  if (task.returnRoute.length >= 2) {
    departureDir = safeDirection(task.returnRoute[0], task.returnRoute[1]);
  } else if (entry.villager.route.length >= 2) {
    const n = entry.villager.route.length;
    const resumeIdx = ((task.resumeRouteIndex % n) + n) % n;
    departureDir = safeDirection(
      entry.villager.route[resumeIdx],
      entry.villager.route[(resumeIdx + 1) % n],
    );
  }
  if (departureDir !== 'east') {
    return null;
  }

  const isTired = sim.dayCycle.isTired;
  const remainingTicks = isTired
    ? remainingWorkUnits * 2 - entry.workSubTick
    : remainingWorkUnits;
  if (remainingTicks <= 0) {
    return null;
  }
  return remainingTicks * SIMULATION_TICK_MS;
}

/** Derives pure animation context for a walk-atlas-eligible villager from durable simulation state. */
export function deriveVillager1MotionContext(
  sim: VillageSimulationState,
  entry: VillageVillagerState,
): Villager1MotionContext {
  const isStationary =
    STATIONARY_ACTIVITIES.has(entry.activity) ||
    (entry.activity === 'walking-route' && entry.villager.route.length <= 1);

  if (isStationary) {
    return {
      isStationary: true,
      upcomingCorner: null,
      remainingWestWorkApproachWorldPx: null,
      anticLeadInRemainingMs: computeAnticLeadInRemainingMs(sim, entry),
    };
  }

  let upcomingCorner: UpcomingCornerInfo | null = null;
  if (entry.activity === 'walking-route') {
    upcomingCorner = computeLoopUpcomingCorner(
      entry.villager.route,
      entry.villager.routeIndex,
      entry.villager.position,
    );
  } else if (entry.activeTask && MOVING_TO_WORK_ACTIVITIES.has(entry.activity)) {
    const workFacing = safeDirection(
      entry.activeTask.workCell,
      entry.activeTask.targetCell,
    );
    upcomingCorner = computeOpenPathUpcomingCorner(
      entry.activeTask.route,
      entry.activeTask.routeIndex,
      entry.villager.position,
      true,
      workFacing,
      true,
    );
  } else if (entry.activity === 'returning-to-route' && entry.returnState) {
    const idleRoute = entry.villager.route;
    let continuationDir: CardinalDirection | null = null;
    if (idleRoute.length >= 2) {
      const n = idleRoute.length;
      const resumeIdx = ((entry.returnState.resumeRouteIndex % n) + n) % n;
      continuationDir = safeDirection(
        idleRoute[resumeIdx],
        idleRoute[(resumeIdx + 1) % n],
      );
    }
    upcomingCorner = computeOpenPathUpcomingCorner(
      entry.returnState.route,
      entry.returnState.routeIndex,
      entry.villager.position,
      false,
      continuationDir,
    );
  }

  return {
    isStationary: false,
    upcomingCorner,
    remainingWestWorkApproachWorldPx: computeRemainingWestWorkApproach(entry),
    anticLeadInRemainingMs: null,
  };
}

function getPivotFrames(
  fromDir: CardinalDirection,
  toDir: CardinalDirection,
): { readonly frames: readonly string[]; readonly flipX: boolean } | null {
  if (fromDir === 'east' && toDir === 'north') {
    return { frames: ['turn_se_ne_2', 'turn_se_ne_3', 'turn_se_ne_4'], flipX: false };
  }
  if (fromDir === 'north' && toDir === 'west') {
    return { frames: ['turn_ne_nw_2', 'turn_ne_nw_3', 'turn_ne_nw_4'], flipX: false };
  }
  if (fromDir === 'north' && toDir === 'east') {
    return { frames: ['turn_se_ne_4', 'turn_se_ne_3', 'turn_se_ne_2'], flipX: false };
  }
  if (fromDir === 'west' && toDir === 'north') {
    return { frames: ['turn_ne_nw_4', 'turn_ne_nw_3', 'turn_ne_nw_2'], flipX: false };
  }
  if (fromDir === 'south' && toDir === 'west') {
    return { frames: ['turn_se_ne_2', 'turn_se_ne_3', 'turn_se_ne_4'], flipX: true };
  }
  if (fromDir === 'west' && toDir === 'south') {
    return { frames: ['turn_se_ne_4', 'turn_se_ne_3', 'turn_se_ne_2'], flipX: true };
  }
  return null;
}

function isFrontFlipPair(
  fromDir: CardinalDirection,
  toDir: CardinalDirection,
): boolean {
  return (
    (fromDir === 'east' && toDir === 'south') ||
    (fromDir === 'south' && toDir === 'east')
  );
}

function buildPreVertexTurn(
  corner: UpcomingCornerInfo,
  phase: number,
): ActiveTurnState | null {
  const {
    fromDir,
    toDir,
    distanceToVertexWorldPx,
    availableIncomingWorldPx,
    availableOutgoingWorldPx,
    isWorkArrival = false,
  } = corner;
  const maxPre = Math.max(0, availableIncomingWorldPx * 0.45);
  const maxPost = isWorkArrival ? 0 : Math.max(0, availableOutgoingWorldPx * 0.45);

  // Final arrival turn into a work cell has no outgoing walking segment; fit it
  // within the incoming approach so rotation finishes on touchdown.
  if (isWorkArrival) {
    if (
      (fromDir === 'east' && toDir === 'north') ||
      (fromDir === 'north' && toDir === 'west')
    ) {
      const targetPhase = fromDir === 'east' ? 0.8671 : 0.8424;
      const prefix = fromDir === 'east' ? 'turn_se_ne' : 'turn_ne_nw';
      const phaseDist = circularPhaseDist(phase, targetPhase);
      if (phaseDist <= 0.22 && maxPre >= 8) {
        const trigger = Math.min(VILLAGER_1_TURN_SPAN_WORLD_PX, maxPre);
        if (distanceToVertexWorldPx <= trigger && distanceToVertexWorldPx > 0) {
          const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
          return {
            kind: 'dedicated-8',
            fromDir,
            toDir,
            preSpan,
            postSpan: 0,
            totalSpan: preSpan,
            flipX: false,
            frames: [],
            prefix,
            isWorkArrival: true,
            distance: 0,
            crossedVertex: false,
          };
        }
        return null;
      }
      const pivot = getPivotFrames(fromDir, toDir)!;
      const trigger = Math.min(18.0, maxPre);
      if (distanceToVertexWorldPx <= trigger && distanceToVertexWorldPx > 0) {
        const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
        return {
          kind: 'pivot-3',
          fromDir,
          toDir,
          preSpan,
          postSpan: 0,
          totalSpan: preSpan,
          flipX: pivot.flipX,
          frames: pivot.frames,
          isWorkArrival: true,
          distance: 0,
          crossedVertex: false,
        };
      }
      return null;
    }

    if (isFrontFlipPair(fromDir, toDir)) {
      const trigger = Math.min(12.0, maxPre);
      if (distanceToVertexWorldPx <= trigger && distanceToVertexWorldPx > 0) {
        const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
        return {
          kind: 'front-flip',
          fromDir,
          toDir,
          preSpan,
          postSpan: 0,
          totalSpan: preSpan,
          flipX: toDir === 'south',
          frames: [],
          isWorkArrival: true,
          distance: 0,
          crossedVertex: false,
        };
      }
      return null;
    }

    const pivot = getPivotFrames(fromDir, toDir);
    if (pivot) {
      const trigger = Math.min(18.0, maxPre);
      if (distanceToVertexWorldPx <= trigger && distanceToVertexWorldPx > 0) {
        const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
        return {
          kind: 'pivot-3',
          fromDir,
          toDir,
          preSpan,
          postSpan: 0,
          totalSpan: preSpan,
          flipX: pivot.flipX,
          frames: pivot.frames,
          isWorkArrival: true,
          distance: 0,
          crossedVertex: false,
        };
      }
      return null;
    }

    if (isOppositeDirection(fromDir, toDir)) {
      const trigger = Math.min(VILLAGER_1_REVERSAL_SPAN_WORLD_PX, maxPre);
      if (distanceToVertexWorldPx <= trigger && distanceToVertexWorldPx > 0) {
        const reactive = buildReactiveTurn(fromDir, toDir, distanceToVertexWorldPx * 2, phase);
        if (reactive) {
          const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
          return {
            ...reactive,
            preSpan,
            postSpan: 0,
            totalSpan: preSpan,
            isWorkArrival: true,
            crossedVertex: false,
          };
        }
      }
    }
    return null;
  }

  // Dedicated 8-frame CCW turns with support-foot phase matching.
  if (
    (fromDir === 'east' && toDir === 'north') ||
    (fromDir === 'north' && toDir === 'west')
  ) {
    const targetPhase = fromDir === 'east' ? 0.8671 : 0.8424;
    const prefix = fromDir === 'east' ? 'turn_se_ne' : 'turn_ne_nw';
    const phaseDist = circularPhaseDist(phase, targetPhase);

    if (phaseDist <= 0.22 && maxPre >= 4 && maxPost >= 4) {
      const windowLow = Math.min(8.0, maxPre);
      const windowHigh = Math.min(16.0, maxPre);
      const idealTrigger = phaseDist <= 0.16 && distanceToVertexWorldPx <= windowHigh;
      const fallbackTrigger = distanceToVertexWorldPx <= Math.min(VILLAGER_1_TURN_HALF_SPAN_WORLD_PX, maxPre);
      if (
        distanceToVertexWorldPx >= windowLow * 0.25 &&
        distanceToVertexWorldPx > 0 &&
        (idealTrigger || fallbackTrigger)
      ) {
        const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
        const postSpan = Math.min(
          maxPost,
          Math.max(Math.min(8.0, maxPost), VILLAGER_1_TURN_SPAN_WORLD_PX - preSpan),
        );
        return {
          kind: 'dedicated-8',
          fromDir,
          toDir,
          preSpan,
          postSpan,
          totalSpan: preSpan + postSpan,
          flipX: false,
          frames: [],
          prefix,
          distance: 0,
          crossedVertex: false,
        };
      }
      return null;
    }

    // Opposite support foot: use compact centered pivot to avoid a half-cycle snap.
    const pivot = getPivotFrames(fromDir, toDir)!;
    const targetHalf = 6.0;
    if (
      distanceToVertexWorldPx <= Math.min(targetHalf, maxPre) &&
      distanceToVertexWorldPx > 0 &&
      maxPost >= 2
    ) {
      const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
      const postSpan = Math.min(targetHalf, maxPost);
      return {
        kind: 'pivot-3',
        fromDir,
        toDir,
        preSpan,
        postSpan,
        totalSpan: preSpan + postSpan,
        flipX: pivot.flipX,
        frames: pivot.frames,
        distance: 0,
        crossedVertex: false,
      };
    }
    return null;
  }

  // Front mirror-flip 90° turns (east <-> south): brief passing-midstance flip across vertex.
  if (isFrontFlipPair(fromDir, toDir)) {
    const preLimit = Math.min(VILLAGER_1_FRONT_FLIP_HALF_SPAN_WORLD_PX, maxPre);
    const postLimit = Math.min(VILLAGER_1_FRONT_FLIP_HALF_SPAN_WORLD_PX, maxPost);
    if (distanceToVertexWorldPx <= preLimit && distanceToVertexWorldPx > 0 && postLimit >= 2) {
      const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
      return {
        kind: 'front-flip',
        fromDir,
        toDir,
        preSpan,
        postSpan: postLimit,
        totalSpan: preSpan + postLimit,
        flipX: toDir === 'south',
        frames: [],
        distance: 0,
        crossedVertex: false,
      };
    }
    return null;
  }

  // Reverse & mirrored SW 90° turns: forward-stepping shoulder-aligned 3-pose bridge.
  const pivot = getPivotFrames(fromDir, toDir);
  if (pivot) {
    const preLimit = Math.min(VILLAGER_1_PIVOT_HALF_SPAN_WORLD_PX, maxPre);
    const postLimit = Math.min(VILLAGER_1_PIVOT_HALF_SPAN_WORLD_PX, maxPost);
    if (distanceToVertexWorldPx <= preLimit && distanceToVertexWorldPx > 0 && postLimit >= 2) {
      const preSpan = Math.min(maxPre, distanceToVertexWorldPx);
      return {
        kind: 'pivot-3',
        fromDir,
        toDir,
        preSpan,
        postSpan: postLimit,
        totalSpan: preSpan + postLimit,
        flipX: pivot.flipX,
        frames: pivot.frames,
        distance: 0,
        crossedVertex: false,
      };
    }
  }

  return null;
}

function buildReactiveTurn(
  fromDir: CardinalDirection,
  toDir: CardinalDirection,
  availableOutgoingWorldPx: number,
  phase: number,
): ActiveTurnState | null {
  const safeOut =
    availableOutgoingWorldPx > 0 ? availableOutgoingWorldPx : ISO_CELL_WORLD_PX;

  if (
    (fromDir === 'east' && toDir === 'north') ||
    (fromDir === 'north' && toDir === 'west')
  ) {
    const postSpan = Math.min(VILLAGER_1_TURN_SPAN_WORLD_PX, Math.max(8, safeOut * 0.45));
    return {
      kind: 'dedicated-8',
      fromDir,
      toDir,
      preSpan: 0,
      postSpan,
      totalSpan: postSpan,
      flipX: false,
      frames: [],
      prefix: fromDir === 'east' ? 'turn_se_ne' : 'turn_ne_nw',
      distance: 0,
      crossedVertex: true,
    };
  }

  if (isFrontFlipPair(fromDir, toDir)) {
    const postSpan = Math.min(8.0, Math.max(4, safeOut * 0.35));
    return {
      kind: 'front-flip',
      fromDir,
      toDir,
      preSpan: 0,
      postSpan,
      totalSpan: postSpan,
      flipX: toDir === 'south',
      frames: [],
      distance: 0,
      crossedVertex: true,
    };
  }

  const pivot = getPivotFrames(fromDir, toDir);
  if (pivot) {
    const postSpan = Math.min(12.0, Math.max(6, safeOut * 0.4));
    return {
      kind: 'pivot-3',
      fromDir,
      toDir,
      preSpan: 0,
      postSpan,
      totalSpan: postSpan,
      flipX: pivot.flipX,
      frames: pivot.frames,
      distance: 0,
      crossedVertex: true,
    };
  }

  if (isOppositeDirection(fromDir, toDir)) {
    const passingFrame = ((phase % 1) + 1) % 1 < 0.5 ? 'front_walk_05' : 'front_walk_15';
    const postSpan = Math.min(VILLAGER_1_REVERSAL_SPAN_WORLD_PX, Math.max(8, safeOut * 0.45));
    let frames: readonly string[];
    let flipX = false;
    if (fromDir === 'east' && toDir === 'west') {
      frames = ['turn_se_ne_3', 'turn_ne_nw_4'];
    } else if (fromDir === 'west' && toDir === 'east') {
      frames = ['turn_ne_nw_4', 'turn_se_ne_3'];
    } else if (fromDir === 'north' && toDir === 'south') {
      frames = ['turn_ne_nw_4', passingFrame];
      flipX = true;
    } else {
      frames = [passingFrame, 'turn_ne_nw_4'];
    }
    return {
      kind: 'reversal-2',
      fromDir,
      toDir,
      preSpan: 0,
      postSpan,
      totalSpan: postSpan,
      flipX,
      frames,
      distance: 0,
      crossedVertex: true,
    };
  }

  return null;
}

function renderActiveTurn(
  turn: ActiveTurnState,
  phase: number,
): { readonly frameName: string; readonly flipX: boolean } {
  const u = turn.totalSpan > 0 ? Math.max(0, Math.min(0.9999, turn.distance / turn.totalSpan)) : 0.9999;

  if (turn.kind === 'dedicated-8' && turn.prefix) {
    const idx = Math.min(7, Math.floor(u * 8));
    return { frameName: `${turn.prefix}_${idx}`, flipX: false };
  }

  if (turn.kind === 'pivot-3') {
    if (u < 0.25) {
      return walkFrameForDirection(turn.fromDir, phase);
    }
    if (u < 0.75) {
      const local = (u - 0.25) / 0.5;
      const idx = Math.min(turn.frames.length - 1, Math.floor(local * turn.frames.length));
      return { frameName: turn.frames[idx], flipX: turn.flipX };
    }
    return walkFrameForDirection(turn.toDir, phase);
  }

  if (turn.kind === 'front-flip') {
    if (u < 0.25) {
      return walkFrameForDirection(turn.fromDir, phase);
    }
    if (u < 0.75) {
      const wrapped = ((phase % 1) + 1) % 1;
      const passingFrame = wrapped < 0.5 ? 'front_walk_05' : 'front_walk_15';
      const flipped = turn.crossedVertex ? turn.toDir === 'south' : turn.fromDir === 'south';
      return { frameName: passingFrame, flipX: flipped };
    }
    return walkFrameForDirection(turn.toDir, phase);
  }

  // reversal-2
  const idx = u < 0.5 ? 0 : 1;
  const flipX =
    turn.fromDir === 'north' && turn.toDir === 'south'
      ? idx === 1
      : turn.fromDir === 'south' && turn.toDir === 'north'
        ? idx === 0
        : turn.flipX;
  return { frameName: turn.frames[idx], flipX };
}

/**
 * Displacement-driven walk animator using the approved 128 px Revision 3
 * Variant B atlas. Each eligible villager owns an isolated instance. Pure
 * TypeScript with zero Phaser/React dependencies.
 */
export class Villager1Animator {
  private state: AnimatorState = this.createEmptyState();

  private createEmptyState(): AnimatorState {
    return {
      initialized: false,
      lastX: 0,
      lastY: 0,
      lastFacing: 'east',
      wasMoving: false,
      walkDistance: 0,
      phase: 0,
      openingProgress: 0,
      inOpening: false,
      activeTurn: null,
      stopElapsedMs: 0,
      inStopSettle: false,
      stopFacing: 'east',
      inArrivalTurn: false,
      arrivalTurnElapsedMs: 0,
      arrivalTurnCompletedDir: null,
    };
  }

  reset(): void {
    this.state = this.createEmptyState();
  }

  step(input: Villager1AnimInput): Villager1AnimOutput {
    const s = this.state;
    const {
      worldPos,
      facing,
      isStationary,
      reducedMotion,
      documentHidden,
      upcomingCorner = null,
      anticLeadInRemainingMs = null,
      remainingWestWorkApproachWorldPx = null,
    } = input;

    const safeDeltaMs =
      documentHidden || !Number.isFinite(input.deltaMs)
        ? 0
        : Math.max(0, Math.min(100, input.deltaMs));

    if (!s.initialized) {
      s.initialized = true;
      s.lastX = worldPos.x;
      s.lastY = worldPos.y;
      s.lastFacing = facing;
      s.wasMoving = false;
      const idle = idleFrameForDirection(facing);
      return {
        frameName: idle.frameName,
        flipX: idle.flipX,
        walkDistanceWorldPx: 0,
        phase: 0,
        stateKind: reducedMotion ? 'reduced-motion' : 'idle',
      };
    }

    const rawStepDist = Math.hypot(worldPos.x - s.lastX, worldPos.y - s.lastY);
    s.lastX = worldPos.x;
    s.lastY = worldPos.y;

    const isTeleport = rawStepDist > VILLAGER_1_TELEPORT_WORLD_PX;
    const stepDist = isTeleport || documentHidden ? 0 : rawStepDist;
    if (isTeleport) {
      s.activeTurn = null;
      s.inOpening = false;
      s.inStopSettle = false;
      s.inArrivalTurn = false;
      s.openingProgress = 0;
      s.stopElapsedMs = 0;
      s.arrivalTurnElapsedMs = 0;
      s.arrivalTurnCompletedDir = null;
      s.lastFacing = facing;
    }

    const movedThisFrame = !isStationary && stepDist > 0.001;

    if (reducedMotion) {
      s.activeTurn = null;
      s.inOpening = false;
      s.inStopSettle = false;
      s.inArrivalTurn = false;
      s.arrivalTurnElapsedMs = 0;
      s.arrivalTurnCompletedDir = null;
      s.lastFacing = facing;
      s.wasMoving = movedThisFrame;
      if (movedThisFrame) {
        s.walkDistance += stepDist;
      }
      const idle = idleFrameForDirection(facing);
      return {
        frameName: idle.frameName,
        flipX: idle.flipX,
        walkDistanceWorldPx: s.walkDistance,
        phase: s.phase,
        stateKind: 'reduced-motion',
      };
    }

    if (isStationary) {
      if (s.wasMoving) {
        s.wasMoving = false;
        s.inOpening = false;
        const prevFacing = s.lastFacing;
        s.stopFacing = facing;
        if (facing === 'west' && prevFacing === 'west') {
          s.activeTurn = null;
          s.inArrivalTurn = false;
          s.arrivalTurnElapsedMs = 0;
          s.inStopSettle = true;
          s.stopElapsedMs = 0;
        } else if (s.arrivalTurnCompletedDir === facing) {
          s.activeTurn = null;
          s.inStopSettle = false;
          s.inArrivalTurn = false;
          s.arrivalTurnElapsedMs = 0;
          s.arrivalTurnCompletedDir = null;
        } else if (
          s.activeTurn &&
          s.activeTurn.toDir === facing &&
          s.activeTurn.distance < s.activeTurn.totalSpan &&
          !(
            s.activeTurn.isWorkArrival &&
            (s.activeTurn.kind === 'pivot-3' || s.activeTurn.kind === 'front-flip') &&
            s.activeTurn.totalSpan > 0 &&
            s.activeTurn.distance / s.activeTurn.totalSpan >= 0.75
          )
        ) {
          s.inStopSettle = false;
          s.inArrivalTurn = true;
          s.arrivalTurnElapsedMs = 0;
          s.activeTurn.crossedVertex = true;
        } else if (
          s.activeTurn &&
          s.activeTurn.isWorkArrival &&
          s.activeTurn.toDir === facing
        ) {
          s.activeTurn = null;
          s.inStopSettle = false;
          s.inArrivalTurn = false;
          s.arrivalTurnElapsedMs = 0;
          s.arrivalTurnCompletedDir = null;
        } else if (prevFacing !== facing) {
          s.inStopSettle = false;
          const arrivalTurn = buildReactiveTurn(
            prevFacing,
            facing,
            ISO_CELL_WORLD_PX,
            s.phase,
          );
          if (arrivalTurn) {
            s.activeTurn = arrivalTurn;
            s.inArrivalTurn = true;
            s.arrivalTurnElapsedMs = 0;
          } else {
            s.activeTurn = null;
            s.inArrivalTurn = false;
            s.arrivalTurnElapsedMs = 0;
          }
        } else {
          s.activeTurn = null;
          s.inStopSettle = false;
          s.inArrivalTurn = false;
          s.arrivalTurnElapsedMs = 0;
        }
      }

      if (s.inArrivalTurn && s.activeTurn && s.stopFacing === facing) {
        s.arrivalTurnElapsedMs += safeDeltaMs;
        if (s.arrivalTurnElapsedMs < VILLAGER_1_ARRIVAL_TURN_TOTAL_MS) {
          const progress = Math.min(
            0.9999,
            s.arrivalTurnElapsedMs / VILLAGER_1_ARRIVAL_TURN_TOTAL_MS,
          );
          const rendered = renderActiveTurn(
            {
              ...s.activeTurn,
              distance: Math.max(
                s.activeTurn.distance,
                progress * s.activeTurn.totalSpan,
              ),
              crossedVertex: true,
            },
            s.phase,
          );
          s.lastFacing = facing;
          return {
            frameName: rendered.frameName,
            flipX: rendered.flipX,
            walkDistanceWorldPx: s.walkDistance,
            phase: s.phase,
            stateKind: 'turning',
          };
        }
        s.inArrivalTurn = false;
        s.activeTurn = null;
      } else {
        s.inArrivalTurn = false;
      }

      if (s.inStopSettle && s.stopFacing === 'west' && facing === 'west') {
        s.stopElapsedMs += safeDeltaMs;
        if (s.stopElapsedMs < VILLAGER_1_SETTLE_TOTAL_MS) {
          const settleIdx = Math.min(
            2,
            Math.floor((s.stopElapsedMs / VILLAGER_1_SETTLE_TOTAL_MS) * 3),
          );
          s.lastFacing = facing;
          return {
            frameName: `rear_nw_settle_${settleIdx}`,
            flipX: false,
            walkDistanceWorldPx: s.walkDistance,
            phase: s.phase,
            stateKind: 'stopping',
          };
        }
        s.inStopSettle = false;
      } else {
        s.inStopSettle = false;
      }

      if (
        facing === 'east' &&
        anticLeadInRemainingMs !== null &&
        anticLeadInRemainingMs >= 0 &&
        anticLeadInRemainingMs < VILLAGER_1_ANTIC_TOTAL_MS
      ) {
        s.lastFacing = facing;
        return {
          frameName: anticLeadInRemainingMs < 110 ? 'front_antic_1' : 'front_antic_0',
          flipX: false,
          walkDistanceWorldPx: s.walkDistance,
          phase: 0,
          stateKind: 'anticipation',
        };
      }

      s.lastFacing = facing;
      const idle = idleFrameForDirection(facing);
      return {
        frameName: idle.frameName,
        flipX: idle.flipX,
        walkDistanceWorldPx: s.walkDistance,
        phase: s.phase,
        stateKind: 'idle',
      };
    }

    // Moving state.
    s.inStopSettle = false;
    s.inArrivalTurn = false;
    s.arrivalTurnElapsedMs = 0;
    if (s.arrivalTurnCompletedDir !== null && (!upcomingCorner || !upcomingCorner.isWorkArrival || upcomingCorner.toDir !== s.arrivalTurnCompletedDir)) {
      s.arrivalTurnCompletedDir = null;
    }

    if (!s.wasMoving) {
      s.wasMoving = true;
      s.activeTurn = null;
      if (facing === 'east') {
        s.inOpening = true;
        s.openingProgress = 0;
        s.phase = 0;
      } else {
        s.inOpening = false;
      }
      s.lastFacing = facing;
    }

    // Validate active turn against current facing and upcoming corner so cancelled routes never finish stale turns.
    if (s.activeTurn) {
      if (!s.activeTurn.crossedVertex) {
        if (facing === s.activeTurn.toDir) {
          s.activeTurn.crossedVertex = true;
        } else if (
          facing !== s.activeTurn.fromDir ||
          !upcomingCorner ||
          upcomingCorner.fromDir !== s.activeTurn.fromDir ||
          upcomingCorner.toDir !== s.activeTurn.toDir
        ) {
          s.activeTurn = null;
        }
      } else if (facing !== s.activeTurn.toDir) {
        s.activeTurn = null;
      }
    }

    if (facing !== s.lastFacing) {
      const prevFacing = s.lastFacing;
      s.lastFacing = facing;
      s.inOpening = false;
      if (!s.activeTurn) {
        const availableOut =
          upcomingCorner && upcomingCorner.fromDir === facing
            ? upcomingCorner.distanceToVertexWorldPx
            : ISO_CELL_WORLD_PX;
        s.activeTurn = buildReactiveTurn(prevFacing, facing, availableOut, s.phase);
      }
    }

    if (stepDist > 0) {
      s.walkDistance += stepDist;
    }

    // Opening half-step into phase 0.50 for eastward starts.
    if (s.inOpening && facing === 'east') {
      if (stepDist > 0) {
        s.openingProgress += stepDist;
      }
      if (s.openingProgress < VILLAGER_1_OPEN_HALF_STEP_WORLD_PX) {
        const idx = Math.min(
          7,
          Math.floor((s.openingProgress / VILLAGER_1_OPEN_HALF_STEP_WORLD_PX) * 8),
        );
        return {
          frameName: `front_step0_${idx}`,
          flipX: false,
          walkDistanceWorldPx: s.walkDistance,
          phase: 0.5 * (s.openingProgress / VILLAGER_1_OPEN_HALF_STEP_WORLD_PX),
          stateKind: 'opening',
        };
      }
      const overflow = s.openingProgress - VILLAGER_1_OPEN_HALF_STEP_WORLD_PX;
      s.inOpening = false;
      s.phase = (0.5 + overflow / VILLAGER_1_STRIDE_WORLD_PX) % 1;
      const walk = walkFrameForDirection(facing, s.phase);
      return {
        frameName: walk.frameName,
        flipX: walk.flipX,
        walkDistanceWorldPx: s.walkDistance,
        phase: s.phase,
        stateKind: 'steady',
      };
    }

    // Advance walk phase from actual displacement EXACTLY ONCE per non-opening step.
    if (stepDist > 0) {
      s.phase = (s.phase + stepDist / VILLAGER_1_STRIDE_WORLD_PX) % 1;
    }

    // Start a centered pre-vertex turn when approaching a known route corner.
    if (
      !s.activeTurn &&
      upcomingCorner &&
      upcomingCorner.fromDir === facing &&
      upcomingCorner.toDir !== facing &&
      !(upcomingCorner.isWorkArrival && s.arrivalTurnCompletedDir === upcomingCorner.toDir)
    ) {
      s.activeTurn = buildPreVertexTurn(upcomingCorner, s.phase);
    }

    if (s.activeTurn) {
      if (stepDist > 0) {
        s.activeTurn.distance += stepDist;
      }
      if (s.activeTurn.distance < s.activeTurn.totalSpan || s.activeTurn.isWorkArrival) {
        const rendered = renderActiveTurn(s.activeTurn, s.phase);
        if (s.activeTurn.isWorkArrival && s.activeTurn.distance >= s.activeTurn.totalSpan) {
          s.arrivalTurnCompletedDir = s.activeTurn.toDir;
        }
        return {
          frameName: rendered.frameName,
          flipX: rendered.flipX,
          walkDistanceWorldPx: s.walkDistance,
          phase: s.phase,
          stateKind: 'turning',
        };
      }
      s.activeTurn = null;
      // Phase was already advanced once above; return steady frame without double-advancing.
    }

    // Moving westward stop sequence on final approach to a west-facing work spot.
    if (
      facing === 'west' &&
      remainingWestWorkApproachWorldPx !== null &&
      remainingWestWorkApproachWorldPx >= 0 &&
      remainingWestWorkApproachWorldPx <= VILLAGER_1_STOP_SPAN_WORLD_PX
    ) {
      const progress =
        1 - remainingWestWorkApproachWorldPx / VILLAGER_1_STOP_SPAN_WORLD_PX;
      const idx = Math.min(7, Math.max(0, Math.floor(progress * 8)));
      return {
        frameName: `rear_nw_stop_${idx}`,
        flipX: false,
        walkDistanceWorldPx: s.walkDistance,
        phase: s.phase,
        stateKind: 'stopping',
      };
    }

    const walk = walkFrameForDirection(facing, s.phase);
    return {
      frameName: walk.frameName,
      flipX: walk.flipX,
      walkDistanceWorldPx: s.walkDistance,
      phase: s.phase,
      stateKind: 'steady',
    };
  }
}
