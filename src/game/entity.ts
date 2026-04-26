import type { EntityTemplate } from '@pierre/ecs/template';

import type { World } from './world';
import type { EntityId, Position } from '@/components';

import { RenderOrder } from '@/components';
import { materialItem, player } from '@/content/builders';
import { getGameClass } from '@/content/registry';

export function spawnItem(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { position: { ...position } });
}

export function spawnEnemy(world: World, template: EntityTemplate, position: Position): EntityId {
  return world.spawn(template, { position: { ...position } });
}

export interface CreatePlayerOptions {
  name: string;
  classId?: string;
  raceId: string;
}

/** Spawn the player entity at position using the given race/class/name. */
export function createPlayer(world: World, position: Position, options: CreatePlayerOptions): EntityId {
  const template = player({ name: options.name, classId: options.classId, raceId: options.raceId });
  return world.spawn(template, { position: { ...position } });
}

/** Available gold-pile sprite tiers (must have matching `gold-N` entries in the sprite pack). */
export const GOLD_SPRITE_TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 19, 23, 25] as const;

/**
 * Pick the largest `gold-N` sprite whose N ≤ amount. Single source of
 * truth for the amount→sprite mapping — future merge/throw logic that
 * mutates gold amount should call this to keep the sprite in sync.
 */
export function pickGoldSpriteKey(amount: number): string {
  let tier: number = GOLD_SPRITE_TIERS[0];
  for (const t of GOLD_SPRITE_TIERS) {
    if (t <= amount)
      tier = t;
    else
      break;
  }
  return `gold-${tier}`;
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
    spriteKey: pickGoldSpriteKey(amount),
  });
  world.goldDrops.set(id, { amount });
  return id;
}

export function equipStartingItems(world: World, playerId: EntityId, classId: string, pos: Position): void {
  const gameClass = getGameClass(classId);
  const equip = world.equipments.get(playerId);
  if (!equip)
    return;
  for (const entry of gameClass.startingEquipment) {
    const template = materialItem(entry.baseTypeId, entry.materialId);
    const itemId = spawnItem(world, template, pos);
    world.positions.delete(itemId);
    const slot = world.equippables.get(itemId)!.slot;
    equip.slots[slot] = itemId;
  }
}
