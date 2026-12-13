import { describe, expect, it, vi } from 'vitest';
import { createSampleMap } from '../world/sampleMap';
import { serializeVillageSimulation } from '../sim/villageSave';
import { createVillageSimulation } from '../sim/waterGathering';
import {
  VILLAGE_SAVE_DB_NAME,
  VILLAGE_SAVE_SLOT_KEY,
  VILLAGE_SAVE_STORE_NAME,
  createIndexedDbVillageSaveStore,
} from './villageSaveStore';

interface MockIdbBehavior {
  readonly throwOnOpen?: boolean;
  readonly openError?: boolean;
  readonly openBlocked?: boolean;
  readonly openBlockedThenSuccess?: boolean;
  readonly writeError?: Error | DOMException;
  readonly readError?: Error | DOMException;
}

function createMockIdbFactory(behavior: MockIdbBehavior = {}): {
  readonly factory: IDBFactory;
  readonly storage: Map<string, unknown>;
  readonly closeSpy: ReturnType<typeof vi.fn>;
} {
  const storage = new Map<string, unknown>();
  const objectStores = new Set<string>();
  const closeSpy = vi.fn();

  const mockDb = {
    objectStoreNames: {
      contains: (name: string) => objectStores.has(name),
    },
    createObjectStore: (name: string) => {
      objectStores.add(name);
      return {} as IDBObjectStore;
    },
    onversionchange: null as ((event: IDBVersionChangeEvent) => void) | null,
    close: closeSpy,
    transaction: () => {
      const tx: {
        error: DOMException | null;
        onabort: (() => void) | null;
        onerror: (() => void) | null;
        oncomplete: (() => void) | null;
        objectStore: () => {
          put: (value: unknown, key: IDBValidKey) => IDBRequest;
          get: (key: IDBValidKey) => IDBRequest;
        };
      } = {
        error: null,
        onabort: null,
        onerror: null,
        oncomplete: null,
        objectStore: () => ({
          put: (value: unknown, key: IDBValidKey) => {
            const req = {
              error: null as DOMException | null,
              result: undefined as unknown,
              onerror: null as (() => void) | null,
              onsuccess: null as (() => void) | null,
            };
            queueMicrotask(() => {
              if (behavior.writeError) {
                req.error = behavior.writeError as DOMException;
                tx.error = behavior.writeError as DOMException;
                req.onerror?.();
                return;
              }
              storage.set(String(key), structuredClone(value));
              req.onsuccess?.();
              tx.oncomplete?.();
            });
            return req as unknown as IDBRequest;
          },
          get: (key: IDBValidKey) => {
            const req = {
              error: null as DOMException | null,
              result: undefined as unknown,
              onerror: null as (() => void) | null,
              onsuccess: null as (() => void) | null,
            };
            queueMicrotask(() => {
              if (behavior.readError) {
                req.error = behavior.readError as DOMException;
                tx.error = behavior.readError as DOMException;
                req.onerror?.();
                return;
              }
              req.result = storage.has(String(key))
                ? structuredClone(storage.get(String(key)))
                : undefined;
              req.onsuccess?.();
              tx.oncomplete?.();
            });
            return req as unknown as IDBRequest;
          },
        }),
      };

      return tx as unknown as IDBTransaction;
    },
  };

  const factory = {
    open: (name: string) => {
      expect(name).toBe(VILLAGE_SAVE_DB_NAME);
      if (behavior.throwOnOpen) {
        throw new Error('IndexedDB open threw');
      }

      const openReq = {
        result: mockDb as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as (() => void) | null,
        onblocked: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
      };

      queueMicrotask(() => {
        if (behavior.openBlockedThenSuccess) {
          openReq.onblocked?.();
          queueMicrotask(() => {
            openReq.onsuccess?.();
          });
          return;
        }
        if (behavior.openBlocked) {
          openReq.onblocked?.();
          return;
        }
        if (behavior.openError) {
          openReq.error = new Error('Open failed') as unknown as DOMException;
          openReq.onerror?.();
          return;
        }
        if (!objectStores.has(VILLAGE_SAVE_STORE_NAME)) {
          openReq.onupgradeneeded?.();
        }
        openReq.onsuccess?.();
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  };

  return {
    factory: factory as unknown as IDBFactory,
    storage,
    closeSpy,
  };
}

describe('villageSaveStore IndexedDB adapter', () => {
  it('saves and loads a versioned save record round-trip and returns null when empty', async () => {
    const { factory, storage } = createMockIdbFactory();
    const store = createIndexedDbVillageSaveStore(factory);
    expect(store.isAvailable()).toBe(true);

    const empty = await store.loadRaw();
    expect(empty).toEqual({ ok: true, value: null });

    const map = createSampleMap();
    const sim = createVillageSimulation(map, { initialWater: 4, initialStone: 3 });
    const record = serializeVillageSimulation(map, sim, '2026-12-13T17:40:00.000Z');

    const saved = await store.save(record);
    expect(saved).toEqual({ ok: true, value: undefined });
    expect(storage.has(VILLAGE_SAVE_SLOT_KEY)).toBe(true);

    const loaded = await store.loadRaw();
    expect(loaded).toEqual({ ok: true, value: record });
  });

  it('reports storage-unavailable cleanly when IndexedDB is missing', async () => {
    const store = createIndexedDbVillageSaveStore(null);
    expect(store.isAvailable()).toBe(false);

    const map = createSampleMap();
    const record = serializeVillageSimulation(
      map,
      createVillageSimulation(map),
      '2026-12-13T17:40:00.000Z',
    );

    const loadRes = await store.loadRaw();
    expect(loadRes.ok).toBe(false);
    if (!loadRes.ok) {
      expect(loadRes.code).toBe('storage-unavailable');
    }

    const saveRes = await store.save(record);
    expect(saveRes.ok).toBe(false);
    if (!saveRes.ok) {
      expect(saveRes.code).toBe('storage-unavailable');
    }
  });

  it('handles open failures, blocked opens, read/write failures, and QuotaExceededError without throwing', async () => {
    const map = createSampleMap();
    const record = serializeVillageSimulation(
      map,
      createVillageSimulation(map),
      '2026-12-13T17:40:00.000Z',
    );

    const throwStore = createIndexedDbVillageSaveStore(
      createMockIdbFactory({ throwOnOpen: true }).factory,
    );
    const throwRes = await throwStore.loadRaw();
    expect(throwRes.ok).toBe(false);
    if (!throwRes.ok) expect(throwRes.code).toBe('open-failed');

    const blockedStore = createIndexedDbVillageSaveStore(
      createMockIdbFactory({ openBlocked: true }).factory,
    );
    const blockedRes = await blockedStore.save(record);
    expect(blockedRes.ok).toBe(false);
    if (!blockedRes.ok) expect(blockedRes.code).toBe('open-failed');

    const quotaErr = new Error('Storage full');
    quotaErr.name = 'QuotaExceededError';
    const quotaStore = createIndexedDbVillageSaveStore(
      createMockIdbFactory({ writeError: quotaErr }).factory,
    );
    const quotaRes = await quotaStore.save(record);
    expect(quotaRes.ok).toBe(false);
    if (!quotaRes.ok) {
      expect(quotaRes.code).toBe('quota-exceeded');
      expect(quotaRes.message).toMatch(/quota/i);
    }

    const readErrStore = createIndexedDbVillageSaveStore(
      createMockIdbFactory({ readError: new Error('Disk read error') }).factory,
    );
    const readRes = await readErrStore.loadRaw();
    expect(readRes.ok).toBe(false);
    if (!readRes.ok) {
      expect(readRes.code).toBe('read-failed');
    }
  });

  it('closes a late database connection when onsuccess fires after onblocked', async () => {
    const { factory, closeSpy } = createMockIdbFactory({
      openBlockedThenSuccess: true,
    });
    const store = createIndexedDbVillageSaveStore(factory);

    const res = await store.loadRaw();
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('open-failed');
    }

    // Flush the queued late onsuccess microtask
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
