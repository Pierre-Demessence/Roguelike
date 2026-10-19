import type { CombatStats } from '@/mechanics/combat';
import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs/event-bus';
import { describe, expect, it, vi } from 'vitest';

import { RenderOrder } from '@/components';
import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import {
  computeCombatStats,
  computeHitChance,
  meleeAttack,
  resetBlocksForTurn,
  resolveAttack,
  withWeapon,
} from '@/mechanics/combat';
import { attributeModifier, clampStat } from '@/mechanics/dice';
import { getEffectiveAttributes, getEffectiveMaxima } from '@/mechanics/effective-attributes';
import { entity } from '@/test/helpers';

// ---------------------------------------------------------------------------
// attributeModifier  (stat - 10)
// ---------------------------------------------------------------------------
describe('attributeModifier', () => {
  it('returns 0 for stat 10', () => expect(attributeModifier(10)).toBe(0));
  it('positive modifier', () => expect(attributeModifier(14)).toBe(4));
  it('negative modifier', () => expect(attributeModifier(7)).toBe(-3));
  it('extreme high', () => expect(attributeModifier(20)).toBe(10));
  it('stat of 1', () => expect(attributeModifier(1)).toBe(-9));
});

// ---------------------------------------------------------------------------
// clampStat  (floor at MIN_STAT = 1)
// ---------------------------------------------------------------------------
describe('clampStat', () => {
  it('passes through values above MIN_STAT', () => expect(clampStat(10)).toBe(10));
  it('clamps 0 to 1', () => expect(clampStat(0)).toBe(1));
  it('clamps negative to 1', () => expect(clampStat(-5)).toBe(1));
  it('leaves 1 unchanged', () => expect(clampStat(1)).toBe(1));
});

// ---------------------------------------------------------------------------
// computeHitChance  –  clamp(50 + (acc-def)*2.5, 5, 100)
// ---------------------------------------------------------------------------
describe('computeHitChance', () => {
  it('50% when accuracy equals evasion', () => {
    expect(computeHitChance(0, 0)).toBe(50);
    expect(computeHitChance(5, 5)).toBe(50);
  });

  it('increases with accuracy advantage', () => {
    expect(computeHitChance(10, 0)).toBe(75);
  });

  it('decreases with evasion advantage', () => {
    expect(computeHitChance(0, 10)).toBe(25);
  });

  it('caps at 100%', () => {
    expect(computeHitChance(30, 0)).toBe(100);
  });

  it('floors at 5%', () => {
    expect(computeHitChance(0, 30)).toBe(5);
  });

  it('subtracts a penalty in percentage points before clamping', () => {
    expect(computeHitChance(0, 0, 20)).toBe(30);
    expect(computeHitChance(0, 0, 100)).toBe(5);
  });
});

describe('withWeapon', () => {
  it('swaps weapon, accuracy bonus and base crit chance', () => {
    const world = new World();
    const id = entity(world).at(0, 0).renderable().fighter().build();
    const weaponId = world.createEntity();
    world.equippables.set(weaponId, {
      slot: EquipmentSlot.MainHand,
      weaponStats: { ...computeCombatStats(world, id).weapon, accuracyBonus: 2, baseCritChance: 3 },
    });
    world.equipments.set(id, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: weaponId, offHand: null, ring1: null, ring2: null },
    });
    const stats = computeCombatStats(world, id);
    expect(stats.accuracy).toBe(2);
    expect(stats.critChance).toBe(3);

    const other = { ...stats.weapon, accuracyBonus: -1, baseCritChance: 8 };
    const swapped = withWeapon(stats, other);

    expect(swapped.weapon).toBe(other);
    expect(swapped.accuracy).toBe(-1);
    expect(swapped.critChance).toBe(8);
    expect(stats.accuracy).toBe(2); // input untouched
  });
});

