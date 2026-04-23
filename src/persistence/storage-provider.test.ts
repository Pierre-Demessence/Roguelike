import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const indexedCtor = vi.fn();
const indexedOpen = vi.fn(async () => {});
const localCtor = vi.fn();

class MockIndexedDBBackend {
  open = indexedOpen;

  constructor(options?: unknown) {
    indexedCtor(options);
  }
}

class MockLocalStorageBackend {
  constructor() {
    localCtor();
  }
}

vi.mock('@pierre/ecs/modules/save', () => ({
  IndexedDBBackend: MockIndexedDBBackend,
  LocalStorageBackend: MockLocalStorageBackend,
}));

function stubIndexedDbProbeSuccess(): void {
  vi.stubGlobal('indexedDB', {
    deleteDatabase: vi.fn(),
    open: vi.fn(() => {
      const request: any = {
        error: null,
        onerror: null,
        onsuccess: null,
        onupgradeneeded: null,
        result: {
          close: vi.fn(),
        } as unknown as IDBDatabase,
      };

      queueMicrotask(() => {
        request.onsuccess?.(new Event('success'));
      });

      return request as IDBOpenDBRequest;
    }),
  });
}

describe('storage-provider', () => {
  beforeEach(() => {
    vi.resetModules();
    indexedCtor.mockClear();
    indexedOpen.mockClear();
    localCtor.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('constructs IndexedDBBackend with roguelike db options', async () => {
    stubIndexedDbProbeSuccess();

    await import('@/persistence/storage-provider');

    expect(indexedCtor).toHaveBeenCalledWith({
      dbName: 'roguelike',
      dbVersion: 1,
      storeName: 'saves',
    });
    expect(indexedOpen).toHaveBeenCalledTimes(1);
    expect(localCtor).not.toHaveBeenCalled();
  });

  it('falls back to LocalStorageBackend when IndexedDB is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined);

    await import('@/persistence/storage-provider');

    expect(localCtor).toHaveBeenCalledTimes(1);
    expect(indexedCtor).not.toHaveBeenCalled();
  });
});
