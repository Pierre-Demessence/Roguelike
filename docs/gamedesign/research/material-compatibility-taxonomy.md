# Material Compatibility Taxonomy Research

> **Date**: 2026-04-25
> **Status**: Selected / Implemented
> **Context**: The material list expanded from the original small set to
> 24 materials. Under the original compatibility model, new materials did not
> appear in generated items until each compatible base type also listed the new
> material id, because compatibility required both `Material.categories` and
> `BaseType.materials`.

## Problem Analysis

### Original behavior

The original material system had two axes:

- `BaseType.category`: one of `weapon`, `armor`, `shield`, or `accessory`.
- `BaseType.materials`: explicit material ids allowed for that base type.
- `Material.categories`: broad base-type categories the material can apply to.

Compatibility was:

```typescript
material.categories.includes(baseType.category)
  && baseType.materials.includes(material.id)
```

This prevented broad category mistakes, but it turned every new material into a
manual matrix update across base types.

### Where the category is already used

`BaseType.category` is not just flavor. It drives structural behavior:

- `materialItem()` switches on it to build weapon, armor, shield, or accessory
  stats.
- Power scoring switches on it in `pBaseTypeMaterial()`.
- Item generation can filter by it.
- Encyclopedia and dev-tool menus display or group by it.
- Enchantments currently target it through `allowedCategories`.

Because of that, `BaseType.category` should stay coarse. Reusing it directly
for `light armor`, `medium armor`, `heavy armor`, `sword`, or `mace` would mix
stat-building structure with gameplay taxonomy.

### Design goals

- Adding a material like `silk` should automatically make it available to all
  matching light armor base types.
- Base types should not list every material id except for rare exceptions.
- The taxonomy should be useful for future systems such as class restrictions,
  skills, loot generation, enemy equipment, and enchantment targeting.
- The compatibility predicate should remain a single helper so UI, tests, item
  generation, and builders keep one source of truth.
- The data should stay designer-friendly and pure content data.

## Approach A - Named Material Groups

### Approach A Description

Keep the existing `materials` field on base types, but author it through shared
arrays or constants:

```typescript
const LIGHT_ARMOR_MATERIALS = [
  'tattered-cloth',
  'cloth',
  'silk',
  'spider-silk',
  'elven-weave',
  'aetherweave',
] as const;
```

Base types would reference those constants instead of hand-writing ids.

### Approach A Pros

| # | Pro |
|---|-----|
| 1 | Smallest migration from the current implementation. |
| 2 | Keeps current compatibility tests and UI logic mostly intact. |
| 3 | New material additions only require editing one group constant. |

### Approach A Cons

| # | Con |
|---|-----|
| 1 | Still stores material ids on base types. The matrix is hidden, not redesigned. |
| 2 | Harder to reuse for skills and class restrictions because groups describe materials, not item semantics. |
| 3 | Exceptions can become messy if constants get spread/filtered inline. |

### Approach A Fit

Good as a quick cleanup. Weak as a long-term taxonomy.

## Approach B - Material-Owned Compatibility

### Approach B Description

Move compatibility entirely onto materials. Each material declares the base
types, slots, or tags it can make, and base types stop declaring materials.

Examples:

```typescript
{
  id: 'silk',
  compatibleBaseTypeIds: ['robe', 'hat', 'cloak', 'gloves'],
}
```

or:

```typescript
{
  id: 'silk',
  compatibleBaseTags: ['armor.light'],
}
```

### Approach B Pros

| # | Pro |
|---|-----|
| 1 | Adding a new material is localized to `materials.ts`. |
| 2 | Designer intent is easy to inspect from the material side. |
| 3 | Works well when materials are the axis changing most often. |

### Approach B Cons

| # | Con |
|---|-----|
| 1 | Explicit base-type ids repeat the same matrix problem in reverse. |
| 2 | Materials would need to know too much about every item shape unless tags are introduced anyway. |
| 3 | Pure material-side rules are weaker for future class or skill filtering, which usually asks questions about base types. |

### Approach B Fit

Good if paired with tags. Not enough by itself.

## Approach C - Shared Item Tags and Compatibility Tags

### Approach C Description

Keep `BaseType.category` as the structural stat-building category, then add
separate tag axes for item semantics and material compatibility.

Base types declare gameplay tags and fabrication tags:

```typescript
{
  id: 'dagger',
  category: 'weapon',
  tags: ['weapon.blade', 'weapon.short-blade', 'weapon.finesse'],
  materialTags: ['weapon.short-blade'],
}
```