// ---------------------------------------------------------------------------
// computeCombatStats
// ---------------------------------------------------------------------------
describe('computeCombatStats', () => {
  it('computes stats for all-10 attributes (zero modifiers)', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter() // defaults: all stats 10, level 1
      .build();

    const stats = computeCombatStats(world, id);

    expect(stats.strMod).toBe(0);
    expect(stats.dexMod).toBe(0);
    expect(stats.intMod).toBe(0);
    expect(stats.conMod).toBe(0);
    expect(stats.agiMod).toBe(0);
    expect(stats.wilMod).toBe(0);
    expect(stats.perMod).toBe(0);
    expect(stats.lckMod).toBe(0);

    expect(stats.accuracy).toBe(0); // dexMod(0) + unarmed(0)
    expect(stats.evasion).toBe(0); // agiMod(0)
    expect(stats.critChance).toBe(0); // unarmed(0) + 0*0.5 + 0*0.25
    expect(stats.totalArmor).toBe(0);
    expect(stats.maxHp).toBe(23); // max(1, 20 + 1*(3 + max(0, 0)))
    expect(stats.maxMp).toBe(12); // max(1, 10 + 1*(2 + max(0, 0)))
    expect(stats.fovRadius).toBe(10); // 10 + 0

    expect(stats.weapon.damageDice).toBe(1); // unarmed
    expect(stats.weapon.damageSides).toBe(4);
    expect(stats.shield).toBeNull();
    expect(stats.hpRegen).toBeCloseTo(0.05);
    expect(stats.mpRegen).toBeCloseTo(0.03);
  });

  it('uses attribute modifiers correctly', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({
        attributes: { agi: 14, con: 16, dex: 12, int: 8, lck: 8, per: 12, str: 14, wil: 10 },
      })
      .build();

    const stats = computeCombatStats(world, id);

    expect(stats.strMod).toBe(4);
    expect(stats.dexMod).toBe(2);
    expect(stats.intMod).toBe(-2);
    expect(stats.conMod).toBe(6);
    expect(stats.agiMod).toBe(4);
    expect(stats.perMod).toBe(2);
    expect(stats.lckMod).toBe(-2);

    expect(stats.accuracy).toBe(2); // dexMod(2) + unarmed(0)
    expect(stats.evasion).toBe(4); // agiMod(4)
    // critChance: 0 + 2*0.5 + (-2)*0.25 = 0.5
    expect(stats.critChance).toBeCloseTo(0.5);

    // maxHp: max(1, 20 + 1*(3 + max(0, 6))) = 29
    expect(stats.maxHp).toBe(29);
    // maxMp: max(1, 10 + 1*(2 + max(0, -2))) = 12  (intMod floored at 0)
    expect(stats.maxMp).toBe(12);
    expect(stats.fovRadius).toBe(12); // 10 + 2
    // hpRegen: 0.050 + 6*0.015 = 0.140
    expect(stats.hpRegen).toBeCloseTo(0.14);
    // mpRegen: max(0, 0.030 + (-2)*0.015) = 0
    expect(stats.mpRegen).toBe(0);
  });

  it('negative CON does not reduce HP growth below base', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({
        attributes: { agi: 10, con: 6, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
        level: 5,
      })
      .build();

    const stats = computeCombatStats(world, id);
    // con=6 → conMod=-4 → max(0,-4)=0 → maxHp = 20 + 5*(3+0) = 35
    expect(stats.maxHp).toBe(35);
  });

  it('uses equipped attribute enchantments as effective attributes', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter()
      .build();
    world.equipments.set(id, {
      slots: {
        amulet: null,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: null,
        offHand: null,
        ring1: world.createEntity(),
        ring2: null,
      },
    });
    const ringId = world.equipments.get(id)!.slots.ring1!;
    world.equippables.set(ringId, { enchantmentIds: ['ofStrength'], slot: EquipmentSlot.Ring1 });

    expect(getEffectiveAttributes(world, id).str).toBe(11);
    expect(computeCombatStats(world, id).strMod).toBe(1);
  });

  it('uses equipped DEX, AGI, and LCK enchantments in derived combat behavior', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter()
      .build();
    const dexRingId = world.createEntity();
    const agiRingId = world.createEntity();
    const luckAmuletId = world.createEntity();
    const unequippedStrengthId = world.createEntity();
    world.equipments.set(id, {
      slots: {
        amulet: luckAmuletId,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: null,
        offHand: null,
        ring1: dexRingId,
        ring2: agiRingId,
      },
    });
    world.equippables.set(dexRingId, { enchantmentIds: ['ofDexterity'], slot: EquipmentSlot.Ring1 });
    world.equippables.set(agiRingId, { enchantmentIds: ['ofAgility'], slot: EquipmentSlot.Ring2 });
    world.equippables.set(luckAmuletId, { enchantmentIds: ['ofLuck'], slot: EquipmentSlot.Amulet });
    world.equippables.set(unequippedStrengthId, { enchantmentIds: ['ofStrength'], slot: EquipmentSlot.Ring1 });

    const attrs = getEffectiveAttributes(world, id);
    const stats = computeCombatStats(world, id);
    expect(attrs.str).toBe(10);
    expect(attrs.dex).toBe(11);
    expect(attrs.agi).toBe(11);
    expect(attrs.lck).toBe(11);
    expect(stats.accuracy).toBe(1);
    expect(stats.evasion).toBe(1);
    expect(stats.critChance).toBe(0.75);
  });

  it('uses an off-hand-only weapon as the primary attack weapon', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter()
      .build();
    const daggerId = world.createEntity();
    world.renderables.set(daggerId, { name: 'Left Dagger', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.equippables.set(daggerId, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 2,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 8,
        blockBypass: 30,
        critMultiplier: 1.5,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 4,
        twoHanded: false,
      },
    });
    world.equipments.set(id, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: null, offHand: daggerId, ring1: null, ring2: null },
    });

    const stats = computeCombatStats(world, id);

    expect(stats.weapon.damageSides).toBe(4);
    expect(stats.weaponName).toBe('Left Dagger');
    expect(stats.isDualWielding).toBe(false);
    expect(stats.offHandWeapon).toBeNull();
  });

  it('marks dual wielding only when both hands hold weapons', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter()
      .build();
    const swordId = world.createEntity();
    const daggerId = world.createEntity();
    const weaponStats = {
      accuracyBonus: 0,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 5,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 6,
      twoHanded: false,
    };
    world.renderables.set(swordId, { name: 'Right Sword', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.renderables.set(daggerId, { name: 'Left Dagger', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.equippables.set(swordId, { slot: EquipmentSlot.MainHand, weaponStats });
    world.equippables.set(daggerId, { slot: EquipmentSlot.MainHand, weaponStats: { ...weaponStats, damageSides: 4 } });
    world.equipments.set(id, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: swordId, offHand: daggerId, ring1: null, ring2: null },
    });

    const stats = computeCombatStats(world, id);

    expect(stats.isDualWielding).toBe(true);
    expect(stats.weaponName).toBe('Right Sword');
    expect(stats.offHandWeaponName).toBe('Left Dagger');
    expect(stats.offHandWeapon?.damageSides).toBe(4);
  });

  it('applies max HP deltas from effective attributes without overwriting explicit max HP', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({
        attributes: { agi: 10, con: 11, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 },
        maxHp: 10,
      })
      .build();
    world.equipments.set(id, {
      slots: {
        amulet: null,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: null,
        offHand: null,
        ring1: world.createEntity(),
        ring2: null,
      },
    });
    const ringId = world.equipments.get(id)!.slots.ring1!;
    world.equippables.set(ringId, { enchantmentIds: ['ofConstitution'], slot: EquipmentSlot.Ring1 });

    expect(getEffectiveMaxima(world, id).maxHp).toBe(11);
    expect(computeCombatStats(world, id).maxHp).toBe(25);
    expect(world.fighters.get(id)!.maxHp).toBe(10);
  });
});

