# Sturdy Saves — Corruption-Proof Persistence

> Make game saves near-indestructible through atomic writes, SHA-256 checksums,
> rolling backups, and an abstract storage layer ready for future backends.

## Overview

The current save system writes directly to `localStorage` keys. A crash,
quota error, or silent corruption during write can destroy a save with no
fallback. This plan introduces a layered defense:

1. **Abstract storage layer** — shared integrity logic, pluggable backends.
2. **Atomic write-then-swap** — never overwrite a valid save in-place.
3. **SHA-256 checksum** — detect corruption that JSON parsing alone misses.
4. **Rolling 2-generation backup** — automatic fallback to the previous save.
5. **Orphaned key recovery** — promote valid temp keys on startup.

Combined, the only scenario where data is truly lost requires 3+ separate
corruption events hitting the real, backup, and temp keys simultaneously.

> **Pre-production note**: No backward compatibility with old save formats.
> Existing dev saves are discarded. All saves use the envelope format from
> day one.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL write save data atomically: write to a temporary key, validate, then swap into the real key. |
| R2 | THE SYSTEM SHALL compute a SHA-256 checksum of serialized save data and store it alongside the payload. |
| R3 | WHEN loading a save, THE SYSTEM SHALL verify the checksum before accepting the data. |
| R4 | IF the primary save fails checksum verification, THE SYSTEM SHALL attempt to load from the backup (`_prev`) key and warn the player of minor data loss. |
| R5 | THE SYSTEM SHALL maintain at most 2 generations per slot: the current save and one `_prev` backup. |
| R6 | WHEN writing a new save, THE SYSTEM SHALL rotate the current key to `_prev` before promoting the temp key. |
| R7 | IF a write fails or is interrupted, THE SYSTEM SHALL preserve both the current and `_prev` saves intact. |
| R8 | WHEN the game starts, THE SYSTEM SHALL scan for orphaned temporary keys and promote valid ones if the real key is missing or corrupt. |
| R9 | THE SYSTEM SHALL clean up orphaned temp keys after recovery or on successful write. |

## Current Architecture

```
save-slots.ts
  ├── saveToSlot(index, engine)
  │     └── localStorage.setItem(key, JSON.stringify(blob))   ← direct overwrite
  ├── loadFromSlot(index, engine)
  │     └── localStorage.getItem(key) → parseSaveBlob()
  └── deleteSlot(index)
        └── localStorage.removeItem(key)
```

### What Changes

```
New: src/persistence/save-storage.ts  (abstract base class)
  ├── SaveEnvelope = { checksum: string; payload: string }
  ├── computeChecksum(data: string): Promise<string>  (SHA-256 via SubtleCrypto)
  ├── createEnvelope(data: string): Promise<SaveEnvelope>
  ├── verifyEnvelope(envelope: SaveEnvelope): Promise<boolean>
  ├── abstract class SaveStorage
  │     ├── save(key, data): Promise<void>          ← shared: envelope + rotation
  │     ├── load(key): Promise<string | null>       ← shared: verify + _prev fallback
  │     ├── delete(key): Promise<void>              ← shared: real + _prev + _tmp
  │     ├── recoverOrphans(): Promise<void>         ← shared: scan + promote
  │     └── protected abstract rawRead / rawWrite / rawDelete / rawKeys

New: src/persistence/local-storage-backend.ts
  └── class LocalStorageBackend extends SaveStorage
        ├── rawWrite: tmp → verify → promote → cleanup  (manual atomicity)
        ├── rawRead: localStorage.getItem wrapper
        ├── rawDelete: localStorage.removeItem wrapper
        └── rawKeys: Object.keys(localStorage) wrapper

Modified: src/persistence/save-slots.ts
  ├── saveToSlot()    → delegates to SaveStorage.save()
  ├── loadFromSlot()  → delegates to SaveStorage.load()
  └── deleteSlot()    → delegates to SaveStorage.delete()
```

## Design

### Architecture: shared base + pluggable backend

```
SaveStorage (abstract)                 LocalStorageBackend
┌──────────────────────────┐           ┌──────────────────────────┐
│ save(key, data)          │           │ rawWrite(key, data)      │
│   createEnvelope(data)   │───uses───▶│   _tmp → verify → swap   │
│   rotate _prev           │           │                          │
│                          │           │ rawRead(key)             │
│ load(key)                │           │   localStorage.getItem   │
│   verifyEnvelope         │           │                          │
│   fallback to _prev      │           │ rawDelete(key)           │
│                          │           │   localStorage.removeItem│
│ recoverOrphans()         │           │                          │
│   scan + promote         │           │ rawKeys()                │
└──────────────────────────┘           └──────────────────────────┘
```

**Shared (base class):** envelope wrapping, checksum, backup rotation,
safe read with `_prev` fallback, orphan recovery.

**Per-backend:** raw I/O and its atomicity guarantees. localStorage needs
the manual `tmp → verify → promote` dance because it has no transactions.
A future IndexedDB backend would use a single transaction instead — the base
class doesn't know or care.

### Save Envelope format

Each storage entry becomes a JSON envelope:

```ts
interface SaveEnvelope {
  checksum: string;   // hex SHA-256 of `payload`
  payload: string;    // the serialized SaveBlob JSON
}
```

This double-encoding (JSON in JSON) is intentional — the checksum covers the
exact byte sequence of the payload string, making verification deterministic.

### SHA-256 via Web Crypto API

```ts
async function computeChecksum(data: string): Promise<string> {
  const encoded = new TextEncoder().encode(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
```