Materials declare what they are and which fabrication tags they can form:

```typescript
{
  id: 'bone',
  tags: ['material.organic', 'armor.heavy'],
  compatibleBaseTags: ['weapon.short-blade', 'weapon.club', 'armor.heavy'],
}
```

Compatibility becomes a tag intersection with optional explicit overrides:

```typescript
if (baseType.blockedMaterialIds?.includes(material.id))
  return false;
if (baseType.allowedMaterialIds?.includes(material.id))
  return true;
return baseType.materialTags.some(tag => material.compatibleBaseTags.includes(tag));
```

Future class restrictions and skills should query the final item's effective
tags, not the compatibility predicate directly:

```typescript
const effectiveTags = [...baseType.tags, ...material.tags];
```

This matters for cases like leather armor versus iron armor. The base type is
the same body armor shape, but the material can make the final item medium or
heavy.

### Approach C Pros

| # | Pro |
|---|-----|
| 1 | Adding `silk` with `compatibleBaseTags: ['armor.light']` automatically exposes it to every light armor base type. |
| 2 | The same tag registry can drive class restrictions, skills, enchantments, UI grouping, and generation filters. |
| 3 | Fine-grained tags solve cases like bone daggers but not bone long swords. |
| 4 | Exceptions stay explicit and rare through allow/block id overrides. |
| 5 | The current `isMaterialCompatible()` helper can preserve one source of truth for all callers. |

### Approach C Cons

| # | Con |
|---|-----|
| 1 | Requires a one-time migration of base types, materials, tests, and docs. |
| 2 | Tag names need discipline so they do not become a second vague category field. |
| 3 | Some base types need multiple tags when they are intentionally flexible. |

### Approach C Fit

Best long-term fit for this repo.

## Approach D - External Compatibility Table

### Approach D Description

Move all pairing rules to a separate content file, for example
`material-compatibility.ts`:

```typescript
{
  'armor.light': ['tattered-cloth', 'cloth', 'silk'],
  'weapon.short-blade': ['bone', 'copper', 'iron', 'steel'],
}
```

Base types and materials stay simpler, and the relation is managed centrally.

### Approach D Pros

| # | Pro |
|---|-----|
| 1 | Easy to audit all compatibility rules in one place. |
| 2 | Keeps material and base-type definitions smaller. |
| 3 | Useful if designers think mostly in tables. |

### Approach D Cons

| # | Con |
|---|-----|
| 1 | Adds a third content file that must be kept aligned with both axes. |
| 2 | Future systems still need tags or categories for classes and skills. |
| 3 | It can become the same matrix problem with better formatting. |

### Approach D Fit

Good for audit views or generated docs, but not ideal as the source of truth.

## Recommended Taxonomy

Use Approach C.

Keep this distinction:

| Axis | Lives on | Purpose | Example values |
|------|----------|---------|----------------|
| Structural category | `BaseType.category` | Which stats/build path the item uses | `weapon`, `armor`, `shield`, `accessory` |
| Base-type tags | `BaseType.tags` | Reusable item taxonomy for skills, classes, UI, and generation | `armor.body`, `weapon.blade`, `weapon.finesse` |
| Base fabrication tags | `BaseType.materialTags` | What material families this base shape accepts | `armor.light`, `weapon.short-blade`, `accessory.jewelry` |
| Material tags | `Material.tags` | What the material contributes to the final item | `material.metal`, `armor.heavy` |
| Material compatibility tags | `Material.compatibleBaseTags` | Which base fabrication tags this material can form | `armor.light`, `weapon.short-blade`, `shield.rigid` |
| Explicit overrides | Optional id arrays | Rare special cases | `allowedMaterialIds`, `blockedMaterialIds` |

Start with a small canonical tag registry rather than a perfect ontology.

### Material Compatibility Tags

These tags are allowed in `BaseType.materialTags` and
`Material.compatibleBaseTags`:

| Domain | Suggested tags |
|--------|----------------|
| Armor weight | `armor.light`, `armor.medium`, `armor.heavy` |
| Weapon shape | `weapon.short-blade`, `weapon.long-blade`, `weapon.axe`, `weapon.club`, `weapon.mace` |
| Shields | `shield.rigid` |
| Accessories | `accessory.jewelry` |

Rules:

- Use compatibility tags for material/base pairing only.
- Do not use broad combat tags like `weapon.blade` for material matching; use
  `weapon.short-blade` or `weapon.long-blade` instead.
- A flexible base type can list multiple material tags. For example, body armor
  can accept `armor.medium` and `armor.heavy`.
