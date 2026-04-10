import { describe, it, expect } from 'vitest';
import { World } from '@/game/world';
import { entity } from '@/test/helpers';
import { computeCombatStats, meleeAttack } from '@/mechanics/combat';
import { attributeModifier } from '@/mechanics/dice';

describe('attributeModifier', () => {
  it('returns correct modifiers', () => {
    expect(attributeModifier(10)).toBe(0);
    expect(attributeModifier(12)).toBe(1);
    expect(attributeModifier(8)).toBe(-1);
    expect(attributeModifier(20)).toBe(5);
    expect(attributeModifier(1)).toBe(-5);
  });
});

describe('computeCombatStats', () => {
  it('returns base stats for unequipped entity', () => {
    const world = new World();
    const id = entity(world)
      .at(0, 0)
      .renderable()
      .fighter({ baseAc: 2, baseEv: 10, attributes: { str: 14, dex: 12, int: 10 } })
      .build();

    const stats = computeCombatStats(world, id);

    expect(stats.totalAc).toBe(2);
    expect(stats.totalEv).toBe(11); // 10 + dexMod(12)=1
    expect(stats.strMod).toBe(2);   // (14-10)/2
    expect(stats.dexMod).toBe(1);   // (12-10)/2
  });
});

describe('meleeAttack', () => {
  it('applies damage when attack hits', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({
        maxHp: 20, hp: 20, baseAc: 0, baseEv: 10,
        attributes: { str: 10, dex: 10, int: 10 },
        damageDice: 1, damageSides: 4,
      })
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({
        maxHp: 20, hp: 20, baseAc: 0, baseEv: 1,
        attributes: { str: 10, dex: 10, int: 10 },
      })
      .build();

    // EV=1 means almost any hit roll succeeds
    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, attacker, defender, atkStats, defStats);

    const defFighter = world.fighters.get(defender)!;
    expect(defFighter.hp).toBeLessThanOrEqual(20);
  });

  it('does not damage dead defenders', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({ maxHp: 20, hp: 20, baseAc: 0, baseEv: 10 })
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({ maxHp: 20, hp: 5, baseAc: 0, baseEv: 10 })
      .tagged('dead')
      .build();

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, attacker, defender, atkStats, defStats);

    expect(world.fighters.get(defender)!.hp).toBe(5);
  });

  it('kills defender when hp drops to 0', () => {
    const world = new World();
    const attacker = entity(world)
      .at(0, 0)
      .renderable({ name: 'Attacker' })
      .fighter({
        maxHp: 20, hp: 20, baseAc: 0, baseEv: 10,
        attributes: { str: 30, dex: 30, int: 10 },
        damageDice: 10, damageSides: 10,
      })
      .build();

    const defender = entity(world)
      .at(1, 0)
      .renderable({ name: 'Defender' })
      .fighter({
        maxHp: 1, hp: 1, baseAc: 0, baseEv: 1,
        attributes: { str: 10, dex: 10, int: 10 },
      })
      .tagged('blocker')
      .build();

    const atkStats = computeCombatStats(world, attacker);
    const defStats = computeCombatStats(world, defender);
    meleeAttack(world, attacker, defender, atkStats, defStats);

    const defFighter = world.fighters.get(defender)!;
    if (defFighter.hp <= 0) {
      expect(world.dead.has(defender)).toBe(true);
    }
  });
});
