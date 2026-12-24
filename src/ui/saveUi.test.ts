import { describe, expect, it, vi } from 'vitest';
import type { MapController } from '../game/mapBridge';
import type { VillageSaveStore } from '../persistence/villageSaveStore';
import {
  serializeVillageSimulation,
  summarizeVillageSave,
} from '../sim/villageSave';
import { createVillageSimulation } from '../sim/waterGathering';
import { createSampleMap } from '../world/sampleMap';
import {
  createInitialSaveUiState,
  deriveSaveUiViewModel,
  inspectStoredVillageSave,
  performLoadVillage,
  performSaveVillage,
} from './saveUi';

describe('saveUi state inspection, save/load flows, and view-model derivation', () => {
  it('inspects empty, unavailable, valid, incompatible, and errored save stores accurately', async () => {
    const map = createSampleMap();

    const unavailableStore: VillageSaveStore = {
      isAvailable: () => false,
      save: async () => ({ ok: false, code: 'storage-unavailable', message: 'Unavailable' }),
      loadRaw: async () => ({ ok: false, code: 'storage-unavailable', message: 'Unavailable' }),
    };
    const unavailableState = await inspectStoredVillageSave(unavailableStore, map);
    expect(unavailableState.availability).toBe('unavailable');
    const unavailableVm = deriveSaveUiViewModel(unavailableState);
    expect(unavailableVm.badgeText).toBe('Storage unavailable');
    expect(unavailableVm.canSave).toBe(false);
    expect(unavailableVm.canLoad).toBe(false);
    expect(unavailableVm.canRetryCheck).toBe(false);

    const emptyStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: null }),
    };
    const emptyState = await inspectStoredVillageSave(emptyStore, map);
    expect(emptyState.availability).toBe('none');
    const emptyVm = deriveSaveUiViewModel(emptyState);
    expect(emptyVm.badgeIcon).toBe('○');
    expect(emptyVm.badgeText).toBe('No local save');
    expect(emptyVm.canSave).toBe(true);
    expect(emptyVm.canLoad).toBe(false);
    expect(emptyVm.canRetryCheck).toBe(false);

    const validRecord = serializeVillageSimulation(
      map,
      createVillageSimulation(map, { initialWater: 3, initialStone: 2 }),
      '2026-12-13T18:00:00.000Z',
    );
    const validStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: validRecord }),
    };
    const validState = await inspectStoredVillageSave(validStore, map);
    expect(validState.availability).toBe('available');
    expect(validState.summary?.water).toBe(3);
    const validVm = deriveSaveUiViewModel(validState);
    expect(validVm.badgeIcon).toBe('✓');
    expect(validVm.badgeText).toBe('Save available');
    expect(validVm.summaryText).toContain(
      'Day 1 (Morning) · Water: 3 · Stone: 2 · Food: 0 · In progress: 0 · Built: 0 · Guide: Active',
    );
    expect(validVm.canSave).toBe(true);
    expect(validVm.canLoad).toBe(true);
    expect(validVm.canRetryCheck).toBe(false);

    // Schema v1 saves migrate cleanly during storage inspection with Food initialized to 0, Day 1 (Morning), and Guide: Active
    const legacyVillagers = validRecord.villagers.map(
      ({ workSubTick: _sub, homeCell: _home, ...rest }) => {
        void _sub;
        void _home;
        return rest;
      },
    );
    const legacyV1Record = {
      ...validRecord,
      schemaVersion: 1,
      resources: { water: 4, stone: 1 },
      villagers: legacyVillagers,
    };
    delete (legacyV1Record as { completedFoodTasks?: unknown }).completedFoodTasks;
    delete (legacyV1Record as { dayCycle?: unknown }).dayCycle;
    delete (legacyV1Record as { firstChapter?: unknown }).firstChapter;
    delete (legacyV1Record as { nextCompletedSequence?: unknown }).nextCompletedSequence;
    delete (legacyV1Record as { arrivedFamilies?: unknown }).arrivedFamilies;
    delete (legacyV1Record as { fieldStates?: unknown }).fieldStates;
    delete (legacyV1Record as { secondChapter?: unknown }).secondChapter;
    const v1Store: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: legacyV1Record }),
    };
    const migratedState = await inspectStoredVillageSave(v1Store, map);
    expect(migratedState.availability).toBe('available');
    expect(migratedState.summary?.water).toBe(4);
    expect(migratedState.summary?.stone).toBe(1);
    expect(migratedState.summary?.food).toBe(0);
    expect(migratedState.summary?.day).toBe(1);
    expect(migratedState.summary?.dayPhase).toBe('morning');
    expect(migratedState.summary?.chapterMode).toBe('active');
    expect(deriveSaveUiViewModel(migratedState).summaryText).toContain(
      'Day 1 (Morning) · Water: 4 · Stone: 1 · Food: 0',
    );

    // Schema v2 saves migrate cleanly during storage inspection preserving Food and defaulting to Day 1 (Morning)
    const legacyV2Record = {
      ...validRecord,
      schemaVersion: 2,
      resources: { water: 2, stone: 3, food: 5 },
      villagers: legacyVillagers,
    };
    delete (legacyV2Record as { dayCycle?: unknown }).dayCycle;
    delete (legacyV2Record as { firstChapter?: unknown }).firstChapter;
    delete (legacyV2Record as { nextCompletedSequence?: unknown }).nextCompletedSequence;
    delete (legacyV2Record as { arrivedFamilies?: unknown }).arrivedFamilies;
    delete (legacyV2Record as { fieldStates?: unknown }).fieldStates;
    delete (legacyV2Record as { secondChapter?: unknown }).secondChapter;
    const v2Store: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: legacyV2Record }),
    };
    const migratedV2State = await inspectStoredVillageSave(v2Store, map);
    expect(migratedV2State.availability).toBe('available');
    expect(migratedV2State.summary?.food).toBe(5);
    expect(migratedV2State.summary?.day).toBe(1);
    expect(migratedV2State.summary?.dayPhase).toBe('morning');
    expect(migratedV2State.summary?.chapterMode).toBe('active');

    // Schema v3 saves migrate cleanly during storage inspection preserving dayCycle and deriving chapterMode
    const legacyDayCycle = {
      day: validRecord.dayCycle.day,
      tickInDay: validRecord.dayCycle.tickInDay,
      ticksPerDay: validRecord.dayCycle.ticksPerDay,
      lastUpkeep: null,
    };
    const legacyV3Record = {
      ...validRecord,
      schemaVersion: 3,
      resources: { water: 2, stone: 3, food: 5 },
      dayCycle: legacyDayCycle,
      villagers: legacyVillagers,
    };
    delete (legacyV3Record as { firstChapter?: unknown }).firstChapter;
    delete (legacyV3Record as { nextCompletedSequence?: unknown }).nextCompletedSequence;
    delete (legacyV3Record as { arrivedFamilies?: unknown }).arrivedFamilies;
    delete (legacyV3Record as { fieldStates?: unknown }).fieldStates;
    delete (legacyV3Record as { secondChapter?: unknown }).secondChapter;
    const v3Store: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: legacyV3Record }),
    };
    const migratedV3State = await inspectStoredVillageSave(v3Store, map);
    expect(migratedV3State.availability).toBe('available');
    expect(migratedV3State.summary?.food).toBe(5);
    expect(migratedV3State.summary?.chapterMode).toBe('active');

    // Schema v4 saves migrate cleanly during storage inspection preserving chapterMode
    const legacyV4Record = {
      ...validRecord,
      schemaVersion: 4,
      dayCycle: legacyDayCycle,
      villagers: legacyVillagers,
      firstChapter: {
        mode: 'skipped' as const,
        villagerSelected: true,
        completedOnDay: null,
      },
    };
    delete (legacyV4Record as { nextCompletedSequence?: unknown }).nextCompletedSequence;
    delete (legacyV4Record as { arrivedFamilies?: unknown }).arrivedFamilies;
    delete (legacyV4Record as { fieldStates?: unknown }).fieldStates;
    delete (legacyV4Record as { secondChapter?: unknown }).secondChapter;
    const v4Store: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: legacyV4Record }),
    };
    const migratedV4State = await inspectStoredVillageSave(v4Store, map);
    expect(migratedV4State.availability).toBe('available');
    expect(migratedV4State.summary?.schemaVersion).toBe(7);
    expect(migratedV4State.summary?.chapterMode).toBe('skipped');

    const invalidStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({ ok: true, value: { schemaVersion: 99 } }),
    };
    const invalidState = await inspectStoredVillageSave(invalidStore, map);
    expect(invalidState.availability).toBe('invalid');
    expect(invalidState.summary).toBeNull();
    const invalidVm = deriveSaveUiViewModel(invalidState);
    expect(invalidVm.badgeText).toBe('Incompatible save');
    expect(invalidVm.canSave).toBe(true);
    expect(invalidVm.canLoad).toBe(false);
    expect(invalidVm.canRetryCheck).toBe(false);

    const errorStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () => ({
        ok: false,
        code: 'read-failed',
        message: 'Could not read storage.',
      }),
    };
    const errorState = await inspectStoredVillageSave(errorStore, map);
    expect(errorState.availability).toBe('error');
    expect(errorState.summary).toBeNull();
    const errorVm = deriveSaveUiViewModel(errorState);
    expect(errorVm.badgeText).toBe('Storage error');
    expect(errorVm.summaryText).toMatch(/Retry storage check/i);
    expect(errorVm.canSave).toBe(true);
    expect(errorVm.canLoad).toBe(false);
    expect(errorVm.canRetryCheck).toBe(true);
  });

  it('coordinates save and load actions, preserving session state on storage or validation failures', async () => {
    const map = createSampleMap();
    const record = serializeVillageSimulation(
      map,
      createVillageSimulation(map, { initialWater: 5, initialStone: 4 }),
      '2026-12-13T18:05:00.000Z',
    );
    const summary = summarizeVillageSave(record);

    let stored: unknown = null;
    const store: VillageSaveStore = {
      isAvailable: () => true,
      save: async (next) => {
        stored = next;
        return { ok: true, value: undefined };
      },
      loadRaw: async () => ({ ok: true, value: stored }),
    };

    const controller: Pick<MapController, 'exportSave' | 'loadSave'> = {
      exportSave: () => record,
      loadSave: vi.fn((raw: unknown) => {
        if (raw === record) {
          return {
            ok: true,
            message: 'Loaded saved village (Water: 5, Stone: 4, In progress: 0, Built: 0).',
            summary,
          };
        }
        return {
          ok: false,
          message: 'Saved village data uses an unsupported save format.',
          summary: null,
        };
      }),
    };

    const initial = createInitialSaveUiState();
    const savedState = await performSaveVillage(store, controller, initial);
    expect(savedState.availability).toBe('available');
    expect(savedState.feedbackTone).toBe('success');
    expect(savedState.summary).toEqual(summary);

    const loadedState = await performLoadVillage(store, controller);
    expect(loadedState.availability).toBe('available');
    expect(loadedState.feedbackTone).toBe('success');
    expect(loadedState.statusMessage).toContain('Water: 5');

    // Write failure preserves existing summary
    const failingWriteStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({
        ok: false,
        code: 'quota-exceeded',
        message: 'Browser storage quota was exceeded.',
      }),
      loadRaw: async () => ({ ok: true, value: record }),
    };
    const failedSave = await performSaveVillage(failingWriteStore, controller, savedState);
    expect(failedSave.availability).toBe('available');
    expect(failedSave.feedbackTone).toBe('error');
    expect(failedSave.summary).toEqual(summary);
    expect(failedSave.statusMessage).toMatch(/quota/i);

    // Invalid payload on load sets invalid availability and disables loading
    stored = { schemaVersion: 999 };
    const invalidLoad = await performLoadVillage(store, controller);
    expect(invalidLoad.availability).toBe('invalid');
    expect(invalidLoad.summary).toBeNull();
    expect(invalidLoad.feedbackTone).toBe('error');
    expect(invalidLoad.statusMessage).toMatch(/unsupported save format/i);
    expect(deriveSaveUiViewModel(invalidLoad).canLoad).toBe(false);

    // Empty slot on load disables loading
    stored = null;
    const emptyLoad = await performLoadVillage(store, controller);
    expect(emptyLoad.availability).toBe('none');
    expect(emptyLoad.summary).toBeNull();
    expect(emptyLoad.feedbackTone).toBe('error');
    expect(emptyLoad.statusMessage).toMatch(/No saved village/i);
    expect(deriveSaveUiViewModel(emptyLoad).canLoad).toBe(false);
  });

  it('keeps Load saved village disabled after failed saves without a valid save and recovers via storage-check retry', async () => {
    const map = createSampleMap();
    const record = serializeVillageSimulation(
      map,
      createVillageSimulation(map, { initialWater: 2, initialStone: 6 }),
      '2026-12-13T18:20:00.000Z',
    );
    const summary = summarizeVillageSave(record);

    const failingWriteStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({
        ok: false,
        code: 'write-failed',
        message: 'Could not write save.',
      }),
      loadRaw: async () => ({ ok: true, value: null }),
    };

    const controller: Pick<MapController, 'exportSave' | 'loadSave'> = {
      exportSave: () => record,
      loadSave: () => ({
        ok: true,
        message: 'Loaded saved village.',
        summary,
      }),
    };

    const noSaveState = await inspectStoredVillageSave(failingWriteStore, map);
    expect(noSaveState.availability).toBe('none');
    expect(deriveSaveUiViewModel(noSaveState).canLoad).toBe(false);

    const failedSaveFromEmpty = await performSaveVillage(
      failingWriteStore,
      controller,
      noSaveState,
    );
    expect(failedSaveFromEmpty.availability).toBe('none');
    expect(failedSaveFromEmpty.summary).toBeNull();
    expect(failedSaveFromEmpty.feedbackTone).toBe('error');
    expect(deriveSaveUiViewModel(failedSaveFromEmpty).canLoad).toBe(false);

    const invalidExistingState = {
      availability: 'invalid' as const,
      busy: 'idle' as const,
      summary: null,
      statusMessage: 'Invalid save.',
      feedbackTone: 'error' as const,
    };
    const failedSaveFromInvalid = await performSaveVillage(
      failingWriteStore,
      controller,
      invalidExistingState,
    );
    expect(failedSaveFromInvalid.availability).toBe('invalid');
    expect(failedSaveFromInvalid.summary).toBeNull();
    expect(deriveSaveUiViewModel(failedSaveFromInvalid).canLoad).toBe(false);

    // Storage read error keeps loading disabled and exposes Retry storage check, then recovers
    let readFailing = true;
    const flakyStore: VillageSaveStore = {
      isAvailable: () => true,
      save: async () => ({ ok: true, value: undefined }),
      loadRaw: async () =>
        readFailing
          ? { ok: false, code: 'read-failed', message: 'Temporary read error.' }
          : { ok: true, value: record },
    };

    const initialError = await inspectStoredVillageSave(flakyStore, map);
    expect(initialError.availability).toBe('error');
    const initialErrorVm = deriveSaveUiViewModel(initialError);
    expect(initialErrorVm.canLoad).toBe(false);
    expect(initialErrorVm.canRetryCheck).toBe(true);

    readFailing = false;
    const retried = await inspectStoredVillageSave(flakyStore, map);
    expect(retried.availability).toBe('available');
    expect(retried.summary).toEqual(summary);
    const retriedVm = deriveSaveUiViewModel(retried);
    expect(retriedVm.canLoad).toBe(true);
    expect(retriedVm.canRetryCheck).toBe(false);

    // Read error during load clears summary and disables Load saved village in favor of retry
    readFailing = true;
    const loadError = await performLoadVillage(flakyStore, controller);
    expect(loadError.availability).toBe('error');
    expect(loadError.summary).toBeNull();
    expect(loadError.feedbackTone).toBe('error');
    const loadErrorVm = deriveSaveUiViewModel(loadError);
    expect(loadErrorVm.canLoad).toBe(false);
    expect(loadErrorVm.canRetryCheck).toBe(true);
  });
});

