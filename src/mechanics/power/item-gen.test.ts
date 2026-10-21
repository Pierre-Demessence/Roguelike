import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { materialItem } from '@/content/builders';
import { getAllBaseTypes, getAllEnchantments, getAllMaterials, getEnchantment } from '@/content/registry';
import { World } from '@/game/world';
import { canApplyEnhancement, isEnchantmentAllowed } from '@/mechanics/item-modifiers';
import { pBaseTypeMaterial, pModifiedBaseTypeMaterial } from '@/mechanics/power/p';
import { isMaterialCompatible } from '@/types/material';

import { ENCHANT_PRIOR, PREMIUM_PER_FLOOR, premiumAllowance } from './encounter-tuning';
import { pEquippableFromEntity } from './entity-p';
import { baselineP, generateItem, generateItemBase, maxEnhancementForFloor, premiumCapacity } from './item-gen';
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
      rng: rngFromSeed(1),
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
    const { max, min } = poolPRange();
    let totalP = 0;
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const pick = generateItemBase({ floorD: 1, rng: rngFromSeed(i + 1), targetP: max });
      if (!pick)
        continue;
      totalP += pick.P;
      n++;
    }
    expect(n).toBeGreaterThan(0);
    const meanP = totalP / n;
    expect(meanP).toBeGreaterThan((min + max) / 2);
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

