import type { VillageSaveV1 } from '../sim/villageSave';

export const VILLAGE_SAVE_DB_NAME = 'yemeni-highland-village';
export const VILLAGE_SAVE_DB_VERSION = 1;
export const VILLAGE_SAVE_STORE_NAME = 'village-saves';
export const VILLAGE_SAVE_SLOT_KEY = 'primary';

export type StorageErrorCode =
  | 'storage-unavailable'
  | 'open-failed'
  | 'read-failed'
  | 'write-failed'
  | 'quota-exceeded';

export type SaveStoreResult<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly code: StorageErrorCode;
      readonly message: string;
    };

export interface VillageSaveStore {
  isAvailable(): boolean;
  save(record: VillageSaveV1): Promise<SaveStoreResult<void>>;
  loadRaw(): Promise<SaveStoreResult<unknown | null>>;
}

function resolveDefaultIndexedDb(): IDBFactory | null {
  try {
    if (typeof globalThis === 'undefined' || !('indexedDB' in globalThis)) {
      return null;
    }
    return globalThis.indexedDB ?? null;
  } catch {
    return null;
  }
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const maybeError = error as { name?: unknown };
  return (
    maybeError.name === 'QuotaExceededError' ||
    maybeError.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  );
}

function closeDatabaseSafely(db: IDBDatabase | null): void {
  if (!db) return;
  try {
    db.close();
  } catch {
    // Ignore close errors during cleanup.
  }
}

function openSaveDatabase(
  factory: IDBFactory,
): Promise<SaveStoreResult<IDBDatabase>> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: SaveStoreResult<IDBDatabase>) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(VILLAGE_SAVE_DB_NAME, VILLAGE_SAVE_DB_VERSION);
    } catch {
      finish({
        ok: false,
        code: 'open-failed',
        message:
          'Local browser save storage could not be opened. Your current session remains usable.',
      });
      return;
    }

    request.onupgradeneeded = () => {
      try {
        const db = request.result;
        if (!db.objectStoreNames.contains(VILLAGE_SAVE_STORE_NAME)) {
          db.createObjectStore(VILLAGE_SAVE_STORE_NAME);
        }
      } catch {
        // Error will be surfaced through transaction/request failure if upgrade fails.
      }
    };

    request.onblocked = () => {
      finish({
        ok: false,
        code: 'open-failed',
        message:
          'Local save storage is blocked by another open tab or browser upgrade. Close extra tabs and try again.',
      });
    };

    request.onerror = () => {
      finish({
        ok: false,
        code: 'open-failed',
        message:
          'Local browser save storage could not be opened. Your current session remains usable.',
      });
    };

    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        closeDatabaseSafely(db);
        return;
      }
      db.onversionchange = () => {
        closeDatabaseSafely(db);
      };
      finish({ ok: true, value: db });
    };
  });
}