`crypto.subtle` is available in all modern browsers and is async (non-blocking).

### Abstract base class

```ts
abstract class SaveStorage {
  async save(key: string, data: string): Promise<void> {
    const envelope = await createEnvelope(data);
    const serialized = JSON.stringify(envelope);
    const existing = await this.rawRead(key);
    if (existing) await this.rawWrite(key + '_prev', existing);  // rotate
    await this.rawWrite(key, serialized);                        // write new
    await this.rawDelete(key + '_tmp');                          // cleanup
  }

  async load(key: string): Promise<string | null> {
    // 1. Try primary, verify checksum → return payload
    // 2. If corrupt, try _prev → return + warn
    // 3. Both corrupt → return null
  }

  async delete(key: string): Promise<void> {
    await this.rawDelete(key);
    await this.rawDelete(key + '_prev');
    await this.rawDelete(key + '_tmp');
  }

  async recoverOrphans(keyPattern: RegExp): Promise<void> {
    // Scan for _tmp keys, promote valid ones, clean up
  }

  protected abstract rawRead(key: string): Promise<string | null>;
  protected abstract rawWrite(key: string, data: string): Promise<void>;
  protected abstract rawDelete(key: string): Promise<void>;
  protected abstract rawKeys(): Promise<string[]>;
}
```

### LocalStorageBackend: atomic write

The `rawWrite` method implements manual atomicity for localStorage:

```
rawWrite(key, data):
  1. localStorage.setItem(key + '_tmp', data)         // temp write
  2. readBack = localStorage.getItem(key + '_tmp')
  3. verify readBack matches data                      // validate
  4. localStorage.setItem(key, data)                   // promote
  5. localStorage.removeItem(key + '_tmp')             // cleanup
```

If step 1 throws (quota), nothing is touched.
If crash at step 4, `_tmp` has valid data — orphan recovery promotes it.

> **Note**: The base class `save()` handles backup rotation (`_prev`).
> `rawWrite` only guarantees a single key is written atomically.

### Safe read pipeline (shared)

```
SaveStorage.load(key):
  1. raw = await rawRead(key)
  2. if raw, parse envelope, verify checksum
     a. if valid → return envelope.payload
     b. if invalid → fall through to backup
  3. prevRaw = await rawRead(key + '_prev')
  4. if prevRaw, parse envelope, verify checksum
     a. if valid → return envelope.payload; warn player
     b. if invalid → fall through
  5. return null ("save corrupted beyond recovery")
```

### Startup recovery (shared)

On game init, `storage.recoverOrphans()`:

1. Scan keys matching `roguelike_save_\d+_tmp`
2. For each temp key:
   a. Parse as envelope, verify checksum
   b. If the corresponding real key is missing or corrupt → promote temp to real
   c. If real key is valid → just delete temp
3. Log recovery actions to console

### Storage space considerations

Each slot now uses up to 3 keys (real + prev + tmp during write) instead of 1.
That's ~3x localStorage usage per slot. For 5 slots of ~300KB each, that's
~4.5 MB — close to the typical 5–10 MB localStorage limit.

## Future: IndexedDB

When saves outgrow localStorage limits, add an `IndexedDBBackend` implementing
the same 4 abstract methods. IndexedDB provides built-in transactions (no
manual atomicity needed), practically unlimited storage, and async I/O. The
shared integrity logic (envelopes, checksums, rotation, recovery) stays
unchanged — only the raw I/O methods change.

## Tasks

- [x] **T1** — Create `src/persistence/save-storage.ts` with `SaveEnvelope`, `computeChecksum`, `createEnvelope`, `verifyEnvelope`, and abstract `SaveStorage` base class (shared `save`, `load`, `delete`, `recoverOrphans`).
- [x] **T2** — Create `src/persistence/local-storage-backend.ts` implementing `LocalStorageBackend` with atomic `rawWrite` (tmp → verify → promote).
- [x] **T3** — Refactor `saveToSlot()` to delegate to `SaveStorage.save()` (becomes async).
- [x] **T4** — Refactor `loadFromSlot()` to delegate to `SaveStorage.load()` (becomes async).
- [x] **T5** — Update `deleteSlot()` to delegate to `SaveStorage.delete()` (removes real + `_prev` + `_tmp`).
- [x] **T6** — Call `storage.recoverOrphans()` from game init.
- [x] **T7** — Write unit tests: atomic write integrity, checksum validation, backup fallback, orphaned recovery.
- [x] **T8** — Update `src/persistence/index.ts` barrel to export new types and classes.
- [x] **T9** — Update `docs/technical/save-load.md` to document the storage layer, atomic writes, checksums, and backup rotation.

## Edge Cases

| Scenario | Expected behavior |
|----------|-------------------|
| Browser crashes during temp write | Real and prev keys untouched. Orphaned temp cleaned up on next startup. |
| Browser crashes during rotation | Real key has old valid save. Temp has new valid save. Recovery can promote. |
| Browser crashes during promote | `_prev` has old save, `_tmp` has new save. Real key may be corrupt. Recovery promotes temp. |
| Quota exceeded on temp write | Error thrown. No keys modified. Old save preserved. |
| Silent bit-flip in stored data | Checksum mismatch detected on load → falls back to `_prev`. |
| Both real and `_prev` corrupt | Save truly lost. Player informed. (Requires 2+ independent corruption events.) |
| `_prev` key from a very old save | Still valid — checksums are self-contained. Loaded normally if needed. |
| localStorage nearly full | Temp write may fail (caught). Consider warning player about low storage. |
