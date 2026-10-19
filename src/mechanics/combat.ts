import type { EventBus } from '@pierre/ecs/event-bus';
import type { RandomFn } from '@pierre/ecs/modules/rng';

import type { EntityId } from '@/components';
import type { ShieldStats, WeaponStats } from '@/components/equipment';
import type { World } from '@/game/world';
import type { GameEvent } from '@/types/events';

import { EquipmentSlot, RenderOrder } from '@/components';
import {
  BASE_FOV_RADIUS,
  BASE_HIT_CHANCE,
  CRIT_PER_DEX,
  CRIT_PER_LCK,
  DEFAULT_CRIT_MULTIPLIER,
  DUAL_WIELD_MAIN_PENALTY,
  DUAL_WIELD_OFF_PENALTY,
  HIT_CHANCE_PER_POINT,
  HP_REGEN_PER_CON,
  MAX_HIT_CHANCE,
  MIN_HIT_CHANCE,
  MP_REGEN_PER_INT,
} from '@/config/constants';
import { deriveMaxHp, deriveMaxMp } from '@/content/builders';
import { getRace } from '@/content/registry';
import { devToggles } from '@/dev/dev-mode';
import { spawnGoldDrop } from '@/game/entity';
import { getEffectiveAttributes } from '@/mechanics/effective-attributes';
import { getCarryCapacity, getEncumbranceInfo, getTotalWeight } from '@/mechanics/weight';

import { attributeModifier, clampStat, rollDice } from './dice';
import { awardKillExperience } from './progression';

export function computeRegenRates(
  raceId: string,
  conMod: number,
  intMod: number,
): { hpRegen: number; mpRegen: number } {
  const race = getRace(raceId);
  return {
    hpRegen: Math.max(0, race.baseHpRegen + conMod * HP_REGEN_PER_CON),
    mpRegen: Math.max(0, race.baseMpRegen + intMod * MP_REGEN_PER_INT),
  };
}

const UNARMED_WEAPON: WeaponStats = {
  accuracyBonus: 0,
  armorPenFlat: 0,
  armorPenPercent: 0,
  baseCritChance: 0,
  blockBypass: 0,
  critMultiplier: DEFAULT_CRIT_MULTIPLIER,
  damageBonus: 0,
  damageDice: 1,
  damageSides: 4,
  twoHanded: false,
};

export interface CombatStats {
  accuracy: number;
  agiMod: number;
  conMod: number;
  critChance: number;
  dexMod: number;
  dualWieldReduction: number;
  evasion: number;
  fovRadius: number;
  hpRegen: number;
  intMod: number;
  isDualWielding: boolean;

  lckMod: number;
  maxHp: number;
  maxMp: number;
  mpRegen: number;
  offHandWeapon: WeaponStats | null;
  offHandWeaponName?: string;
  perMod: number;
  shield: ShieldStats | null;
  shields: ShieldStats[];
  strMod: number;
  totalArmor: number;

  weapon: WeaponStats;
  weaponName?: string;
  wilMod: number;
}

function shieldScore(shield: ShieldStats): number {
  return shield.blockChance * Math.max(1, shield.blockValue) * Math.max(1, shield.maxBlocksPerTurn);
}

function summarizeShield(shields: readonly ShieldStats[]): ShieldStats | null {
  let bestShield: ShieldStats | null = null;
  for (const shield of shields) {
    if (!bestShield || shieldScore(shield) > shieldScore(bestShield))
      bestShield = shield;
  }
  return bestShield;
}

