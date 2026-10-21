# Items: base types, materials, enhancements, enchantments

Equipment is built from four independent axes and named from them:

```text
{prefix enchantment?} {material} {base type} {+N?} {suffix enchantment?}
Vicious Steel Long Sword +3 of Strength
Bulky Iron Kite Shield +1
Iron Ring of Luck
```

| Axis | Source | What it sets |
| --- | --- | --- |
| Base type | [base-types.ts](../../src/content/base-types.ts) | Category, slot, glyph, structural stats, tags, weight |
| Material | [materials.ts](../../src/content/materials.ts) | Stat modifiers, weight multiplier, color, tags |
| Enhancement `+N` | [item-modifiers.ts](../../src/mechanics/item-modifiers.ts) | A numeric refinement of the stats the item already has |
| Enchantment | [enchantments.ts](../../src/content/enchantments.ts) | Named modifier: attribute bonuses, stat changes, penalties |

`materialItem(baseTypeId, materialId, modifiers?)` in [builders.ts](../../src/content/builders.ts) validates compatibility, computes the final stats, then applies enhancement and enchantments in that order. The types are in [material.ts](../../src/types/material.ts) and [enchantment.ts](../../src/types/enchantment.ts). Consumables (potions) and junk bypass this system and live in `src/content/items.ts`.

## Base types

27 base types in four categories: 13 weapons (7 one-handed melee, 1 ranged, 5 two-handed), 3 shields (Buckler, Kite Shield, Tower Shield), 9 armor pieces (body, head, feet, cloak, hands) and 2 accessories (Ring, Amulet). Weapons carry dice, accuracy, crit chance and multiplier, armor penetration, block bypass, and for ranged weapons a `range` and a distance accuracy falloff. Armor carries `acBonus` and `evBonus`. Shields carry block chance, block value and blocks per turn. The combat meaning of each stat is in [Combat](combat.md).

## Materials

24 materials in three groups, each ordered from worse to better than its baseline (Cloth, Leather, Iron):

| Group | Materials | Used by |
| --- | --- | --- |
| Light | Tattered Cloth, Cloth, Silk, Spider Silk, Elven Weave, Aetherweave | Light armor |
| Medium | Hide, Leather, Hardened / Studded / Reinforced Leather, Scale, Drake Scale | Medium armor |
| Heavy | Wood, Bone, Copper, Iron, Silver, Gold, Obsidian, Steel, Dwarven Steel, Mithril, Adamantite | Weapons, heavy armor, rigid shields, jewelry |

A material adds `acMod`, `evMod`, `damageMod` or `blockValueMod` to the base type and scales its weight with `weightMod`. Better armor materials trade evasion for armor (Drake Scale +4 AC, -2 EV) except the light weaves and Mithril, which add both. Weapons gain damage only through `damageMod`; weapon accuracy and crit stay base-type identity.

### Final stats

```text
weapon.damageBonus = material.damageMod
armor.acBonus      = baseType.acBonus + material.acMod
armor.evBonus      = baseType.evBonus + material.evMod
shield.blockValue  = baseType.blockValue + material.blockValueMod
weight             = max(1, round(baseType.weight * material.weightMod))   (0 stays 0)
```

Shields are block-only: no AC or EV. Accessories take the armor formula but their base stats are 0.

## Compatibility and tags

A base type lists `materialTags` (fabrication classes such as `armor.light`, `weapon.short-blade`, `shield.rigid`) and a material lists `compatibleBaseTags`. A pair is valid per `isMaterialCompatible`:

1. A base type's `blockedMaterialIds` entry rejects the material.
2. An `allowedMaterialIds` entry accepts it.
3. Otherwise the pair is valid when the two tag lists intersect.

The structural `category` stays coarse (it drives stat building, power scoring and broad filters). Anything that filters on the final item's meaning uses `effectiveItemTags(baseType, material)`, which is the base type's gameplay tags plus the material's (`weapon.blade`, `weapon.one-handed`, `material.metal`, `weapon.ranged`, ...). Those tags are copied to the item's `spriteTags` for sprite lookup and the ranged-weapon check.

