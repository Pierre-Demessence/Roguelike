import type { EntityId } from '@/components';
import type { WeaponStats } from '@/components/equipment';
import type { GameEvent } from '@/types/events';

import { EventBus } from '@pierre/ecs/event-bus';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { World } from '@/game/world';
import { previewRangedShot } from '@/mechanics/ranged';
import { executeWorldAction } from '@/systems/action-executor';
import { createTestMap, emptyEquipmentSlots, entity } from '@/test/helpers';
import { MessageLog } from '@/ui/message-log';

const CROSSBOW: WeaponStats = {
  accuracyBonus: 2,
  accuracyFalloffPerTile: 5,
  armorPenFlat: 0,
  armorPenPercent: 0,
  baseCritChance: 0,
  blockBypass: 0,
  critMultiplier: 2,
  damageBonus: 0,
  damageDice: 1,
  damageSides: 6,
  range: 8,
  twoHanded: false,
};

function setup(): { attacker: EntityId; target: EntityId; world: World } {
  const world = new World();
  const attacker = entity(world).at(5, 5).fighter().renderable({ name: 'Archer' }).build();
  const weaponId = world.createEntity();
  world.renderables.set(weaponId, { name: 'Hand Crossbow', fgColor: '#ccc', glyph: '}', renderOrder: 2, spriteTags: ['weapon.ranged'] });
  world.equippables.set(weaponId, { slot: EquipmentSlot.MainHand, weaponStats: CROSSBOW });
  world.equipments.set(attacker, { slots: { ...emptyEquipmentSlots(), [EquipmentSlot.MainHand]: weaponId } });

  const target = entity(world)
    .at(9, 5)
    .fighter({ attributes: { agi: 14, con: 10, dex: 10, int: 10, lck: 10, per: 10, str: 10, wil: 10 } })
    .renderable({ name: 'Goblin' })
    .build();
  world.blockers.add(target);
  return { attacker, target, world };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('previewRangedShot', () => {
  it('reports the hit chance the resolver uses for the same shot', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // force a miss so the event carries hitChance
    const { attacker, world } = setup();
    const events = new EventBus<GameEvent>();
    const misses: number[] = [];
    events.on('AttackMissed', e => misses.push(e.hitChance));

    const preview = previewRangedShot(world, { x: 5, y: 5 }, attacker, CROSSBOW, { x: 9, y: 5 }, () => true);
    executeWorldAction(
      { entityId: attacker, events, log: new MessageLog(), map: createTestMap(), world },
      { targetX: 9, targetY: 5, type: 'rangedAttack', weaponSlot: EquipmentSlot.MainHand },
    );
    events.flush();

    expect(preview?.targetName).toBe('Goblin');
    expect(misses).toHaveLength(1);
    expect(preview?.hitChance).toBe(misses[0]);
    expect(preview?.hitChance).toBe(25); // 50 + (2 - 4) * 2.5 - 4 tiles * 5
  });

  it('measures distance to the first fighter on the line, not the hovered tile', () => {
    const { attacker, world } = setup();
    const ally = entity(world).at(6, 5).fighter().renderable({ name: 'Ally' }).build();
    world.blockers.add(ally);

    const preview = previewRangedShot(world, { x: 5, y: 5 }, attacker, CROSSBOW, { x: 9, y: 5 }, () => true);

    expect(preview?.targetName).toBe('Ally');
    expect(preview?.hitChance).toBe(50); // 50 + 2 * 2.5 - 1 tile * 5
  });

  it('returns null when no fighter is on the line', () => {
    const { attacker, world } = setup();

    expect(previewRangedShot(world, { x: 5, y: 5 }, attacker, CROSSBOW, { x: 5, y: 9 }, () => true)).toBeNull();
  });

  it('returns null for a fighter on a tile the player cannot see', () => {
    const { attacker, world } = setup();

    expect(previewRangedShot(world, { x: 5, y: 5 }, attacker, CROSSBOW, { x: 9, y: 5 }, () => false)).toBeNull();
  });
});
