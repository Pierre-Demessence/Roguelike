import type { EquipmentSlot } from '@/components/equipment';

import { EquipmentSlot as Slot } from '@/components/equipment';

import { generateItem } from './item-gen';

/**
 * Per-enemy equipment allocator — step 5b.
 *
 * Pure function. Given an enemy's equipment budget, fills its
 * allowed slots one at a time, calling `generateItem` per slot
 * with a target = `remaining / slots_left`. Returns the picked
 * modified item picks plus any leftover slack.
 *
 * Per design §4.2 — `equipEnemy(enemy, equipBudget, floorD)`. The
 * caller is responsible for instantiating each `EquippedItem` via
 * `materialItem(..., modifiers)` and attaching it to the enemy entity.
 *
 * Slot selection follows the design pseudocode:
 *   shuffle(slots)
 *   for slot in slots:
 *       target = remaining / slots_left
 *       item = generateItem(slot, target, floorD)
 *       remaining -= P(item)
 *
 * If a slot has no compatible base type in the gated pool (e.g.
 * an exotic slot with no items at this depth), that slot is left
 * empty and its budget rolls over via the next slot's `target`.
 *
 * See docs/gamedesign/power-budget.md §4.2 and
 * docs/plans/power-budget-system.md step 5b.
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
  /** Floor difficulty `D`, forwarded to `generateItem`. */
  readonly floorD: number;
  /** Lorentzian softness for the per-slot pick. Forwarded. */
  readonly softness?: number;
  readonly theme?: string;
  /** Random source — defaults to `Math.random`. Inject for tests. */
  readonly rng?: () => number;
}

const ALL_SLOTS: readonly EquipmentSlot[] = Object.values(Slot);

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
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
    rng = Math.random,
    softness,
    theme,
  } = options;

  if (equipBudget <= 0 || allowedSlots.length === 0) {
    return { items: [], slack: Math.max(0, equipBudget) };
  }

  const slots = shuffle(allowedSlots, rng);
  const items: EquippedItem[] = [];
  let remaining = equipBudget;

  for (let i = 0; i < slots.length; i++) {
    if (remaining <= 0)
      break;
    const slotsLeft = slots.length - i;
    const target = Math.max(0, remaining / slotsLeft);
    const pick = generateItem({
      floorD,
      rng,
      slot: slots[i],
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
      slot: slots[i],
    });
    remaining -= pick.P;
  }

  return { items, slack: remaining };
}
