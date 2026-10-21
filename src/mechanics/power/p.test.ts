import type { Equippable } from '@/components/equipment';
import type { Attributes } from '@/components/fighter';
import type { BaseType, Material } from '@/types/material';
import type { Race } from '@/types/race';

import { describe, expect, it } from 'vitest';

import { MaterialCompatibilityTag as MaterialTag, BaseTypeTag as Tag } from '@/types/item-tags';

import {
  pArmor,
  pAttrsDelta,
  pBaseRace,
  pBaseTypeMaterial,
  pEquippable,
  pFighter,
  pModifiedBaseTypeMaterial,
  pShield,
  pWeapon,
} from './p';
import { STAT_WEIGHTS } from './weights';

const goblin: Race = {
  id: 'goblin',
  name: 'Goblin',
  baseHp: 12,
  baseHpRegen: 0.2,
  baseMp: 4,
  baseMpRegen: 0.1,
  baseStats: { agi: 12, con: 8, dex: 12, int: 8, lck: 8, per: 10, str: 8, wil: 6 },
  classRestriction: { classIds: [], mode: 'exclude' },
  fgColor: '#0a0',
  glyph: 'g',
  hpGrowth: 2,
  mpGrowth: 1,
  playable: false,
  statGrowth: {},
};

const troll: Race = {
  ...goblin,
  id: 'troll',
  name: 'Troll',
  baseHp: 28,
  baseHpRegen: 0.8,
  baseStats: { agi: 7, con: 16, dex: 8, int: 4, lck: 6, per: 8, str: 16, wil: 6 },
  hpGrowth: 5,
  powerModifier: 10,
};

const ironLongSword: BaseType = {
  id: 'longSword',
  name: 'Long Sword',
  accuracyBonus: 0,
  baseCritChance: 5,
  category: 'weapon',
  critMultiplier: 2,
  damageDice: 1,
  damageSides: 6,
  glyph: '/',
  materialTags: [MaterialTag.WeaponLongBlade],
  slot: 'mainHand' as never,
  tags: [Tag.WeaponBlade, Tag.WeaponSword, Tag.WeaponLongBlade, Tag.WeaponOneHanded],
  weight: 4,
};

const iron: Material = {
  id: 'iron',
  name: 'Iron',
  compatibleBaseTags: [MaterialTag.WeaponLongBlade, MaterialTag.ArmorHeavy, MaterialTag.ShieldRigid],
  fgColor: '#888',
  tags: [Tag.ArmorHeavy, Tag.MaterialMetal],
  weightMod: 1.0,
};

const silver: Material = {
  ...iron,
  id: 'silver',
  name: 'Silver',
  damageMod: 0,
  powerModifier: 5,
};

const leather: Material = {
  id: 'leather',
  name: 'Leather',
  compatibleBaseTags: [MaterialTag.ArmorMedium],
  fgColor: '#a62',
  tags: [Tag.ArmorMedium, Tag.MaterialLeather],
  weightMod: 0.5,
};

const boots: BaseType = {
  id: 'boots',
  name: 'Boots',
  acBonus: 0,
  category: 'armor',
  evBonus: 1,
  glyph: '"',
  materialTags: [MaterialTag.ArmorMedium],
  slot: 'feet' as never,
  tags: [Tag.ArmorFeet],
  weight: 2,
};

describe('sTAT_WEIGHTS policy', () => {
  it('all combat attributes share the same weight', () => {
    const ws = STAT_WEIGHTS.combatAttributes;
    const values = [ws.agi, ws.con, ws.dex, ws.int, ws.str, ws.wil];
    expect(new Set(values).size).toBe(1);
  });

  it('prices armorPenPercent as a 0..1 fraction at the same per-point rate as the 0..100 chance stats', () => {
    const w = STAT_WEIGHTS.equippable;
    expect(w.armorPenPercent / 100).toBeCloseTo(w.blockChance);
  });

  it('weight stat has weight 0 for v1 (encumbrance prices it elsewhere)', () => {
    expect(STAT_WEIGHTS.equippable.weight).toBe(0);
  });
});

