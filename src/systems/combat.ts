import type { Entity, EquipmentSlot, Fighter } from '../components';
import type { MessageLog } from '../ui/message-log';
import { RenderOrder } from '../components';
import { rollDice, roll1d20, attributeModifier } from '../dice';

export interface CombatStats {
  totalAc: number;
  totalEv: number;
  strMod: number;
  dexMod: number;
}

export function computeCombatStats(
  fighter: Fighter,
  equipment: Partial<Record<EquipmentSlot, Entity | null>>,
): CombatStats {
  const strMod = fighter.attributes ? attributeModifier(fighter.attributes.str) : 0;
  const dexMod = fighter.attributes ? attributeModifier(fighter.attributes.dex) : 0;

  let totalAc = fighter.baseAc;
  let totalEv = fighter.baseEv + dexMod;

  for (const item of Object.values(equipment)) {
    if (!item?.equippable?.armorStats) continue;
    totalAc += item.equippable.armorStats.acBonus;
    totalEv += item.equippable.armorStats.evBonus;
  }

  return { totalAc, totalEv, strMod, dexMod };
}

export function meleeAttack(
  attacker: Entity,
  defender: Entity,
  log: MessageLog,
  attackerStats: CombatStats,
  defenderStats: CombatStats,
  attackerEquipment: Partial<Record<EquipmentSlot, Entity | null>>,
): void {
  if (!attacker.fighter || !defender.fighter || defender.isDead) return;

  const atkName = attacker.renderable.name;
  const defName = defender.renderable.name;
  const isPlayer = attacker.isPlayer;

  // Weapon stats from equipment or fighter defaults
  let damageDice = attacker.fighter.damageDice ?? 1;
  let damageSides = attacker.fighter.damageSides ?? 4;
  let weaponAccuracy = attacker.fighter.accuracyBonus ?? 0;
  let weaponName = 'fists';

  const mainHand = attackerEquipment.mainHand;
  if (mainHand?.equippable?.weaponStats) {
    const w = mainHand.equippable.weaponStats;
    damageDice = w.damageDice;
    damageSides = w.damageSides;
    weaponAccuracy = w.accuracyBonus;
    weaponName = mainHand.renderable.name;
  }

  // Phase 1: Hit roll — 1d20 + DEX_mod + weapon_accuracy vs EV
  const hitRoll = roll1d20();
  const totalHit = hitRoll + attackerStats.dexMod + weaponAccuracy;
  const targetEv = defenderStats.totalEv;

  if (totalHit < targetEv) {
    log.add(
      `${atkName} attacks ${defName} with ${weaponName} but misses. (${totalHit} vs EV ${targetEv})`,
      isPlayer ? '#aaa' : '#aaa',
    );
    return;
  }

  // Phase 2: Damage roll — weapon_dice + STR_mod - AC (min 1)
  const rawDamage = rollDice(damageDice, damageSides) + attackerStats.strMod + (attacker.fighter.damageBonus ?? 0);
  const damage = Math.max(1, rawDamage - defenderStats.totalAc);

  defender.fighter.hp -= damage;
  log.add(
    `${atkName} hits ${defName} for ${damage} damage. (${totalHit} vs EV ${targetEv})`,
    isPlayer ? '#fff' : '#faa',
  );

  if (defender.fighter.hp <= 0) {
    kill(defender, log);
  }
}

function kill(entity: Entity, log: MessageLog): void {
  if (entity.isPlayer) {
    log.add('You died!', '#f00');
  } else {
    log.add(`${entity.renderable.name} is dead!`, '#fa0');
  }

  entity.renderable.glyph = '%';
  entity.renderable.fgColor = '#f00';
  entity.renderable.renderOrder = RenderOrder.Corpse;
  entity.renderable.name = `remains of ${entity.renderable.name}`;
  entity.isDead = true;
  entity.blocksMovement = false;
  entity.ai = undefined;
}
