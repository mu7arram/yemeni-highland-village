import { describe, expect, it } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import { GROWING_FIELD_KIND, RAIN_CISTERN_KIND } from './buildingPlacement';
import {
  advanceVillageTicks,
  assignConstructBuildingTask,
  assignGatherWaterTask,
  assignTendPlotTask,
  createVillageSimulation,
  deriveSecondChapterProgress,
  placeVillageBuildingAt,
  resumeSecondChapter,
  skipSecondChapter,
  stopVillagerTask,
} from './waterGathering';
import { serializeVillageSimulation, validateAndHydrateVillageSave } from './villageSave';

describe('Part 4: second chapter ("A growing village")', () => {
  it('stays locked until goal 7 completes, tracks all 3 goals, supports skip/resume, and round-trips through Save v7', () => {
    const map = createSampleMap();
    let sim = createVillageSimulation(map, {
      initialStone: 20,
      initialFood: 20,
      initialWater: 20,
      ticksPerCell: 1,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 400,
    });

    expect(sim.secondChapter.mode).toBe('locked');

    // Complete Chapter 1 goals 1-6 on Day 1
    sim = assignGatherWaterTask(map, sim, 'villager-1').state;
    sim = assignTendPlotTask(map, sim, 'villager-3').state;
    sim = advanceVillageTicks(sim, 30, map);
    sim = stopVillagerTask(sim, 'villager-1', map).state;
    sim = stopVillagerTask(sim, 'villager-3', map).state;

    const h1 = placeVillageBuildingAt(map, sim, { col: 10, row: 8 });
    expect(h1.ok).toBe(true);
    if (!h1.ok) return;
    sim = h1.state;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', h1.building.id).state;
    sim = advanceVillageTicks(sim, 30, map);
    sim = stopVillagerTask(sim, 'villager-2', map).state;

    expect(sim.firstChapter.mode).toBe('active');
    expect(sim.secondChapter.mode).toBe('locked');

    // Cross Day 1 -> Day 2 dawn: Goal 7 completes AND family 1 arrives!
    sim = { ...sim, resources: { ...sim.resources, food: 30, water: 30 } };
    sim = advanceVillageTicks(sim, 400 - sim.dayCycle.tickInDay, map);
    expect(sim.firstChapter.mode).toBe('completed');
    expect(sim.secondChapter.mode).toBe('active');
    expect(sim.villagers).toHaveLength(5);

    const afterUnlock = deriveSecondChapterProgress(sim);
    expect(afterUnlock.steps[0].id).toBe('welcome-first-family');
    expect(afterUnlock.steps[0].completed).toBe(true);
    expect(afterUnlock.steps[1].completed).toBe(false);
    expect(afterUnlock.activeStepId).toBe('finish-second-field');

    // Skip and resume preserve progress cleanly
    const skipped = skipSecondChapter(sim);
    expect(skipped.secondChapter.mode).toBe('skipped');
    const resumed = resumeSecondChapter(skipped);
    expect(resumed.secondChapter.mode).toBe('active');
    sim = resumed;

    // Build second field (Growing Field)
    const f2 = placeVillageBuildingAt(map, sim, { col: 10, row: 13 }, GROWING_FIELD_KIND);
    expect(f2.ok).toBe(true);
    if (!f2.ok) return;
    sim = f2.state;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', f2.building.id).state;
    sim = advanceVillageTicks(sim, 140, map);
    sim = stopVillagerTask(sim, 'villager-2', map).state;

    const afterField = deriveSecondChapterProgress(sim);
    expect(afterField.steps[1].completed).toBe(true);
    expect(afterField.activeStepId).toBe('reach-nine-and-sustain');

    // Build 2 more houses + cistern and reach 9 villagers with 1 good dawn feeding all 9
    const h2 = placeVillageBuildingAt(map, sim, { col: 0, row: 0 });
    const h3 = placeVillageBuildingAt(map, h2.state, { col: 9, row: 0 });
    const cistern = placeVillageBuildingAt(map, h3.state, { col: 5, row: 9 }, RAIN_CISTERN_KIND);
    expect(h2.ok && h3.ok && cistern.ok).toBe(true);
    if (!h2.ok || !h3.ok || !cistern.ok) return;
    sim = cistern.state;
    sim = assignConstructBuildingTask(map, sim, 'villager-1', h2.building.id).state;
    sim = assignConstructBuildingTask(map, sim, 'villager-2', h3.building.id).state;
    sim = assignConstructBuildingTask(map, sim, 'villager-3', cistern.building.id).state;
    sim = advanceVillageTicks(sim, 150, map);

    // 2 more good dawns bring 7 then 9 villagers
    for (let i = 0; i < 2; i += 1) {
      sim = { ...sim, resources: { ...sim.resources, food: 30, water: 30 } };
      sim = advanceVillageTicks(sim, sim.dayCycle.ticksPerDay - sim.dayCycle.tickInDay, map);
    }
    expect(sim.villagers).toHaveLength(9);
    // Goal 3 isn't done yet because the dawn that brought 9 only fed 7!
    expect(sim.secondChapter.mode).toBe('active');
    expect(sim.secondChapter.sustainedNineAtDawn).toBe(false);

    // Next good dawn feeds & waters all 9 -> second chapter completes!
    sim = { ...sim, resources: { ...sim.resources, food: 20, water: 20 } };
    sim = advanceVillageTicks(sim, sim.dayCycle.ticksPerDay, map);
    expect(sim.secondChapter.mode).toBe('completed');
    expect(sim.secondChapter.sustainedNineAtDawn).toBe(true);
    expect(sim.dayCycle.lastUpkeep?.villagersFed).toBe(9);

    // Save v7 round-trip preserves secondChapter accurately
    const saved = JSON.parse(
      JSON.stringify(serializeVillageSimulation(map, sim, '2026-12-24T09:00:00.000Z')),
    ) as unknown;
    const loaded = validateAndHydrateVillageSave(map, saved, {
      ticksPerCell: 1,
      workTicksRequired: 2,
      stoneWorkTicksRequired: 2,
      foodWorkTicksRequired: 2,
      constructionWorkTicksRequired: 2,
      ticksPerDay: 400,
    });
    expect(loaded.ok, loaded.ok ? '' : loaded.message).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.secondChapter).toEqual(sim.secondChapter);
  });
});
