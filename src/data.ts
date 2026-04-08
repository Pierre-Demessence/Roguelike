import type { Entity, Position } from './types';
import { RenderOrder } from './types';
import { createEntity } from './entity';

export function createPlayer(position: Position): Entity {
  return createEntity(
    position,
    { glyph: '@', fgColor: '#fff', name: 'Player', renderOrder: RenderOrder.Actor },
    {
      fighter: { maxHp: 30, hp: 30, attack: 5, defense: 2 },
      isPlayer: true,
      blocksMovement: true,
    },
  );
}

export function createOrc(position: Position): Entity {
  return createEntity(
    position,
    { glyph: 'o', fgColor: '#3f3', name: 'Orc', renderOrder: RenderOrder.Actor },
    {
      fighter: { maxHp: 10, hp: 10, attack: 3, defense: 0 },
      ai: { type: 'basic' },
      blocksMovement: true,
    },
  );
}

export function createTroll(position: Position): Entity {
  return createEntity(
    position,
    { glyph: 'T', fgColor: '#0a0', name: 'Troll', renderOrder: RenderOrder.Actor },
    {
      fighter: { maxHp: 16, hp: 16, attack: 4, defense: 1 },
      ai: { type: 'basic' },
      blocksMovement: true,
    },
  );
}

export function createHealPotion(position: Position): Entity {
  return createEntity(
    position,
    { glyph: '!', fgColor: '#a0f', name: 'Health Potion', renderOrder: RenderOrder.Item },
    {
      item: { effect: { type: 'heal', amount: 8 } },
    },
  );
}
