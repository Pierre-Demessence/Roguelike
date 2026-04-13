# Sturdy Saves — Corruption-Proof Persistence

> Make game saves near-indestructible through atomic writes, SHA-256 checksums,
> rolling backups, and a clear path toward IndexedDB for large-scale saves.

## Overview

The current save system writes directly to `localStorage` keys. A crash,
quota error, or silent corruption during write can destroy a save with no
fallback. This plan introduces a layered defense:

1. **Atomic write-then-swap** — never overwrite a valid save in-place.
2. **SHA-256 checksum** — detect corruption that JSON parsing alone misses.
3. **Rolling 2-generation backup** — automatic fallback to the previous save.
4. **Orphaned key recovery** — promote valid temp keys on startup.

Combined, the only scenario where data is truly lost requires 3+ separate
corruption events hitting the real, backup, and temp keys simultaneously.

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
New: src/persistence/save-integrity.ts
  ├── SaveEnvelope = { checksum: string; payload: string }
  ├── computeChecksum(data: string): Promise<string>  (SHA-256 via SubtleCrypto)
  ├── createEnvelope(data: string): Promise<SaveEnvelope>
  ├── verifyEnvelope(envelope: SaveEnvelope): Promise<boolean>
  ├── atomicWrite(key: string, data: string): Promise<void>
  │     1. Serialize envelope { checksum, payload }
  │     2. Write to key + '_tmp'
  │     3. Read back, verify checksum
  │     4. Rotate: key → key + '_prev'
  │     5. Promote: key + '_tmp' → key
  │     6. Delete key + '_tmp'
  ├── safeRead(key: string): Promise<string | null>
  │     1. Read key, verify checksum → return payload if valid
  │     2. If corrupt, read key + '_prev', verify → return + warn
  │     3. If both corrupt → return null
  └── recoverOrphanedSaves(): Promise<void>
        Scan for _tmp keys, promote valid ones, clean up

Modified: src/persistence/save-slots.ts
  ├── saveToSlot()    → uses atomicWrite() instead of direct setItem
  ├── loadFromSlot()  → uses safeRead() instead of direct getItem
  └── deleteSlot()    → also removes _prev and _tmp keys
```

## Design

### Save Envelope format

Each localStorage entry becomes a JSON envelope:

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

### Atomic write pipeline

```
saveToSlot(index, engine):
  1. blob = engine.getSerializableState()
  2. payload = JSON.stringify(blob)
  3. checksum = await computeChecksum(payload)
  4. envelope = JSON.stringify({ checksum, payload })
  5. localStorage.setItem(key + '_tmp', envelope)          // temp write
  6. readBack = localStorage.getItem(key + '_tmp')
  7. verify readBack parses and checksum matches            // validate
  8. localStorage.setItem(key + '_prev', localStorage.getItem(key))  // rotate
  9. localStorage.setItem(key, envelope)                    // promote
  10. localStorage.removeItem(key + '_tmp')                  // cleanup
```

If step 5 throws (quota), nothing is touched.
If crash at step 8, real key still has old valid save.
If crash at step 9, `_prev` has old save, `_tmp` has new — recovery picks up.

### Safe read pipeline

```
loadFromSlot(index, engine):
  1. raw = localStorage.getItem(key)
  2. if raw, parse envelope, verify checksum
     a. if valid → parseSaveBlob(envelope.payload) → load
     b. if invalid → fall through to backup
  3. prevRaw = localStorage.getItem(key + '_prev')
  4. if prevRaw, parse envelope, verify checksum
     a. if valid → parseSaveBlob(envelope.payload) → load; warn player
     b. if invalid → fall through
  5. return null / throw "save corrupted beyond recovery"
