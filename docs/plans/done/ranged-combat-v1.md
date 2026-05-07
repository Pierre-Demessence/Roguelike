# Ranged Combat — V1 Implementation Plan

> See `docs/gamedesign/research/ranged-combat.md` for the full design rationale.
> V1 ships infinite-ammo ranged combat (small crossbow), reusing the existing targeting controller and `resolveAttack` pipeline. Ammo, dual-fire, AI kiter, and projectile entities are deferred.

## Scope

- One new tag (`Tag.WeaponRanged`).
- Two new optional `WeaponStats` fields (`range`, `accuracyFalloffPerTile`).
- One new action (`rangedAttack`).
- One new action executor.
- One new targeting helper (`enterRangedTargeting`).
- One new keybind (`f`).
- Click-on-visible-enemy with a ranged weapon equipped → auto-fire instead of auto-path.
- Strict friendly-fire (first entity along the trajectory takes the hit).
- DEX-driven accuracy (mirrors `computeThrowAccuracy`).
- One new content item: small (hand) crossbow, one-handed, `range: 6`.

## Out of scope

- Ammo / quiver / arrow recovery (V2).
- Reach melee weapons (data model supports them but no behavior change yet).
- Dual-wield ranged firing both weapons.
- Enemy ranged AI (separate task).
- Projectile entity / mid-flight effects.
- Cover / partial cover rules.
- Point-blank accuracy penalty.

## Subtasks

- [x] **Data model**
  - [x] Add `Tag.WeaponRanged` to `src/types/item-tags.ts` (or wherever the tag enum lives).
  - [x] Add optional `range?: number` and `accuracyFalloffPerTile?: number` to `WeaponStats` in `src/components/equipment.ts`. Update `parseWeaponStats` to read them with defaults `1` / `0`. Defaults preserve melee behavior.
  - [x] Add a small helper `isRangedWeapon(item | tags): boolean` (presence of `WeaponRanged` tag). One source of truth for the dispatch check.

- [x] **Action**
  - [x] Add `{ type: 'rangedAttack'; weaponSlot: EquipmentSlot; targetX: number; targetY: number }` to `WorldAction` union in `src/types/actions.ts`.
  - [x] Whitelist `'rangedAttack'` in `src/systems/player-action.ts`.
  - [x] Add `rangedAttack` executor in `src/systems/action-executor.ts`:
    - Validate slot has a weapon equipped, has `WeaponRanged` tag.
    - Validate distance ≤ `weapon.range` (Chebyshev).
    - Validate LoS via `hasLineOfSight`.
    - Walk Bresenham trajectory from origin → target; pick **first blocking entity with a fighter** (strict friendly fire). If no entity along the line, the shot misses into open space.
    - Build attacker stats with `weapon = ranged weapon`; **swap STR-derived damage bonus for DEX-derived** (or apply DEX modifier only — see note below). For V1 simplest: copy attacker stats, override `weapon`, use distance-based accuracy penalty.
    - Apply `accuracyFalloffPerTile * distance` as a flat accuracy malus on the resolved attack.
    - Call `resolveAttack`. Emit events identical to `meleeAttack`. Log line.
    - End turn (turn cost = 1 action like melee).
    - **Stat decision (V1):** keep damage bonus = STR mod (matches melee/throw), but accuracy uses DEX mod via `accuracyBonus + dexMod * k - distance * falloff`. Simplest. Future hook: per-weapon `damageStat` flag.

  Actually simpler V1: attacker stats are computed normally (STR damage), and the *only* behavioral diff for ranged is (a) distance accuracy falloff and (b) trajectory targeting. The "DEX-driven" framing in the design doc applies to *accuracy* — damage is whatever the weapon's dice + STR mod produce, same as melee. Re-read: yes, this matches typical roguelike conventions and avoids touching `computeCombatStats`.

- [x] **UI / Targeting**
  - [x] Create `src/ui/ranged-targeting.ts` with `enterRangedTargeting(weaponSlot, weapon, submitAction, playerPos)`:
    - Build `TargetingConfig` with `mode: 'ranged'`, `requiresLOS: true`, `showRangeOverlay: true`, `showTrajectory: true`, `maxRange = weapon.range`, `minRange: 1`.
    - `tooltipInfo(x, y, dist)` shows accuracy %, range, damage dice (mirrors throw tooltip).
    - `onConfirm` submits `{ type: 'rangedAttack', weaponSlot, targetX, targetY }`.
  - [x] Hook `f` keybind in `src/game/game.ts` input handler:
    - Find equipped ranged weapon (MainHand first, then OffHand).
    - If none: log "You have no ranged weapon equipped." and bail.
    - Else: call `enterRangedTargeting(slot, weapon, …)`.
  - [x] Hook click-on-enemy in `src/main.tsx` (or `requestAutoPath` flow in `game.ts`):
    - Before falling through to `requestAutoPath`, if click target is a visible enemy and player has a ranged weapon equipped and target is in range and LoS → submit `rangedAttack` directly.
    - Out-of-range / no-LoS / no-enemy-on-tile → existing auto-path behavior.

- [x] **Content**
  - [x] Add small crossbow base type in `src/content/base-types.ts`: one-handed, `category: 'weapon'`, glyph `}` or similar, modest damage (e.g. `1d6`), `MainHand` slot, `tags: [Tag.WeaponRanged, Tag.WeaponOneHanded]`, `weaponStats: { range: 6, accuracyFalloffPerTile: 5 }` (low falloff: mechanical aim).
  - [x] Make sure it appears in test-room spawning and/or starting equipment for sanity.

- [x] **Tests**
  - [x] `src/components/equipment.test.ts` (or new): `parseWeaponStats` reads/defaults `range` and `accuracyFalloffPerTile`. Round-trip serialize/deserialize.
  - [x] `src/systems/action-executor.test.ts`: `rangedAttack` happy path (hit), out-of-range rejected, no-LoS rejected, no ranged weapon rejected, **trajectory hits intermediate entity instead of declared target**, distance accuracy falloff applies.
  - [x] `src/ui/ranged-targeting.test.ts` (small smoke test): config building.

- [x] **Docs**
  - [x] Update `docs/technical/features.md` — add ranged combat feature.
  - [x] Update `docs/INDEX.md` if new doc paths.
  - [ ] Move this plan to `docs/plans/done/ranged-combat-v1.md` in the final commit.

## Risks / Gotchas

- **Strict friendly-fire UX**: trajectory may surprise player when an ally stands in the line. The targeting UI already renders the trajectory; if we highlight the *actual* hit entity (not the clicked tile) as the cursor target, this is self-explanatory. Consider in tooltip: "Hits: Goblin (in the way)" if intermediate.
- **Click-fire vs. examine**: clicking an enemy currently might enter examine mode in some flows. Verify the click dispatch order doesn't regress that.
- **Auto-path interaction**: ensure firing doesn't leave a stale `autoPath` queue.
- **Adjacent click with ranged-only loadout**: bump-attack today uses MainHand weapon stats. With a bow in MainHand and no melee, bumping into an enemy currently does … what? Verify and decide. Probably: melee attack uses the bow as an improvised club (existing behavior with whatever damage dice it has). Acceptable for V1 — we can polish later.