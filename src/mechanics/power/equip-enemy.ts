import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { EquipmentSlot } from '@/components/equipment';

import { shuffle } from '@pierre/ecs/modules/rng';

import { EquipmentSlot as Slot } from '@/components/equipment';
import { getAllBaseTypes } from '@/content/registry';

import { baselineP, generateItem, premiumCapacity } from './item-gen';
import { poolForFloor } from './range-gating';

/**
 * Per-enemy equipment allocator.
 *
 * Pure function. Given an enemy's equipment budget, visits its allowed
 * slots in random order and, for each, asks `generateItem` for a piece
 * near that slot's share of what is left. The slot may stay empty: "nothing"
 * is an outcome weighed against the slot's base types. Returns the picked
 * items plus any leftover slack.
 *
 * A slot's target is its share of the remaining budget, not an equal
 * split: `remaining * share(slot) / Σ share(remaining slots)`, where
 * `share(slot)` is the mean over the slot's base types of their baseline `P`
 * plus the premium they can absorb on the floor. An equal split would hand the weapon slot,
 * whose baseline costs several times a glove's, a target below its price,
 * and it would stay empty.
 *
 * The caller is responsible for instantiating each `EquippedItem` via
 * `materialItem(..., modifiers)` and attaching it to the enemy entity.
 *
 * If a slot has no compatible base type in the gated pool (e.g. an exotic
 * slot with no items at this depth), that slot is left empty and its share
 * rolls over to the remaining slots' targets.
 *
 * See docs/gamedesign/power-budget.md §4.3.
 */

export interface EquippedItem {
  readonly baseTypeId: string;
  readonly enchantmentIds: string[];
  readonly enhancement?: number;
  readonly materialId: string;
  readonly slot: EquipmentSlot;
}

export interface EquipEnemyResult {
  readonly items: EquippedItem[];
  /** Unspent budget after all slots tried. May be negative on overshoot. */
  readonly slack: number;
}

export interface EquipEnemyOptions {
  /**
   * Slots this enemy may carry. Defaults to all `EquipmentSlot`
   * values. Caller (step 5c) will derive this from race/class
   * once an `allowedSlots` schema is authored; for now any
   * non-restricted enemy can carry anything.
   */
  readonly allowedSlots?: readonly EquipmentSlot[];
  /** Equipment slice from the bin-packer (step 5a). */
  readonly equipBudget: number;
  /** The floor number, forwarded to `generateItem`. */
  readonly floorD: number;
  /** Lorentzian softness for the per-slot pick. Forwarded. */
  readonly softness?: number;
  readonly theme?: string;
  /** Random source: a uniform value in `[0, 1)`. Gameplay passes a seeded stream. */
  readonly rng: RandomFn;
}

const ALL_SLOTS: readonly EquipmentSlot[] = Object.values(Slot);

/** Weight of a slot when the budget is split: what its gear typically costs on this floor, premium included. */
function slotShares(slots: readonly EquipmentSlot[], floor: number, theme: string | undefined): Map<EquipmentSlot, number> {
  const bases = poolForFloor(getAllBaseTypes(), floor, theme);
  const shares = new Map<EquipmentSlot, number>();
  for (const slot of slots) {
    const prices = bases.filter(base => base.slot === slot).map(base => Math.max(0, baselineP(base)) + premiumCapacity(base, floor, theme));
    shares.set(slot, prices.length === 0 ? 0 : prices.reduce((sum, price) => sum + price, 0) / prices.length);
  }
  return shares;
}

/**
 * Fill an enemy's equipment slots from a fixed budget. Returns the
 * picked items (caller instantiates) plus any leftover slack.
 */
export function equipEnemy(options: EquipEnemyOptions): EquipEnemyResult {
  const {
    allowedSlots = ALL_SLOTS,
    equipBudget,
    floorD,
    rng,
    softness,
    theme,
  } = options;

  if (equipBudget <= 0 || allowedSlots.length === 0) {
    return { items: [], slack: Math.max(0, equipBudget) };
  }

  const slots = shuffle([...allowedSlots], rng);
  const shares = slotShares(slots, floorD, theme);
  const items: EquippedItem[] = [];
  let remaining = equipBudget;
  let sharesLeft = slots.reduce((sum, slot) => sum + shares.get(slot)!, 0);

  for (const slot of slots) {
    if (remaining <= 0)
      break;
    const share = shares.get(slot)!;
    const target = sharesLeft > 0 ? Math.max(0, remaining * share / sharesLeft) : 0;
    sharesLeft -= share;
    const pick = generateItem({
      allowEmpty: true,
      floorD,
      rng,
      slot,
      softness,
      targetP: target,
      theme,
    });
    if (pick === null)
      continue;
    items.push({
      baseTypeId: pick.baseTypeId,
      enchantmentIds: pick.enchantmentIds,
      enhancement: pick.enhancement,
      materialId: pick.materialId,
      slot,
    });
    remaining -= pick.P;
  }

  return { items, slack: remaining };
}
