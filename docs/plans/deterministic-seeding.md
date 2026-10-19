# M1: Deterministic seeding

Status: done; deleted in the commit that follows.

## Goal

A run is fully determined by its `worldSeed` and the player's inputs. The same seed builds the same floors (layout, tile visuals, monsters, their gear, loot), and the same seed plus the same actions give the same combat and throw rolls, even across a save and load. The simulation harness, playtest capture and bug reproduction all need this.

## Acceptance criteria

- WHEN a floor is built twice from the same `worldSeed` and level, THE SYSTEM SHALL produce identical tiles (`tileId` and `visualSeed`), spawn, stairs and entities (template, position, equipment, inventory, item material, enchantments, enhancement).
- WHEN floor N is reached by descending or by the dev jump, THE SYSTEM SHALL build the same floor N for the same `worldSeed`. Entity ids may differ, because the carried player's ids are claimed first; the content does not.
- WHEN two runs start from the same `worldSeed` and receive the same sequence of actions, THE SYSTEM SHALL reach identical save blobs, apart from `savedAt` and `elapsedTime`.
- WHEN a run is saved and loaded between turns, THE SYSTEM SHALL roll the same outcomes afterwards as the same run that was never saved.
- WHEN a new game starts, THE SYSTEM SHALL use `CharacterCreationOptions.seed` if given, otherwise draw a fresh `worldSeed`.
- WHEN the test room starts, THE SYSTEM SHALL draw a fresh `worldSeed`, so its turn rolls are seeded too.
- IF code under `src/` outside tests reads `Math.random`, THEN `npm run lint` SHALL fail. The two exceptions are the run-seed draw and the character name generator, each with an inline disable that gives the reason.
- WHEN `descent.sim.test.ts` runs, THE SYSTEM SHALL build each run from a fixed seed named in the test title. `SIM_SEED` SHALL replay a single seed.

## Design

### Where randomness is drawn today

| Source | Site |
| --- | --- |
| Floor base seed | `src/map/game-map.ts:196` (`Math.random`, so `worldSeed` reproduces nothing) |
| Tile `visualSeed` | `src/map/game-map.ts:31-33`, `:58` |
| Monster gear | `src/map/generation/population/monster-spawning.ts:187` (`equipEnemy` without `rng`, defaults to `Math.random`) |
| Loot items | `src/map/generation/population/default-loot.ts:148` (`generateItem` without `rng`) |
| Combat rolls | `src/mechanics/combat.ts:254`, `:265`, `:280`, `:286`; `src/mechanics/dice.ts:8` |
| Throw landing | `src/mechanics/throw.ts:48`, `:62`, `:74` |
| `Math.random` defaults | `src/mechanics/power/item-gen.ts:121`, `:188`, `equip-enemy.ts:87`, `range-gating.ts:109` |
| Local mulberry32 copies | `src/map/generation/orchestrator.ts:81-90`, `population/placement-context.ts:12-20` |
| Local shuffles | `src/mechanics/power/equip-enemy.ts:69-76`; `src/map/generation/generators/lake.ts:60` (`sort(() => rng() - 0.5)`, biased and sort-implementation dependent) |
| Run seed (kept) | `src/game/game.ts:1022` |
| Character name (kept, pre-run) | `src/persistence/name-generator.ts:59`, `:62` |

The engine's `@pierre/ecs/modules/rng` (`RandomFn`, `makeSeededRng` = mulberry32, `shuffle`, `pick`, `randomInt`) already exists at the pinned engine commit `8a36ef2`. No engine change is needed, and the CI `ref:` stays as it is. Its mulberry32 is bit-identical to the local copies, so the generation stream does not change.

### Seed tree

```
worldSeed                        u32, drawn once per new game, saved as engine.worldSeed
├─ floorSeed(level)            = deriveSeed(worldSeed, SEED_DOMAIN.floor, level)
│  ├─ attemptSeed(a)           = mixSeed(floorSeed, a)                 existing, run-theme.ts
│  │  ├─ generation rng        = makeSeededRng(attemptSeed)
│  │  └─ population rng        = makeSeededRng(deriveSeed(attemptSeed, SEED_DOMAIN.population))
│  └─ tile visualSeed(x, y)    = deriveSeed(floorSeed, SEED_DOMAIN.visual, x, y)
└─ turnRng(turnNumber)         = makeSeededRng(deriveSeed(worldSeed, SEED_DOMAIN.turn, turnNumber))
```

Today the population reuses the generation seed, so its stream replays the generators' draws. Giving it its own sub-seed removes that correlation. It changes population output for a given seed, which is acceptable before 1.0.

New `src/mechanics/seed.ts`:

- `SEED_DOMAIN` (`as const`: `floor`, `population`, `turn`, `visual`).
- `deriveSeed(seed, ...parts: number[]): number` folds each part in and runs a full-avalanche 32-bit finalizer (murmur3 `fmix32`) after each one, so neighbouring inputs (floor 3 and floor 4) give unrelated seeds.
- `floorSeed(worldSeed, level)`, `turnRng(worldSeed, turnNumber): RandomFn`.
- `createRunSeed()`: the one sanctioned gameplay `Math.random` call.

### Runtime rolls: one stream per turn, derived rather than stored

At the start of each tick, the context gets `ctx.rng = turnRng(worldSeed, turnNumber)`. Player action, AI and Regen then draw from it in scheduler order.

- Why: saves happen between ticks, so `(worldSeed, turnNumber)` is the entire RNG state, and both are already in the save. Nothing new is persisted, no draw counter is needed, and a capture of (seed, floor, turn) pins the next rolls exactly, which the roadmap's capture hotkey needs.
- Rejected: one persistent stream for the whole run, which is the backlog's wording. Its state would have to be saved, and the engine's `makeSeededRng` hides that state. Saving it would take an engine change or a local mulberry32 copy, the very thing this item removes.
- A rejected action (`turnSpent` false) gets the same turn number as the next tick. It draws nothing today, and even if it did, the outcome would still depend only on the input sequence.

### Plumbing

- `TurnContext.rng: RandomFn` (`src/types/system.ts`) is filled in `Game.buildContext` from `turnRng(this.worldSeed, this.pipeline.turnNumber)`. `ActionContext.rng` (`src/systems/action-executor.ts:31`) is filled from it in `player-action.ts:50` and `processAI` (`src/systems/ai.ts:34`, which gains an `rng` parameter).
- `rng` becomes a required parameter of `resolveAttack`, `meleeAttack`, `performSingleAttack`, `rollDice`, `resolveThrowLanding`, `generateItem`, `generateItemBase`, `equipEnemy` and `pickWeighted`. A required parameter turns a missed stream into a type error instead of silent nondeterminism. `roll1d20` has no caller and is deleted.
- Population: `default-loot.ts` passes `ctx.rng` to `generateItem`, and `monster-spawning.ts` passes `ctx.rng` to `equipEnemy`.
- Generation: `buildFloor(level, worldSeed, carried?)` (`src/game/floor.ts`) and `generateDungeon(theme, level, floorSeed, world?)`. The orchestrator and placement context use the engine's `makeSeededRng`; both local `createRng` are deleted. `run-theme.ts` passes the population sub-seed. `equip-enemy.ts` uses the engine `shuffle` on a copy, and `lake.ts` uses the engine `shuffle`.
- `GameMap`: `randomVisualSeed` is deleted. A tile created without a seed (the constructor fill, `setTile` without `preserveVisuals`, the test room) takes the existing deterministic `coordinateVisualSeed(x, y, tileId)`. `generateDungeon` sets each tile's `visualSeed` from the floor seed.
- `Game`: `startNewGame` uses `opts.seed ?? createRunSeed()`, `startTestRoom` draws a seed, and `generateLevel` passes `worldSeed`. `CharacterCreationOptions` gains `seed?: number`, which tests and the future simulation harness use. The UI does not expose it.
- Test helpers: `createTurnHarness` accepts `worldSeed?` (default fixed) or `rng?` (a fixed stream for a sure hit or kill), and the comment at `src/test/helpers.ts:197` is updated. Tests that stub `Math.random` (`combat.test.ts`, `throw.test.ts`, `ranged.test.ts`, `action-executor.test.ts`, `turn-pipeline.test.ts`, `encounter-tuning.test.ts`) inject an `rng` instead.

### Lint guard (modifies `eslint.config.ts`, so approve this diff explicitly)

```ts
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-properties': ['error', {
        object: 'Math',
        property: 'random',
        message: 'Gameplay randomness draws from a seeded RandomFn (ctx.rng, the floor rng). See docs/technical/map-generation.md.',
      }],
    },
  },
```

Of the possible guards, this is the cheapest. Without it, the next feature that reaches for `Math.random` quietly breaks reproducibility, and nothing notices until a bug cannot be replayed.

### Edge cases and failure modes

- Saves: `worldSeed` and `turnNumber` are already saved, and `SAVE_VERSION` stays 0. An existing save loads; its later floors derive from its saved seed.
- Iteration order: `Map` and `Set` iterate in insertion order, and entity ids come from a deterministic allocator, so AI order is reproducible. The Game-level determinism test guards this, rather than an argument about it.
- Wall-clock time (`Date.now`) feeds only `elapsedTime` and the autosave interval. Neither changes world state, so the save comparison excludes `elapsedTime`.
- Floor N by jump or by descent: only the carried player's ids differ, so the floor comparison normalises entities by position and content, not by id.

