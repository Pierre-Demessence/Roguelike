import type { EntityId, Position } from '@/components';
import { RenderOrder, EquipmentSlot } from '@/components';
import type { EnemyTemplate, ItemTemplate } from '@/types';
import { attributeModifier } from '@/mechanics/dice';
import type { World } from './world';

export function spawnItem(world: World, template: ItemTemplate, position: Position): EntityId {
  const id = world.createEntity();
  world.positions.set(id, { ...position });
  world.renderables.set(id, {
    glyph: template.glyph, fgColor: template.fgColor, name: template.name, renderOrder: RenderOrder.Item,
  });
  if (template.item) world.items.set(id, template.item);
  if (template.equippable) world.equippables.set(id, template.equippable);
  return id;
}

export function spawnEnemy(world: World, template: EnemyTemplate, position: Position): EntityId {
  const id = world.createEntity();
  const strMod = attributeModifier(template.attributes.str);
  const maxHp = template.baseHp + strMod * template.hpPerStr;
  world.positions.set(id, { ...position });
  world.renderables.set(id, {
    glyph: template.glyph, fgColor: template.fgColor, name: template.name, renderOrder: RenderOrder.Actor,
  });
  world.fighters.set(id, {
    maxHp, hp: maxHp,
    maxMp: 0, mp: 0,
    baseAc: template.baseAc,
    baseEv: template.baseEv,
    attributes: template.attributes,
    damageDice: template.damageDice,
    damageSides: template.damageSides,
    damageBonus: 0,
    accuracyBonus: 0,
  });
  world.ais.set(id, { type: template.aiType });
  world.blockers.add(id);
  return id;
}

export function createPlayer(world: World, position: Position): EntityId {
  const id = world.createEntity();
  const attributes = { str: 12, dex: 12, int: 10 };
  const strMod = attributeModifier(attributes.str);
  const intMod = attributeModifier(attributes.int);
  world.positions.set(id, { ...position });
  world.renderables.set(id, {
    glyph: '@', fgColor: '#fff', name: 'Player', renderOrder: RenderOrder.Actor,
  });
  world.fighters.set(id, {
    maxHp: 20 + strMod * 5,
    hp: 20 + strMod * 5,
    maxMp: 10 + intMod * 5,
    mp: 10 + intMod * 5,
    baseAc: 0,
    baseEv: 10,
    attributes,
    damageDice: 1,
    damageSides: 4,
    damageBonus: 0,
    accuracyBonus: 0,
  });
  world.players.add(id);
  world.blockers.add(id);
  world.inventories.set(id, { items: [] });
  world.equipments.set(id, {
    slots: {
      [EquipmentSlot.MainHand]: null,
      [EquipmentSlot.OffHand]: null,
      [EquipmentSlot.Body]: null,
      [EquipmentSlot.Head]: null,
      [EquipmentSlot.Feet]: null,
    },
  });
  return id;
}
