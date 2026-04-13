# Character Creation Screen

## Overview

Replace the instant "New Game" button with a character creation screen where the
player picks a **name**, **race**, **class**, and **save mode** before starting.
The race/class data and `player()` builder infrastructure already exist — the
main work is adding a UI screen and threading the choices through
`startNewGame()` → `createPlayer()`.

## UI Design

Layout: name input top → 3-column (race list | class list | preview) →
save mode toggle → back/start buttons.

```
┌─────────────────────────────────────────────────────────────────┐
│                      CREATE CHARACTER                           │
├─────────────────────────────────────────────────────────────────┤
│  Name: [____________________]  [🎲 Random]                     │
├─────────────────────────────────────────────────────────────────┤
│  RACE               CLASS              PREVIEW                  │
│  ┌──────────────┐  ┌──────────────┐   ┌───────────────────────┐│
│  │ ▸ Human      │  │ ▸ Warrior    │   │     [Sprite]          ││
│  │   balanced   │  │              │   │   Human Warrior       ││
│  │              │  │   Rogue      │   │                       ││
│  │   Dwarf      │  │              │   │  ── Stats ──          ││
│  │   +4 CON     │  │   Mage       │   │  STR  10   AGI  10   ││
│  │   +2 STR     │  │              │   │  DEX  10   CON  10   ││
│  │   +2 WIL     │  │              │   │  INT  10   WIL  10   ││
│  │   -2 AGI     │  │              │   │  PER  10   LCK  10   ││
│  │   -2 INT     │  │              │   │                       ││
│  │              │  │              │   │  HP  23    MP  12     ││
│  │   Elf        │  │              │   │                       ││
│  │   +4 INT     │  │              │   │                       ││
│  │   +2 DEX     │  │              │   │                       ││
│  │   +2 PER     │  │              │   │                       ││
│  │   +2 AGI     │  │              │   │                       ││
│  │   -2 STR     │  │              │   │                       ││
│  │   -2 CON     │  │              │   │                       ││
│  └──────────────┘  └──────────────┘   └───────────────────────┘│
├─────────────────────────────────────────────────────────────────┤
│          [ Permadeath ]    [ Adventure ]                        │
├─────────────────────────────────────────────────────────────────┤
│              [ ← Back ]          [ Start Game → ]               │
└─────────────────────────────────────────────────────────────────┘
```

### UI Behavior

- **Name**: blank by default, randomize button generates via `generateName()`,
  auto-generate if empty on Start
- **Race list**: scrollable, shows delta-only stats from configurable baseline
  (default: human), colored green/red
- **Class list**: scrollable, all classes shown, incompatible classes greyed out
  with no sprite preview
- **Preview**: sprite via `resolveSpriteUrl()`, full computed stats with
  green/red coloring vs baseline
- **Save mode**: Permadeath / Adventure toggle
- **Defaults**: pre-selected race + class configurable (default: human + warrior)
- **Baseline**: configurable (default: human) — for stat delta coloring

---

## Checklist

### Phase 1 — Data Plumbing (engine + persistence)

- [x] **1.1** Define `CharacterCreationOptions` type in `src/types/system.ts`
  — `{ name: string; raceId: string; classId?: string; mode: SaveMode }`
- [x] **1.2** Create `src/config/character-creation.ts` with configurable
  defaults: `BASELINE_RACE_ID`, `DEFAULT_RACE_ID`, `DEFAULT_CLASS_ID`
- [x] **1.3** Update `createCharacter()` in
  `src/persistence/character-registry.ts` to accept explicit `name` + `mode`
  instead of auto-generating
- [x] **1.4** Update `Game.startNewGame()` in `src/game/game.ts` (~line 769) to
  accept `CharacterCreationOptions`, pass `name`/`mode` to `createCharacter()`,
  store `raceId`/`classId` for level generation
- [x] **1.5** Update `createPlayer()` in `src/game/entity.ts` (~line 17) to
  accept race/class/name and build a dynamic template via `player()` from
  `builders.ts` instead of hardcoded `PLAYER_TEMPLATE`
- [x] **1.6** Wire `generateLevel()` in `src/game/game.ts` (~line 203) to use
  stored character options when calling `createPlayer()`