- A material should have at least one compatible base tag, unless it is a
  deliberately non-spawning or future-only material with `spawnWeight: 0`.

### Gameplay Tags

These tags are allowed in `BaseType.tags` and can be combined with
`Material.tags` to describe the final item:

| Domain | Suggested tags |
|--------|----------------|
| Armor shape | `armor.head`, `armor.body`, `armor.hands`, `armor.feet`, `armor.cloak` |
| Weapon family | `weapon.blade`, `weapon.sword`, `weapon.axe`, `weapon.blunt`, `weapon.club`, `weapon.mace` |
| Combat style | `weapon.finesse`, `weapon.two-handed`, `weapon.one-handed` |
| Shield style | `shield.light`, `shield.heavy` |
| Accessory shape | `accessory.ring`, `accessory.amulet`, `accessory.jewelry` |
| Material family | `material.cloth`, `material.leather`, `material.metal`, `material.organic`, `material.wood`, `material.precious` |

Rules:

- Class restrictions, skills, enchantments, and UI filters should query
  effective final tags: `baseType.tags + material.tags`.
- A Mage restriction such as "no heavy armor" should check final item tags, so
  leather armor can be allowed while iron armor is blocked.
- Material compatibility tags can also be gameplay tags when useful, but broad
  gameplay tags should not automatically become compatibility tags.

### Tag Registry Location

Put the canonical tag constants in `src/types/item-tags.ts`. That keeps the
vocabulary shared by materials, base types, enchantments, classes, generation,
and UI without making content files register anything.

Use `as const` objects, not enums:

```typescript
export const MaterialCompatibilityTag = {
  ArmorLight: 'armor.light',
  ArmorMedium: 'armor.medium',
  ArmorHeavy: 'armor.heavy',
  WeaponShortBlade: 'weapon.short-blade',
} as const;

export type MaterialCompatibilityTag = typeof MaterialCompatibilityTag[
  keyof typeof MaterialCompatibilityTag
];
```

Do the same for `BaseTypeTag`. Content files should import these constants
instead of writing raw string literals once the migration starts.

### Tag Role Matrix

| Tag | Compatibility tag | Gameplay tag | Notes |
|-----|-------------------|--------------|-------|
| `armor.light` | Yes | Yes | Material can form light armor; final item can be restricted by light armor rules. |
| `armor.medium` | Yes | Yes | Same pair-aware behavior as light armor. |
| `armor.heavy` | Yes | Yes | Class restrictions should check final tags, not just base type. |
| `weapon.short-blade` | Yes | Yes | Good for dagger materials and finesse/rogue skills. |
| `weapon.long-blade` | Yes | Yes | Good for swords without accidentally allowing bone long swords. |
| `weapon.blade` | No | Yes | Broad combat family only; do not use for material matching. |
| `armor.body` | No | Yes | Shape/slot-like tag; not a material compatibility rule. |
| `material.metal` | No | Yes | Final material family tag for skills, lore, resistances, and UI. |
| `shield.rigid` | Yes | Usually no | Fabrication shape for shields; UI can prefer `shield.light` or `shield.heavy`. |
| `accessory.jewelry` | Yes | Yes | Works for rings and amulets. |

This lets future systems ask clear questions:

- Rogue skill: applies to `weapon.finesse` or `weapon.short-blade`.
- Sword mastery: applies to `weapon.sword` or `weapon.long-blade` if that tag is added.
- Mage restriction: forbid `armor.medium` and `armor.heavy`.
- Warrior starting loot: prefer `weapon.blade`, `weapon.axe`, `weapon.mace`, and `armor.heavy`.
- Enchantment targeting: replace or extend `allowedCategories` with `allowedTags`.

## Exception Policy

Use tags for normal rules. Use explicit material id overrides only when a rule
is truly about one named material or one named base type.

Good tag-based rules:

- `bone` works on daggers and clubs but not long swords because bone has
  `compatibleBaseTags: ['weapon.short-blade', 'weapon.club']`.
- `leather` works on boots and gloves because those base types accept
  `armor.medium`.
- `cloth` does not work on greaves because greaves only accept `armor.heavy`.

Good override rules:

- A unique material such as `moonstone` works only on `amulet`, even though it
  is otherwise a precious material.
- A specific cursed base type rejects `gold` for flavor or balance reasons.
- Greaves reject `silk` specifically for flavor while still accepting other
  `armor.light` materials, if that unusual rule is intentional.

Bad override rules:

- Blocking every cloth material from greaves one by one. Greaves should simply
  avoid the `armor.light` fabrication tag.
- Allowing every new metal id on swords one by one. Swords should accept a
  metal-compatible fabrication tag.

## Power Scoring and Generation

Power scoring should remain category-level after this migration. Tags select
the candidate pool; they do not change the stat formula.

- `pBaseTypeMaterial()` should keep switching on `BaseType.category`.
- `generateItemBase()` and `generateItem()` can add optional effective-tag
  filters, but they should still call `isMaterialCompatible()` for legality.
- If a tag needs power impact later, price it through existing stat fields or
  `powerModifier`, not through hidden tag logic.

This keeps `armor.light` or `weapon.finesse` from secretly changing `P`. They
only decide which base/material pairs are candidates.

## API Placement

Keep compatibility helpers in `src/types/material.ts` because that is where
`BaseType`, `Material`, `isMaterialCompatible()`, and `computeDisplayName()`
already live.

Recommended helpers:

```typescript
export function isMaterialCompatible(baseType: BaseType, material: Material): boolean;

export function effectiveItemTags(baseType: BaseType, material: Material): readonly BaseTypeTag[];
```

`effectiveItemTags()` should be pure and compute on demand. The tag arrays are
small, and caching would add invalidation complexity without measurable value.

## Migration Sketch

- Add tag constants as `as const` objects, not enums: `BaseTypeTag` for
  gameplay/final item tags and `MaterialCompatibilityTag` for fabrication
  compatibility tags.
- Add `tags: BaseTypeTag[]` and `materialTags: MaterialCompatibilityTag[]`
  to `BaseType`.
- Add `tags: BaseTypeTag[]` and
  `compatibleBaseTags: MaterialCompatibilityTag[]` to `Material`.
- Tag all 22 base types before changing compatibility logic.
- Tag all 24 materials before changing compatibility logic.
- Replace `BaseType.materials` with optional `allowedMaterialIds` and
  `blockedMaterialIds` overrides.
- Replace `Material.categories` only after the UI no longer displays it. If
  needed, keep it temporarily as display metadata during migration.
- Rewrite `isMaterialCompatible()` to use compatibility-tag intersection plus
  overrides.
- Add `effectiveItemTags(baseType, material)` for class restrictions, skills,
  enchantments, and UI filters.
- Update encyclopedia labels to display human-friendly tags instead of raw ids.
- Update item generation filters to optionally accept effective tags in
  addition to coarse `category` and `slot` filters.
- Remove the old single-symbol compatibility shape in one pass once tests are
  green. This repo is pre-1.0, so no compatibility shim is needed.

## Test Implications

Keep the existing behavior tests and add tag-specific coverage:

- Every base type has at least one compatible material.
- Every spawning material has at least one compatible base type.
- Every authored tag is from the canonical `as const` registry.
- No compatibility tag is orphaned unless it is explicitly marked future-only.
- `silk` works on light armor without editing every light base type.
- `bone` works on dagger and club but not long sword.
- `leather` works on medium armor but not greaves.
- `steel armor` keeps its current computed AC/EV behavior.
- `generateItem()` and `generateItemBase()` still return only compatible pairs.
- `effectiveItemTags(baseType, material)` returns base and material gameplay
  tags without mutating either input.
- Compatibility uses any matching fabrication tag, not all tags. A material
  with `['armor.light', 'armor.medium']` can match a base accepting either one.

## Save Compatibility

Saved equipment currently stores item/base/material identity through the item
template path rather than embedding the old `BaseType.materials` array. Because
this repo is pre-1.0 (`SAVE_VERSION = 0`) and old saves can break freely, the
tag migration does not need a long compatibility layer.

Recommended policy:

- Recompute compatibility from current content when loading or generating.
- Do not preserve old invalid pairs if a save references a pair that is no
  longer compatible.
- Expect old saves to become unloadable if the implementation changes the
  serialized item shape or removes ids referenced by old saves.
- Bump `SAVE_VERSION` only if the implementation changes the serialized item
  component shape. A pure compatibility-data move from ids to tags does not
  require a bump in this pre-release repo.

## Implemented Recommendation

The implementation follows Approach C. Tag-based compatibility removes the
material-id maintenance problem while preserving the useful coarse builder
category. It also creates the vocabulary needed by class equipment restrictions,
future skills, enchantments, and smarter loot generation.

Avoid making `category` hierarchical. Rename it later to something like `kind`
or `equipmentKind` if the name keeps causing confusion, but do not make it carry
both build behavior and gameplay taxonomy.
