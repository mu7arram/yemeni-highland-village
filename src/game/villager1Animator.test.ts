import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import { gridToWorld } from '../world/iso';
import {
  SIMULATION_TICK_MS,
} from '../sim/villagerMovement';
import {
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherStoneTask,
  assignGatherWaterTask,
  createVillageSimulation,
  placeVillageBuildingAt,
  stopVillagerTask,
} from '../sim/waterGathering';
import {
  ISO_CELL_WORLD_PX,
  VILLAGER_1_ANTIC_TOTAL_MS,
  VILLAGER_1_OPEN_HALF_STEP_WORLD_PX,
  VILLAGER_1_STRIDE_WORLD_PX,
  Villager1Animator,
  deriveVillager1MotionContext,
  isWalkAtlasEligibleVillager,
} from './villager1Animator';

describe('Villager1Animator', () => {
  it('runs opening half-step into phase 0.50 and preserves overflow displacement', () => {
    const anim = new Villager1Animator();
    const init = anim.step({
      worldPos: { x: 0, y: 0 },
      facing: 'east',
      isStationary: true,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(init.frameName).toBe('front_idle');
    expect(init.flipX).toBe(false);

    const open = anim.step({
      worldPos: { x: 4, y: 0 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(open.frameName?.startsWith('front_step0_')).toBe(true);
    expect(open.stateKind).toBe('opening');

    const steady = anim.step({
      worldPos: { x: VILLAGER_1_OPEN_HALF_STEP_WORLD_PX + 2.5, y: 0 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(steady.frameName?.startsWith('front_walk_')).toBe(true);
    expect(steady.stateKind).toBe('steady');
    expect(steady.phase).toBeCloseTo(0.5 + 2.5 / VILLAGER_1_STRIDE_WORLD_PX, 5);
  });

  it.each([35, 47])(
    'advances phase exactly once per step including turn entry, turn exit, wraparound, and multi-tick frames (%i t/cell)',
    (ticksPerCell) => {
      const stepWorldPx = ISO_CELL_WORLD_PX / ticksPerCell;
      const expectedStep = stepWorldPx / VILLAGER_1_STRIDE_WORLD_PX;
      const anim = new Villager1Animator();
      let x = 0;

      anim.step({
        worldPos: { x, y: 0 },
        facing: 'east',
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });

      // Clear opening half-step
      for (let i = 0; i < 8; i += 1) {
        x += stepWorldPx;
        anim.step({
          worldPos: { x, y: 0 },
          facing: 'east',
          isStationary: false,
          deltaMs: 20,
          reducedMotion: false,
          documentHidden: false,
        });
      }

      // Walk through east->north and north->west turns with exact single phase advance
      let prev = anim.step({
        worldPos: { x: (x += stepWorldPx), y: 0 },
        facing: 'north',
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });
      expect(prev.stateKind).toBe('turning');
      let sawExit1 = false;
      for (let i = 0; i < 30; i += 1) {
        x += stepWorldPx;
        const cur = anim.step({
          worldPos: { x, y: 0 },
          facing: 'north',
          isStationary: false,
          deltaMs: 20,
          reducedMotion: false,
          documentHidden: false,
        });
        expect((cur.phase - prev.phase + 1) % 1).toBeCloseTo(expectedStep, 5);
        if (prev.stateKind === 'turning' && cur.stateKind === 'steady') {
          sawExit1 = true;
        }
        prev = cur;
      }
      expect(sawExit1).toBe(true);

      // Multi-tick step past north->west turn exit
      const multiPx = stepWorldPx * 3;
      prev = anim.step({
        worldPos: { x: (x += stepWorldPx), y: 0 },
        facing: 'west',
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });
      expect(prev.stateKind).toBe('turning');
      let sawExit2 = false;
      for (let i = 0; i < 10; i += 1) {
        x += multiPx;
        const cur = anim.step({
          worldPos: { x, y: 0 },
          facing: 'west',
          isStationary: false,
          deltaMs: 60,
          reducedMotion: false,
          documentHidden: false,
        });
        expect((cur.phase - prev.phase + 1) % 1).toBeCloseTo(
          (multiPx / VILLAGER_1_STRIDE_WORLD_PX) % 1,
          5,
        );
        if (prev.stateKind === 'turning' && cur.stateKind === 'steady') {
          sawExit2 = true;
        }
        prev = cur;
      }
      expect(sawExit2).toBe(true);
    },
  );

  it('starts turns before corner vertex and cancels cleanly if the route changes', () => {
    const anim = new Villager1Animator();
    anim.step({
      worldPos: { x: 0, y: 0 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    // Exit opening step
    for (let x = 2; x <= 14; x += 2) {
      anim.step({
        worldPos: { x, y: 0 },
        facing: 'east',
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });
    }

    // Approach a known east->north corner (pre-vertex)
    const entering = anim.step({
      worldPos: { x: 16, y: 0 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
      upcomingCorner: {
        fromDir: 'east',
        toDir: 'north',
        distanceToVertexWorldPx: 6,
        availableIncomingWorldPx: ISO_CELL_WORLD_PX,
        availableOutgoingWorldPx: ISO_CELL_WORLD_PX,
      },
    });
    expect(entering.stateKind).toBe('turning');

    // Cancel route mid-pre-vertex turn: villager stays heading east with no corner
    const cancelled = anim.step({
      worldPos: { x: 18, y: 0 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
      upcomingCorner: null,
    });
    expect(cancelled.stateKind).toBe('steady');
    expect(cancelled.frameName.startsWith('front_walk_')).toBe(true);
    expect(cancelled.flipX).toBe(false);
  });

  it('covers reverse 90°, mirrored SW 90°, east<->south flip, and 180° reversals', () => {
    const pairs: Array<{
      readonly from: 'north' | 'east' | 'south' | 'west';
      readonly to: 'north' | 'east' | 'south' | 'west';
    }> = [
      { from: 'north', to: 'east' },
      { from: 'west', to: 'north' },
      { from: 'south', to: 'west' },
      { from: 'west', to: 'south' },
      { from: 'east', to: 'south' },
      { from: 'south', to: 'east' },
      { from: 'east', to: 'west' },
      { from: 'west', to: 'east' },
      { from: 'north', to: 'south' },
      { from: 'south', to: 'north' },
    ];

    for (const { from, to } of pairs) {
      const anim = new Villager1Animator();
      let x = 0;
      anim.step({
        worldPos: { x, y: 0 },
        facing: from,
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });
      for (let i = 0; i < 6; i += 1) {
        x += 3;
        anim.step({
          worldPos: { x, y: 0 },
          facing: from,
          isStationary: false,
          deltaMs: 20,
          reducedMotion: false,
          documentHidden: false,
        });
      }
      const turn = anim.step({
        worldPos: { x: (x += 3), y: 0 },
        facing: to,
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      });
      expect(turn.stateKind, `${from}->${to}`).toBe('turning');
      expect(turn.frameName.length, `${from}->${to} frame`).toBeGreaterThan(0);

      // Advance past transition to steady outgoing walk
      let last = turn;
      for (let i = 0; i < 12; i += 1) {
        x += 3;
        last = anim.step({
          worldPos: { x, y: 0 },
          facing: to,
          isStationary: false,
          deltaMs: 20,
          reducedMotion: false,
          documentHidden: false,
        });
      }
      expect(last.stateKind, `${from}->${to} settled`).toBe('steady');
      if (to === 'south') {
        expect(last.flipX).toBe(true);
      } else {
        expect(last.flipX).toBe(false);
      }
    }
  });

  it('handles west work approach stop -> settle -> idle, anticipation lead-in, reduced motion, hidden pause, and teleports', () => {
    const anim = new Villager1Animator();
    anim.step({
      worldPos: { x: 0, y: 0 },
      facing: 'east',
      isStationary: true,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(
      anim.step({
        worldPos: { x: 0, y: 0 },
        facing: 'east',
        isStationary: true,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
        anticLeadInRemainingMs: VILLAGER_1_ANTIC_TOTAL_MS - 40,
      }).frameName,
    ).toBe('front_antic_0');
    expect(
      anim.step({
        worldPos: { x: 0, y: 0 },
        facing: 'east',
        isStationary: true,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
        anticLeadInRemainingMs: 60,
      }).frameName,
    ).toBe('front_antic_1');

    // West approach stop -> settle -> hidden pause -> idle
    anim.step({
      worldPos: { x: 0, y: 0 },
      facing: 'west',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(
      anim.step({
        worldPos: { x: 4, y: 0 },
        facing: 'west',
        isStationary: false,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
        remainingWestWorkApproachWorldPx: 18,
      }).frameName?.startsWith('rear_nw_stop_'),
    ).toBe(true);
    expect(
      anim.step({
        worldPos: { x: 20, y: 0 },
        facing: 'west',
        isStationary: true,
        deltaMs: 20,
        reducedMotion: false,
        documentHidden: false,
      }).frameName,
    ).toBe('rear_nw_settle_0');
    expect(
      anim.step({
        worldPos: { x: 20, y: 0 },
        facing: 'west',
        isStationary: true,
        deltaMs: 500,
        reducedMotion: false,
        documentHidden: true,
      }).frameName,
    ).toBe('rear_nw_settle_0');

    // Reduced motion keeps travel distance (4px moving + 20px moving; 16px stationary arrival excluded)
    // and holds stable facing pose.
    const reduced = anim.step({
      worldPos: { x: 40, y: 0 },
      facing: 'north',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: true,
      documentHidden: false,
    });
    expect(reduced.stateKind).toBe('reduced-motion');
    expect(reduced.frameName).toBe('rear_ne_idle');
    expect(reduced.walkDistanceWorldPx).toBeCloseTo(24, 4);

    // Teleport > 110 world px does not advance displacement or phase
    const beforeDist = reduced.walkDistanceWorldPx;
    const beforePhase = reduced.phase;
    const afterTp = anim.step({
      worldPos: { x: 500, y: 500 },
      facing: 'east',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(afterTp.walkDistanceWorldPx).toBeCloseTo(beforeDist, 5);
    expect(afterTp.phase).toBeCloseTo(beforePhase, 5);
  });

  it('derives accurate upcoming corners across idle loop, water->stone route, and construction approach', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, { ticksPerCell: 47, initialStone: 6 });

    // Idle loop corner: (4,5) -> (5,5) [east] -> (5,6) [south]
    const idleV1 = sim.villagers.find((v) => v.id === 'villager-1')!;
    const idleCtx = deriveVillager1MotionContext(sim, idleV1);
    expect(idleCtx.isStationary).toBe(false);
    expect(idleCtx.upcomingCorner?.fromDir).toBe('east');
    expect(idleCtx.upcomingCorner?.toDir).toBe('south');

    // Water -> stone transition
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = advanceVillageTicks(sim, 260, map);
    sim = assignGatherStoneTask(map, sim, 'villager-1').state;
    const stoneV1 = sim.villagers.find((v) => v.id === 'villager-1')!;
    const stoneCtx = deriveVillager1MotionContext(sim, stoneV1);
    expect(stoneCtx.isStationary).toBe(false);
    expect(stoneCtx.upcomingCorner).not.toBeNull();

    // Construction approach & stationary anticipation check
    sim = stopVillagerTask(sim, 'villager-1', map).state;
    const placed = placeVillageBuildingAt(map, sim, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    sim = assignConstructBuildingTask(
      map,
      placed.state,
      'villager-1',
      placed.building.id,
    ).state;
    const buildV1 = sim.villagers.find((v) => v.id === 'villager-1')!;
    const buildCtx = deriveVillager1MotionContext(sim, buildV1);
    expect(buildCtx.isStationary).toBe(false);
    expect(buildV1.activeTask?.kind).toBe('construct-building');
    // Construction approach may be straight or cornered; context matches active route geometry.
    if (buildV1.activeTask?.route && buildV1.activeTask.route.length >= 2) {
      expect(buildCtx.anticLeadInRemainingMs).toBeNull();
    }

    // Advance until building reaches last 5 ticks; verify context never returns negative lead-in
    const siteId = placed.building.id;
    let sawConstructing = false;
    for (let i = 0; i < 1200; i += 1) {
      sim = advanceVillageTicks(sim, 1, map);
      const cur = sim.villagers.find((v) => v.id === 'villager-1')!;
      if (cur.activity === 'constructing') {
        sawConstructing = true;
        const c = deriveVillager1MotionContext(sim, cur);
        expect(c.isStationary).toBe(true);
        if (c.anticLeadInRemainingMs !== null) {
          expect(c.anticLeadInRemainingMs).toBeGreaterThan(0);
          expect(c.anticLeadInRemainingMs % SIMULATION_TICK_MS).toBe(0);
        }
      }
      if (sim.buildingPlacement.placedBuildings.find((b) => b.id === siteId)?.status === 'completed') {
        break;
      }
    }
    expect(sawConstructing).toBe(true);

    // Sanity check worldPos conversion used by animator
    const w = gridToWorld(idleV1.villager.position);
    expect(Number.isFinite(w.x) && Number.isFinite(w.y)).toBe(true);
  });

  it('plays intermediate turn frames before idle when arriving at water and stone facing a different direction', () => {
    const map = createSampleMap();
    const cases: Array<{
      readonly label: string;
      readonly assign: typeof assignGatherWaterTask;
      readonly expectedWorkTick: number;
      readonly maxTicks: number;
    }> = [
      { label: 'water', assign: assignGatherWaterTask, expectedWorkTick: 188, maxTicks: 260 },
      { label: 'stone', assign: assignGatherStoneTask, expectedWorkTick: 611, maxTicks: 680 },
    ];

    for (const c of cases) {
      let sim = c.assign(map, createVillageSimulation(map), 'villager-1').state;
      const anim = new Villager1Animator();
      const windowFrames: Array<{
        tick: number;
        frame: string;
        stateKind: string;
        facing: string;
        stationary: boolean;
      }> = [];
      let firstWorkTick: number | null = null;

      for (let t = 0; t <= c.maxTicks; t += 1) {
        const v1 = sim.villagers.find((v) => v.id === 'villager-1')!;
        const ctx = deriveVillager1MotionContext(sim, v1);
        const out = anim.step({
          worldPos: gridToWorld(v1.villager.position),
          facing: v1.villager.facing,
          isStationary: ctx.isStationary,
          deltaMs: SIMULATION_TICK_MS,
          reducedMotion: false,
          documentHidden: false,
          upcomingCorner: ctx.upcomingCorner,
          anticLeadInRemainingMs: ctx.anticLeadInRemainingMs,
          remainingWestWorkApproachWorldPx: ctx.remainingWestWorkApproachWorldPx,
        });
        if (firstWorkTick === null && ctx.isStationary) {
          firstWorkTick = t;
        }
        if (t >= c.expectedWorkTick - 16 && t <= c.expectedWorkTick + 12) {
          windowFrames.push({
            tick: t,
            frame: out.frameName,
            stateKind: out.stateKind,
            facing: v1.villager.facing,
            stationary: ctx.isStationary,
          });
        }
        sim = advanceVillageTicks(sim, 1, map);
      }

      expect(firstWorkTick, `${c.label} firstWorkTick`).toBe(c.expectedWorkTick);
      const turnFrames = windowFrames.filter((f) => f.stateKind === 'turning');
      expect(turnFrames.length, `${c.label} should emit intermediate turn frames`).toBeGreaterThan(0);
      expect(
        turnFrames.some((f) => f.frame.startsWith('turn_se_ne_')),
        `${c.label} should use east->north turn poses`,
      ).toBe(true);
      // After bounded settling window, holds stable work-facing idle pose without replaying
      const settled = windowFrames.slice(-3);
      for (const s of settled) {
        expect(s.stateKind, `${c.label} settled tick ${s.tick}`).toBe('idle');
        expect(s.frame, `${c.label} settled frame tick ${s.tick}`).toBe('rear_ne_idle');
      }
    }
  });

  it('handles same-facing arrival, west-facing stop, construction arrival, mid-approach reassignment, multi-tick crossing, reduced motion, and non-replaying repeat work', () => {
    const map = createSampleMap();

    // 1. Same-facing arrival (east -> east) skips turning
    const same = new Villager1Animator();
    same.step({ worldPos: { x: 0, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    same.step({ worldPos: { x: 10, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const sameArr = same.step({ worldPos: { x: 20, y: 0 }, facing: 'east', isStationary: true, deltaMs: 20, reducedMotion: false, documentHidden: false });
    expect(sameArr.stateKind).toBe('idle');
    expect(sameArr.frameName).toBe('front_idle');

    // 2. Multi-tick update crossing directly from moving east into stationary north work
    const multi = new Villager1Animator();
    multi.step({ worldPos: { x: 0, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    multi.step({ worldPos: { x: 10, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const crossed = multi.step({ worldPos: { x: 22, y: 0 }, facing: 'north', isStationary: true, deltaMs: 60, reducedMotion: false, documentHidden: false });
    expect(crossed.stateKind).toBe('turning');
    expect(crossed.frameName.startsWith('turn_se_ne_')).toBe(true);
    let settled = crossed;
    for (let i = 0; i < 15; i += 1) {
      settled = multi.step({ worldPos: { x: 22, y: 0 }, facing: 'north', isStationary: true, deltaMs: 20, reducedMotion: false, documentHidden: false });
    }
    expect(settled.stateKind).toBe('idle');
    expect(settled.frameName).toBe('rear_ne_idle');

    // 3. Reduced motion snaps directly to work-facing idle
    const red = new Villager1Animator();
    red.step({ worldPos: { x: 0, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: true, documentHidden: false });
    const redArr = red.step({ worldPos: { x: 10, y: 0 }, facing: 'north', isStationary: true, deltaMs: 20, reducedMotion: true, documentHidden: false });
    expect(redArr.stateKind).toBe('reduced-motion');
    expect(redArr.frameName).toBe('rear_ne_idle');

    // 4. Waiting at repeating water job does NOT replay arrival turn
    let sim = assignGatherWaterTask(map, createVillageSimulation(map), 'villager-1').state;
    const repeatAnim = new Villager1Animator();
    let seenIdleAfterArrival = false;
    let replayedTurn = false;
    for (let t = 0; t <= 400; t += 1) {
      const v1 = sim.villagers.find((v) => v.id === 'villager-1')!;
      const ctx = deriveVillager1MotionContext(sim, v1);
      const out = repeatAnim.step({
        worldPos: gridToWorld(v1.villager.position),
        facing: v1.villager.facing,
        isStationary: ctx.isStationary,
        deltaMs: SIMULATION_TICK_MS,
        reducedMotion: false,
        documentHidden: false,
        upcomingCorner: ctx.upcomingCorner,
        anticLeadInRemainingMs: ctx.anticLeadInRemainingMs,
        remainingWestWorkApproachWorldPx: ctx.remainingWestWorkApproachWorldPx,
      });
      if (ctx.isStationary && out.stateKind === 'idle') {
        seenIdleAfterArrival = true;
      } else if (seenIdleAfterArrival && ctx.isStationary && out.stateKind === 'turning') {
        replayedTurn = true;
      }
      sim = advanceVillageTicks(sim, 1, map);
    }
    expect(seenIdleAfterArrival).toBe(true);
    expect(replayedTurn).toBe(false);

    // 5. Construction approach with work-facing context stays valid and cancels cleanly on stop
    let buildSim = createVillageSimulation(map, { initialStone: 6 });
    const placed = placeVillageBuildingAt(map, buildSim, { col: 10, row: 8 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    buildSim = assignConstructBuildingTask(map, placed.state, 'villager-1', placed.building.id).state;
    const buildAnim = new Villager1Animator();
    for (let t = 0; t < 200; t += 1) {
      const v1 = buildSim.villagers.find((v) => v.id === 'villager-1')!;
      const ctx = deriveVillager1MotionContext(buildSim, v1);
      buildAnim.step({
        worldPos: gridToWorld(v1.villager.position),
        facing: v1.villager.facing,
        isStationary: ctx.isStationary,
        deltaMs: SIMULATION_TICK_MS,
        reducedMotion: false,
        documentHidden: false,
        upcomingCorner: ctx.upcomingCorner,
        anticLeadInRemainingMs: ctx.anticLeadInRemainingMs,
        remainingWestWorkApproachWorldPx: ctx.remainingWestWorkApproachWorldPx,
      });
      buildSim = advanceVillageTicks(buildSim, 1, map);
    }
    buildSim = stopVillagerTask(buildSim, 'villager-1', map).state;
    const stoppedV1 = buildSim.villagers.find((v) => v.id === 'villager-1')!;
    const stoppedCtx = deriveVillager1MotionContext(buildSim, stoppedV1);
    const afterStop = buildAnim.step({
      worldPos: gridToWorld(stoppedV1.villager.position),
      facing: stoppedV1.villager.facing,
      isStationary: stoppedCtx.isStationary,
      deltaMs: SIMULATION_TICK_MS,
      reducedMotion: false,
      documentHidden: false,
      upcomingCorner: stoppedCtx.upcomingCorner,
      anticLeadInRemainingMs: stoppedCtx.anticLeadInRemainingMs,
      remainingWestWorkApproachWorldPx: stoppedCtx.remainingWestWorkApproachWorldPx,
    });
    expect(afterStop.frameName.length).toBeGreaterThan(0);

    // 6. West-facing work approach preserves rear_nw_stop -> rear_nw_settle -> rear_nw_idle
    const westAnim = new Villager1Animator();
    westAnim.step({ worldPos: { x: 0, y: 0 }, facing: 'west', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const wStop = westAnim.step({
      worldPos: { x: 6, y: 0 },
      facing: 'west',
      isStationary: false,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
      remainingWestWorkApproachWorldPx: 14,
    });
    expect(wStop.frameName.startsWith('rear_nw_stop_')).toBe(true);
    const wSettle = westAnim.step({
      worldPos: { x: 20, y: 0 },
      facing: 'west',
      isStationary: true,
      deltaMs: 20,
      reducedMotion: false,
      documentHidden: false,
    });
    expect(wSettle.frameName).toBe('rear_nw_settle_0');
  });

  it('approves only villager-1, villager-4, and villager-7 for the shared walk atlas', () => {
    for (const id of ['villager-1', 'villager-4', 'villager-7']) {
      expect(isWalkAtlasEligibleVillager(id), id).toBe(true);
    }
    for (const id of [
      'villager-2',
      'villager-3',
      'villager-5',
      'villager-6',
      'villager-8',
      'villager-9',
      'villager-10',
      'villager-0',
      'villager-1-extra',
      '',
    ]) {
      expect(isWalkAtlasEligibleVillager(id), id).toBe(false);
    }
  });

  it('does not advance walk, turn, or stop settle state on zero-time refreshes and isolates instances', () => {
    const walker = new Villager1Animator();
    const control = new Villager1Animator();
    let x = 0;

    // Opening step
    walker.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    control.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    x += 4;
    const beforeZero = walker.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const controlOpen = control.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    expect(beforeZero).toEqual(controlOpen);

    // Multiple zero-time refreshes leave state identical
    for (let i = 0; i < 5; i += 1) {
      const refreshed = walker.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 0, reducedMotion: false, documentHidden: false });
      expect(refreshed).toEqual(beforeZero);
    }

    // Interleave an independent animator turning/stopping; walker must still match control
    const other = new Villager1Animator();
    other.step({ worldPos: { x: 0, y: 0 }, facing: 'west', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    other.step({ worldPos: { x: 10, y: 0 }, facing: 'north', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    other.step({ worldPos: { x: 10, y: 0 }, facing: 'west', isStationary: true, deltaMs: 20, reducedMotion: false, documentHidden: false });

    x += 6;
    const afterStep = walker.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const controlAfterStep = control.step({ worldPos: { x, y: 0 }, facing: 'east', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    expect(afterStep).toEqual(controlAfterStep);

    // Zero-time refresh during west stop settle does not advance settle timer
    other.step({ worldPos: { x: 20, y: 0 }, facing: 'west', isStationary: false, deltaMs: 20, reducedMotion: false, documentHidden: false });
    const settleStart = other.step({ worldPos: { x: 20, y: 0 }, facing: 'west', isStationary: true, deltaMs: 20, reducedMotion: false, documentHidden: false });
    for (let i = 0; i < 10; i += 1) {
      const settleHold = other.step({ worldPos: { x: 20, y: 0 }, facing: 'west', isStationary: true, deltaMs: 0, reducedMotion: false, documentHidden: false });
      expect(settleHold).toEqual(settleStart);
    }
  });
});