export function computeCombatStats(world: World, entityId: EntityId): CombatStats {
  const fighter = world.fighters.get(entityId)!;
  const attrs = getEffectiveAttributes(world, entityId);

  const strMod = attributeModifier(clampStat(attrs.str));
  const dexMod = attributeModifier(clampStat(attrs.dex));
  const intMod = attributeModifier(clampStat(attrs.int));
  const conMod = attributeModifier(clampStat(attrs.con));
  const agiMod = attributeModifier(clampStat(attrs.agi));
  const wilMod = attributeModifier(clampStat(attrs.wil));
  const perMod = attributeModifier(clampStat(attrs.per));
  const lckMod = attributeModifier(clampStat(attrs.lck));

  let mainHandWeapon: WeaponStats | null = null;
  let mainHandWeaponName: string | undefined;
  let offHandWeaponCandidate: WeaponStats | null = null;
  let offHandWeaponCandidateName: string | undefined;
  const shields: ShieldStats[] = [];
  let totalArmor = 0;
  let totalEvBonus = 0;

  const equip = world.equipments.get(entityId);
  if (equip) {
    for (const [slotKey, itemId] of Object.entries(equip.slots)) {
      if (itemId === null)
        continue;
      const eq = world.equippables.get(itemId);
      if (!eq)
        continue;

      if (eq.weaponStats && slotKey === 'mainHand') {
        mainHandWeapon = eq.weaponStats;
        mainHandWeaponName = world.renderables.get(itemId)?.name;
      }
      if (eq.weaponStats && slotKey === 'offHand') {
        offHandWeaponCandidate = eq.weaponStats;
        offHandWeaponCandidateName = world.renderables.get(itemId)?.name;
      }
      if (eq.armorStats) {
        totalArmor += eq.armorStats.acBonus;
        totalEvBonus += eq.armorStats.evBonus;
      }
    }

    for (const slot of [EquipmentSlot.MainHand, EquipmentSlot.OffHand]) {
      const itemId = equip.slots[slot];
      if (itemId === null)
        continue;
      const shield = world.equippables.get(itemId)?.shieldStats;
      if (shield)
        shields.push(shield);
    }
  }

  const weapon = mainHandWeapon ?? offHandWeaponCandidate ?? UNARMED_WEAPON;
  const weaponName = mainHandWeapon ? mainHandWeaponName : offHandWeaponCandidateName;
  const offHandWeapon = mainHandWeapon && offHandWeaponCandidate ? offHandWeaponCandidate : null;
  const offHandWeaponName = offHandWeapon ? offHandWeaponCandidateName : undefined;
  const shield = summarizeShield(shields);
  const isDualWielding = offHandWeapon !== null;
  const dualWieldReduction = isDualWielding ? Math.floor(dexMod / 2) : 0;

  const carried = getTotalWeight(world, entityId);
  const capacity = getCarryCapacity(world, entityId);
  const encumbrance = getEncumbranceInfo(carried, capacity);

  const accuracy = dexMod + weapon.accuracyBonus + encumbrance.accuracyPenalty;
  const evasion = agiMod + totalEvBonus + encumbrance.evPenalty;
  const critChance = weapon.baseCritChance + dexMod * CRIT_PER_DEX + lckMod * CRIT_PER_LCK;

  const level = fighter.level;
  const maxHp = deriveMaxHp(fighter.raceId, attrs, level);
  const maxMp = deriveMaxMp(fighter.raceId, attrs, level);
  const fovRadius = BASE_FOV_RADIUS + perMod;
  const { hpRegen, mpRegen } = computeRegenRates(fighter.raceId, conMod, intMod);

  return {
    accuracy,
    agiMod,
    conMod,
    critChance,
    dexMod,
    dualWieldReduction,
    evasion,
    fovRadius,
    hpRegen,
    intMod,
    isDualWielding,
    lckMod,
    maxHp,
    maxMp,
    mpRegen,
    offHandWeapon,
    offHandWeaponName,
    perMod,
    shield,
    shields,
    strMod,
    totalArmor,
    weapon,
    weaponName,
    wilMod,
  };
}

/** `penalty` is in hit-chance percentage points (e.g. ranged distance falloff), applied before the clamp. */
export function computeHitChance(accuracy: number, evasion: number, penalty = 0): number {
  return Math.min(MAX_HIT_CHANCE, Math.max(MIN_HIT_CHANCE, BASE_HIT_CHANCE + (accuracy - evasion) * HIT_CHANCE_PER_POINT - penalty));
}

/**
 * `CombatStats` bakes the wielded main-hand weapon into accuracy and crit chance;
 * this re-derives both for another weapon (off-hand, thrown or fired).
 */
export function withWeapon(stats: CombatStats, weapon: WeaponStats): CombatStats {
  return {
    ...stats,
    accuracy: stats.accuracy - stats.weapon.accuracyBonus + weapon.accuracyBonus,
    critChance: weapon.baseCritChance + stats.dexMod * CRIT_PER_DEX + stats.lckMod * CRIT_PER_LCK,
    weapon,
  };
}

export interface AttackOptions {
  /** Replaces the STR modifier in the damage roll (ranged shots use DEX). */
  damageMod?: number;
  /** Hit-chance percentage points subtracted before the clamp. */
  hitChancePenalty?: number;
}

export interface AttackResult {
  blockBypassed: boolean;
  blocked: boolean;
  blockReduction: number;
  critMultiplier: number;
  damage: number;
  effectiveArmor: number;
  hit: boolean;
  hitChance: number;
  isCrit: boolean;
  negatedBy: 'armor' | 'block' | 'resist' | null;
  preCritDamage: number;
  rawDamage: number;
  totalArmor: number;
}

