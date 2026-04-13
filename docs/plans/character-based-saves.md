# Character-Based Saves

> Restructure the save system from global shared slots to per-character
> slots with a character registry, auto-generated names, and a unified
> load screen that shows all characters sorted by most recent save.

## Overview

The current system has 5 global slots (1 auto + 4 manual) shared across all
play sessions. Starting a new game and saving can overwrite a previous
character's data. This plan introduces a **character registry** that isolates
saves per character, each with an auto-save slot and one manual slot.

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL maintain a character registry that tracks all created characters and their metadata. |
| R2 | WHEN a new game starts, THE SYSTEM SHALL create a new character entry with a unique ID and an auto-generated name. |
| R3 | THE SYSTEM SHALL assign each character an auto-save slot (index 0) and one manual save slot (index 1). |
| R4 | WHEN saving, THE SYSTEM SHALL only write to the current character's slots. Other characters' data SHALL NOT be visible or modifiable. |
| R5 | THE SYSTEM SHALL store the `characterId` in the `SaveBlob` so loaded games are associated with the correct character. |
| R6 | WHEN displaying the load screen, THE SYSTEM SHALL show all save entries across all characters, sorted by most recent `savedAt` timestamp. |
| R7 | WHEN displaying the load screen, each entry SHALL show: character name, save type (auto/manual), dungeon depth, HP, kill count, playtime, and timestamp. |
| R8 | WHEN a character is deleted, THE SYSTEM SHALL delete all associated save slots (cascade). |
| R9 | THE SYSTEM SHALL enforce a maximum number of characters (configurable constant, default 10). |
| R10 | THE SYSTEM SHALL auto-generate character names from a built-in name list. |

## Current Architecture

```
save-slots.ts
  SAVE_SLOT_COUNT = 5
  Storage keys:
    roguelike_save_meta  → { slots: [meta0, meta1, meta2, meta3, meta4] }
    roguelike_save_0     → SaveBlob (auto-save)
    roguelike_save_1..4  → SaveBlob (manual saves)

  listSlots()        → 5 global SaveSlotSummary[]
  saveToSlot(index)  → writes to roguelike_save_{index}
  loadFromSlot(index)
  deleteSlot(index)
  getMostRecentSlot() → most recent across all 5

save-load.ts
  SaveBlob { version, savedAt, engine, world, map, log, session? }

game.ts
  getActions() → {
    getSaveSlots: () => listSlots(),          // global 5 slots
    onSaveToSlot: index => ...,               // any slot
    onLoadFromSlot: index => ...,             // any slot
    onDeleteSaveSlot: index => ...,           // any slot
    getMostRecentSave: () => getMostRecentSlot(),
  }
```

### What Changes

```
New: src/persistence/character-registry.ts
  ├── CharacterRecord { id, name, createdAt }
  ├── MAX_CHARACTERS = 10
  ├── SLOTS_PER_CHARACTER = 2  (index 0 = auto, index 1 = manual)
  ├── createCharacter(): CharacterRecord
  ├── listCharacters(): CharacterRecord[]
  ├── getCharacter(id): CharacterRecord | null
  ├── deleteCharacter(id): void  (cascade-deletes slots)
  └── generateName(): string

New: src/persistence/name-generator.ts
  └── generateName(): string  (picks from a built-in fantasy name list)

Modified: src/persistence/save-load.ts
  └── SaveBlob.characterId: string  (added field)

Modified: src/persistence/save-slots.ts
  ├── Storage keys: roguelike_save_{charId}_0, roguelike_save_{charId}_1
  ├── Metadata key: roguelike_char_meta_{charId}
  ├── listSlots(characterId)       → 2 slots for this character
  ├── listAllSaves()               → all saves across all characters, sorted
  ├── saveToSlot(characterId, index, engine)
  ├── loadFromSlot(characterId, index, engine)
  ├── deleteSlot(characterId, index)
  └── getMostRecentSlot()          → most recent across all characters

Modified: src/game/game.ts
  ├── currentCharacterId: string   (set on new game / load)
  ├── startNewGame()               → creates character, stores ID
  ├── getSerializableState()       → includes characterId in blob
  ├── loadFromState()              → reads characterId from blob
  └── getActions()                 → passes characterId to slot functions

Modified: src/ui/UIContext.tsx
  └── EngineActions — updated signatures to use characterId

Modified: src/ui/screens/SaveScreen.tsx
  └── Only shows current character's slots (auto + manual)

Modified: src/ui/screens/LoadScreen.tsx
  └── Shows all saves across all characters, sorted by time
       Each entry displays character name + save type badge

Modified: src/ui/screens/MainMenu.tsx
  └── "Continue" loads most recent save across all characters
```

