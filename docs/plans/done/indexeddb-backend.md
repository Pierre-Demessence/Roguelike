# IndexedDB Save Backend

> Add an IndexedDB-based `SaveStorage` backend as the new default, with
> automatic localStorage fallback when IndexedDB is unavailable
> (e.g. some private browsing modes).

## Overview

The abstract `SaveStorage` class (from sturdy-saves) already defines the
pluggable backend interface. This plan adds:

1. **IndexedDBBackend** — concrete `SaveStorage` implementation using a
   single IndexedDB object store. Real transactions make `rawWrite` simpler
   (no tmp→verify→promote dance needed).
2. **Storage provider** — async factory that probes IndexedDB availability,
   creates the appropriate backend, and exports a singleton.
3. **Tests** — using `fake-indexeddb` for Node-based testing.

> **Pre-production note**: No migration from localStorage. Existing dev saves
> are discarded when switching to IndexedDB.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL use IndexedDB as the default save storage backend. |
| R2 | IF IndexedDB is unavailable, THE SYSTEM SHALL fall back to localStorage automatically and log a warning. |
| R3 | THE SYSTEM SHALL store save data in a single IndexedDB database (`roguelike`) with one object store (`saves`). |
| R4 | THE SYSTEM SHALL use IndexedDB transactions for atomic writes (no tmp key dance needed). |
| R5 | THE SYSTEM SHALL expose the resolved storage singleton via a `storage-provider` module. |

## Design

### IndexedDBBackend

```
IndexedDBBackend extends SaveStorage
  ├── constructor: no-op
  ├── open(): Promise<void>     — open/create DB, cache connection
  ├── rawRead(key): Promise<string | null>  — readonly transaction
  ├── rawWrite(key, data): Promise<void>   — readwrite transaction (atomic)
  ├── rawDelete(key): Promise<void>        — readwrite transaction
  └── rawKeys(): Promise<string[]>         — getAllKeys()
```

DB schema: database `roguelike`, version 1, object store `saves` (out-of-line keys).

### Storage Provider

```ts
async function createStorage(): Promise<SaveStorage> {
  if (await isIndexedDBAvailable()) {
    const backend = new IndexedDBBackend();
    await backend.open();
    return backend;
  }
  console.warn('[Storage] IndexedDB unavailable — falling back to localStorage');
  return new LocalStorageBackend();
}

export const storage: SaveStorage = await createStorage();
```

Uses top-level await (supported: ES2023 target, ESNext module, Vite bundler).

### File changes

| File | Change |
|------|--------|
| `src/persistence/indexed-db-backend.ts` | NEW — IndexedDBBackend class |
| `src/persistence/storage-provider.ts` | NEW — factory + singleton + recoverOrphanedSaves |
| `src/persistence/local-storage-backend.ts` | Remove `storage` singleton + `recoverOrphanedSaves` |
| `src/persistence/save-slots.ts` | Import `storage` from `./storage-provider` |
| `src/game/game.ts` | Import `recoverOrphanedSaves` from new location |
| `src/persistence/index.ts` | Update barrel exports |
| `src/persistence/indexed-db-backend.test.ts` | NEW — tests using `fake-indexeddb` |
| `docs/technical/save-load.md` | Document IndexedDB backend + fallback |

## Tasks

- [x] T1: Install `fake-indexeddb` dev dependency
- [x] T2: Create `src/persistence/indexed-db-backend.ts`
- [x] T3: Create `src/persistence/storage-provider.ts`
- [x] T4: Update `src/persistence/local-storage-backend.ts` — remove singleton
- [x] T5: Update `src/persistence/save-slots.ts` — new import
- [x] T6: Update `src/game/game.ts` — new import
- [x] T7: Update `src/persistence/index.ts` — barrel exports
- [x] T8: Write `src/persistence/indexed-db-backend.test.ts`
- [x] T9: Update `docs/technical/save-load.md`
- [x] T10: Move plan to `docs/plans/done/`
