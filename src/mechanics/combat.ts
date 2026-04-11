import type { EntityId } from '@/components';
import type { World } from '@/game/world';

import { RenderOrder } from '@/components';

import { attributeModifier, roll1d20, rollDice } from './dice';

/** Fully resolved combat stats including equipment bonuses and attribute modifiers. */
export interface CombatStats {
  dexMod: number;
  strMod: number;
  totalAc: number;
  totalEv: number;
}

/** Aggregate base fighter stats, equipment bonuses, and attribute modifiers into final combat values. */
export function computeCombatStats(world: World, entityId: EntityId): CombatStats {
  const fighter = world.fighters.get(entityId)!;
  const strMod = fighter.attributes ? attributeModifier(fighter.attributes.str) : 0;
  const dexMod = fighter.attributes ? attributeModifier(fighter.attributes.dex) : 0;

  let totalAc = fighter.baseAc;
  let totalEv = fighter.baseEv + dexMod;

  const equip = world.equipments.get(entityId);
  if (equip) {
    for (const itemId of Object.values(equip.slots)) {
      if (itemId === null)
        continue;
      const eq = world.equippables.get(itemId);
      if (!eq?.armorStats)
        continue;
      totalAc += eq.armorStats.acBonus;
      totalEv += eq.armorStats.evBonus;
    }
  }

  return { dexMod, strMod, totalAc, totalEv };
}

/** Resolve a melee attack: roll to-hit vs EV, apply damage minus AC, emit events, and kill if HP ≤ 0. */
export function meleeAttack(
  world: World,
  attackerId: EntityId,
  defenderId: EntityId,
  attackerStats: CombatStats,
  defenderStats: CombatStats,
): void {
  const atkFighter = world.fighters.get(attackerId);
  const defFighter = world.fighters.get(defenderId);
  if (!atkFighter || !defFighter || world.dead.has(defenderId))
    return;

  const atkName = world.renderables.get(attackerId)?.name ?? '?';
  const defName = world.renderables.get(defenderId)?.name ?? '?';
  const isPlayer = world.players.has(attackerId);

  let damageDice = atkFighter.damageDice ?? 1;
  let damageSides = atkFighter.damageSides ?? 4;
  let weaponAccuracy = atkFighter.accuracyBonus ?? 0;
  let weaponName = 'fists';

  const equip = world.equipments.get(attackerId);
  const mainHandId = equip?.slots.mainHand ?? null;
  if (mainHandId !== null) {
    const weaponEq = world.equippables.get(mainHandId);
    if (weaponEq?.weaponStats) {
      damageDice = weaponEq.weaponStats.damageDice;
      damageSides = weaponEq.weaponStats.damageSides;
      weaponAccuracy = weaponEq.weaponStats.accuracyBonus;
      weaponName = world.renderables.get(mainHandId)?.name ?? '?';
    }
  }

  const hitRoll = roll1d20();
  const totalHit = hitRoll + attackerStats.dexMod + weaponAccuracy;
  const targetEv = defenderStats.totalEv;

  if (totalHit < targetEv) {
    world.events.emit({
      attackerId,
      attackerName: atkName,
      defenderId,
      defenderName: defName,
      hitRoll: totalHit,
      isPlayerAttacker: isPlayer,
      targetEv,
      type: 'AttackMissed',
      weaponName,
    });
    return;
  }

  const rawDamage = rollDice(damageDice, damageSides) + attackerStats.strMod + (atkFighter.damageBonus ?? 0);
  const damage = Math.max(1, rawDamage - defenderStats.totalAc);

  defFighter.hp -= damage;
  world.events.emit({
    amount: damage,
    attackerId,
    attackerName: atkName,
    defenderName: defName,
    entityId: defenderId,
    hitRoll: totalHit,
    isPlayerAttacker: isPlayer,
    newHp: defFighter.hp,
    targetEv,
    type: 'DamageTaken',
    weaponName,
  });

  if (defFighter.hp <= 0) {
    kill(world, defenderId, attackerId);
  }
}

function kill(world: World, entityId: EntityId, killerId: EntityId): void {
  const isPlayer = world.players.has(entityId);
  const renderable = world.renderables.get(entityId)!;
  const name = renderable.name;

  renderable.glyph = '%';
  renderable.fgColor = '#f00';
  renderable.renderOrder = RenderOrder.Corpse;
  renderable.name = `remains of ${name}`;
  world.dead.add(entityId);
  world.blockers.delete(entityId);
  world.ais.delete(entityId);

  world.events.emit({ name, entityId, isPlayer, killerId, type: 'EntityDied' });
}