- [x] **1.7** Update `EngineActions` interface in `src/ui/UIContext.tsx` —
  change `onNewGame: () => void` → `onNewGame: (opts: CharacterCreationOptions) => void`

### Phase 2 — Character Creation Screen (UI)

- [x] **2.1** Add `'character-creation'` to `ScreenId` in `src/ui/store.ts`
- [x] **2.2** Create `src/ui/screens/CharacterCreation.tsx` — Preact component
  with name input, race picker, class picker, save mode toggle, stat preview,
  sprite preview, start/back buttons
- [x] **2.3** Create `src/ui/screens/CharacterCreation.module.css` — retro
  monospace theme matching existing screens
- [x] **2.4** Register screen in `src/ui/App.tsx` — add conditional render for
  `'character-creation'`
- [x] **2.5** Update MainMenu in `src/ui/screens/MainMenu.tsx` — "New Game"
  button calls `pushScreen('character-creation')` instead of `engine.onNewGame()`

### Phase 3 — Tests & Validation

- [x] **3.1** Update existing tests for changed `startNewGame()`,
  `createCharacter()`, `onNewGame()` signatures
- [ ] **3.2** Add new tests: creation options → correct player entity stats,
  class filtering by race
- [x] **3.3** Build + lint + test pass (`npm run build`, `npm run lint`,
  `npm test`)

---

## Relevant Files

| File | Change |
|------|--------|
| `src/types/system.ts` | Add `CharacterCreationOptions` type |
| `src/config/character-creation.ts` | **New** — configurable defaults |
| `src/persistence/character-registry.ts` | `createCharacter()` accepts name + mode |
| `src/game/game.ts` | `startNewGame(opts)`, store options, thread to `generateLevel()` |
| `src/game/entity.ts` | `createPlayer()` accepts race/class, builds dynamic template |
| `src/content/builders.ts` | Already supports `player({ name, raceId, classId })` — no change |
| `src/ui/UIContext.tsx` | Update `EngineActions.onNewGame` signature |
| `src/ui/store.ts` | Add `'character-creation'` to `ScreenId` |
| `src/ui/screens/CharacterCreation.tsx` | **New** — main screen component |
| `src/ui/screens/CharacterCreation.module.css` | **New** — screen styles |
| `src/ui/App.tsx` | Add character-creation screen route |
| `src/ui/screens/MainMenu.tsx` | New Game → `pushScreen('character-creation')` |
| `src/content/player.ts` | Kept as test default, no longer used in prod |
| `src/content/registry.ts` | Already has `getAllRaces()`, `getAllClasses()` — no change |
| `src/types/race.ts` | Already has `getValidClassIds()` — no change |
| `src/rendering/sprite-urls.ts` | Already has `resolveSpriteUrl()` — no change |

## Verification

1. `npm run build` passes (type-check + bundle)
2. `npm run lint` passes
3. `npm test` passes (existing + new tests)
4. Manual: click "New Game" → see creation screen → pick race/class/name/mode →
   start game → verify player has correct stats/glyph/color/sprite

## Decisions

- **Classes remain identity-only** — stat preview only reflects race stats
- **Name field** — blank by default, randomize button, auto-generate on Start
  if empty
- **PLAYER_TEMPLATE** — kept as test/fallback default, no longer used in prod
- **Sprite preview** — uses `resolveSpriteUrl()` with fallback chain
  (race-class → race → glyph)
- **Incompatible classes** — shown but greyed out, no sprite preview for them
- **Stat baseline** — configurable in `src/config/character-creation.ts`
  (default: human) — race list shows deltas, preview shows full stats with
  green/red vs baseline
- **Default selections** — configurable (default: human + warrior)
- **Configurables location** — dedicated `src/config/character-creation.ts`

## Scope Boundaries

**Included:**

- Race selection (3 playable: Human, Dwarf, Elf) in scrollable list with stat
  deltas
- Class selection (3: Warrior, Rogue, Mage) in scrollable list, incompatibles
  greyed out
- Name input with randomize button
- Save mode selection (Permadeath / Adventure)
- Sprite preview for selected combination
- Full stat preview with green/red coloring vs baseline
- Thread choices through to player entity creation
- Configurable baseline race, default race, default class

**Excluded:**

- Class stat bonuses (classes remain identity-only)
- Custom attribute point allocation
- Lore text or race/class descriptions
- Sound effects or animations
