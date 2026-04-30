import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { RenderOrder } from '@/components/renderable';
import { World } from '@/game/world';

import { createTestMap, entity, revealAll, setTileExplored } from '../test/helpers';
import { buildTileTooltipData } from './tile-tooltip';

function makeVisibleMap(world: World, width = 10, height = 10) {
  const map = createTestMap(width, height);
  let [playerId] = world.players;
  if (playerId === undefined)
    playerId = entity(world).tagged('player').build();
  revealAll(world, playerId, map, true);
  return map;
}

describe('buildTileTooltipData', () => {
  it('returns null for out-of-bounds coordinates', () => {
    const world = new World();
    const map = makeVisibleMap(world);
    expect(buildTileTooltipData(world, map, -1, 0)).toBeNull();
    expect(buildTileTooltipData(world, map, 0, -1)).toBeNull();
    expect(buildTileTooltipData(world, map, 10, 0)).toBeNull();
    expect(buildTileTooltipData(world, map, 0, 10)).toBeNull();
  });

  it('returns null for unexplored tiles', () => {
    const map = createTestMap();
    const world = new World();
    expect(buildTileTooltipData(world, map, 5, 5)).toBeNull();
  });

  it('returns "out of sight" for explored but non-visible tiles', () => {
    const map = createTestMap();
    const world = new World();
    const playerId = entity(world).tagged('player').build();
    setTileExplored(world, playerId, map, 3, 3, true);

    const data = buildTileTooltipData(world, map, 3, 3);
    expect(data).not.toBeNull();
    expect(data!.visible).toBe(false);
    expect(data!.explored).toBe(true);
    expect(data!.tileLabel).toBe('Flagstone floor (out of sight)');
    expect(data!.entities).toHaveLength(0);
  });

  it('returns tile label for empty visible floor', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const data = buildTileTooltipData(world, map, 5, 5);
    expect(data).toEqual({
      entities: [],
      explored: true,
      tileLabel: 'Flagstone floor',
      visible: true,
    });
  });

  it('returns "Wall" label for wall tiles', () => {
    const world = new World();
    const map = makeVisibleMap(world);
    map.setTile(2, 2, 'basalt_wall' as TileId);

    const data = buildTileTooltipData(world, map, 2, 2);
    expect(data!.tileLabel).toBe('Basalt wall');
  });

  it('returns "Stairs Down" label for stairs tiles', () => {
    const world = new World();
    const map = makeVisibleMap(world);
    map.setTile(4, 4, 'stairs_down' as TileId);

    const data = buildTileTooltipData(world, map, 4, 4);
    expect(data!.tileLabel).toBe('Stairs down');
  });

  it('lists a creature entity with level', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    entity(world)
      .at(3, 3)
      .renderable({ name: 'Orc Warrior', fgColor: '#0f0', glyph: 'o' })
      .fighter({ level: 3 })
      .build();

    const data = buildTileTooltipData(world, map, 3, 3);
    expect(data!.entities).toHaveLength(1);
    expect(data!.entities[0]).toMatchObject({
      name: 'Orc Warrior',
      fgColor: '#0f0',
      glyph: 'o',
      level: 3,
    });
  });

  it('marks player entity with isPlayer flag', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    entity(world)
      .at(5, 5)
      .renderable({ name: 'Player', fgColor: '#fff', glyph: '@' })
      .fighter()
      .tagged('player')
      .build();

    const data = buildTileTooltipData(world, map, 5, 5);
    expect(data!.entities[0].isPlayer).toBe(true);
  });

  it('marks dead entities with dead flag', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    entity(world)
      .at(2, 2)
      .renderable({ name: 'Goblin', fgColor: '#0a0', glyph: 'g' })
      .fighter()
      .tagged('dead')
      .build();

    const data = buildTileTooltipData(world, map, 2, 2);
    expect(data!.entities[0].dead).toBe(true);
  });

  it('categorizes weapon equippables', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Iron Sword', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'equipment', weight: 0 });
    world.equippables.set(id, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('equipment');
  });

  it('categorizes armor equippables', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Chainmail', fgColor: '#888', glyph: '[', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'equipment', weight: 0 });
    world.equippables.set(id, {
      armorStats: { acBonus: 4, evBonus: -1 },
      slot: EquipmentSlot.Body,
    });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('equipment');
  });

  it('categorizes shield equippables', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Buckler', fgColor: '#aa8', glyph: ')', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'equipment', weight: 0 });
    world.equippables.set(id, {
      shieldStats: { blockChance: 25, blockValue: 3, maxBlocksPerTurn: 1 },
      slot: EquipmentSlot.OffHand,
    });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('equipment');
  });

  it('categorizes accessory equippables (no weapon/armor/shield stats)', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Ring', fgColor: '#ff0', glyph: '=', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'equipment', weight: 0 });
    world.equippables.set(id, { slot: EquipmentSlot.Ring1 });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('equipment');
  });

  it('categorizes consumable items', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Health Potion', fgColor: '#f00', glyph: '!', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'consumable', weight: 0 });
    world.itemEffects.set(id, { effect: { amount: 8, type: 'heal' } });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('consumable');
  });

  it('categorizes junk items', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    const id = entity(world)
      .at(1, 1)
      .renderable({ name: 'Old Bone', fgColor: '#b89', glyph: '%', renderOrder: RenderOrder.Item })
      .build();

    world.itemInfos.set(id, { category: 'junk', weight: 0 });

    const data = buildTileTooltipData(world, map, 1, 1);
    expect(data!.entities[0].itemCategory).toBe('junk');
  });

  it('lists multiple entities on the same tile', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    entity(world)
      .at(4, 4)
      .renderable({ name: 'Orc', fgColor: '#0f0', glyph: 'o' })
      .fighter({ level: 2 })
      .build();

    const itemId = entity(world)
      .at(4, 4)
      .renderable({ name: 'Sword', fgColor: '#ccc', glyph: '/', renderOrder: RenderOrder.Item })
      .build();
    world.equippables.set(itemId, {
      slot: EquipmentSlot.MainHand,
      weaponStats: {
        accuracyBonus: 0,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 0,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 1,
        damageSides: 6,
        twoHanded: false,
      },
    });

    const data = buildTileTooltipData(world, map, 4, 4);
    expect(data!.entities).toHaveLength(2);
    expect(data!.entities.map(e => e.name)).toContain('Orc');
    expect(data!.entities.map(e => e.name)).toContain('Sword');
  });

  it('skips entities without a renderable component', () => {
    const world = new World();
    const map = makeVisibleMap(world);

    // Entity at position but no renderable
    const id = world.createEntity();
    world.positions.set(id, { x: 6, y: 6 });

    const data = buildTileTooltipData(world, map, 6, 6);
    expect(data!.entities).toHaveLength(0);
  });
});