/** Creates an IndexedDB-backed single-slot local village save store. */
export function createIndexedDbVillageSaveStore(
  idbFactory?: IDBFactory | null,
): VillageSaveStore {
  const getFactory = (): IDBFactory | null =>
    idbFactory === undefined ? resolveDefaultIndexedDb() : idbFactory;

  return {
    isAvailable(): boolean {
      return getFactory() !== null;
    },

    async save(record: VillageSaveV1): Promise<SaveStoreResult<void>> {
      const factory = getFactory();
      if (!factory) {
        return {
          ok: false,
          code: 'storage-unavailable',
          message:
            'IndexedDB local storage is unavailable in this browser context. Your current session remains usable.',
        };
      }

      const opened = await openSaveDatabase(factory);
      if (!opened.ok) {
        return opened;
      }

      const db = opened.value;
      return new Promise((resolve) => {
        let settled = false;
        const finish = (result: SaveStoreResult<void>) => {
          if (settled) return;
          settled = true;
          closeDatabaseSafely(db);
          resolve(result);
        };

        try {
          const tx = db.transaction(VILLAGE_SAVE_STORE_NAME, 'readwrite');
          const store = tx.objectStore(VILLAGE_SAVE_STORE_NAME);
          const putReq = store.put(record, VILLAGE_SAVE_SLOT_KEY);

          putReq.onerror = () => {
            if (isQuotaError(putReq.error)) {
              finish({
                ok: false,
                code: 'quota-exceeded',
                message:
                  'Browser storage quota was exceeded while saving the village. Free space in this browser and try again.',
              });
              return;
            }
            finish({
              ok: false,
              code: 'write-failed',
              message:
                'Could not write the village save to local storage. Your current session remains usable.',
            });
          };

          tx.onabort = () => {
            const txError = tx.error ?? putReq.error;
            if (isQuotaError(txError)) {
              finish({
                ok: false,
                code: 'quota-exceeded',
                message:
                  'Browser storage quota was exceeded while saving the village. Free space in this browser and try again.',
              });
              return;
            }
            finish({
              ok: false,
              code: 'write-failed',
              message:
                'Saving the village was aborted by browser storage. Your current session remains usable.',
            });
          };

          tx.onerror = () => {
            const txError = tx.error ?? putReq.error;
            if (isQuotaError(txError)) {
              finish({
                ok: false,
                code: 'quota-exceeded',
                message:
                  'Browser storage quota was exceeded while saving the village. Free space in this browser and try again.',
              });
              return;
            }
            finish({
              ok: false,
              code: 'write-failed',
              message:
                'Could not save the village to local browser storage. Your current session remains usable.',
            });
          };

          tx.oncomplete = () => {
            finish({ ok: true, value: undefined });
          };
        } catch (error) {
          if (isQuotaError(error)) {
            finish({
              ok: false,
              code: 'quota-exceeded',
              message:
                'Browser storage quota was exceeded while saving the village. Free space in this browser and try again.',
            });
            return;
          }
          finish({
            ok: false,
            code: 'write-failed',
            message:
              'Could not save the village to local browser storage. Your current session remains usable.',
          });
        }
      });
    },

    async loadRaw(): Promise<SaveStoreResult<unknown | null>> {
      const factory = getFactory();
      if (!factory) {
        return {
          ok: false,
          code: 'storage-unavailable',
          message:
            'IndexedDB local storage is unavailable in this browser context. Your current session remains usable.',
        };
      }

      const opened = await openSaveDatabase(factory);
      if (!opened.ok) {
        return opened;
      }

      const db = opened.value;
      return new Promise((resolve) => {
        let settled = false;
        const finish = (result: SaveStoreResult<unknown | null>) => {
          if (settled) return;
          settled = true;
          closeDatabaseSafely(db);
          resolve(result);
        };

        try {
          const tx = db.transaction(VILLAGE_SAVE_STORE_NAME, 'readonly');
          const store = tx.objectStore(VILLAGE_SAVE_STORE_NAME);
          const getReq = store.get(VILLAGE_SAVE_SLOT_KEY);
          let loadedValue: unknown = null;

          getReq.onerror = () => {
            finish({
              ok: false,
              code: 'read-failed',
              message:
                'Could not read the saved village from local storage. Your current session remains usable.',
            });
          };

          tx.onabort = () => {
            finish({
              ok: false,
              code: 'read-failed',
              message:
                'Reading the saved village was aborted by browser storage. Your current session remains usable.',
            });
          };

          tx.onerror = () => {
            finish({
              ok: false,
              code: 'read-failed',
              message:
                'Could not read the saved village from local storage. Your current session remains usable.',
            });
          };

          getReq.onsuccess = () => {
            loadedValue = getReq.result === undefined ? null : getReq.result;
          };

          tx.oncomplete = () => {
            finish({ ok: true, value: loadedValue });
          };
        } catch {
          finish({
            ok: false,
            code: 'read-failed',
            message:
              'Could not read the saved village from local storage. Your current session remains usable.',
          });
        }
      });
    },
  };
}
