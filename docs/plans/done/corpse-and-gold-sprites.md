# Corpse & gold drop sprites

Give dead creatures and gold piles proper sprites in tile mode, and
keep the gold sprite in sync with the pile amount so future merging /
throwing / stacking mechanics work without drift.

## Scope

**In-scope**

- New sprite pack entries: `corpse-skeleton`, plus `gold-N` for each
  available coin-pile sprite tier.
- On death, set `renderable.spriteKey = 'corpse-skeleton'` in
  `kill()`. ASCII mode unchanged (still `%`).
- Helper `pickGoldSpriteKey(amount): string` that picks the largest
  `gold-N` whose N ≤ amount; falls back to `gold-1` for any positive
  amount.
- `spawnGoldDrop` calls the helper when setting the renderable.
- Helper exported so any future gold-amount mutation (merge, throw)
  can re-apply it.

**Out-of-scope**

- Gold merging itself (not implemented today; helper is the hook
  point for when it is).
- Blood-stain entities (deferred — future "spawn a second visual-only
  entity with just a Renderable on death").
- Per-race corpse sprites (generic skeleton only for now).

## Sprite tiers

Available coin sprites: amounts 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 19,
23, 25 (14 tiers). Mapping: largest tier ≤ amount. Amounts above 25
use the 25-coin sprite.

## Implementation

- Add keys to `public/sprite-pack.json`:
  - `corpse-skeleton`
  - `gold-1` through `gold-25` at the 14 available tiers
- `src/game/entity.ts`:
  - Add `export const GOLD_SPRITE_TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 19, 23, 25] as const;`
  - Add `export function pickGoldSpriteKey(amount: number): string`
  - Update `spawnGoldDrop` to set `renderable.spriteKey`.
- `src/mechanics/combat.ts`:
  - In `kill()`, set `renderable.spriteKey = 'corpse-skeleton'`.

## Tasks

- [x] Write plan (this file).
- [ ] Gather tile indices from the new tileset for:
      - corpse-skeleton
      - 14 gold tiers
- [x] Update `public/sprite-pack.json` with new entries (index 0
      placeholders; real indices to be filled in by Pierre).
- [x] Add `pickGoldSpriteKey` + `GOLD_SPRITE_TIERS` in
      `src/game/entity.ts`.
- [x] Update `spawnGoldDrop` to call the helper.
- [x] Update `kill()` in `src/mechanics/combat.ts` to set corpse
      sprite key.
- [x] Run `npm test`.
- [x] Run `npm run build`.
- [ ] Manual verification in tile mode: kill an enemy → skeleton
      sprite; drop gold of various amounts → correct tier sprite.
      (Deferred until real indices are populated.)
- [ ] Commit (plan file to `done/` in same commit).

## Risks

- If no tile sprite is present for `corpse-skeleton` or `gold-N`,
  `resolveSpriteKey` falls back to the `%`/`$` glyph — acceptable
  degradation.
- ASCII renderer is unaffected (it uses `r.glyph`, not `spriteKey`).

## Success criteria

- Skeletons replace `%` glyphs in tile mode for dead creatures.
- Gold piles show amount-appropriate sprites.
- No visual regression on living creatures or items.
- `pickGoldSpriteKey` is the single source of truth for the gold
  amount→sprite mapping, ready to be reused by future merge logic.
