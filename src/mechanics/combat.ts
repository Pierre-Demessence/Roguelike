import type { EntityId } from '@/components';
import { RenderOrder } from '@/components';
import type { MessageLog } from '@/ui/message-log';
import { rollDice, roll1d20, attributeModifier } from './dice';
import type { World } from '@/core/world';

export interface CombatStats {
  totalAc: number;
  totalEv: number;
  strMod: number;
  dexMod: number;
}

export function computeCombatStats(world: World, entityId: EntityId): CombatStats {
  const fighter = world.fighters.get(entityId)!;
  const strMod = fighter.attributes ? attributeModifier(fighter.attributes.str) : 0;
  const dexMod = fighter.attributes ? attributeModifier(fighter.attributes.dex) : 0;

  let totalAc = fighter.baseAc;
  let totalEv = fighter.baseEv + dexMod;

  const equip = world.equipments.get(entityId);
  if (equip) {
    for (const itemId of Object.values(equip.slots)) {
      if (itemId === null) continue;
      const eq = world.equippables.get(itemId);
      if (!eq?.armorStats) continue;
      totalAc += eq.armorStats.acBonus;
      totalEv += eq.armorStats.evBonus;
    }
  }

  return { totalAc, totalEv, strMod, dexMod };
}

export function meleeAttack(
  world: World,
  attackerId: EntityId,
  defenderId: EntityId,
  log: MessageLog,
  attackerStats: CombatStats,
  defenderStats: CombatStats,
): void {
  const atkFighter = world.fighters.get(attackerId);
  const defFighter = world.fighters.get(defenderId);
  if (!atkFighter || !defFighter || world.dead.has(defenderId)) return;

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
    log.add(
      `${atkName} attacks ${defName} with ${weaponName} but misses. (${totalHit} vs EV ${targetEv})`,
      isPlayer ? '#aaa' : '#aaa',
    );
    return;
  }

  const rawDamage = rollDice(damageDice, damageSides) + attackerStats.strMod + (atkFighter.damageBonus ?? 0);
  const damage = Math.max(1, rawDamage - defenderStats.totalAc);

  defFighter.hp -= damage;
  log.add(
    `${atkName} hits ${defName} for ${damage} damage. (${totalHit} vs EV ${targetEv})`,
    isPlayer ? '#fff' : '#faa',
  );

  if (defFighter.hp <= 0) {
    kill(world, defenderId, log);
  }
}

function kill(world: World, entityId: EntityId, log: MessageLog): void {
  const isPlayer = world.players.has(entityId);
  const renderable = world.renderables.get(entityId)!;

  if (isPlayer) {
    log.add('You died!', '#f00');
  } else {
    log.add(`${renderable.name} is dead!`, '#fa0');
  }

  renderable.glyph = '%';
  renderable.fgColor = '#f00';
  renderable.renderOrder = RenderOrder.Corpse;
  renderable.name = `remains of ${renderable.name}`;
  world.dead.add(entityId);
  world.blockers.delete(entityId);
  world.ais.delete(entityId);
}