describe('pWeapon / pArmor / pShield', () => {
  it('weighted-sums weapon stats linearly', () => {
    const p = pWeapon({
      accuracyBonus: 2,
      armorPenFlat: 1,
      armorPenPercent: 0,
      baseCritChance: 5,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 1,
      damageDice: 1,
      damageSides: 6,
      twoHanded: false,
    });
    const w = STAT_WEIGHTS.equippable;
    const meanDamage = 1 * (6 + 1) / 2 + 1;
    const expected
      = 2 * w.accuracyBonus
        + 1 * w.armorPenFlat
        + meanDamage * w.meanDamage
        + (5 / 100) * (2 - 1) * meanDamage * w.meanDamage;
    expect(p).toBeCloseTo(expected);
  });

  it('prices mean damage, so a 2d6 weapon pays twice the damage of a 1d6 weapon', () => {
    const plain = { accuracyBonus: 0, armorPenFlat: 0, armorPenPercent: 0, baseCritChance: 0, blockBypass: 0, critMultiplier: 2, damageBonus: 0, damageSides: 6, twoHanded: false };
    expect(pWeapon({ ...plain, damageDice: 2 })).toBeCloseTo(2 * pWeapon({ ...plain, damageDice: 1 }));
    expect(pWeapon({ ...plain, damageDice: 1 })).toBeCloseTo(3.5 * STAT_WEIGHTS.equippable.meanDamage);
  });

  it('prices crit as chance x (multiplier - 1) x mean damage, at the damage weight', () => {
    const noCrit = { accuracyBonus: 0, armorPenFlat: 0, armorPenPercent: 0, baseCritChance: 0, blockBypass: 0, critMultiplier: 3, damageBonus: 0, damageDice: 1, damageSides: 6, twoHanded: false };
    const crit = pWeapon({ ...noCrit, baseCritChance: 10 }) - pWeapon(noCrit);
    expect(crit).toBeCloseTo(0.1 * (3 - 1) * 3.5 * STAT_WEIGHTS.equippable.meanDamage);
    expect(pWeapon({ ...noCrit, critMultiplier: 5 })).toBeCloseTo(pWeapon(noCrit));
  });

  it('weighted-sums armor stats; negative ev contributes negatively', () => {
    // baseHelmet "2 armor / -1 evasion" example from design discussion
    const p = pArmor({ acBonus: 2, evBonus: -1 });
    const w = STAT_WEIGHTS.equippable;
    expect(p).toBeCloseTo(2 * w.acBonus + -1 * w.evBonus);
    expect(p).toBeGreaterThan(0); // net positive — armor outweighs ev penalty
  });

  it('weighted-sums shield stats', () => {
    const p = pShield({ blockChance: 30, blockValue: 4, maxBlocksPerTurn: 2 });
    const w = STAT_WEIGHTS.equippable;
    expect(p).toBeCloseTo(30 * w.blockChance + 4 * w.blockValue + 2 * w.maxBlocksPerTurn);
  });
});

describe('pEquippable', () => {
  it('sums weapon + powerModifier', () => {
    const eq: Equippable = {
      slot: 'mainHand' as never,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    };
    const baseline = pEquippable(eq);
    const withMod = pEquippable(eq, 5);
    expect(withMod - baseline).toBeCloseTo(5);
  });

  it('returns just powerModifier for an empty equippable (e.g. accessory)', () => {
    expect(pEquippable({ slot: 'amulet' as never }, 7)).toBeCloseTo(7);
    expect(pEquippable({ slot: 'amulet' as never })).toBe(0);
  });

  it('sums enchant powers (forward-compat hook for plan step 4)', () => {
    const eq: Equippable = { slot: 'amulet' as never };
    expect(pEquippable(eq, 0, [3, 2])).toBeCloseTo(5);
  });

  it('cursed-style negative enchant power lowers total', () => {
    const eq: Equippable = { slot: 'amulet' as never };
    const flaming = 4;
    const cursedDrawback = -2;
    expect(pEquippable(eq, 0, [flaming, cursedDrawback])).toBeCloseTo(2);
  });

  it('flaming Iron Long Sword +3 composes stats + powerModifier + enchants', () => {
    // Stat-derived chain: BaseType + Material build an Equippable, then we
    // layer the enhancement (+3 damageBonus) and the Flaming enchant power.
    const ironLongSwordEq: Equippable = {
      slot: 'mainHand' as never,
      weaponStats: {
        accuracyBonus: ironLongSword.accuracyBonus ?? 0,
        armorPenFlat: ironLongSword.armorPenFlat ?? 0,
        armorPenPercent: 0,
        baseCritChance: ironLongSword.baseCritChance ?? 0,
        blockBypass: ironLongSword.blockBypass ?? 0,
        critMultiplier: ironLongSword.critMultiplier ?? 0,
        damageBonus: 3, // +3 enhancement
        damageDice: ironLongSword.damageDice ?? 0,
        damageSides: ironLongSword.damageSides ?? 0,
        twoHanded: false,
      },
    };
    const flamingEnchantP = 6;
    const total = pEquippable(ironLongSwordEq, 0, [flamingEnchantP]);
    // Should equal direct weapon-stat sum + flaming enchant.
    expect(total).toBeCloseTo(pWeapon(ironLongSwordEq.weaponStats!) + flamingEnchantP);
    expect(total).toBeGreaterThan(pBaseTypeMaterial(ironLongSword, iron));
  });
});