## Enhancement (`+N`)

An integer from `+1` to `+9`; `0` or absent means none and the name carries no suffix. There are no negative levels: penalties are enchantments. Enhancement is applied after material and base type because it reads their final stats.

| Category | Effect of `+N` |
| --- | --- |
| Weapon | `+N damageBonus` and `+N accuracyBonus` |
| Armor | `+N acBonus` only if the final AC is above 0; `+N evBonus` only if the final EV is above 0 |
| Shield | `+N blockValue` (block chance and blocks per turn stay base-type identity) |
| Accessory | None; enhancing an accessory is an error |

The armor rule keeps base-type identity: boots with positive EV get more evasive, armor with positive AC gets sturdier, and a neutral hat or cloak stays neutral instead of becoming serious protection from a high `+N`. Neutral pieces can still roll enchantments. An enhancement that would change nothing is rejected.

Random generation caps enhancement at `ceil(floor / 2)` clamped to `1..9`: `+1` on floor 1, `+3` on floor 5, `+9` from floor 17 (`maxEnhancementForFloor`, [item-gen.ts](../../src/mechanics/power/item-gen.ts)). Hand-authored items may use any level from 1 to 9.

## Enchantments

A named modifier with a placement (`prefix` before the material, `suffix` after the enhancement), a kind (`boon` or `curse`), and optional constraints: allowed categories, slots or base type ids. An enchantment is rejected on an item that fails its constraints.

| Id | Name | Placement | Allowed on | Effect |
| --- | --- | --- | --- | --- |
| `ofStrength`, `ofDexterity`, `ofIntelligence`, `ofConstitution`, `ofAgility`, `ofWillpower`, `ofPerception`, `ofLuck` | of Strength, ... | suffix | Any equipment | +1 to that attribute while equipped |
| `vicious` | Vicious | prefix | Weapons | +0.25 crit multiplier |
| `bulky` | Bulky | prefix | Weapons, armor, shields | Weight +50% (rounded up, at least +1); curse with `powerModifier` -1 |

Attribute names use full words in item names (`of Intelligence`, not `of INT`).

- **Attribute bonuses** apply only while the item is equipped, as derived state through `getEffectiveAttributes` ([effective-attributes.ts](../../src/mechanics/effective-attributes.ts)); the fighter's base attributes never change. Every mechanic that reads effective attributes picks them up: combat modifiers, max HP and MP, regeneration, FOV.
- **Max-resource changes preserve the missing amount.** Equipping `of Constitution` raises max HP and keeps current HP as many points below the new maximum as before; unequipping removes the capacity again. A max-resource enchantment therefore cannot be toggled for free healing (`preserveMissingPools`, [action-executor.ts](../../src/systems/action-executor.ts)).
- **`Bulky`** adds weight, which feeds encumbrance (see [Combat](combat.md)). Weight has a power weight of 0, so the curse carries an explicit negative `powerModifier` that lets a bulky roll trade a drawback for stronger stats.
- An item holds a list of enchantment ids. Generation picks at most one; authored items may combine several.

## Generation

Floor loot and enemy gear share one generator, `generateItem` ([item-gen.ts](../../src/mechanics/power/item-gen.ts)). Given a slot or category, a floor and either an absolute target `P` (monster gear) or a premium to spend (loot), it draws a base type, then a `(material, enhancement, zero or one enchantment)` for it. The draw is weighted by how close the candidate is to the target (a Lorentzian fit score, default softness 0.20) and by priors: the spawn weights of the parts, and a fixed share of picks that are enchanted and that are enhanced. What a floor allows is the item's premium over its plain baseline, `PREMIUM_PER_FLOOR * (floor - 1)`, so floor 1 is plain gear; enhancement levels are also capped by floor as above, and base types, materials and enchantments pass the range gate first. An accessory is always enchanted. Details and constants are in [Power budget](power-budget.md#43-item-premium-and-enemy-equipment). The power model, the stat weights and the gating rules are in [Power budget](power-budget.md).