## Design

### Character Registry

```ts
// src/persistence/character-registry.ts
export interface CharacterRecord {
  id: string;          // crypto.randomUUID()
  name: string;        // auto-generated
  createdAt: string;   // ISO timestamp
}

const REGISTRY_KEY = 'roguelike_characters';
export const MAX_CHARACTERS = 10;
export const SLOTS_PER_CHARACTER = 2;  // 0 = auto, 1 = manual
```

The registry is a simple JSON array in localStorage under `roguelike_characters`.

### Storage Key Scheme

```
Before:
  roguelike_save_meta       → global metadata for 5 slots
  roguelike_save_0          → auto-save blob
  roguelike_save_1..4       → manual blobs

After:
  roguelike_characters      → CharacterRecord[]
  roguelike_save_{id}_0     → auto-save blob for character {id}
  roguelike_save_{id}_1     → manual save blob for character {id}
  roguelike_meta_{id}       → per-character slot metadata
```

Where `{id}` is a UUID like `a1b2c3d4-...`. This makes it trivial to
cascade-delete: remove all keys matching `roguelike_save_{id}_*` and
`roguelike_meta_{id}`.

### SaveBlob Changes

Add `characterId: string` to `SaveBlob`. Old saves (version 0) won't have
this field — treat missing `characterId` as a legacy save. On load, create
a character record for it and migrate the data to the new key scheme.

### Name Generator

A simple list of ~50–100 fantasy names. `generateName()` picks one at random,
avoiding names already in use by existing characters:

```ts
const NAMES = [
  'Alaric', 'Brynn', 'Caelum', 'Dagna', 'Eira', 'Fenn',
  'Galen', 'Hilda', 'Ivar', 'Jora', 'Kael', 'Liora',
  'Maren', 'Nyx', 'Orin', 'Petra', 'Quinn', 'Rook',
  'Sable', 'Thane', 'Ula', 'Vesper', 'Wren', 'Xara',
  'Yara', 'Zephyr', ...
];
```

If all names are taken (10 characters, 50+ names → unlikely), append
a number: "Alaric II", "Alaric III", etc.

### Save Screen (per-character)

The save screen now only shows the current character's 2 slots:

```
┌──────────────────────────────────────────────┐
│  Save Game — Alaric                          │
│                                              │
│  ▸ Auto-save                                 │
│    Depth 5 · HP 45/60 · 12 kills · 02:30    │
│    [Auto — read only]                        │
│                                              │
│  ▸ Manual Save                               │
│    Depth 4 · HP 50/60 · 8 kills · 01:45     │
│    [Save Here] [Overwrite]                   │
│                                              │
│  [Back]                                      │
└──────────────────────────────────────────────┘
```

### Load Screen (all characters)

Flat list sorted by most recent `savedAt`:

```
┌──────────────────────────────────────────────┐
│  Load Game                                   │
│                                              │
│  ▸ Alaric (auto-save)          2 min ago     │
│    Depth 5 · HP 45/60 · 12 kills            │
│                                              │
│  ▸ Brynn (manual save)         15 min ago    │
│    Depth 3 · HP 30/40 · 6 kills             │
│                                              │
│  ▸ Alaric (manual save)        1 hr ago      │
│    Depth 4 · HP 50/60 · 8 kills             │
│                                              │
│  [Back]                                      │
└──────────────────────────────────────────────┘
```