describe('candidate versus live item P', () => {
  it('gives the item built from a candidate the same P as the candidate, for every category', () => {
    const world = new World();
    let checked = 0;
    for (const base of getAllBaseTypes()) {
      for (const material of getAllMaterials()) {
        if (!isMaterialCompatible(base, material))
          continue;
        const enchantments = [null, ...getAllEnchantments().filter(enchantment => isEnchantmentAllowed(enchantment, base))];
        for (const enhancement of [undefined, 1, 3, 9]) {
          if (enhancement !== undefined && !canApplyEnhancement(base, material, enhancement))
            continue;
          for (const enchantment of enchantments) {
            const modifiers = { enchantmentIds: enchantment ? [enchantment.id] : [], enhancement };
            const candidateP = pModifiedBaseTypeMaterial(base, material, enhancement, enchantment ? [getEnchantment(enchantment.id)] : []);
            const eid = world.spawn(materialItem(base.id, material.id, modifiers));
            expect(pEquippableFromEntity(world, eid), `${material.id} ${base.id} +${enhancement ?? 0} ${enchantment?.id ?? ''}`).toBeCloseTo(candidateP, 9);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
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

  it('can produce enhancement candidates when the premium to spend is high', () => {
    let sawEnhancement = false;
    for (let seed = 1; seed <= 100; seed++) {
      const pick = generateItem({ floorD: 6, premiumTarget: premiumAllowance(6), rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand });
      expect(pick?.enhancement ?? 0).toBeLessThanOrEqual(maxEnhancementForFloor(6));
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
      const pick = generateItem({ floorD: 4, premiumTarget: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.Body });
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
    for (let seed = 1; seed <= 600; seed++) {
      const pick = generateItem({ floorD: 6, premiumTarget: 0, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand });
      if (pick?.enchantmentIds.includes('bulky')) {
        sawBulky = true;
        break;
      }
    }
    expect(sawBulky).toBe(true);
  });

  it('does not generate enhancements for accessories', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pick = generateItem({ floorD: 8, rng: rngFromSeed(seed), slot: EquipmentSlot.Ring1, targetP: 50 });
      expect(pick?.enhancement).toBeUndefined();
    }
  });
});

describe('premium budget', () => {
  const seeds = Array.from({ length: 150 }, (_, index) => index + 1);

  it('allows no premium on floor 1 and grows linearly after it', () => {
    expect(premiumAllowance(1)).toBe(0);
    expect(premiumAllowance(2)).toBeCloseTo(PREMIUM_PER_FLOOR, 9);
    expect(premiumAllowance(11)).toBeCloseTo(10 * PREMIUM_PER_FLOOR, 9);
  });

  it('prices a base type in its baseline material, and the cheapest compatible one when it has none', () => {
    const longSword = getAllBaseTypes().find(base => base.id === 'longSword')!;
    expect(baselineP(longSword)).toBeCloseTo(pBaseTypeMaterial(longSword, getAllMaterials().find(material => material.id === 'iron')!), 9);

    const club = getAllBaseTypes().find(base => base.id === 'club')!;
    const clubPrices = getAllMaterials().filter(material => isMaterialCompatible(club, material)).map(material => pBaseTypeMaterial(club, material));
    expect(getAllMaterials().some(material => material.baseline && isMaterialCompatible(club, material))).toBe(false);
    expect(baselineP(club)).toBeCloseTo(Math.min(...clubPrices), 9);
  });

  it('generates plain baseline gear on floor 1, for monsters and for loot (OG1)', () => {
    for (const seed of seeds) {
      const monster = generateItem({ floorD: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.Body, targetP: 60 });
      const loot = generateItem({ floorD: 1, premiumTarget: 0, rng: rngFromSeed(seed) });
      for (const pick of [monster, loot]) {
        expect(pick).not.toBeNull();
        expect(pick!.enchantmentIds).toEqual([]);
        expect(pick!.enhancement).toBeUndefined();
        expect(pick!.premium).toBeLessThanOrEqual(1e-9);
      }
    }
  });

  it.each([2, 3, 6])('keeps every premium within the allowance on floor %i (OG2)', (floor) => {
    for (const seed of seeds) {
      for (const pick of [
        generateItem({ floorD: floor, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, targetP: 500 }),
        generateItem({ floorD: floor, premiumTarget: 500, rng: rngFromSeed(seed) }),
      ])
        expect(pick!.premium).toBeLessThanOrEqual(premiumAllowance(floor) + 1e-9);
    }
  });

  it('reports the same premium as the item it picked', () => {
    for (const seed of seeds) {
      const pick = generateItem({ floorD: 6, rng: rngFromSeed(seed), slot: EquipmentSlot.Head, targetP: 8 })!;
      const base = getAllBaseTypes().find(candidate => candidate.id === pick.baseTypeId)!;
      expect(pick.premium).toBeCloseTo(pick.P - baselineP(base), 9);
    }
  });

  it('keeps the enchanted share at its prior however many enchantments are allowed (OG4)', () => {
    let enchanted = 0;
    const samples = 1500;
    for (let seed = 1; seed <= samples; seed++) {
      // A huge softness makes every candidate fit equally, leaving only the priors.
      const pick = generateItem({ floorD: 25, premiumTarget: 1, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, softness: 1e9 })!;
      if (pick.enchantmentIds.length > 0)
        enchanted++;
    }
    expect(enchanted / samples).toBeGreaterThan(ENCHANT_PRIOR - 0.06);
    expect(enchanted / samples).toBeLessThan(ENCHANT_PRIOR + 0.06);
  });

  it('never generates a plain accessory (OG9)', () => {
    expect(generateItem({ floorD: 1, rng: rngFromSeed(1), slot: EquipmentSlot.Ring1, targetP: 5 })).toBeNull();
    for (const seed of seeds) {
      const pick = generateItem({ floorD: 4, rng: rngFromSeed(seed), slot: EquipmentSlot.Amulet, targetP: 3 })!;
      expect(pick.enchantmentIds).toHaveLength(1);
    }
  });

  it('lets a slot stay empty only when asked, and mostly when its target is nothing', () => {
    let empty = 0;
    for (const seed of seeds) {
      expect(generateItem({ floorD: 3, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, targetP: 0 })).not.toBeNull();
      if (generateItem({ allowEmpty: true, floorD: 3, rng: rngFromSeed(seed), slot: EquipmentSlot.MainHand, targetP: 0 }) === null)
        empty++;
    }
    expect(empty / seeds.length).toBeGreaterThan(0.8);
  });

  it('measures premium capacity as what the base can reach under the allowance', () => {
    const sword = getAllBaseTypes().find(base => base.id === 'longSword')!;
    const ring = getAllBaseTypes().find(base => base.id === 'ring')!;
    expect(premiumCapacity(sword, 1)).toBe(0);
    expect(premiumCapacity(ring, 1)).toBe(0);
    expect(premiumCapacity(sword, 6)).toBeGreaterThan(0);
    expect(premiumCapacity(sword, 6)).toBeLessThanOrEqual(premiumAllowance(6) + 1e-9);
    expect(premiumCapacity(ring, 12)).toBeLessThan(premiumCapacity(sword, 12));
  });
});