export function resolveAttack(
  attackerStats: CombatStats,
  defenderStats: CombatStats,
  defenderBlocksRemaining: number,
  rng: RandomFn,
  options: AttackOptions = {},
): AttackResult {
  const hitChance = computeHitChance(attackerStats.accuracy, defenderStats.evasion, options.hitChancePenalty);
  const hitRoll = rng() * 100;
  const hit = hitRoll < hitChance;

  const miss: AttackResult = { blockBypassed: false, blocked: false, blockReduction: 0, critMultiplier: 1, damage: 0, effectiveArmor: 0, hit: false, hitChance, isCrit: false, negatedBy: null, preCritDamage: 0, rawDamage: 0, totalArmor: 0 };
  if (!hit)
    return miss;

  const weapon = attackerStats.weapon;
  const preCritDamage = rollDice(weapon.damageDice, weapon.damageSides, rng) + (options.damageMod ?? attackerStats.strMod) + weapon.damageBonus;

  // Crit: before armor
  const critRoll = rng() * 100;
  const isCrit = critRoll < attackerStats.critChance;
  const critMult = isCrit ? weapon.critMultiplier : 1;
  const rawDamage = Math.floor(preCritDamage * critMult);

  let damage = rawDamage;
  let blocked = false;
  let blockBypassed = false;
  let blockReduction = 0;

  const shields = defenderStats.shields.length > 0
    ? defenderStats.shields
    : defenderStats.shield ? [defenderStats.shield] : [];

  if (shields.length > 0 && defenderBlocksRemaining > 0) {
    const bypassed = weapon.blockBypass > 0 && rng() * 100 < weapon.blockBypass;
    if (bypassed) {
      blockBypassed = true;
    }
    else {
      for (const shield of shields) {
        const blockRoll = rng() * 100;
        if (blockRoll < shield.blockChance) {
          blocked = true;
          blockReduction = shield.blockValue;
          damage = Math.max(0, damage - blockReduction);
          if (damage <= 0) {
            return { blockBypassed, blocked, blockReduction, critMultiplier: critMult, damage: 0, effectiveArmor: 0, hit: true, hitChance, isCrit, negatedBy: 'block', preCritDamage, rawDamage, totalArmor: defenderStats.totalArmor };
          }
          break;
        }
      }
    }
  }

  // Armor: percent pen first, then flat pen
  const effectiveArmor = Math.max(0, defenderStats.totalArmor * (1 - weapon.armorPenPercent) - weapon.armorPenFlat);
  damage = Math.max(0, damage - effectiveArmor);
  const negatedBy = damage <= 0 ? 'armor' as const : null;

  return { blockBypassed, blocked, blockReduction, critMultiplier: critMult, damage, effectiveArmor, hit: true, hitChance, isCrit, negatedBy, preCritDamage, rawDamage, totalArmor: defenderStats.totalArmor };
}

export function meleeAttack(
  world: World,
  events: EventBus<GameEvent>,
  attackerId: EntityId,
  defenderId: EntityId,
  attackerStats: CombatStats,
  defenderStats: CombatStats,
  rng: RandomFn,
): void {
  const atkFighter = world.fighters.get(attackerId);
  const defFighter = world.fighters.get(defenderId);
  if (!atkFighter || !defFighter || world.dead.has(defenderId))
    return;

  performSingleAttack(world, events, attackerId, defenderId, attackerStats, defenderStats, attackerStats.weapon, attackerStats.weaponName ?? 'fists', DUAL_WIELD_MAIN_PENALTY, rng);

  if (attackerStats.isDualWielding && attackerStats.offHandWeapon && !world.dead.has(defenderId)) {
    performSingleAttack(world, events, attackerId, defenderId, attackerStats, defenderStats, attackerStats.offHandWeapon, attackerStats.offHandWeaponName ?? 'off-hand weapon', DUAL_WIELD_OFF_PENALTY, rng);
  }
}

