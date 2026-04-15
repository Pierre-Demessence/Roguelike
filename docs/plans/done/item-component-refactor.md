# Item Component Refactor — Three-Tier Item Composition

## Summary

Introduce an `ItemInfo` component as the universal marker for all
pickable/inventory items, rename the current `ItemComponent` to
`ItemEffect` (consumable use-effects only), and keep `Equippable`
unchanged. This gives every item a shared data component while keeping
use-effects and equipment stats in focused, optional components.

### Motivation

Currently, two unrelated components (`items` and `equippables`) both
serve as "is this an item?" markers. The `pickupItemsAt()` check
`items.has(id) || equippables.has(id)` is fragile — a "junk" item
that has no use-effect and isn't equippable would be invisible to the
pickup system. The current `ItemComponent` also conflates "I am an
item" with "I have a use-effect", making it impossible to have an
item without an effect.

### After Refactor

| Entity type | `ItemInfo` | `ItemEffect` | `Equippable` |
|-------------|:----------:|:------------:|:------------:|
| Healing potion | ✓ | ✓ (heal) | — |
| Iron sword | ✓ | — | ✓ |
| Junk / vendor trash | ✓ | — | — |
| Consumable ring (future) | ✓ | ✓ | ✓ |

## Requirements (EARS)

| # | Requirement |
|---|-------------|
| R1 | THE SYSTEM SHALL provide an `ItemInfo` component that marks an entity as a pickable item. |
| R2 | THE SYSTEM SHALL include a `category` field on `ItemInfo` with values `consumable`, `equipment`, `junk`, or `currency` to allow broad filtering. |
| R3 | THE SYSTEM SHALL include an optional `description` field on `ItemInfo` for flavor text. |
| R4 | THE SYSTEM SHALL rename the current `ItemComponent` to `ItemEffect` and the component store name from `items` to `itemEffects`. |
| R5 | THE SYSTEM SHALL keep the existing `Equippable` component unchanged. |
| R6 | WHEN an entity has an `ItemInfo` component, THE SYSTEM SHALL treat it as pickable by the pickup logic, replacing the current `items.has(id) \|\| equippables.has(id)` check. |
| R7 | WHEN the `activateItem` action is executed, THE SYSTEM SHALL check `equippables` first (equip), then `itemEffects` (use), then fall through to "nothing happens" for junk items. |
| R8 | WHEN the registry filters equipment vs consumables, THE SYSTEM SHALL use the `ItemInfo.category` field or component presence queries as appropriate. |
| R9 | THE SYSTEM SHALL update save/load serialization to persist `itemInfos` and rename `items` → `itemEffects` in the save format, with a migration for existing saves. |
| R10 | THE SYSTEM SHALL update all builders (`consumable`, `weapon`, `armor`, `shield`, `materialItem`) to attach the `ItemInfo` component alongside any existing components. |
| R11 | THE SYSTEM SHALL update all UI code (store types, ui-sync-listener, inventory menu) to source shared item metadata from `ItemInfo`. |

## Design

### New `ItemInfo` Component

```typescript
// src/components/item-info.ts

export type ItemCategory = 'consumable' | 'currency' | 'equipment' | 'junk';

export interface ItemInfo {
  category: ItemCategory;
  description?: string;
}
```

- Component store name: `itemInfos`
- Serialization: `structuredClone` (same pattern as other simple components)
- Validation: `category` must be one of the allowed values

### Renamed `ItemEffect` Component

```typescript
// src/components/item-effect.ts  (renamed from item.ts)

export interface ItemEffect { amount: number; type: 'heal' }

// ComponentDef store name: 'itemEffects' (was 'items')
```

### `Equippable` — No Changes

Stays in `src/components/equipment.ts`, store name `equippables`.

### World Registration

```typescript
// In world.ts constructor:
this._itemInfos = this.registerComponent(ItemInfoDef);
this._itemEffects = this.registerComponent(ItemEffectDef);  // was ItemDef → 'items'
this._equippables = this.registerComponent(EquippableDef);  // unchanged
```

### `pickupItemsAt()` Simplification

```typescript
// Before:
if ((this.items.has(id) || this.equippables.has(id)) && !this.dead.has(id))

// After:
if (this.itemInfos.has(id) && !this.dead.has(id))
```

### `activateItem()` Flow (unchanged logic, updated store names)

1. Check `equippables.get(itemId)` → equip flow
2. Check `itemEffects.get(itemId)` → use effect flow
3. Otherwise → "nothing happens" / no-op (junk item)

### Builder Changes

Every builder that creates an item entity adds `itemInfos`:

```typescript
// consumable() adds:
components: {
  itemInfos: { category: 'consumable' },
  itemEffects: { effect: input.effect },  // was 'items'
  renderables: { ... },
}

// weapon(), armor(), shield(), materialItem() add:
components: {
  itemInfos: { category: 'equipment' },
  equippables: { ... },
  renderables: { ... },
}
```

### Save Format Migration

- Add `itemInfos: Array<[EntityId, ItemInfo]>` to `SavedWorldData`
- Rename `items` → `itemEffects` in `SavedWorldData`
- Add migration: for saves at current version, reconstruct `itemInfos`
  from `items` (→ `category: 'consumable'`) and `equippables`
  (→ `category: 'equipment'`)

### UI Impact

- `InventoryItemInfo` in `store.ts`: add `category: ItemCategory`
- `ui-sync-listener.ts`: read `itemInfos.get(itemId)` for category
- `inventory-menu-entries.ts`: use `category` for menu logic (already
  branches on `equippableSlot` vs `itemEffect` — may stay the same)

## Checklist

- [x] Create `src/components/item-info.ts` with `ItemInfo` interface and `ItemInfoDef`
- [x] Rename `src/components/item.ts` → `src/components/item-effect.ts`; rename `ItemComponent` → `UsableItem`, store name `items` → `itemEffects`
- [x] Update `src/components/index.ts` barrel exports
- [x] Register `ItemInfoDef` in `src/game/world.ts`; rename `_items` → `_itemEffects` and accessor
- [x] Update `pickupItemsAt()` in `world.ts` to use `itemInfos.has(id)`
- [x] Update `activateItem()` in `action-executor.ts` to use `itemEffects`
- [x] Update all other `world.items` references to `world.itemEffects`
- [x] Update all builders in `src/content/builders.ts` to attach `itemInfos`
- [x] Update content registration/filtering in `src/content/registry.ts`
- [x] Update `SavedWorldData` and serialization in `src/persistence/save-load.ts`
- [x] ~~Add save migration for existing saves~~ — Not needed; SAVE_VERSION=0 (dev)
- [x] Update `InventoryItemInfo` and `EquipmentSlotInfo` in `src/ui/store.ts`
- [x] Update `ui-sync-listener.ts` to read from `itemEffects`
- [x] Update `inventory-menu-entries.ts` and its test file — no changes needed (uses UI-level types)
- [x] Update any other references (combat.ts, entity.ts, game.ts, tile-tooltip.ts, minimap-renderer.ts, ItemTooltip.tsx)
- [x] Run lint, build, and tests — all green (513/513 tests, 0 lint errors)
- [x] Update relevant docs (docs/technical/, docs/agent/README.md if needed)
- [x] Add junk item builder (`junkItem()`) and "Old Bone" test item
- [x] Fix `tile-tooltip.ts` to derive `itemCategory` from `itemInfos` (was `equippables`/`itemEffects`)
- [x] Fix `game.ts:examineEntity()` to gate item branch on `itemInfos.has()` (was bare `else`)
