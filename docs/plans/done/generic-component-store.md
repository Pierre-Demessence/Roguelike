# Plan: Generic Component Store for World

## Summary

Replace World's hardcoded component maps and tag sets with a generic, registration-based store so that adding a new component means defining it once (type + serializer) instead of editing World in 5+ places. Backward-compatible — `world.positions.get(id)` keeps working via typed getters.

## Motivation

- World currently has 8 hardcoded `Map<EntityId, T>` fields and 3 `Set<EntityId>` tags.
- Each new component requires boilerplate in: field declaration, `destroyEntity`, `transferPlayer`/`transferItem`, `toJSON`, `fromJSON` + a standalone parse function (~40 lines per component).
- The IDEA-BOX lists many future components (status effects, magic, skills, hunger, enchantments, etc.), making per-component cost a growth blocker.
- World is already ~300 lines, mostly serialization boilerplate.

## Design

### New Abstractions (`src/core/component-store.ts` — new file)

- **`ComponentDef<T>`** — bundles `name` (string key matching save format), `serialize(value: T): unknown`, `deserialize(value: unknown, label: string): T`.
- **`TagDef`** — bundles `name` (string key).
- **`ComponentStore<T>`** — thin typed wrapper over `Map<EntityId, T>`. Same API as Map (get/set/delete/has/entries/keys/`[Symbol.iterator]`/size).
- **`TagStore`** — thin typed wrapper over `Set<EntityId>`. Same API as Set (add/delete/has/`[Symbol.iterator]`/size).

### World Changes (`src/core/world.ts`)

- Internal `Map<ComponentDef, ComponentStore>` registry for components.
- Internal `Map<TagDef, TagStore>` registry for tags.
- `registerComponent<T>(def): ComponentStore<T>` — registers and returns store.
- `registerTag(def): TagStore` — registers and returns store.
- **Typed getters** for backward compat: `get positions(): ComponentStore<Position>`, `get fighters(): ComponentStore<Fighter>`, etc. These return pre-registered stores. Existing code keeps working.
- `createEntity(): EntityId` — unchanged.
- `destroyEntity(id)` — **generic**: iterates all registered stores.
- `toJSON()` — **generic**: iterates all registered ComponentDefs' serializers + TagDefs.
- `static fromJSON(data)` — **generic**: iterates all registered ComponentDefs' deserializers.
- `transferPlayer()` and `transferItem()` stay as explicit methods (game-specific).
- `getBlockingAt()`, `getItemsAt()`, `isOccupied()` stay as explicit query methods.

### Component Definitions (each `src/components/*.ts` file)

Each component file exports a `ComponentDef` alongside its type:

- Parse functions move FROM `world.ts` TO their respective component files.
- Each component owns its serialization logic (single source of truth).

### Tag Definitions (`src/components/tags.ts` — new file)

Export: `PlayerTag`, `BlockerTag`, `DeadTag` as `TagDef` instances.

### Save Format

- **Unchanged.** Same JSON keys, same structure. No `SAVE_VERSION` bump needed.
- `SavedWorldData` interface stays as-is (explicit typed fields matching existing serialized keys).

## Checklist

### Phase 1: Core Abstractions

- [x] Create `src/core/component-store.ts` with `ComponentDef<T>`, `TagDef`, `ComponentStore<T>`, `TagStore`.

### Phase 2: Component Definitions

- [x] `src/components/position.ts` — add `PositionDef` + move `parsePosition` here.
- [x] `src/components/renderable.ts` — add `RenderableDef` + move `parseRenderable` here.
- [x] `src/components/fighter.ts` — add `FighterDef` + move `parseFighter` + `parseAttributes` here.
- [x] `src/components/ai.ts` — add `AIDef` + move `parseAi` here.
- [x] `src/components/item.ts` — add `ItemDef` + move `parseItem` here.
- [x] `src/components/equipment.ts` — add `EquippableDef` + move `parseEquippable` + `parseWeaponStats` + `parseArmorStats` here.
- [x] `src/components/inventory.ts` — add `InventoryDef` + `EquipmentDef` + move `parseInventory` + `parseEquipment` here.
- [x] Create `src/components/tags.ts` with `PlayerTag`, `BlockerTag`, `DeadTag`.
- [x] Update `src/components/index.ts` to re-export all defs and tag defs.

### Phase 3: World Refactor

- [x] Import all ComponentDefs and TagDefs in `src/core/world.ts`.
- [x] Register all defs in World constructor/field initializers.
- [x] Replace hardcoded Map/Set fields with typed getters backed by registered stores.
- [x] Genericize `destroyEntity()` — iterate all stores.
- [x] Genericize `toJSON()` — iterate all ComponentDefs' serializers + TagDefs.
- [x] Genericize `fromJSON()` — iterate all ComponentDefs' deserializers.
- [x] Remove `createMap`, `createSet` helpers (now handled by generic fromJSON).
- [x] Remove all parse functions (already moved to components).
- [x] Keep `transferPlayer()`, `transferItem()`, query methods as explicit methods.

### Phase 4: Verification

- [x] `npm run build` — TypeScript compiles cleanly.
- [ ] Manual gameplay test: new game → explore → pick up → equip → fight → descend.
- [ ] Save/load roundtrip: save → close → reopen → load → verify state.
- [ ] Compare save file JSON structure before/after to confirm backward compat.

### Phase 5: Documentation

- [x] Update `docs/codebase.md` to document the component registration pattern.
- [x] Update `docs/architecture.md` to describe the generic store.

## Relevant Files

| File | Change |
|---|---|
| `src/core/component-store.ts` | **NEW** — ComponentDef, TagDef, ComponentStore, TagStore |
| `src/core/world.ts` | **MAJOR** — generic stores, remove parse functions |
| `src/components/position.ts` | Add PositionDef + parsePosition |
| `src/components/renderable.ts` | Add RenderableDef + parseRenderable |
| `src/components/fighter.ts` | Add FighterDef + parseFighter + parseAttributes |
| `src/components/ai.ts` | Add AIDef + parseAi |
| `src/components/item.ts` | Add ItemDef + parseItem |
| `src/components/equipment.ts` | Add EquippableDef + parseEquippable + parseWeaponStats + parseArmorStats |
| `src/components/inventory.ts` | Add InventoryDef + EquipmentDef + parseInventory + parseEquipment |
| `src/components/tags.ts` | **NEW** — tag definitions |
| `src/components/index.ts` | Re-export defs |
| `docs/codebase.md` | Update structure docs |
| `docs/architecture.md` | Update architecture docs |

## Decisions

- **Backward-compat typed getters**: `world.positions`, `world.fighters`, etc. stay as the public API. Generic store is internal. Zero changes needed in external files.
- **Transfer methods stay explicit**: `transferPlayer()` and `transferItem()` are game-specific. Not worth generalizing.
- **Save format unchanged**: Same JSON keys, same structure. No SAVE_VERSION bump.
- **Parse functions co-located with components**: Each component owns its serialization logic.
- **No `ecs/` folder**: Stays in `core/`. The generic store is an internal improvement, not a separate library.

## Scope

**Included:**

- Generic component/tag store abstractions.
- Move parse functions to component files.
- Simplify World (destroyEntity, toJSON, fromJSON become generic).
- Typed getters for backward compat.
- Doc updates.

**Excluded:**

- Changing how external code accesses World (no API change for consumers).
- Creating an `ecs/` folder.
- Generic query system (getBlockingAt etc. stay explicit).
- Save format migration (not needed).
