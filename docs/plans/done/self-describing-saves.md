# Self-Describing Saves — Eliminate Separate Registry & Metadata

> Embed character metadata into save envelopes so saves are fully
> self-describing. Remove the standalone character registry and
> per-character metadata stores.

## Motivation

Currently the persistence layer maintains three separate storage concerns:

| Store | Key pattern | Purpose |
|-------|-------------|---------|
| Character registry | `roguelike_characters` | List of `CharacterRecord` (id, name, mode, createdAt) |
| Slot metadata | `roguelike_meta_{charId}` | Pre-extracted save summaries for the load screen UI |
| Save blobs | `roguelike_save_{charId}_{slot}` | Full game state (envelope-wrapped) |

This split is fragile: the registry, metadata, and blobs can drift out of
sync, and it prevents a clean `FileSystemBackend` where saves could simply
be files in a folder (e.g. for Electron / Steam Cloud).

## Goal

Each save is a single self-describing unit. "List characters" and "list
saves" become scan-and-parse operations over the storage backend, with no
external registry.

## Design Sketch

### Envelope with header

```ts
interface SaveEnvelope {
  checksum: string;
  header: SaveHeader;   // NEW — lightweight, extracted without parsing payload
  payload: string;
}

interface SaveHeader {
  characterId: string;
  characterName: string;
  className?: string;
  dungeonLevel: number;
  mode: SaveMode;
  raceName: string;
  savedAt: string;
  slotIndex: number;
  // ... other fields needed by the load screen
}
```

### Key/filename convention

```
roguelike_save_{charId}_{slot}     (IndexedDB / localStorage)
saves/char_{charId}_slot{N}.json   (FileSystemBackend)
```

### Discovery

- `listCharacters()` → scan all keys, parse headers, deduplicate by `characterId`
- `listSlots(characterId)` → filter scanned keys by prefix
- `getMostRecentSlot()` → scan all, sort by `header.savedAt`

### Character creation without a save

When a new character is created but has no save yet (before first auto-save),
we need somewhere to track that the character exists. Options:

1. **Immediately create an empty/placeholder save** with a sentinel payload.
2. **Write a lightweight "character manifest"** key alongside saves (minimal
   registry, but only stores `{ id, name, mode, createdAt }`).
3. **Delay character visibility** until first auto-save fires (a few seconds).

Option 3 is simplest and probably sufficient — the character creation screen
can transition directly into gameplay, and the first auto-save fires almost
immediately.

## Tasks

- [x] T1: Add `header` field to `SaveEnvelope`, update `createEnvelope`/`parseEnvelope`
- [x] T2: Update `SaveStorage.save()` to accept optional header
- [x] T3: Add `listSaves()` method to `SaveStorage`
- [x] T4: Define `SaveHeader` type in `save-slots.ts`
- [x] T5: Update `saveToSlot` to build header and pass to storage
- [x] T6: Make `listSlots`/`listAllSaves`/`getMostRecentSlot` async, use `listSaves()`
- [x] T7: Remove metadata localStorage code (`loadMetadataStore`, `writeMetadata`)
- [x] T8: Simplify `character-registry.ts` — pure ID generation, derive lists from storage
- [x] T9: Update `game.ts` — signal-based cache, simplified character creation
- [x] T10: Update UI components — signal-reactive data fetching
- [x] T11: Update barrel exports
- [x] T12: Update all tests
- [x] T13: Update docs

## Priority

Medium — simplifies the persistence architecture and prepares for future
`FileSystemBackend` (Electron / Steam Cloud).