describe('pModifiedBaseTypeMaterial', () => {
  const strength = { id: 'ofStrength', name: 'of Strength', attributeBonuses: { str: 1 }, kind: 'boon' as const, placement: 'suffix' as const };
  const bulky = { id: 'bulky', name: 'Bulky', kind: 'curse' as const, placement: 'prefix' as const, powerModifier: -1 };
  const vicious = { id: 'vicious', name: 'Vicious', kind: 'boon' as const, placement: 'prefix' as const, weaponStatBonuses: { critMultiplier: 0.25 } };

  it('prices weapon enhancement through added damage and accuracy, crit included', () => {
    const w = STAT_WEIGHTS.equippable;
    const added = pModifiedBaseTypeMaterial(ironLongSword, iron, 3) - pBaseTypeMaterial(ironLongSword, iron);
    expect(added).toBeCloseTo(3 * w.meanDamage * (1 + 0.05 * (2 - 1)) + 3 * w.accuracyBonus);
  });

  it('prices armor enhancement only for positive base-plus-material stats', () => {
    const w = STAT_WEIGHTS.equippable;
    const added = pModifiedBaseTypeMaterial(boots, leather, 2) - pBaseTypeMaterial(boots, leather);
    expect(added).toBeCloseTo(2 * w.evBonus);
  });

  it('prices attribute and negative enchantments', () => {
    const plain = pBaseTypeMaterial(ironLongSword, iron);
    expect(pModifiedBaseTypeMaterial(ironLongSword, iron, undefined, [strength]) - plain).toBeCloseTo(STAT_WEIGHTS.combatAttributes.str);
    expect(pModifiedBaseTypeMaterial(ironLongSword, iron, undefined, [bulky]) - plain).toBeCloseTo(-1);
  });

  it('prices a stat enchantment through the weapon it lands on', () => {
    // Vicious: 5 % crit chance x +0.25 multiplier x 3.5 mean damage, at the damage weight.
    const added = pModifiedBaseTypeMaterial(ironLongSword, iron, undefined, [vicious]) - pBaseTypeMaterial(ironLongSword, iron);
    expect(added).toBeCloseTo(0.05 * 0.25 * 3.5 * STAT_WEIGHTS.equippable.meanDamage);
  });

  it('prices the item built from the final stats, enhancement and enchantment together', () => {
    const stats = { accuracyBonus: 1, armorPenFlat: 0, armorPenPercent: 0, baseCritChance: 5, blockBypass: 0, critMultiplier: 2.25, damageBonus: 1, damageDice: 1, damageSides: 6, twoHanded: false };
    expect(pModifiedBaseTypeMaterial(ironLongSword, iron, 1, [vicious, strength])).toBeCloseTo(
      pWeapon(stats) + STAT_WEIGHTS.combatAttributes.str,
    );
  });
});

describe('pBaseTypeMaterial', () => {
  it('iron Long Sword has positive P', () => {
    expect(pBaseTypeMaterial(ironLongSword, iron)).toBeGreaterThan(0);
  });

  it('silver adds its powerModifier on top of Iron', () => {
    const silverP = pBaseTypeMaterial(ironLongSword, silver);
    const ironP = pBaseTypeMaterial(ironLongSword, iron);
    expect(silverP - ironP).toBeCloseTo(5);
  });

  it('cursed-style: negative damageMod produces lower P', () => {
    const cursed: Material = { ...iron, damageMod: -3 };
    const cursedP = pBaseTypeMaterial(ironLongSword, cursed);
    const normalP = pBaseTypeMaterial(ironLongSword, iron);
    expect(cursedP).toBeLessThan(normalP);
  });
});