// ---------------------------------------------------------------------------
// resolveAttack
// ---------------------------------------------------------------------------
describe('resolveAttack', () => {
  function makeStats(overrides: Partial<CombatStats> = {}): CombatStats {
    return {
      accuracy: 0,
      agiMod: 0,
      conMod: 0,
      critChance: 0,
      dexMod: 0,
      dualWieldReduction: 0,
      evasion: 0,
      fovRadius: 10,
      hpRegen: 0,
      intMod: 0,
      isDualWielding: false,
      lckMod: 0,
      maxHp: 20,
      maxMp: 10,
      mpRegen: 0,
      offHandWeapon: null,
      offHandWeaponName: undefined,
      perMod: 0,
      shield: null,
      shields: [],
      strMod: 0,
      totalArmor: 0,
      weaponName: undefined,
      wilMod: 0,
      weapon: {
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
      ...overrides,
    };
  }

  it('damageMod replaces strMod in the damage roll', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const oneDamageWeapon = { ...makeStats().weapon, damageSides: 1 };
    const result = resolveAttack(
      makeStats({ strMod: 8, weapon: oneDamageWeapon }),
      makeStats(),
      0,
      { damageMod: 2 },
    );
    expect(result.hit).toBe(true);
    expect(result.isCrit).toBe(false);
    expect(result.damage).toBe(3); // 1d1 + damageMod 2, not + strMod 8
    vi.restoreAllMocks();
  });

  it('hitChancePenalty lowers the reported and used hit chance', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.4); // hits at 50%, misses at 30%
    const result = resolveAttack(makeStats(), makeStats(), 0, { hitChancePenalty: 20 });
    expect(result.hitChance).toBe(30);
    expect(result.hit).toBe(false);
    vi.restoreAllMocks();
  });

  it('miss returns 0 damage', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // hitRoll=99 > any reasonable hitChance
    const result = resolveAttack(makeStats(), makeStats({ evasion: 20 }), 0);
    expect(result.hit).toBe(false);
    expect(result.damage).toBe(0);
    expect(result.negatedBy).toBeNull();
    expect(result.blockBypassed).toBe(false);
    vi.restoreAllMocks();
  });

  it('armor can fully negate damage to 0', () => {
    // Force hit (low roll), force no crit, defender has huge armor
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const result = resolveAttack(
      makeStats({ accuracy: 20 }),
      makeStats({ totalArmor: 999 }),
      0,
    );
    expect(result.hit).toBe(true);
    expect(result.damage).toBe(0);
    expect(result.negatedBy).toBe('armor');
    vi.restoreAllMocks();
  });

  it('armor reduces damage', () => {
    // Force hit, no crit — roll always returns 0.5 → rollDice(1,6) produces a deterministic value
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const atkStats = makeStats({ accuracy: 20, strMod: 0 });
    const noArmor = resolveAttack(atkStats, makeStats(), 0);

    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const withArmor = resolveAttack(atkStats, makeStats({ totalArmor: 2 }), 0);

    expect(withArmor.damage).toBeLessThanOrEqual(noArmor.damage);
    vi.restoreAllMocks();
  });

  it('armor penetration reduces effective armor', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const weapon = {
      accuracyBonus: 0,
      armorPenFlat: 0,
      armorPenPercent: 1, // 100% pen
      baseCritChance: 0,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 6,
      twoHanded: false,
    };
    const result = resolveAttack(
      makeStats({ accuracy: 20, weapon }),
      makeStats({ totalArmor: 10 }),
      0,
    );
    // With 100% armorPenPercent, effective armor = max(0, 10*(1-1) - 0) = 0
    expect(result.damage).toBeGreaterThanOrEqual(1);
    vi.restoreAllMocks();
  });

  it('block reduces damage when shield present and blocks remaining', () => {
    // Random sequence: hitRoll, rollDice, critRoll, blockRoll
    let callIndex = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      const values = [0.01, 0.5, 0.99, 0.01]; // hit, dieRoll, noCrit, blockSucceeds
      return values[callIndex++] ?? 0.5;
    });

    const shield = { blockChance: 50, blockValue: 100, maxBlocksPerTurn: 1 };
    const result = resolveAttack(
      makeStats({ accuracy: 20 }),
      makeStats({ shield }),
      1,
    );
    expect(result.hit).toBe(true);
    expect(result.blocked).toBe(true);
    // blockValue(100) absorbs all raw damage → fully blocked to 0
    expect(result.damage).toBe(0);
    expect(result.negatedBy).toBe('block');
    vi.restoreAllMocks();
  });

  it('exhausted blocks skip block check entirely', () => {
    let callIndex = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      const values = [0.01, 0.99]; // hit, noCrit
      return values[callIndex++] ?? 0.5;
    });

    const shield = { blockChance: 100, blockValue: 999, maxBlocksPerTurn: 1 };
    const result = resolveAttack(
      makeStats({ accuracy: 20, strMod: 5 }),
      makeStats({ shield }),
      0, // no blocks remaining
    );
    expect(result.hit).toBe(true);
    expect(result.blocked).toBe(false);
    vi.restoreAllMocks();
  });

  it('blockBypass skips block when roll succeeds', () => {
    let callIndex = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      // hit, noCrit, bypassRoll(0.01 < 100 = bypassed)
      const values = [0.01, 0.99, 0.01];
      return values[callIndex++] ?? 0.5;
    });

    const weapon = {
      accuracyBonus: 0,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 0,
      blockBypass: 100,
      critMultiplier: 2, // 100% bypass
      damageBonus: 0,
      damageDice: 1,
      damageSides: 6,
      twoHanded: false,
    };
    const shield = { blockChance: 100, blockValue: 999, maxBlocksPerTurn: 1 };
    const result = resolveAttack(
      makeStats({ accuracy: 20, weapon }),
      makeStats({ shield }),
      1,
    );
    expect(result.hit).toBe(true);
    expect(result.blocked).toBe(false);
    expect(result.blockBypassed).toBe(true);
    vi.restoreAllMocks();
  });

  it('tries a second shield when the first shield fails to block', () => {
    let callIndex = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      const values = [0.01, 0.5, 0.99, 0.99, 0.01];
      return values[callIndex++] ?? 0.5;
    });

    const result = resolveAttack(
      makeStats({ accuracy: 20, strMod: 5 }),
      makeStats({
        shield: { blockChance: 0, blockValue: 1, maxBlocksPerTurn: 1 },
        shields: [
          { blockChance: 0, blockValue: 1, maxBlocksPerTurn: 1 },
          { blockChance: 100, blockValue: 7, maxBlocksPerTurn: 1 },
        ],
      }),
      2,
    );

    expect(result.hit).toBe(true);
    expect(result.blocked).toBe(true);
    expect(result.blockReduction).toBe(7);
    vi.restoreAllMocks();
  });

  it('crit multiplies damage before armor', () => {
    let callIndex = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      // hit, dieRoll, critRoll(0.01 < critChance → crit!)
      const values = [0.01, 0.5, 0.01];
      return values[callIndex++] ?? 0.5;
    });

    const result = resolveAttack(
      makeStats({ accuracy: 20, critChance: 50, strMod: 0 }),
      makeStats(),
      0,
    );
    expect(result.hit).toBe(true);
    expect(result.isCrit).toBe(true);
    expect(result.critMultiplier).toBe(2);
    // rawDamage is multiplied by crit before any reductions
    expect(result.rawDamage).toBe(result.damage); // no armor → raw = final (both > 0)
    vi.restoreAllMocks();
  });
});

