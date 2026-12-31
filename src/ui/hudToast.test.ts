import { describe, expect, it } from 'vitest';
import type { MapSnapshot } from '../game/mapBridge';
import {
  deriveResourceCollectionToast,
  formatVisualToastMessage,
} from './hudToast';

function makeSnapshot(overrides: Partial<MapSnapshot> = {}): MapSnapshot {
  return {
    sessionRevision: 0,
    waterCount: 0,
    completedWaterTasks: 0,
    stoneCount: 0,
    completedStoneTasks: 0,
    foodCount: 0,
    completedFoodTasks: 0,
    foodHarvestYield: 2,
    completedBuildingCount: 0,
    ...overrides,
  } as MapSnapshot;
}

describe('hudToast — concise routine collection feedback', () => {
  it('formats routine collection completions with actual deltas', () => {
    const base = makeSnapshot({ waterCount: 3, completedWaterTasks: 3, stoneCount: 1, completedStoneTasks: 1, foodCount: 2, completedFoodTasks: 1 });

    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, waterCount: 4, completedWaterTasks: 4 }),
      ),
    ).toBe('+1 Water');

    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, stoneCount: 2, completedStoneTasks: 2 }),
      ),
    ).toBe('+1 Stone');

    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, foodCount: 4, completedFoodTasks: 2 }),
      ),
    ).toBe('+2 Food');

    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({
          ...base,
          waterCount: 4,
          completedWaterTasks: 4,
          foodCount: 4,
          completedFoodTasks: 2,
        }),
      ),
    ).toBe('+1 Water · +2 Food');

    // Suppresses on session reset (load save) or building completion
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, sessionRevision: 1, waterCount: 10, completedWaterTasks: 10 }),
      ),
    ).toBeNull();
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, completedBuildingCount: 1, stoneCount: 2, completedStoneTasks: 2 }),
      ),
    ).toBeNull();
  });

  it('derives gathered water and stone from completed task deltas rather than net inventory', () => {
    const base = makeSnapshot({
      waterCount: 5,
      completedWaterTasks: 5,
      stoneCount: 4,
      completedStoneTasks: 4,
      foodCount: 2,
      completedFoodTasks: 1,
    });

    // Multiple simultaneous water collections
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, waterCount: 7, completedWaterTasks: 7 }),
      ),
    ).toBe('+2 Water');

    // Water collection coinciding with consumption (e.g. +1 gathered, -3 dawn drinking => net -2)
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, waterCount: 3, completedWaterTasks: 6 }),
      ),
    ).toBe('+1 Water');

    // Water collection coinciding with cistern production (+1 gathered, +6 cistern => net +7)
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, waterCount: 12, completedWaterTasks: 6 }),
      ),
    ).toBe('+1 Water');

    // Stone collection coinciding with resource spending (+1 gathered, -3 construction => net -2)
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({ ...base, stoneCount: 2, completedStoneTasks: 5 }),
      ),
    ).toBe('+1 Stone');

    // Combined resource collections coinciding with consumption/spending/cistern bonus
    expect(
      deriveResourceCollectionToast(
        base,
        makeSnapshot({
          ...base,
          waterCount: 9, // +2 gathered + 6 cistern - 4 consumed
          completedWaterTasks: 7,
          stoneCount: 2, // +1 gathered - 3 spent
          completedStoneTasks: 5,
          foodCount: 1, // +2 harvested - 3 consumed
          completedFoodTasks: 2,
        }),
      ),
    ).toBe('+2 Water · +1 Stone · +2 Food');
  });

  it('suppresses repetitive routine walking/arrival messages while preserving important alerts', () => {
    expect(
      formatVisualToastMessage('Villager 1 is walking to the village well (Col 6, Row 7) to gather water.'),
    ).toBeNull();
    expect(
      formatVisualToastMessage('Villager 1 reached the well and is gathering water.'),
    ).toBeNull();
    expect(
      formatVisualToastMessage('Water gathered! Water count is now 2. Villager 1 continues gathering water.'),
    ).toBeNull();
    expect(formatVisualToastMessage('Villager 1 stopped working and is returning to idle.')).toBeNull();

    // Preserves errors, shortages, completions, family arrivals, chapter progress, and saves
    expect(formatVisualToastMessage('Construction complete! Highland House #1 is finished.')).toBe(
      'Construction complete! Highland House #1 is finished.',
    );
    // Suppresses duplicate pre-dawn warning toast because the persistent dawn-warning overlay already shows it
    expect(formatVisualToastMessage('Dawn warning: Day 2 will be short by 3 food. Assign Tend plot (F).')).toBeNull();
    // Preserves actual settled dawn shortages, completions, chapter progress, errors, and saves
    expect(formatVisualToastMessage('Day 2 started (Morning). Short by 3 food. Villagers are tired.')).toBe(
      'Day 2 started (Morning). Short by 3 food. Villagers are tired.',
    );
    expect(formatVisualToastMessage('Completed: Gather water from the well. Next goal (3 of 7): Gather 3 stone for building.')).toBe(
      'Completed: Gather water from the well. Next goal (3 of 7): Gather 3 stone for building.',
    );
    expect(formatVisualToastMessage('Saved village locally.')).toBe('Saved village locally.');
    expect(formatVisualToastMessage('Not enough stone to place Highland House.')).toBe(
      'Not enough stone to place Highland House.',
    );
  });
});
