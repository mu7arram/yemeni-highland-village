import type { MapController } from '../game/mapBridge';
import type { VillageSaveStore } from '../persistence/villageSaveStore';
import {
  summarizeVillageSave,
  validateAndHydrateVillageSave,
  type VillageSaveSummary,
} from '../sim/villageSave';
import type { SampleMap } from '../world/sampleMap';
import { formatDayPhaseLabel } from './dayCycleUi';
import { formatChapterModeLabel } from './firstChapterUi';

export type SaveAvailability =
  | 'checking'
  | 'unavailable'
  | 'none'
  | 'available'
  | 'invalid'
  | 'error';

export type SaveBusyOperation = 'idle' | 'checking' | 'saving' | 'loading';

export type SaveFeedbackTone = 'neutral' | 'success' | 'error';

export interface SaveUiState {
  readonly availability: SaveAvailability;
  readonly busy: SaveBusyOperation;
  readonly summary: VillageSaveSummary | null;
  readonly statusMessage: string;
  readonly feedbackTone: SaveFeedbackTone;
}

export interface SaveUiViewModel {
  readonly badgeTone: 'walkable' | 'inactive' | 'warning' | 'blocked';
  readonly badgeIcon: '✓' | '○' | '!' | '…';
  readonly badgeText:
    | 'Save available'
    | 'No local save'
    | 'Checking save'
    | 'Incompatible save'
    | 'Storage error'
    | 'Storage unavailable';
  readonly summaryText: string;
  readonly canSave: boolean;
  readonly canLoad: boolean;
  readonly canRetryCheck: boolean;
  readonly feedbackTone: SaveFeedbackTone;
}

/** Creates the initial local-save UI state prior to storage inspection. */
export function createInitialSaveUiState(): SaveUiState {
  return {
    availability: 'checking',
    busy: 'checking',
    summary: null,
    statusMessage: 'Checking local browser save storage…',
    feedbackTone: 'neutral',
  };
}

/** Formats an ISO timestamp into a concise readable date-time string. */
export function formatSaveTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  } catch {
    return parsed.toISOString();
  }
}

/** Inspects IndexedDB on startup to report whether a valid local village save exists. */
export async function inspectStoredVillageSave(
  store: VillageSaveStore,
  map: SampleMap,
): Promise<SaveUiState> {
  if (!store.isAvailable()) {
    return {
      availability: 'unavailable',
      busy: 'idle',
      summary: null,
      statusMessage:
        'Local browser storage (IndexedDB) is unavailable in this browser context. You can still play this session.',
      feedbackTone: 'error',
    };
  }

  const rawResult = await store.loadRaw();
  if (!rawResult.ok) {
    return {
      availability: rawResult.code === 'storage-unavailable' ? 'unavailable' : 'error',
      busy: 'idle',
      summary: null,
      statusMessage: rawResult.message,
      feedbackTone: 'error',
    };
  }

  if (rawResult.value === null) {
    return {
      availability: 'none',
      busy: 'idle',
      summary: null,
      statusMessage:
        'No saved village found in this browser yet. Save your village to restore it after refreshing.',
      feedbackTone: 'neutral',
    };
  }

  const parsed = validateAndHydrateVillageSave(map, rawResult.value);
  if (!parsed.ok) {
    return {
      availability: 'invalid',
      busy: 'idle',
      summary: null,
      statusMessage: parsed.message,
      feedbackTone: 'error',
    };
  }

  const summary = summarizeVillageSave(parsed.save);
  return {
    availability: 'available',
    busy: 'idle',
    summary,
    statusMessage:
      'Saved village found in this browser. Use Load saved village to restore it.',
    feedbackTone: 'neutral',
  };
}

/** Serializes the active village simulation and persists it to local storage. */
export async function performSaveVillage(
  store: VillageSaveStore,
  controller: Pick<MapController, 'exportSave'>,
  prevState: SaveUiState,
): Promise<SaveUiState> {
  if (!store.isAvailable()) {
    return {
      availability: 'unavailable',
      busy: 'idle',
      summary: null,
      statusMessage:
        'Local browser storage (IndexedDB) is unavailable in this browser context. Your current session remains usable.',
      feedbackTone: 'error',
    };
  }

  const record = controller.exportSave();
  const writeResult = await store.save(record);
  if (!writeResult.ok) {
    let nextAvailability: SaveAvailability;
    let nextSummary: VillageSaveSummary | null = null;
    if (writeResult.code === 'storage-unavailable') {
      nextAvailability = 'unavailable';
    } else if (prevState.availability === 'available' && prevState.summary !== null) {
      nextAvailability = 'available';
      nextSummary = prevState.summary;
    } else if (prevState.availability === 'invalid') {
      nextAvailability = 'invalid';
    } else if (prevState.availability === 'error') {
      nextAvailability = 'error';
    } else {
      nextAvailability = 'none';
    }

    return {
      availability: nextAvailability,
      busy: 'idle',
      summary: nextSummary,
      statusMessage: writeResult.message,
      feedbackTone: 'error',
    };
  }

  const summary = summarizeVillageSave(record);
  return {
    availability: 'available',
    busy: 'idle',
    summary,
    statusMessage: `Saved village locally (${formatSaveTimestamp(summary.savedAt)}).`,
    feedbackTone: 'success',
  };
}