Each entry includes character name, save type badge, and the character's
stats. Clicking loads that specific save. A delete button is also available.

### Legacy Save Migration

Old saves under `roguelike_save_0..4` are detected on startup:
1. For each occupied legacy slot, create a character record with a generated name
2. Move the blob to the new key scheme (`roguelike_save_{newId}_0` for auto,
   `roguelike_save_{newId}_1` for manual)
3. Delete old keys
4. This runs once — after migration, legacy keys are gone

### EngineActions Changes

```ts
// Before
getSaveSlots: () => SaveSlotSummary[];
onSaveToSlot: (index: number) => void;
onLoadFromSlot: (index: number) => void;
onDeleteSaveSlot: (index: number) => void;

// After
getSaveSlots: () => SaveSlotSummary[];           // current character's slots
getAllSaves: () => CharacterSaveSummary[];        // all characters, sorted
onSaveToSlot: (index: number) => void;           // saves to current character's slot
onLoadSave: (characterId: string, index: number) => void;
onDeleteSave: (characterId: string, index: number) => void;
onDeleteCharacter: (characterId: string) => void;
```

## Tasks

- [ ] **T1** — Create `src/persistence/name-generator.ts` with a fantasy name list and `generateName()`.
- [ ] **T2** — Create `src/persistence/character-registry.ts` with `CharacterRecord`, CRUD operations, and `MAX_CHARACTERS`.
- [ ] **T3** — Refactor storage key scheme: per-character keys (`roguelike_save_{id}_{slot}`), per-character metadata.
- [ ] **T4** — Add `characterId: string` to `SaveBlob`; handle missing field in `parseSaveBlob()`.
- [ ] **T5** — Update `save-slots.ts`: `listSlots(characterId)`, `listAllSaves()`, `saveToSlot(characterId, index)`, `loadFromSlot(characterId, index)`, `deleteSlot(characterId, index)`.
- [ ] **T6** — Update `game.ts`: store `currentCharacterId`, create character on new game, include `characterId` in blob, read on load.
- [ ] **T7** — Update `EngineActions` and `UIContext.tsx` with new signatures.
- [ ] **T8** — Update `SaveScreen.tsx` to show only current character's slots.
- [ ] **T9** — Update `LoadScreen.tsx` to show all saves across characters, sorted by time, with character name and save type.
- [ ] **T10** — Update `MainMenu.tsx` "Continue" to use `getMostRecentSlot()` (already works across characters).
- [ ] **T11** — Add legacy save migration routine (detect old keys, create character records, move data).
- [ ] **T12** — Write unit tests: character CRUD, per-character slot isolation, legacy migration, name generation, cascade delete.
- [ ] **T13** — Update `src/persistence/index.ts` barrel exports.
- [ ] **T14** — Update `docs/technical/save-load.md` to document per-character architecture.

## Edge Cases

| Scenario | Expected behavior |
|----------|-------------------|
| Max characters reached, player starts new game | Error message: "Maximum characters reached. Delete a character to start a new game." |
| All names taken | Append numbering: "Alaric II", etc. |
| Legacy saves on first run after update | Auto-migrated to new character records. Player sees them with generated names. |
| Delete character with both slots occupied | Both slots wiped, character removed from registry. |
| Load a save from a different character while playing | Current game state is discarded (same as today). `currentCharacterId` updates. |
| Save screen opened — only 2 slots visible | Auto-save (read-only) + manual save. No confusion with other characters. |
| Two characters with same auto-generated name | Possible but harmless — characters are identified by UUID, name is display-only. |
| localStorage full when creating character | Character creation fails before any slots are written. Error surfaced. |

## Dependency

This plan is a **prerequisite** for the **Permadeath & Save Modes** plan.
The mode system (permadeath/adventure) layers behavioral rules on top of the
per-character slot infrastructure built here.
