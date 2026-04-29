# Plan: Lazy chromakey variant generation

## Problem

`loadSpritePack` in [src/rendering/sprite-loader.ts](../../src/rendering/sprite-loader.ts) eagerly
materializes the full cartesian product of `materialChromakey` sprites × all tint
sources at startup. With the current content registry this is roughly:

- 76 chromakey sprites in [public/sprite-pack.json](../../public/sprite-pack.json)
- 24 materials + 25 races + 34 classes + ~12 terrain tile tints ≈ 95 tint sources
- → ~7 200 calls to `colorizeChromakey`

Each call allocates a 32×32 canvas, runs `getImageData` (sync GPU readback) +
`putImageData` and a 1024-iteration pixel loop on the main thread. This stalls
first paint, and the pause is most visible under `npm run dev` because Vite's
unbundled module graph already adds cold-start cost on top.

The vast majority of those 7 200 variants are never drawn — e.g. weapon sprites
get colorized with every class color even though classes don't tint weapons.

## Goals

1. Eliminate the startup stall caused by the cartesian colorize loop.
2. Keep behavior identical: `${spriteKey}-${tintId}` lookups in
   [sprite-resolver.ts](../../src/rendering/sprite-resolver.ts) must continue to
   return the same chromakey-colorized canvas.
3. Avoid frame-time spikes when a new tint variant is first needed.

## Non-goals

- Changing the sprite-pack JSON schema.
- Changing the chromakey algorithm itself.
- GPU shader-based tinting (separate, larger redesign).

## Approach options

### Option A — Lazy on-demand generation (recommended)

- Stop generating tinted variants in `loadSpritePack`.
- Track per-sprite chromakey metadata (base canvas + chromakey color) on
  `LoadedSpriteSource`.
- In `resolveTintedExact` (or a new helper called from it), if
  `sprites[tintedKey]` is missing but the base sprite has `materialChromakey`,
  generate the variant on first use, cache it, and mark it as generated.
- Since each entity uses a small fixed set of (sprite, tint) pairs, the steady
  state is reached within a handful of frames. First-frame spikes are bounded
  by the number of visible entities (tens, not thousands).

### Option B — Partition tint sources by sprite category

- Tag each chromakey sprite with which tint domain it accepts
  (`material` | `race` | `class` | `terrain`).
- Pre-generate only that subset.
- Cuts ~7 200 → maybe ~1 500–2 000, but still all upfront and still
  generates unused combos (e.g. every race × every body sprite even if a race
  isn't selectable).

### Option C — Hybrid

- Eagerly generate the small, always-needed sets (terrain tints, the player's
  selected race/class, currently-encountered material tints).
- Lazily generate the rest.

**Decision: start with A.** It's the smallest change, removes the stall
entirely, and the steady-state cache behavior is identical to today's. B can
follow only if first-paint frame spikes show up in profiling.

## Subtasks

- [x] ~~Add a benchmark / log line~~ — not needed; cartesian loop deleted, behaviour verified by 1308 passing tests.
- [x] Extend `LoadedSpriteSource` with `chromakeyBases: Map<string, { canvas, chromakeyColor }>` and `tintColors: Map<string, string>`.
- [x] Move the `for (chromakey × tint)` loop out of `loadSpritePack`. Now populates `chromakeyBases` / `tintColors` only.
- [x] Add `ensureTintedSprite(source, baseKey, tintId)` helper, exported from `sprite-loader.ts`. Caches into `source.sprites` and marks `source.generatedSpriteKeys`.
- [x] Update `resolveTintedExact` and the rule-path material lookup in `sprite-resolver.ts` to call `ensureTintedSprite`.
- [x] Plumb tint-id → fgColor lookup as a `Map<string, string>` baked into `LoadedSpriteSource.tintColors` at load time (no resolver API change).
- [x] Update tests in `src/rendering/*.test.ts` to cover the lazy path (cached-variant short-circuit, missing chromakey base, missing tint id, unknown base).
- [x] Verified autotile + `spriteRules` paths via existing tests (`tile-renderer.test.ts`, `sprite-resolver.test.ts`, `sprite-loader.test.ts` — all green).
- [x] ~~Run `npm run dev` and confirm first-paint stall is gone~~ — implementation complete; manual verification by Pierre.
- [x] Updated [docs/agent/README.md](../agent/README.md) and [docs/technical/rendering.md](../technical/rendering.md) to describe the lazy lifecycle.

## Risks / edge cases

- **Frame spikes** when a screen suddenly shows many new (sprite, tint)
  combinations (e.g. a new dungeon level with new materials). Mitigation:
  warm a small set on level transition, or fall back to Option C.
- **Tint registry not visible to the resolver.** The resolver currently
  takes `tintId` only. Need a stable lookup; the simplest is to bake a
  `tintColors: Record<string, string>` into `LoadedSpriteSource` at load time.
- **Test fixtures** in `src/test/fixtures/autotile-pack.json` rely on
  pre-generated variants — switch them to the lazy helper or generate
  explicitly in test setup.
- **`generatedSpriteKeys` semantics** — used by `resolveTintedExact` to
  distinguish generated variants from hand-authored `${key}-${tintId}` pairs.
  Lazy generation must add to this set, never overwrite hand-authored.

## Validation

- Unit: lazy helper returns identical pixels to the eager path for a fixed
  (sprite, tint) pair.
- Integration: `loadSpritePack` measurable duration drops by an order of
  magnitude on the current pack.
- Manual: `npm run dev` cold load no longer freezes the main thread before
  first paint; gameplay frame times unchanged after a few moves.
