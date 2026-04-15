import type { World } from './world';
import type { EntityId, Position } from '@/components';
import type { EntityTemplate } from '@/ecs/template';

import { RenderOrder } from '@/components';
import { player } from '@/content/builders';

export function spawnItem(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export function spawnEnemy(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { positions: { ...position } });
}

export interface CreatePlayerOptions {
  name: string;
  classId?: string;
  raceId: string;
}

/** Spawn the player entity at position using the given race/class/name. */
export function createPlayer(world: World, position: Position, options: CreatePlayerOptions): EntityId {
  const template = player({ name: options.name, classId: options.classId, raceId: options.raceId });
  return world.spawn(template, { positions: { ...position } });
}

export function spawnGoldDrop(world: World, amount: number, x: number, y: number): EntityId | null {
  if (amount <= 0)
    return null;
  const id = world.createEntity();
  world.positions.set(id, { x, y });
  world.renderables.set(id, {
    name: `${amount} Gold`,
    fgColor: '#fd0',
    glyph: '$',
    renderOrder: RenderOrder.Item,
  });
  world.goldDrops.set(id, { amount });
  return id;
}