### Not in scope

- Player-facing seeds and seed entry ([M3] backlog).
- Capture hotkey, simulation bot, spectator mode ([M1] Playtest tooling backlog entry).
- The weighted `TileBinding` bug (`theme.ts:173-185`, existing backlog entry). It now has a seeded source available, but fixing it changes theme resolution and is its own item.

No UI change, so no Claude Design canvas.

## Checklist

Verification for every item: `npm run lint`, `npm test`, `npm run build`, with no new problems against the baseline taken before the first item.

- [x] **1. Seed module.** Add `src/mechanics/seed.ts` as designed, plus `seed.test.ts`: `deriveSeed` is stable for fixed inputs (pin two values), differs for neighbouring parts and domains, returns a u32; `turnRng` gives the same sequence for the same `(seed, turn)` and a different one for `turn + 1`.
- [x] **2. Generation seeding.** `orchestrator.ts` and `placement-context.ts` use the engine's `makeSeededRng`, and their local `createRng` are deleted. `run-theme.ts` passes the population sub-seed. `game-map.ts`: `generateDungeon(theme, level, floorSeed, world?)`, `randomVisualSeed` deleted, deterministic default `visualSeed`, generated visual seeds from the floor seed. `floor.ts`: `buildFloor(level, worldSeed, carried?)`. Callers are updated (`game.ts`, `descent.sim.test.ts`, other tests).
- [x] **3. Required `rng` in power and population code.** Remove the `Math.random` defaults from `item-gen.ts`, `equip-enemy.ts` and `range-gating.ts`; pass `ctx.rng` in `default-loot.ts` and `monster-spawning.ts`; swap the engine `shuffle` into `equip-enemy.ts` and `lake.ts`. Update their tests.
- [x] **4. Floor determinism test.** In `src/game/floor.test.ts` (new, or extend the existing one): `buildFloor(level, seed)` twice gives equal `map.toJSON()` and an equal normalised entity list, for levels 1 and 5. A different seed gives a different floor 1. Floor 3 built with a carried player equals floor 3 built fresh, compared by content.
- [x] **5. Runtime rolls.** Add `TurnContext.rng` and `ActionContext.rng`; give `processAI` an `rng` parameter; require `rng` in `combat.ts` (`resolveAttack`, `meleeAttack`, `performSingleAttack`), `dice.ts` (`rollDice`; delete `roll1d20`), `throw.ts` and the ranged and throw paths in `action-executor.ts`. `Game.buildContext` sets `rng`; `startNewGame` honours `opts.seed`; `startTestRoom` draws a seed. `CharacterCreationOptions.seed?`. Turn harness options per the design. Convert every `Math.random` stub in tests to an injected `rng`.
- [x] **6. Run determinism test.** In `src/game/determinism.test.ts` (jsdom, `createTestGame`): two games started with `seed: 1234` get the same fixed list of actions through `actions.submitAction`, including attacks, and their `getSerializableState()` match apart from `savedAt` and `engine.elapsedTime`. The save and load case: game A plays N actions, `loadFromState` loads A's blob into game B, both play M more actions, and the blobs match. Pick actions that reach combat on the seed; assert that at least one attack event happened, so the test cannot pass vacuously. Drive with `submitAction`, not `pressKey`: both games listen on `window`.
- [x] **7. Lint guard.** Add the `eslint.config.ts` block above. Add an `eslint-disable-next-line no-restricted-properties` with its reason at `createRunSeed` and in `name-generator.ts`. Confirm `npm run lint` fails on a scratch `Math.random()` in `src/` and passes after removing it.
- [x] **8. Simulation seeds.** `descent.sim.test.ts` gives each run `seed = run + 1` and puts the seed in the test title; `SIM_SEED` runs only that seed. Update the AGENTS.md command line.
- [x] **9. Docs.** `docs/technical/map-generation.md` "RNG and reproducibility": replace with the seed tree. `docs/technical/architecture.md:74`: add `rng` to the `TurnContext` fields. `docs/technical/save-load.md`: `worldSeed` reproduces floors and rolls. `docs/decisions.md`: add "Turn rolls use a stream derived per turn, not a stored run stream". `AGENTS.md` Invariants: gameplay randomness draws only from a seeded `RandomFn` (`src/mechanics/seed.ts`), enforced by lint. Delete the `[M1] Deterministic seeding` entry from `docs/backlog.md`, and the "Deterministic seeding … comes first" sentence from `docs/roadmap.md`. Run the stale-wording self-check, and `scripts/docs.test.ts` for links.
- [x] **10. Review and close.** Run a peer review (Sonnet, fresh context, read-only) against these criteria; fix blocking findings, at most 3 rounds. Move anything deferred to `docs/backlog.md`. Delete this plan in the feature's final commit.
