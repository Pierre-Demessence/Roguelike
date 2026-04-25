import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { getAllBaseTypes, getAllMaterials } from '@/content/registry';
import { pBaseTypeMaterial } from '@/mechanics/power/p';
import { isMaterialCompatible } from '@/types/material';

import { generateItem, generateItemBase, maxEnhancementForFloor } from './item-gen';
import { poolForFloor, resolvedWeight } from './range-gating';

import '@/content/loader';

/** Deterministic PRNG (mulberry32). */
function rngFromSeed(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D_2B_79_F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Smallest realized P across every legal (base, material) pair. */
function poolPRange(): { max: number; min: number } {
  const ps: number[] = [];
  for (const bt of getAllBaseTypes()) {
    for (const m of getAllMaterials()) {
      if (isMaterialCompatible(bt, m))
        ps.push(pBaseTypeMaterial(bt, m));
    }
  }
  return { max: Math.max(...ps), min: Math.min(...ps) };
}

function fitScore(targetP: number, P: number, softness: number): number {
  const scale = Math.max(1, Math.abs(targetP) * softness);
  const delta = (targetP - P) / scale;
  return 1 / (1 + delta * delta);
}

function weightedMeanAbsoluteDelta(targetP: number, softness: number): number {
  let totalWeight = 0;
  let weightedDelta = 0;
  for (const base of poolForFloor(getAllBaseTypes(), 1)) {
    for (const material of poolForFloor(getAllMaterials(), 1)) {
      if (!isMaterialCompatible(base, material))
        continue;
      const P = pBaseTypeMaterial(base, material);
      const weight = resolvedWeight(base) * resolvedWeight(material) * fitScore(targetP, P, softness);
      totalWeight += weight;
      weightedDelta += Math.abs(targetP - P) * weight;
    }
  }
  return weightedDelta / totalWeight;
}

describe('generateitembase', () => {
  it('returns null when no base types match the filter', () => {
    const pick = generateItemBase({
      category: 'weapon',
      floorD: 1,
      slot: EquipmentSlot.Body,
      targetP: 50,
    });
    expect(pick).toBeNull();
  });

  it('returns a pair compatible with both axes', () => {
    const pick = generateItemBase({ floorD: 1, rng: rngFromSeed(42), targetP: 30 });
    expect(pick).not.toBeNull();
    if (!pick)
      return;
    expect(pick.baseTypeId).toBeTruthy();
    expect(pick.materialId).toBeTruthy();
    expect(pick.P).toBeGreaterThan(0);
  });

  it('reports slack as targetp minus realized p', () => {
    const pick = generateItemBase({ floorD: 1, rng: rngFromSeed(7), targetP: 40 });
    if (!pick)
      throw new Error('expected a pick');
    expect(pick.slack).toBeCloseTo(40 - pick.P, 6);
  });

  it('targets near pool maximum bias toward high-p pairs', () => {
    const { max } = poolPRange();
    const counts = new Map<string, number>();
    for (let i = 0; i < 200; i++) {
      const pick = generateItemBase({ floorD: 1, rng: rngFromSeed(i + 1), targetP: max });
      if (!pick)
        continue;
      counts.set(pick.baseTypeId, (counts.get(pick.baseTypeId) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    expect(top.length).toBeGreaterThan(0);
    expect(top[0][1]).toBeGreaterThan(40);
  });

  it('targets near pool minimum bias toward low-p pairs', () => {
    const { min } = poolPRange();
    let totalP = 0;
    let n = 0;
    for (let i = 0; i < 100; i++) {
      const pick = generateItemBase({ floorD: 1, rng: rngFromSeed(i + 100), targetP: min });
      if (!pick)
        continue;
      totalP += pick.P;
      n++;
    }
    expect(n).toBeGreaterThan(0);
    const meanP = totalP / n;
    const { max } = poolPRange();
    expect(meanP).toBeLessThan((min + max) / 2);
  });

  it('respects category filter', () => {
    for (let i = 0; i < 20; i++) {
      const pick = generateItemBase({
        category: 'weapon',
        floorD: 1,
        rng: rngFromSeed(i + 1000),
        targetP: 30,
      });
      if (!pick)
        continue;
      const bt = getAllBaseTypes().find(b => b.id === pick.baseTypeId);
      expect(bt?.category).toBe('weapon');
    }
  });

  it('depth gating excludes out-of-range base types (canary club at d=10)', () => {
    for (let i = 0; i < 20; i++) {
      const pick = generateItemBase({
        category: 'weapon',
        floorD: 10,
        rng: rngFromSeed(i + 2000),
        targetP: 20,
      });
      if (!pick)
        continue;
      expect(pick.baseTypeId).not.toBe('club');
    }
  });

  it('canary club is reachable at d=1 (its minD..maxD window)', () => {
    let sawClub = false;
    for (let i = 0; i < 200; i++) {
      const pick = generateItemBase({
        category: 'weapon',
        floorD: 1,
        rng: rngFromSeed(i + 3000),
        targetP: 15,
      });
      if (pick?.baseTypeId === 'club') {
        sawClub = true;
        break;
      }
    }
    expect(sawClub).toBe(true);
  });

  it('is deterministic given a seeded rng', () => {
    const a = generateItemBase({ floorD: 1, rng: rngFromSeed(123), targetP: 40 });
    const b = generateItemBase({ floorD: 1, rng: rngFromSeed(123), targetP: 40 });
    expect(a).toEqual(b);
  });

  it('lower softness weights candidates closer to target', () => {
    const target = 40;
    expect(weightedMeanAbsoluteDelta(target, 0.05)).toBeLessThan(weightedMeanAbsoluteDelta(target, 1.0));
  });
});

describe('generateitem', () => {
  it('depth-caps generated enhancement levels', () => {
    expect(maxEnhancementForFloor(1)).toBe(1);
    expect(maxEnhancementForFloor(5)).toBe(3);
    expect(maxEnhancementForFloor(18)).toBe(9);
  });

  it('is deterministic given a seeded rng', () => {
    const a = generateItem({ floorD: 1, rng: rngFromSeed(321), slot: EquipmentSlot.MainHand, targetP: 40 });
    const b = generateItem({ floorD: 1, rng: rngFromSeed(321), slot: EquipmentSlot.MainHand, targetP: 40 });
    expect(a).toEqual(b);
  });

  it('can produce enhancement candidates when target power is high', () => {
    let sawEnhancement = false;
    for (let seed = 1; seed <= 100; seed++) {
      const pick = generateItem({ floorD: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, targetP: 70 });
      expect(pick?.enhancement ?? 0).toBeLessThanOrEqual(maxEnhancementForFloor(1));
      if ((pick?.enhancement ?? 0) > 0) {
        sawEnhancement = true;
        break;
      }
    }
    expect(sawEnhancement).toBe(true);
  });

  it('can produce named enchantments from the gated pool', () => {
    let sawEnchantment = false;
    for (let seed = 1; seed <= 100; seed++) {
      const pick = generateItem({ floorD: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.Ring1, targetP: 1 });
      if ((pick?.enchantmentIds.length ?? 0) > 0) {
        sawEnchantment = true;
        break;
      }
    }
    expect(sawEnchantment).toBe(true);
  });

  it('keeps generated mid-floor enhancements under the depth cap', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const pick = generateItem({ floorD: 5, rng: rngFromSeed(seed), targetP: 100 });
      expect(pick?.enhancement ?? 0).toBeLessThanOrEqual(maxEnhancementForFloor(5));
    }
  });

  it('can produce Bulky as a curse tradeoff for equipment with stats', () => {
    let sawBulky = false;
    for (let seed = 1; seed <= 300; seed++) {
      const pick = generateItem({ floorD: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, targetP: 20 });
      if (pick?.enchantmentIds.includes('bulky')) {
        sawBulky = true;
        break;
      }
    }
    expect(sawBulky).toBe(true);
  });

  it('does not generate enhancements for accessories', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pick = generateItem({ floorD: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.Ring1, targetP: 50 });
      expect(pick?.enhancement).toBeUndefined();
    }
  });
});