// ---------------------------------------------------------------------------
// resetBlocksForTurn
// ---------------------------------------------------------------------------
describe('resetBlocksForTurn', () => {
  it('resets blocksRemaining from equipped shield', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({ blocksRemaining: 0 })
      .build();

    const shieldId = world.createEntity();
    world.equippables.set(shieldId, {
      shieldStats: { blockChance: 50, blockValue: 5, maxBlocksPerTurn: 3 },
      slot: 'offHand',
    });
    world.equipments.set(id, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: null, offHand: shieldId, ring1: null, ring2: null },
    });

    resetBlocksForTurn(world, id);
    expect(world.fighters.get(id)!.blocksRemaining).toBe(3);
  });

  it('sums blocksRemaining from shields in both hands', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({ blocksRemaining: 0 })
      .build();

    const rightShieldId = world.createEntity();
    const leftShieldId = world.createEntity();
    world.equippables.set(rightShieldId, {
      shieldStats: { blockChance: 40, blockValue: 2, maxBlocksPerTurn: 1 },
      slot: 'offHand',
    });
    world.equippables.set(leftShieldId, {
      shieldStats: { blockChance: 20, blockValue: 8, maxBlocksPerTurn: 3 },
      slot: 'offHand',
    });
    world.equipments.set(id, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: rightShieldId, offHand: leftShieldId, ring1: null, ring2: null },
    });

    resetBlocksForTurn(world, id);
    expect(world.fighters.get(id)!.blocksRemaining).toBe(4);
  });

  it('sets blocksRemaining to 0 when no shield equipped', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({ blocksRemaining: 5 })
      .build();

    resetBlocksForTurn(world, id);
    expect(world.fighters.get(id)!.blocksRemaining).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// meleeAttack (integration)
// ---------------------------------------------------------------------------
describe('meleeAttack', () => {
  it('applies damage on hit', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();

    vi.spyOn(Math, 'random').mockReturnValue(0.01); // force hit

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    expect(world.fighters.get(defender)!.hp).toBeLessThan(20);
    vi.restoreAllMocks();
  });

  it('attacks once with each weapon when dual wielding', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 100, maxHp: 100 })
      .build();
    const swordId = world.createEntity();
    const daggerId = world.createEntity();
    const baseWeapon = {
      accuracyBonus: 30,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 0,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 4,
      twoHanded: false,
    };
    world.renderables.set(swordId, { name: 'Right Sword', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.renderables.set(daggerId, { name: 'Left Dagger', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.equippables.set(swordId, { slot: EquipmentSlot.MainHand, weaponStats: baseWeapon });
    world.equippables.set(daggerId, { slot: EquipmentSlot.MainHand, weaponStats: { ...baseWeapon, damageSides: 3 } });
    world.equipments.set(attacker, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: swordId, offHand: daggerId, ring1: null, ring2: null },
    });

    const events = new EventBus<GameEvent>();
    const damageEvents: GameEvent[] = [];
    events.on('DamageTaken', event => damageEvents.push(event));
    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, events, attacker, defender, atkStats, defStats);
    events.flush();

    expect(damageEvents).toHaveLength(2);
    expect(damageEvents.map(event => event.type === 'DamageTaken' ? event.weaponName : '')).toEqual(['Right Sword', 'Left Dagger']);
    vi.restoreAllMocks();
  });

  it('applies main-hand and off-hand dual-wield accuracy penalties', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 100, maxHp: 100 })
      .build();
    const swordId = world.createEntity();
    const daggerId = world.createEntity();
    const mainWeapon = {
      accuracyBonus: 10,
      armorPenFlat: 0,
      armorPenPercent: 0,
      baseCritChance: 0,
      blockBypass: 0,
      critMultiplier: 2,
      damageBonus: 0,
      damageDice: 1,
      damageSides: 4,
      twoHanded: false,
    };
    const offWeapon = { ...mainWeapon, accuracyBonus: 0 };
    world.renderables.set(swordId, { name: 'Right Sword', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.renderables.set(daggerId, { name: 'Left Dagger', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item });
    world.equippables.set(swordId, { slot: EquipmentSlot.MainHand, weaponStats: mainWeapon });
    world.equippables.set(daggerId, { slot: EquipmentSlot.MainHand, weaponStats: offWeapon });
    world.equipments.set(attacker, {
      slots: { amulet: null, body: null, cloak: null, feet: null, hands: null, head: null, mainHand: swordId, offHand: daggerId, ring1: null, ring2: null },
    });

    const events = new EventBus<GameEvent>();
    const misses: GameEvent[] = [];
    events.on('AttackMissed', event => misses.push(event));
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, events, attacker, defender, atkStats, defStats);
    events.flush();

    expect(misses).toHaveLength(2);
    expect(misses.map(event => event.type === 'AttackMissed' ? event.hitChance : 0)).toEqual([70, 40]);
    vi.restoreAllMocks();
  });

  it('does not damage dead defenders', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ hp: 20, maxHp: 20 })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 5, maxHp: 20 })
      .tagged('dead')
      .build();

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    expect(world.fighters.get(defender)!.hp).toBe(5);
  });

  it('marks defender dead when hp drops to 0', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({
        attributes: { agi: 10, con: 10, dex: 30, int: 10, lck: 10, per: 10, str: 30, wil: 10 },
        hp: 50,
        maxHp: 50,
      })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 1, level: 5, maxHp: 1 })
      .tagged('blocker')
      .build();

    vi.spyOn(Math, 'random').mockReturnValue(0.01); // force hit

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    // strMod=20 + 1d4 unarmed → guaranteed kill on 1 HP
    expect(world.fighters.get(defender)!.hp).toBeLessThanOrEqual(0);
    expect(world.dead.has(defender)).toBe(true);
    expect(world.fighters.get(attacker)!.xp).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it('emits EntityDied before progression events', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({
        attributes: { agi: 10, con: 10, dex: 30, int: 10, lck: 10, per: 10, str: 30, wil: 10 },
        hp: 50,
        maxHp: 50,
      })
      .build();
    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ hp: 1, maxHp: 1 })
      .tagged('blocker')
      .build();

    const events = new EventBus<GameEvent>();
    const order: string[] = [];
    events.on('EntityDied', () => order.push('EntityDied'));
    events.on('ExperienceGained', () => order.push('ExperienceGained'));
    events.on('EntityLeveledUp', () => order.push('EntityLeveledUp'));

    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, events, attacker, defender, atkStats, defStats);
    events.flush();

    const deathIndex = order.indexOf('EntityDied');
    const xpIndex = order.indexOf('ExperienceGained');
    const levelIndex = order.indexOf('EntityLeveledUp');

    expect(deathIndex).toBe(0);
    expect(xpIndex).toBeGreaterThan(deathIndex);
    if (levelIndex !== -1)
      expect(levelIndex).toBeGreaterThan(xpIndex);
    vi.restoreAllMocks();
  });

  it('drops gold on death if enemy has gold', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 50, wil: 10 }, hp: 999, maxHp: 999 })
      .tagged('blocker')
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Goblin' })
      .fighter({ gold: 25, hp: 1, maxHp: 1 })
      .tagged('blocker')
      .build();

    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    expect(world.dead.has(defender)).toBe(true);

    const goldId = world.getGoldAt(1, 0);
    expect(goldId).toBeDefined();
    expect(world.goldDrops.get(goldId!)!.amount).toBe(25);
    vi.restoreAllMocks();
  });

  it('does not drop gold on death if enemy has 0 gold', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 50, wil: 10 }, hp: 999, maxHp: 999 })
      .tagged('blocker')
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Goblin' })
      .fighter({ gold: 0, hp: 1, maxHp: 1 })
      .tagged('blocker')
      .build();

    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    expect(world.dead.has(defender)).toBe(true);
    expect(world.getGoldAt(1, 0)).toBeUndefined();
    vi.restoreAllMocks();
  });

  it('drops equipped and inventory items on enemy death (step 5c)', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 50, wil: 10 }, hp: 999, maxHp: 999 })
      .tagged('blocker')
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Goblin' })
      .fighter({ hp: 1, maxHp: 1 })
      .tagged('blocker')
      .build();

    // Equipped item: has no Position (worn).
    const wornId = world.createEntity();
    world.renderables.set(wornId, { name: 'sword', fgColor: '#fff', glyph: '/', renderOrder: RenderOrder.Item });
    // Inventory item: also no Position (carried).
    const carriedId = world.createEntity();
    world.renderables.set(carriedId, { name: 'potion', fgColor: '#fff', glyph: '!', renderOrder: RenderOrder.Item });

    world.equipments.set(defender, {
      slots: {
        amulet: null,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: wornId,
        offHand: null,
        ring1: null,
        ring2: null,
      },
    });
    world.inventories.set(defender, { items: [carriedId] });

    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, new EventBus(), attacker, defender, atkStats, defStats);

    expect(world.dead.has(defender)).toBe(true);
    expect(world.positions.get(wornId)).toEqual({ x: 1, y: 0 });
    expect(world.positions.get(carriedId)).toEqual({ x: 1, y: 0 });
    expect(world.equipments.get(defender)!.slots.mainHand).toBeNull();
    expect(world.inventories.get(defender)!.items).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('does not drop player items on player death (step 5c)', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Monster' })
      .fighter({ attributes: { agi: 10, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 50, wil: 10 }, hp: 999, maxHp: 999 })
      .tagged('blocker')
      .build();

    const player = entity(world)
      .at(1, 0)
      .renderable({ name: 'Hero' })
      .fighter({ hp: 1, maxHp: 1 })
      .tagged('blocker', 'player')
      .build();

    const wornId = world.createEntity();
    world.renderables.set(wornId, { name: 'sword', fgColor: '#fff', glyph: '/', renderOrder: RenderOrder.Item });
    world.equipments.set(player, {
      slots: {
        amulet: null,
        body: null,
        cloak: null,
        feet: null,
        hands: null,
        head: null,
        mainHand: wornId,
        offHand: null,
        ring1: null,
        ring2: null,
      },
    });

    vi.spyOn(Math, 'random').mockReturnValue(0.01);

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, player);
    meleeAttack(world, new EventBus(), attacker, player, atkStats, defStats);

    expect(world.dead.has(player)).toBe(true);
    // Worn item still equipped, no Position added.
    expect(world.positions.get(wornId)).toBeUndefined();
    expect(world.equipments.get(player)!.slots.mainHand).toBe(wornId);
    vi.restoreAllMocks();
  });
});
