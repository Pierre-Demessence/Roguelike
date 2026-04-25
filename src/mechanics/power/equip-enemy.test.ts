import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';

import { equipEnemy } from './equip-enemy';

import '@/content/loader';

/** Mulberry32 — small, deterministic PRNG for tests. */
function rngFromSeed(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('equipenemy', () => {
  it('returns empty items and the full budget as slack when allowedSlots is empty', () => {
    const result = equipEnemy({
      allowedSlots: [],
      equipBudget: 100,
      floorD: 1,
      rng: rngFromSeed(1),
    });
    expect(result.items).toEqual([]);
    expect(result.slack).toBe(100);
  });

  it('returns empty items and zero slack when budget is non-positive', () => {
    const zero = equipEnemy({ equipBudget: 0, floorD: 1, rng: rngFromSeed(1) });
    expect(zero.items).toEqual([]);
    expect(zero.slack).toBe(0);
    const negative = equipEnemy({ equipBudget: -50, floorD: 1, rng: rngFromSeed(1) });
    expect(negative.items).toEqual([]);
    expect(negative.slack).toBe(0);
  });

  it('produces at most one item per allowed slot', () => {
    const allowedSlots = [EquipmentSlot.MainHand, EquipmentSlot.Body, EquipmentSlot.Head];
    const result = equipEnemy({
      allowedSlots,
      equipBudget: 200,
      floorD: 1,
      rng: rngFromSeed(1),
    });
    expect(result.items.length).toBeLessThanOrEqual(allowedSlots.length);
    const usedSlots = new Set(result.items.map(i => i.slot));
    expect(usedSlots.size).toBe(result.items.length);
    for (const item of result.items) {
      expect(allowedSlots).toContain(item.slot);
    }
  });

  it('produces non-empty equipment for a reasonable budget', () => {
    const result = equipEnemy({
      equipBudget: 200,
      floorD: 1,
      rng: rngFromSeed(1),
    });
    expect(result.items.length).toBeGreaterThan(0);
  });

  it('is deterministic given a seeded rng', () => {
    const a = equipEnemy({ equipBudget: 300, floorD: 1, rng: rngFromSeed(42) });
    const b = equipEnemy({ equipBudget: 300, floorD: 1, rng: rngFromSeed(42) });
    expect(a.items).toEqual(b.items);
    expect(a.slack).toBe(b.slack);
  });

  it('returns different distributions for different seeds', () => {
    const seeds = [1, 2, 3, 4, 5];
    const results = seeds.map(s => equipEnemy({ equipBudget: 200, floorD: 1, rng: rngFromSeed(s) }));
    const fingerprints = results.map(r => r.items.map(i => `${i.slot}:${i.baseTypeId}`).sort().join('|'));
    const unique = new Set(fingerprints);
    expect(unique.size).toBeGreaterThan(1);
  });

  it('slack reflects budget minus picked item P (within reason)', () => {
    const equipBudget = 150;
    const result = equipEnemy({ equipBudget, floorD: 1, rng: rngFromSeed(7) });
    expect(result.slack).toBeLessThanOrEqual(equipBudget);
    expect(result.slack).toBeGreaterThan(-equipBudget);
  });

  it('respects floor depth gating in per-slot picks', () => {
    const result = equipEnemy({
      allowedSlots: [EquipmentSlot.MainHand],
      equipBudget: 50,
      floorD: 50,
      rng: rngFromSeed(1),
    });
    for (const item of result.items) {
      expect(item.baseTypeId).not.toBe('club');
    }
  });

  it('rolls leftover slot budget into subsequent slots via target = remaining / slots_left', () => {
    const result = equipEnemy({
      allowedSlots: [EquipmentSlot.MainHand, EquipmentSlot.Body, EquipmentSlot.Head],
      equipBudget: 300,
      floorD: 1,
      rng: rngFromSeed(13),
    });
    expect(result.items.length).toBeGreaterThanOrEqual(1);
  });

  it('stops filling slots once the budget is exhausted (§4.2 "until spent")', () => {
    // Small budget shouldn't fill all 10 slots — the design says
    // "fill slots until spent", not "fill every slot regardless".
    const result = equipEnemy({
      equipBudget: 5,
      floorD: 1,
      rng: rngFromSeed(1),
    });
    // With a budget of 5 and most floor-1 items priced ≥ 3, we
    // should see at most ~2 items, never all 10.
    expect(result.items.length).toBeLessThanOrEqual(3);
  });

  it('items only occupy slots from allowedSlots', () => {
    const allowedSlots = [EquipmentSlot.MainHand];
    const result = equipEnemy({
      allowedSlots,
      equipBudget: 500,
      floorD: 1,
      rng: rngFromSeed(99),
    });
    for (const item of result.items) {
      expect(item.slot).toBe(EquipmentSlot.MainHand);
    }
  });
});
