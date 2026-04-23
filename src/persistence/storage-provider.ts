import type { SaveStorage } from '@pierre/ecs/modules/save';

import { IndexedDBBackend, LocalStorageBackend } from '@pierre/ecs/modules/save';

const DB_NAME = 'roguelike';
const DB_VERSION = 1;
const STORE_NAME = 'saves';

const SAVE_KEY_PATTERN = /^roguelike_save_.+_\d+(_prev)?_tmp$/;

async function isIndexedDBAvailable(): Promise<boolean> {
  if (typeof indexedDB === 'undefined')
    return false;

  try {
    const testDbName = '__idb_probe__';
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      const request = indexedDB.open(testDbName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    indexedDB.deleteDatabase(testDbName);
    return true;
  }
  catch {
    return false;
  }
}

async function createStorage(): Promise<SaveStorage> {
  if (await isIndexedDBAvailable()) {
    const backend = new IndexedDBBackend({ dbName: DB_NAME, dbVersion: DB_VERSION, storeName: STORE_NAME });
    await backend.open();
    return backend;
  }
  console.warn('[Storage] IndexedDB unavailable — falling back to localStorage');
  return new LocalStorageBackend();
}

// Storage singleton must resolve before any persistence operation
/* eslint-disable antfu/no-top-level-await */
export const storage: SaveStorage = await createStorage();
/* eslint-enable antfu/no-top-level-await */

export async function recoverOrphanedSaves(): Promise<void> {
  await storage.recoverOrphans(SAVE_KEY_PATTERN);
  cleanupLegacyKeys();
}

// Remove pre-self-describing-saves keys that are now derived from envelope headers
function cleanupLegacyKeys(): void {
  if (typeof localStorage === 'undefined')
    return;

  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key)
      continue;
    if (key === 'roguelike_characters' || key.startsWith('roguelike_meta_'))
      keysToRemove.push(key);
  }

  for (const key of keysToRemove) {
    localStorage.removeItem(key);
  }

  if (keysToRemove.length > 0) {
    console.warn(`[Storage] Cleaned up ${keysToRemove.length} legacy key(s).`);
  }
}