describe('pBaseRace', () => {
  const neutral: Race = {
    ...goblin,
    baseHp: 0,
    baseHpRegen: 0,
    baseMp: 0,
    baseMpRegen: 0,
    baseStats: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
    hpGrowth: 0,
    mpGrowth: 0,
  };

  it('prices a race with all-10 attributes and no pools or regen at 0', () => {
    expect(pBaseRace(neutral, 1)).toBe(0);
    expect(pBaseRace(neutral, 7)).toBe(0);
  });

  it('prices attributes above or below 10 at their weight', () => {
    const race: Race = { ...neutral, baseStats: { ...neutral.baseStats, per: 12, str: 14, wil: 7 } };
    expect(pBaseRace(race, 1)).toBeCloseTo(4 * STAT_WEIGHTS.combatAttributes.str - 3 * STAT_WEIGHTS.combatAttributes.wil + 2 * STAT_WEIGHTS.utilityAttributes.per);
  });

  it('prices every HP and MP point at one weight, level 1 holding one level of growth', () => {
    const race: Race = { ...neutral, baseHp: 10, baseMp: 4, hpGrowth: 3, mpGrowth: 2 };
    expect(pBaseRace(race, 1)).toBeCloseTo(STAT_WEIGHTS.race.hp * (10 + 3) + STAT_WEIGHTS.race.mp * (4 + 2));
    expect(pBaseRace(race, 5) - pBaseRace(race, 4)).toBeCloseTo(STAT_WEIGHTS.race.hp * 3 + STAT_WEIGHTS.race.mp * 2);
  });

  it('higher level → higher P (per-level growth applied)', () => {
    expect(pBaseRace(goblin, 5)).toBeGreaterThan(pBaseRace(goblin, 1));
  });

  it('troll powerModifier raises P over a baseline race', () => {
    const trollWithoutMod: Race = { ...troll, powerModifier: 0 };
    expect(pBaseRace(troll, 1) - pBaseRace(trollWithoutMod, 1)).toBeCloseTo(10);
  });

  it('clamps level to 1 (defensive)', () => {
    expect(pBaseRace(goblin, 0)).toBe(pBaseRace(goblin, 1));
    expect(pBaseRace(goblin, -5)).toBe(pBaseRace(goblin, 1));
  });
});

describe('pAttrsDelta — race-baseline subtraction', () => {
  it('default goblin (attrs == race baseline) pays 0 attribute power', () => {
    const defaultAttrs: Attributes = { ...goblin.baseStats };
    expect(pAttrsDelta(defaultAttrs, goblin)).toBe(0);
  });

  it('min-maxed goblin pays for deviation only', () => {
    const minMaxed: Attributes = { ...goblin.baseStats, dex: goblin.baseStats.dex + 1, str: goblin.baseStats.str + 2 };
    const expected = 2 * STAT_WEIGHTS.combatAttributes.str + 1 * STAT_WEIGHTS.combatAttributes.dex;
    expect(pAttrsDelta(minMaxed, goblin)).toBeCloseTo(expected);
  });

  it('penalty attributes (below baseline) yield negative contribution', () => {
    const weakened: Attributes = { ...goblin.baseStats, str: goblin.baseStats.str - 3 };
    expect(pAttrsDelta(weakened, goblin)).toBeLessThan(0);
  });
});

describe('pFighter — full entity power', () => {
  it('sums race base + attribute delta + equipped + abilities', () => {
    const inputs = {
      attrs: { ...goblin.baseStats, str: goblin.baseStats.str + 2 },
      equippedItemPowers: [10, 4],
      innateAbilityPowers: [2],
      level: 3,
      race: goblin,
    };
    const expected
      = pBaseRace(goblin, 3)
        + pAttrsDelta(inputs.attrs, goblin)
        + 14
        + 2;
    expect(pFighter(inputs)).toBeCloseTo(expected);
  });

  it('player–enemy symmetry: equal P implies interchangeable from spawner POV', () => {
    // A goblin with extra STR vs a troll with extra DEX, tuned to match.
    const goblinFighter = pFighter({
      attrs: { ...goblin.baseStats, str: goblin.baseStats.str + 5 },
      equippedItemPowers: [],
      level: 1,
      race: goblin,
    });
    const trollFighter = pFighter({
      attrs: { ...troll.baseStats },
      equippedItemPowers: [],
      level: 1,
      race: { ...troll, powerModifier: goblinFighter - pBaseRace({ ...troll, powerModifier: 0 }, 1) },
    });
    expect(trollFighter).toBeCloseTo(goblinFighter);
  });
});
