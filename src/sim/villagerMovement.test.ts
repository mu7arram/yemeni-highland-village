import { describe, expect, it } from 'vitest';
import { isInBounds, type CardinalDirection } from '../world/iso';
import { createSampleMap, getCellAt, getPropAtCell } from '../world/sampleMap';
import {
  DEFAULT_TICKS_PER_CELL,
  DEFAULT_VILLAGER_ROUTE,
  MAX_FRAME_DELTA_MS,
  SIMULATION_TICK_MS,
  advanceSimulationElapsed,
  advanceVillagerTick,
  advanceVillagerTicks,
  createVillagerState,
  validateVillagerRoute,
  validateWalkablePath,
} from './villagerMovement';

describe('deterministic villager movement simulation', () => {
  it('validates the authored default route as walkable, in bounds, and clear of obstacles', () => {
    const map = createSampleMap();
    const validation = validateVillagerRoute(map, DEFAULT_VILLAGER_ROUTE);
    expect(validation).toEqual({ valid: true });

    const visitedDirections = new Set<CardinalDirection>();
    for (let i = 0; i < DEFAULT_VILLAGER_ROUTE.length; i += 1) {
      const cell = DEFAULT_VILLAGER_ROUTE[i];
      expect(isInBounds(cell, map.size)).toBe(true);

      const mapCell = getCellAt(map, cell);
      expect(mapCell).not.toBeNull();
      expect(mapCell?.walkable).toBe(true);
      expect(mapCell?.terrain).not.toBe('terrace-wall');
      expect(getPropAtCell(map, cell)).toBeNull();

      const next = DEFAULT_VILLAGER_ROUTE[(i + 1) % DEFAULT_VILLAGER_ROUTE.length];
      const dCol = next.col - cell.col;
      const dRow = next.row - cell.row;
      expect(Math.abs(dCol) + Math.abs(dRow)).toBe(1);
      if (dCol === 1) visitedDirections.add('east');
      if (dCol === -1) visitedDirections.add('west');
      if (dRow === 1) visitedDirections.add('south');
      if (dRow === -1) visitedDirections.add('north');
    }

    expect(visitedDirections).toEqual(
      new Set<CardinalDirection>(['north', 'east', 'south', 'west']),
    );
  });

  it('rejects empty, out-of-bounds, blocked, and non-adjacent routes', () => {
    const map = createSampleMap();

    expect(validateVillagerRoute(map, [])).toEqual({
      valid: false,
      issue: {
        reason: 'empty-route',
        message: expect.any(String),
      },
    });

    expect(validateVillagerRoute(map, [{ col: 7, row: 7 }])).toEqual({
      valid: false,
      issue: {
        reason: 'empty-route',
        message: expect.any(String),
      },
    });

    const outOfBounds = validateVillagerRoute(map, [
      { col: 0, row: 0 },
      { col: -1, row: 0 },
    ]);
    expect(outOfBounds.valid).toBe(false);
    if (!outOfBounds.valid) {
      expect(outOfBounds.issue.reason).toBe('out-of-bounds');
    }

    // Terrace wall at row 4, col 5
    const wallBlocked = validateVillagerRoute(map, [
      { col: 5, row: 5 },
      { col: 5, row: 4 },
    ]);
    expect(wallBlocked.valid).toBe(false);
    if (!wallBlocked.valid) {
      expect(wallBlocked.issue.reason).toBe('blocked-cell');
    }

    // Village well prop at (6, 6)
    const propBlocked = validateVillagerRoute(map, [
      { col: 6, row: 7 },
      { col: 6, row: 6 },
    ]);
    expect(propBlocked.valid).toBe(false);
    if (!propBlocked.valid) {
      expect(propBlocked.issue.reason).toBe('blocked-cell');
    }

    // Diagonal step
    const diagonal = validateVillagerRoute(map, [
      { col: 7, row: 7 },
      { col: 8, row: 8 },
    ]);
    expect(diagonal.valid).toBe(false);
    if (!diagonal.valid) {
      expect(diagonal.issue.reason).toBe('non-adjacent-step');
    }

    // Open-ended route whose wrap-around return step is non-adjacent
    const nonClosing = validateVillagerRoute(map, [
      { col: 7, row: 7 },
      { col: 8, row: 7 },
      { col: 9, row: 7 },
    ]);
    expect(nonClosing.valid).toBe(false);
    if (!nonClosing.valid) {
      expect(nonClosing.issue.reason).toBe('non-adjacent-step');
    }

    expect(() =>
      createVillagerState(map, {
        route: [
          { col: 6, row: 7 },
          { col: 6, row: 6 },
        ],
      }),
    ).toThrow(/blocked/i);

    expect(() => createVillagerState(map, { ticksPerCell: 0 })).toThrow(/positive integer/i);
  });

  it('validates open walkable paths of one or more cells and rejects invalid steps', () => {
    const map = createSampleMap();

    expect(validateWalkablePath(map, [{ col: 6, row: 7 }])).toEqual({ valid: true });
    expect(
      validateWalkablePath(map, [
        { col: 7, row: 7 },
        { col: 6, row: 7 },
      ]),
    ).toEqual({ valid: true });

    expect(validateWalkablePath(map, []).valid).toBe(false);
    expect(
      validateWalkablePath(map, [
        { col: 6, row: 7 },
        { col: 6, row: 6 },
      ]).valid,
    ).toBe(false);
    expect(
      validateWalkablePath(map, [
        { col: 7, row: 7 },
        { col: 9, row: 7 },
      ]).valid,
    ).toBe(false);
  });

  it('produces identical movement for identical initial state and tick sequence', () => {
    const map = createSampleMap();
    const initialA = createVillagerState(map);
    const initialB = createVillagerState(map);

    const sequenceA = [];
    const sequenceB = [];
    let stateA = initialA;
    let stateB = initialB;

    for (let tick = 0; tick < 120; tick += 1) {
      stateA = advanceVillagerTick(stateA);
      stateB = advanceVillagerTick(stateB);
      sequenceA.push(stateA);
      sequenceB.push(stateB);
    }

    expect(sequenceA).toEqual(sequenceB);
    expect(advanceVillagerTicks(initialA, 120)).toEqual(stateA);
    // Original state remains immutable
    expect(initialA.tickCount).toBe(0);
    expect(initialA.position).toEqual(DEFAULT_VILLAGER_ROUTE[0]);
  });

  it('advances across cells, updates facing, and loops cleanly without drift', () => {
    const map = createSampleMap();
    const ticksPerCell = 4;
    const initial = createVillagerState(map, {
      ticksPerCell,
      route: [
        { col: 7, row: 7 },
        { col: 8, row: 7 },
        { col: 8, row: 6 },
        { col: 7, row: 6 },
      ],
    });

    expect(initial.facing).toBe('east');
    expect(initial.position).toEqual({ col: 7, row: 7 });

    const halfway = advanceVillagerTicks(initial, 2);
    expect(halfway.tickCount).toBe(2);
    expect(halfway.routeIndex).toBe(0);
    expect(halfway.segmentTick).toBe(2);
    expect(halfway.position).toEqual({ col: 7.5, row: 7 });
    expect(halfway.facing).toBe('east');

    const atSecondWaypoint = advanceVillagerTicks(initial, ticksPerCell);
    expect(atSecondWaypoint.routeIndex).toBe(1);
    expect(atSecondWaypoint.segmentTick).toBe(0);
    expect(atSecondWaypoint.position).toEqual({ col: 8, row: 7 });
    expect(atSecondWaypoint.currentCell).toEqual({ col: 8, row: 7 });
    expect(atSecondWaypoint.facing).toBe('north');

    const atThirdWaypoint = advanceVillagerTicks(initial, ticksPerCell * 2);
    expect(atThirdWaypoint.position).toEqual({ col: 8, row: 6 });
    expect(atThirdWaypoint.facing).toBe('west');

    const atFourthWaypoint = advanceVillagerTicks(initial, ticksPerCell * 3);
    expect(atFourthWaypoint.position).toEqual({ col: 7, row: 6 });
    expect(atFourthWaypoint.facing).toBe('south');

    const fullLoop = advanceVillagerTicks(initial, ticksPerCell * 4);
    expect(fullLoop.tickCount).toBe(ticksPerCell * 4);
    expect(fullLoop.routeIndex).toBe(0);
    expect(fullLoop.segmentTick).toBe(0);
    expect(fullLoop.position).toEqual({ col: 7, row: 7 });
    expect(fullLoop.facing).toBe('east');

    // Default route full loop also returns exactly to start
    const defaultStart = createVillagerState(map);
    const defaultLoop = advanceVillagerTicks(
      defaultStart,
      DEFAULT_VILLAGER_ROUTE.length * DEFAULT_TICKS_PER_CELL,
    );
    expect(defaultLoop.routeIndex).toBe(0);
    expect(defaultLoop.segmentTick).toBe(0);
    expect(defaultLoop.position).toEqual(defaultStart.position);
    expect(defaultLoop.facing).toBe(defaultStart.facing);
  });

  it('accumulates elapsed frame time into deterministic bounded fixed ticks', () => {
    const map = createSampleMap();
    const initial = createVillagerState(map);

    // Two 10ms frames equal one 20ms simulation tick
    const half = advanceSimulationElapsed(0, SIMULATION_TICK_MS / 2, initial);
    expect(half.ticksAdvanced).toBe(0);
    expect(half.accumulatorMs).toBe(SIMULATION_TICK_MS / 2);
    expect(half.state).toEqual(initial);

    const whole = advanceSimulationElapsed(
      half.accumulatorMs,
      SIMULATION_TICK_MS / 2,
      half.state,
    );
    expect(whole.ticksAdvanced).toBe(1);
    expect(whole.accumulatorMs).toBe(0);
    expect(whole.state).toEqual(advanceVillagerTick(initial));

    // Large frame delta (e.g., background tab) is clamped to MAX_FRAME_DELTA_MS
    const clamped = advanceSimulationElapsed(0, 5000, initial);
    expect(clamped.ticksAdvanced).toBe(Math.floor(MAX_FRAME_DELTA_MS / SIMULATION_TICK_MS));
    expect(clamped.state).toEqual(
      advanceVillagerTicks(initial, Math.floor(MAX_FRAME_DELTA_MS / SIMULATION_TICK_MS)),
    );

    // Non-finite or negative delta advances zero ticks
    const invalidDelta = advanceSimulationElapsed(5, Number.NaN, initial);
    expect(invalidDelta.ticksAdvanced).toBe(0);
    expect(invalidDelta.accumulatorMs).toBe(5);
    expect(invalidDelta.state).toEqual(initial);
  });
});