function performSingleAttack(
  world: World,
  events: EventBus<GameEvent>,
  attackerId: EntityId,
  defenderId: EntityId,
  attackerStats: CombatStats,
  defenderStats: CombatStats,
  weapon: WeaponStats,
  weaponName: string,
  dualPenalty: number,
  rng: RandomFn,
): void {
  const defFighter = world.fighters.get(defenderId);
  if (!defFighter || world.dead.has(defenderId))
    return;

  const atkName = world.renderables.get(attackerId)?.name ?? '?';
  const defName = world.renderables.get(defenderId)?.name ?? '?';
  const isPlayer = world.players.has(attackerId);

  const accPenalty = attackerStats.isDualWielding
    ? Math.min(0, dualPenalty + attackerStats.dualWieldReduction)
    : 0;
  const weaponStats = withWeapon(attackerStats, weapon);
  const adjustedStats: CombatStats = { ...weaponStats, accuracy: weaponStats.accuracy + accPenalty };

  const result = resolveAttack(adjustedStats, defenderStats, defFighter.blocksRemaining, rng);

  if (!result.hit) {
    events.emit({
      attackerId,
      attackerName: atkName,
      defenderId,
      defenderName: defName,
      hitChance: result.hitChance,
      isPlayerAttacker: isPlayer,
      type: 'AttackMissed',
      weaponName,
    });
    return;
  }

  if (result.blocked) {
    defFighter.blocksRemaining--;
  }

  // Dev god-mode: clamp incoming damage on the player to zero. Tree-shakes in production.
  const damage = (import.meta.env.DEV && devToggles.godMode.value && world.players.has(defenderId))
    ? 0
    : result.damage;
  defFighter.hp -= damage;
  events.emit({
    amount: damage,
    attackerId,
    attackerName: atkName,
    blockBypassed: result.blockBypassed,
    blocked: result.blocked,
    blockReduction: result.blockReduction,
    critMultiplier: result.critMultiplier,
    defenderName: defName,
    effectiveArmor: result.effectiveArmor,
    entityId: defenderId,
    hitChance: result.hitChance,
    isCrit: result.isCrit,
    isPlayerAttacker: isPlayer,
    negatedBy: result.negatedBy,
    newHp: defFighter.hp,
    preCritDamage: result.preCritDamage,
    rawDamage: result.rawDamage,
    totalArmor: result.totalArmor,
    type: 'DamageTaken',
    weaponName,
  });

  if (defFighter.hp <= 0) {
    killEntity(world, events, defenderId, attackerId);
  }
}

export function killEntity(world: World, events: EventBus<GameEvent>, entityId: EntityId, killerId: EntityId): void {
  if (world.dead.has(entityId))
    return;

  const isPlayer = world.players.has(entityId);
  const renderable = world.renderables.get(entityId)!;
  const name = renderable.name;

  renderable.glyph = '%';
  renderable.fgColor = '#f00';
  renderable.renderOrder = RenderOrder.Corpse;
  renderable.name = `remains of ${name}`;
  renderable.spriteKey = 'corpse-skeleton';
  world.dead.add(entityId);
  world.blockers.delete(entityId);
  world.ais.delete(entityId);

  const fighter = world.fighters.get(entityId);
  const pos = world.positions.get(entityId);
  if (fighter && fighter.gold > 0 && pos) {
    spawnGoldDrop(world, fighter.gold, pos.x, pos.y);
  }

  if (pos && !isPlayer) {
    dropEquippedAndCarriedItems(world, entityId, pos.x, pos.y);
  }

  events.emit({ name, entityId, isPlayer, killerId, type: 'EntityDied' });
  awardKillExperience(world, events, killerId, entityId);
}

/**
 * Drop a dead enemy's equipped + carried items at the corpse position.
 * Equipped items lose their slot reference; inventory entries are
 * cleared. Items get a Position component so they appear on the map
 * for the player to pick up. Player deaths skip this — the player's
 * loot stays on the player entity for save-restore continuity.
 */
function dropEquippedAndCarriedItems(world: World, entityId: EntityId, x: number, y: number): void {
  const equip = world.equipments.get(entityId);
  if (equip) {
    for (const slot of Object.keys(equip.slots) as (keyof typeof equip.slots)[]) {
      const itemId = equip.slots[slot];
      if (itemId === null)
        continue;
      world.positions.set(itemId, { x, y });
      equip.slots[slot] = null;
    }
  }

  const inv = world.inventories.get(entityId);
  if (inv) {
    for (const itemId of inv.items) {
      world.positions.set(itemId, { x, y });
    }
    inv.items.length = 0;
  }
}

export function resetBlocksForTurn(world: World, entityId: EntityId): void {
  const fighter = world.fighters.get(entityId);
  if (!fighter)
    return;

  const equip = world.equipments.get(entityId);
  if (!equip) {
    fighter.blocksRemaining = 0;
    return;
  }

  let blocksRemaining = 0;
  for (const itemId of Object.values(equip.slots)) {
    if (itemId === null)
      continue;
    const shield = world.equippables.get(itemId)?.shieldStats;
    if (shield)
      blocksRemaining += shield.maxBlocksPerTurn;
  }
  fighter.blocksRemaining = blocksRemaining;
}