```

### Backward compatibility

Old saves (pre-envelope) are raw JSON strings, not `{ checksum, payload }`.
Detection: try to parse as `SaveEnvelope` — if it doesn't have both fields,
treat the raw string as a legacy save (no checksum verification). On the next
auto-save, it gets re-wrapped in an envelope.

### Startup recovery

On game init, `recoverOrphanedSaves()`:

1. Scan localStorage keys matching `roguelike_save_\d+_tmp`
2. For each temp key:
   a. Parse as envelope, verify checksum
   b. If the corresponding real key is missing or corrupt → promote temp to real
   c. If real key is valid → just delete temp
3. Log recovery actions to console

### Storage space considerations

Each slot now uses up to 3 keys (real + prev + tmp during write) instead of 1.
That's ~3x localStorage usage per slot. For 5 slots of ~300KB each, that's
~4.5 MB — close to the typical 5–10 MB localStorage limit.

## Future: IndexedDB migration

> **Note**: This is not part of the current implementation. It's documented
> here as the logical next step when saves outgrow localStorage.

Saves will grow significantly as the game adds:

- Multiple dungeon levels kept in memory (player revisits earlier floors)
- All items on the floor, all enemies, per level
- Expanded entity components (race, class, skills, quest state)

Even with optimization (saving seeds + delta from generated layout, compressing
stable entities), saves could reach 1–5 MB per slot. With 5 slots × 3 keys
(real + prev + tmp), that's 15–75 MB — far beyond localStorage limits.

**IndexedDB advantages:**

- Practically unlimited storage (browser-granted quota, typically 50%+ of disk)
- Async API (no UI thread blocking on large writes)
- Transaction support (real ACID-like guarantees, no need for manual atomicity)
- Binary data support (saves can be compressed with e.g. pako/gzip)

**Migration path:**

1. Abstract storage behind an interface (`SaveStorage { read, write, delete }`)
2. Default implementation: localStorage (current, with envelope/atomic write)
3. Future implementation: IndexedDB with the same envelope format
4. Feature-detect IndexedDB availability and auto-migrate on first run
5. The checksum and rotation strategies remain identical — only the storage
   backend changes

**Seed-based optimization** (also future):
If the dungeon generation seed is stored in the save, levels can be
re-generated on load instead of saving the full tile grid. Only entities
(enemies, items, their positions/states) and player-caused mutations (opened
doors, destroyed walls) need to be persisted. This dramatically reduces save
size and is compatible with both localStorage and IndexedDB backends.

## Tasks

- [ ] **T1** — Create `src/persistence/save-integrity.ts` with `SaveEnvelope`, `computeChecksum`, `createEnvelope`, `verifyEnvelope`.
- [ ] **T2** — Implement `atomicWrite(key, data)` using the write-then-swap pipeline with rotation.
- [ ] **T3** — Implement `safeRead(key)` with checksum verification and `_prev` fallback.
- [ ] **T4** — Implement `recoverOrphanedSaves()` startup routine.
- [ ] **T5** — Refactor `saveToSlot()` to use `atomicWrite()` (becomes async).
- [ ] **T6** — Refactor `loadFromSlot()` to use `safeRead()` with legacy envelope detection (becomes async).
- [ ] **T7** — Update `deleteSlot()` to also remove `_prev` and `_tmp` keys.
- [ ] **T8** — Call `recoverOrphanedSaves()` from game init.
- [ ] **T9** — Write unit tests: atomic write integrity, checksum validation, backup fallback, orphaned recovery, legacy save compatibility.
- [ ] **T10** — Update `src/persistence/index.ts` barrel to export new types and helpers.
- [ ] **T11** — Update `docs/technical/save-load.md` to document atomic writes, checksums, and backup rotation.

## Edge Cases

| Scenario | Expected behavior |
|----------|-------------------|
| Browser crashes during step 5 (temp write) | Real and prev keys untouched. Orphaned temp cleaned up on next startup. |
| Browser crashes during step 8 (rotation) | Real key has old valid save. Temp has new valid save. Recovery can promote. |
| Browser crashes during step 9 (promote) | `_prev` has old save, `_tmp` has new save. Real key may be corrupt. Recovery promotes temp. |
| Quota exceeded on temp write | Error thrown at step 5. No keys modified. Old save preserved. |
| Silent bit-flip in stored data | Checksum mismatch detected on load → falls back to `_prev`. |
| Both real and `_prev` corrupt | Save truly lost. Player informed. (Requires 2+ independent corruption events.) |
| Legacy save (pre-envelope) loaded | Detected by missing `checksum` field. Loaded directly without verification. Re-wrapped on next save. |
| `_prev` key from a very old save | Still valid — checksums are self-contained. Loaded normally if needed. |
| localStorage nearly full | Temp write may fail (caught). Consider warning player about low storage. |
