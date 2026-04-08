import type { Entity, Position, Renderable } from './types';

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
    e => e.position.x === x && e.position.y === y && e.item && !e.isDead,
  );
}
