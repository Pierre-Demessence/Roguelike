import { makeSeededRng } from '@pierre/ecs/modules/rng';
import { describe, expect, it } from 'vitest';

import { getBaseType, getEnchantment, getMaterial, getRace } from '@/content/registry';
import { stoneDungeon } from '@/content/themes/stone-dungeon';
import { D as Dfloor } from '@/mechanics/power/difficulty';
import { jitter, LOOT_FACTOR, premiumAllowance } from '@/mechanics/power/encounter-tuning';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { equipEnemy } from '@/mechanics/power/equip-enemy';
import { baselineP, generateItem } from '@/mechanics/power/item-gen';
import { sizeMonster } from '@/mechanics/power/monster-level';
import { pModifiedBaseTypeMaterial } from '@/mechanics/power/p';

import '@/content/loader';

/**
 * Seeded distribution over the real content, picker and sizing: what a floor's
 * monster gear and loot look like in aggregate.
 */

const FLOORS = [1, 3, 5, 10];
const SAMPLES = 300;

interface Piece {
  readonly enchanted: boolean;
  readonly enhanced: boolean;
  readonly P: number;
  readonly premium: number;
  readonly slot: string;
}

function pieceOf(pick: { baseTypeId: string; enchantmentIds: readonly string[]; enhancement?: number; materialId: string }): Piece {
  const base = getBaseType(pick.baseTypeId);
  const P = pModifiedBaseTypeMaterial(base, getMaterial(pick.materialId), pick.enhancement, pick.enchantmentIds.map(id => getEnchantment(id)));
  return {
    enchanted: pick.enchantmentIds.length > 0,
    enhanced: pick.enhancement !== undefined,
    P,
    premium: P - baselineP(base),
    slot: base.slot,
  };
}

function share(pieces: readonly Piece[], test: (piece: Piece) => boolean): number {
  return pieces.length === 0 ? 0 : pieces.filter(test).length / pieces.length;
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function measureGoblins(floor: number) {
  const rng = makeSeededRng(floor * 1000 + 7);
  const D = Dfloor(floor, getCalibratedD0().D_0);
  const race = getRace('goblin');
  const budgets: number[] = [];
  const realized: number[] = [];
  const levels: number[] = [];
  const pieces: Piece[] = [];
  let armed = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const { equipBudget, level } = sizeMonster(race, D, rng);
    const { items } = equipEnemy({ equipBudget, floorD: floor, rng });
    const kit = items.map(pieceOf);
    budgets.push(equipBudget);
    levels.push(level);
    realized.push(kit.reduce((sum, piece) => sum + piece.P, 0));
    pieces.push(...kit);
    if (kit.some(piece => piece.slot === 'mainHand'))
      armed++;
  }
  return { armed: armed / SAMPLES, budget: mean(budgets), D, itemsPerMonster: pieces.length / SAMPLES, level: mean(levels), pieces, realized: mean(realized) };
}

function measureLoot(floor: number) {
  const rng = makeSeededRng(floor * 1000 + 11);
  const pieces: Piece[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const pick = generateItem({ floorD: floor, premiumTarget: jitter(LOOT_FACTOR * premiumAllowance(floor), rng), rng });
    if (pick)
      pieces.push(pieceOf(pick));
  }
  return { P: mean(pieces.map(piece => piece.P)), pieces, premium: mean(pieces.map(piece => piece.premium)) };
}

const goblins = new Map(FLOORS.map(floor => [floor, measureGoblins(floor)]));
const loot = new Map(FLOORS.map(floor => [floor, measureLoot(floor)]));

describe('floor 1 is plain baseline gear', () => {
  it('gives monsters no enchanted, no enhanced and no above-baseline item', () => {
    const { pieces } = goblins.get(1)!;
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.filter(piece => piece.enchanted || piece.enhanced || piece.premium > 1e-9)).toEqual([]);
  });

  it('gives loot no enchanted, no enhanced and no above-baseline item', () => {
    const { pieces } = loot.get(1)!;
    expect(pieces.length).toBeGreaterThan(SAMPLES / 2);
    expect(pieces.filter(piece => piece.enchanted || piece.enhanced || piece.premium > 1e-9)).toEqual([]);
  });

  it('arms at least 90 % of the monsters that can hold equipment', () => {
    expect(goblins.get(1)!.armed).toBeGreaterThanOrEqual(0.9);
  });

  it('solves every race of the default theme to level 1', () => {
    const rng = makeSeededRng(1);
    const floorD = Dfloor(1, getCalibratedD0().D_0);
    const raceIds = stoneDungeon.monsters!.entries.map(entry => entry.raceId);
    expect(raceIds.length).toBeGreaterThan(1);
    for (const raceId of raceIds)
      expect({ level: sizeMonster(getRace(raceId), floorD, rng).level, raceId }).toEqual({ level: 1, raceId });
  });
});

describe.each(FLOORS)('floor %i', (floor) => {
  it('realizes gear within 15 % of the mean gear budget', () => {
    const { budget, realized } = goblins.get(floor)!;
    expect(budget).toBeGreaterThan(0);
    expect(Math.abs(realized / budget - 1)).toBeLessThanOrEqual(0.15);
  });

  it('keeps every premium within the allowance', () => {
    for (const piece of [...goblins.get(floor)!.pieces, ...loot.get(floor)!.pieces])
      expect(piece.premium).toBeLessThanOrEqual(premiumAllowance(floor) + 1e-9);
  });
});

describe('floor 10', () => {
  it('aims loot at a premium near its share of the allowance', () => {
    const target = LOOT_FACTOR * premiumAllowance(10);
    expect(loot.get(10)!.premium).toBeGreaterThan(target * 0.5);
    expect(loot.get(10)!.premium).toBeLessThan(target * 1.5);
  });

  it('enchants at most half of monster gear and of loot', () => {
    expect(share(goblins.get(10)!.pieces, piece => piece.enchanted)).toBeLessThanOrEqual(0.5);
    expect(share(loot.get(10)!.pieces, piece => piece.enchanted)).toBeLessThanOrEqual(0.5);
  });
});
