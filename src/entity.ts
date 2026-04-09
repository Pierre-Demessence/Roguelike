import type { Entity, Position, Renderable } from './components';
import { RenderOrder } from './components';
import type { EnemyTemplate, ItemTemplate } from './types';
import { attributeModifier } from './dice';

let nextId = 0;

export function createEntity(
  position: Position,
  renderable: Renderable,
  options?: Partial<Omit<Entity, 'id' | 'position' | 'renderable'>>,
): Entity {
  return {
    id: nextId++,
    position,
    renderable,
    ...options,
  };
}

export function getItemsAt(entities: Entity[], x: number, y: number): Entity[] {
  return entities.filter(
    e => e.position.x === x && e.position.y === y && (e.item || e.equippable) && !e.isDead,
  );
}

export function spawnItem(template: ItemTemplate, position: Position): Entity {
  return createEntity(
    position,
    { glyph: template.glyph, fgColor: template.fgColor, name: template.name, renderOrder: RenderOrder.Item },
    {
      item: template.item,
      equippable: template.equippable,
    },
  );
}

export function spawnEnemy(template: EnemyTemplate, position: Position): Entity {
  const strMod = attributeModifier(template.attributes.str);
  const maxHp = template.baseHp + strMod * template.hpPerStr;
  return createEntity(
    position,
    { glyph: template.glyph, fgColor: template.fgColor, name: template.name, renderOrder: RenderOrder.Actor },
    {
      fighter: {
        maxHp, hp: maxHp,
        maxMp: 0, mp: 0,
        baseAc: template.baseAc,
        baseEv: template.baseEv,
        attributes: template.attributes,
        damageDice: template.damageDice,
        damageSides: template.damageSides,
        damageBonus: 0,
        accuracyBonus: 0,
      },
      ai: { type: template.aiType },
      blocksMovement: true,
    },
  );
}

export function createPlayer(position: Position): Entity {
  const attributes = { str: 12, dex: 12, int: 10 };
  const strMod = attributeModifier(attributes.str);
  const intMod = attributeModifier(attributes.int);
  return createEntity(
    position,
    { glyph: '@', fgColor: '#fff', name: 'Player', renderOrder: RenderOrder.Actor },
    {
      fighter: {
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
      },
      isPlayer: true,
      blocksMovement: true,
    },
  );
}
