import type { EntityId } from '@/components';

import { describe, expect, it, vi } from 'vitest';

import { generateDungeon } from '@/map/game-map';
import { emptyEquipmentSlots, entity } from '@/test/helpers';

import { buildFloor } from './floor';
import { World } from './world';

// Wraps the real generator so one test can make it throw once.
vi.mock('@/map/game-map', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/map/game-map')>();
  return { ...actual, generateDungeon: vi.fn(actual.generateDungeon) };
});

const OLD_POSITION = { x: 0, y: 0 };

/** A floor-1 world: camera at index 0, the player at index 1, two carried items at 2 and 3. */
function buildCarrier() {
  const from = new World();
  from.ensureCameraEntity();
  const playerId = entity(from).at(OLD_POSITION.x, OLD_POSITION.y).renderable({ name: 'Hero' }).fighter().tagged('player', 'blocker', 'playerControlled', 'activeTurn', 'cameraTarget').build();
  const itemIds = [0, 1].map(() => {
    const id = from.createEntity();
    from.renderables.set(id, { name: 'Trinket', fgColor: '#fff', glyph: '*', renderOrder: 0 });
    from.itemInfos.set(id, { category: 'junk', weight: 1 });
    return id;
  });
  from.inventories.set(playerId, { items: [...itemIds] });
  from.equipments.set(playerId, { slots: emptyEquipmentSlots() });
  return { from, itemIds, playerId };
}

describe('buildFloor', () => {
  // Criterion 12
  it('keeps carried entities distinct from the populated ones', () => {
    const { from, itemIds, playerId } = buildCarrier();
    expect(playerId).toBe(1);
    expect(itemIds).toEqual([2, 3]);

    const floor = buildFloor(2, { from, playerId });

    const carried: EntityId[] = [playerId, ...itemIds];
    for (const id of carried)
      expect(floor.world.ais.has(id)).toBe(false);
    expect(floor.world.players.has(playerId)).toBe(true);
    for (const id of itemIds) {
      expect(floor.world.itemInfos.has(id)).toBe(true);
      expect(floor.world.positions.has(id)).toBe(false);
    }
  });

  // Criteria 12 and 14: the order is what keeps ids and coordinates from colliding with population
  it('claims the carried ids and drops their old position before generating', async () => {
    const { from, itemIds, playerId } = buildCarrier();
    const actual = await vi.importActual<typeof import('@/map/game-map')>('@/map/game-map');
    const seen: { items: boolean[]; playerAlive?: boolean; playerPositioned?: boolean } = { items: [] };
    vi.mocked(generateDungeon).mockImplementationOnce((theme, level, world) => {
      seen.playerAlive = world!.isAlive(playerId);
      seen.playerPositioned = world!.positions.has(playerId);
      seen.items = itemIds.map(id => world!.isAlive(id));
      return actual.generateDungeon(theme, level, world);
    });

    buildFloor(2, { from, playerId });

    expect(seen).toEqual({ items: [true, true], playerAlive: true, playerPositioned: false });
  });

  // Criterion 14
  it('indexes the player at the spawn cell only', () => {
    const { from, playerId } = buildCarrier();

    const floor = buildFloor(2, { from, playerId });

    const cellsHoldingPlayer: string[] = [];
    for (let y = 0; y < floor.map.height; y++) {
      for (let x = 0; x < floor.map.width; x++) {
        if (floor.world.spatial.findAt(x, y, id => id === playerId).length > 0)
          cellsHoldingPlayer.push(`${x},${y}`);
      }
    }
    expect(floor.world.positions.get(playerId)).toEqual(floor.spawn);
    expect(cellsHoldingPlayer).toEqual([`${floor.spawn.x},${floor.spawn.y}`]);
  });

  // Criterion 15
  it('leaves the source world untouched when generation throws', () => {
    const { from, playerId } = buildCarrier();
    const before = JSON.stringify(from.toJSON());
    vi.mocked(generateDungeon).mockImplementationOnce(() => {
      throw new Error('generation failed');
    });

    expect(() => buildFloor(2, { from, playerId })).toThrow('generation failed');

    expect(JSON.stringify(from.toJSON())).toBe(before);
    expect(from.spatial.findAt(OLD_POSITION.x, OLD_POSITION.y, id => id === playerId)).toEqual([playerId]);
  });
});

describe('world.transferPlayer', () => {
  // Criterion 13
  it('throws instead of merging when a carried id is already live in the target', () => {
    const { from, playerId } = buildCarrier();
    const target = new World();
    for (let i = 0; i <= playerId; i++)
      target.createEntity();

    expect(() => target.transferPlayer(playerId, from)).toThrow(/already live/);
  });
});