/** Reads the local save from storage, validates it, and restores the active scene when valid. */
export async function performLoadVillage(
  store: VillageSaveStore,
  controller: Pick<MapController, 'loadSave'>,
): Promise<SaveUiState> {
  if (!store.isAvailable()) {
    return {
      availability: 'unavailable',
      busy: 'idle',
      summary: null,
      statusMessage:
        'Local browser storage (IndexedDB) is unavailable in this browser context. Your current session remains usable.',
      feedbackTone: 'error',
    };
  }

  const rawResult = await store.loadRaw();
  if (!rawResult.ok) {
    return {
      availability: rawResult.code === 'storage-unavailable' ? 'unavailable' : 'error',
      busy: 'idle',
      summary: null,
      statusMessage: rawResult.message,
      feedbackTone: 'error',
    };
  }

  if (rawResult.value === null) {
    return {
      availability: 'none',
      busy: 'idle',
      summary: null,
      statusMessage:
        'No saved village was found in this browser. Your current session was left unchanged.',
      feedbackTone: 'error',
    };
  }

  const loaded = controller.loadSave(rawResult.value);
  if (!loaded.ok) {
    return {
      availability: 'invalid',
      busy: 'idle',
      summary: null,
      statusMessage: loaded.message,
      feedbackTone: 'error',
    };
  }

  return {
    availability: 'available',
    busy: 'idle',
    summary: loaded.summary,
    statusMessage: loaded.message,
    feedbackTone: 'success',
  };
}

/** Derives accessible badges, summaries, and button enablement for the local-save panel. */
export function deriveSaveUiViewModel(state: SaveUiState): SaveUiViewModel {
  const canSave = state.busy === 'idle' && state.availability !== 'unavailable';
  const canLoad =
    state.busy === 'idle' &&
    state.availability === 'available' &&
    state.summary !== null;
  const canRetryCheck = state.busy === 'idle' && state.availability === 'error';

  let summaryText: string;
  if (state.summary) {
    summaryText = `Saved ${formatSaveTimestamp(state.summary.savedAt)} · Day ${state.summary.day} (${formatDayPhaseLabel(state.summary.dayPhase)}) · Water: ${state.summary.water} · Stone: ${state.summary.stone} · Food: ${state.summary.food} · In progress: ${state.summary.unfinishedSiteCount} · Built: ${state.summary.completedBuildingCount} · Guide: ${formatChapterModeLabel(state.summary.chapterMode)}`;
  } else if (state.availability === 'unavailable') {
    summaryText =
      'IndexedDB storage is unavailable in this browser context. Saves are not persisted across refreshes.';
  } else if (state.availability === 'invalid') {
    summaryText =
      'Stored save data is malformed or uses an unsupported version. Saving again will replace it with your current village.';
  } else if (state.availability === 'error') {
    summaryText =
      'Could not verify whether a local save exists due to a browser storage error. Use Retry storage check to try reading storage again.';
  } else {
    summaryText =
      'Stored locally in this browser (IndexedDB) for this site origin only.';
  }

  switch (state.availability) {
    case 'available':
      return {
        badgeTone: 'walkable',
        badgeIcon: '✓',
        badgeText: 'Save available',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
    case 'none':
      return {
        badgeTone: 'inactive',
        badgeIcon: '○',
        badgeText: 'No local save',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
    case 'checking':
      return {
        badgeTone: 'inactive',
        badgeIcon: '…',
        badgeText: 'Checking save',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
    case 'invalid':
      return {
        badgeTone: 'warning',
        badgeIcon: '!',
        badgeText: 'Incompatible save',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
    case 'error':
      return {
        badgeTone: 'warning',
        badgeIcon: '!',
        badgeText: 'Storage error',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
    case 'unavailable':
      return {
        badgeTone: 'blocked',
        badgeIcon: '!',
        badgeText: 'Storage unavailable',
        summaryText,
        canSave,
        canLoad,
        canRetryCheck,
        feedbackTone: state.feedbackTone,
      };
  }
}

