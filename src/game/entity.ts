import type { EntityId, Position } from '@/components';
import { RenderOrder, EquipmentSlot } from '@/components';
import type { EntityTemplate } from '@/ecs/template';
import { attributeModifier } from '@/mechanics/dice';
import type { World } from './world';

export function spawnItem(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export function spawnEnemy(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export function createPlayer(world: World, position: Position): EntityId {
  const attributes = { str: 12, dex: 12, int: 10 };
  const strMod = attributeModifier(attributes.str);
  const intMod = attributeModifier(attributes.int);
  const maxHp = 20 + strMod * 5;
  const maxMp = 10 + intMod * 5;

  return world.spawn({
    name: 'player',
    components: {
      positions: { ...position },
      renderables: { glyph: '@', fgColor: '#fff', name: 'Player', renderOrder: RenderOrder.Actor },
      fighters: {
        maxHp, hp: maxHp, maxMp, mp: maxMp,
        baseAc: 0, baseEv: 10, attributes,
        damageDice: 1, damageSides: 4, damageBonus: 0, accuracyBonus: 0,
      },
      inventories: { items: [] },
      equipments: {
        slots: {
          [EquipmentSlot.MainHand]: null, [EquipmentSlot.OffHand]: null,
          [EquipmentSlot.Body]: null, [EquipmentSlot.Head]: null,
          [EquipmentSlot.Feet]: null,
        },
      },
    },
    tags: ['players', 'blockers'],
  });
}
