import { describe, expect, it } from 'vitest';

import { HP_REGEN_PER_CON, MP_REGEN_PER_INT } from '@/config/constants';
import { World } from '@/game/world';
import { computeRegenRates } from '@/mechanics/combat';
import { regenSystem } from '@/systems/regen';
import { createTestContext, entity } from '@/test/helpers';

import '@/content/loader';

describe('computeRegenRates', () => {
  it('returns base regen for a human with neutral stats', () => {
    const { hpRegen, mpRegen } = computeRegenRates('human', 0, 0);
    expect(hpRegen).toBeCloseTo(0.05);
    expect(mpRegen).toBeCloseTo(0.03);
  });

  it('scales HP regen with positive CON modifier', () => {
    const { hpRegen } = computeRegenRates('human', 4, 0);
    expect(hpRegen).toBeCloseTo(0.05 + 4 * HP_REGEN_PER_CON);
  });

  it('scales MP regen with positive INT modifier', () => {
    const { mpRegen } = computeRegenRates('human', 0, 4);
    expect(mpRegen).toBeCloseTo(0.03 + 4 * MP_REGEN_PER_INT);
  });

  it('floors regen at 0 for very negative modifiers', () => {
    const { hpRegen, mpRegen } = computeRegenRates('human', -9, -9);
    expect(hpRegen).toBe(0);
    expect(mpRegen).toBe(0);
  });

  it('partially reduces regen with mild negative modifier', () => {
    const { hpRegen } = computeRegenRates('human', -1, 0);
    expect(hpRegen).toBeCloseTo(0.035);
  });

  it('returns extreme HP regen for construct (training dummies)', () => {
    const { hpRegen, mpRegen } = computeRegenRates('construct', 0, 0);
    expect(hpRegen).toBe(100);
    expect(mpRegen).toBe(0);
  });

  it('returns high regen for troll', () => {
    const { hpRegen } = computeRegenRates('troll', 6, 0);
    expect(hpRegen).toBeCloseTo(0.08 + 6 * HP_REGEN_PER_CON);
    expect(hpRegen).toBeGreaterThan(0.1);
  });
});

describe('regenSystem', () => {
  function setup(overrides: { hp?: number; maxHp?: number; mp?: number; maxMp?: number; hpRegenAccum?: number; mpRegenAccum?: number } = {}) {
    const world = new World();
    const id = entity(world)
      .at(1, 1)
      .renderable()
      .fighter({ hp: overrides.hp ?? 5, maxHp: overrides.maxHp ?? 20, maxMp: overrides.maxMp ?? 10, mp: overrides.mp ?? 2 })
      .build();

    const fighter = world.fighters.get(id)!;
    fighter.hpRegenAccum = overrides.hpRegenAccum ?? 0;
    fighter.mpRegenAccum = overrides.mpRegenAccum ?? 0;

    const ctx = createTestContext({
      activeEntityId: id,
      playerId: id,
      world,
    });

    return { id, ctx, fighter, world };
  }

  it('accumulates fractional regen without healing below threshold', () => {
    const { ctx, fighter } = setup({ hp: 5, maxHp: 20 });
    regenSystem.run(ctx);
    expect(fighter.hp).toBe(5);
    expect(fighter.hpRegenAccum).toBeGreaterThan(0);
  });

  it('heals 1 HP when accumulator reaches 1.0', () => {
    const { ctx, fighter } = setup({ hp: 5, hpRegenAccum: 0.96, maxHp: 20 });
    regenSystem.run(ctx);
    expect(fighter.hp).toBe(6);
    expect(fighter.hpRegenAccum).toBeLessThan(1);
  });

  it('does not exceed maxHp', () => {
    const { ctx, fighter } = setup({ hp: 20, hpRegenAccum: 0.9, maxHp: 20 });
    regenSystem.run(ctx);
    expect(fighter.hp).toBe(20);
  });

  it('does not exceed maxMp', () => {
    const { ctx, fighter } = setup({ maxMp: 10, mp: 10, mpRegenAccum: 0.9 });
    regenSystem.run(ctx);
    expect(fighter.mp).toBe(10);
  });

  it('skips dead entities', () => {
    const { id, ctx, fighter, world } = setup({ hp: 5, hpRegenAccum: 0.9, maxHp: 20 });
    world.dead.add(id);
    regenSystem.run(ctx);
    expect(fighter.hp).toBe(5);
    expect(fighter.hpRegenAccum).toBe(0.9);
  });

  it('regenerates multiple points when accumulator is high', () => {
    const { ctx, fighter } = setup({ hp: 5, hpRegenAccum: 1.98, maxHp: 20 });
    regenSystem.run(ctx);
    expect(fighter.hp).toBeGreaterThanOrEqual(7);
  });

  it('regenerates MP for entities with MP pool', () => {
    const { ctx, fighter } = setup({ maxMp: 10, mp: 2, mpRegenAccum: 0.98 });
    regenSystem.run(ctx);
    expect(fighter.mp).toBe(3);
  });
});
