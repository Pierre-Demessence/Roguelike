import type { World } from './world';
import type { EntityId } from '@/components';

import { describe, expect, it } from 'vitest';

import { createPlayer, equipStartingItems } from './entity';
import { buildFloor } from './floor';

const RUNS = Number(import.meta.env.SIM_RUNS ?? 10);
/** Replays one seed, e.g. the one named in a failing test's title. */
const ONLY_SEED = import.meta.env.SIM_SEED === undefined ? undefined : Number(import.meta.env.SIM_SEED);
const LAST_FLOOR = 8;

function carriedIds(world: World, playerId: EntityId): EntityId[] {
  const ids: EntityId[] = [...(world.inventories.get(playerId)?.items ?? [])];
  for (const itemId of Object.values(world.equipments.get(playerId)?.slots ?? {})) {
    if (itemId !== null)
      ids.push(itemId);
  }
  return ids;
}

function assertConsistent(world: World, playerId: EntityId, context: string): void {
  expect([...world.players], `${context}: players`).toEqual([playerId]);
  expect(world.ais.has(playerId), `${context}: player has AI`).toBe(false);
  expect(world.dead.has(playerId), `${context}: player dead`).toBe(false);

  const carried = carriedIds(world, playerId);
  for (const id of carried) {
    expect(world.isAlive(id), `${context}: carried ${id} alive`).toBe(true);
    expect(world.itemInfos.has(id), `${context}: carried ${id} has ItemInfo`).toBe(true);
    expect(world.positions.has(id), `${context}: carried ${id} has Position`).toBe(false);
    expect(world.ais.has(id), `${context}: carried ${id} has AI`).toBe(false);
  }

  for (const [id, pos] of world.positions) {
    expect(world.spatial.findAt(pos.x, pos.y, found => found === id), `${context}: entity ${id} indexed at ${pos.x},${pos.y}`).toEqual([id]);
  }
}

/** Picks up the first loose item on the floor, the way a pickup does: drop its Position, add it to the inventory. */
function pickUpAnyItem(world: World, playerId: EntityId): void {
  for (const [id] of world.itemInfos) {
    if (world.positions.has(id)) {
      world.positions.delete(id);
      world.inventories.get(playerId)!.items.push(id);
      return;
    }
  }
}

const SEEDS = ONLY_SEED === undefined ? Array.from({ length: RUNS }, (_, run) => run + 1) : [ONLY_SEED];

// One test per seed so each gets its own timeout and a failure names the seed that replays it.
describe('descent simulation', () => {
  for (const seed of SEEDS) {
    it(`seed ${seed} descends from floor 1 to ${LAST_FLOOR}`, () => {
      let floor = buildFloor(1, seed);
      let world: World = floor.world;
      const playerId = createPlayer(world, floor.spawn, { name: 'Sim', classId: 'warrior', raceId: 'human' });
      equipStartingItems(world, playerId, 'warrior', floor.spawn);

      for (let level = 2; level <= LAST_FLOOR; level++) {
        pickUpAnyItem(world, playerId);
        floor = buildFloor(level, seed, { from: world, playerId });
        world = floor.world;
        assertConsistent(world, playerId, `floor ${level}`);
      }
    });
  }
});
