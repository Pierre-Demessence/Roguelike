import { SaveStorage } from './save-storage';

const DB_NAME = 'roguelike';
const DB_VERSION = 1;
const STORE_NAME = 'saves';

export class IndexedDBBackend extends SaveStorage {
  private db: IDBDatabase | null = null;

  close(): void {
    this.db?.close();
    this.db = null;
  }

  async open(): Promise<void> {
    if (this.db)
      return;

    this.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          this.db = null;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    });
  }

  protected async rawDelete(key: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = this.requireDb().transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  protected async rawKeys(): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const tx = this.requireDb().transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAllKeys();
      request.onsuccess = () => resolve(request.result.filter((k): k is string => typeof k === 'string'));
      request.onerror = () => reject(request.error);
    });
  }

  protected async rawRead(key: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const tx = this.requireDb().transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve((request.result as string) ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  protected async rawWrite(key: string, data: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = this.requireDb().transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private requireDb(): IDBDatabase {
    if (!this.db)
      throw new Error('IndexedDB not opened. Call open() first.');
    return this.db;
  }
}
