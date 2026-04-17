import type { EntityTemplate } from '@pierre/ecs/template';

import { describe, expect, it, vi } from 'vitest';

import { content } from '@/content/registry';

const fakeEnemy: EntityTemplate = { name: 'test-enemy', components: { fighters: {} }, tags: ['blockers'] };
const fakeItem: EntityTemplate = { name: 'test-item', components: { itemEffects: { effect: { amount: 5, type: 'heal' } }, itemInfos: { category: 'consumable' } } };
const fakeEquip: EntityTemplate = { name: 'test-equip', components: { equippables: { slot: 'main' }, itemInfos: { category: 'equipment' } } };
const fakePlayer: EntityTemplate = { name: 'player', components: { fighters: {} }, tags: ['players'] };

describe('content registry', () => {
  it('registers and retrieves enemy templates', () => {
    content.registerEnemies([fakeEnemy]);
    expect(content.enemies).toEqual([fakeEnemy]);
  });

  it('registers and retrieves item templates', () => {
    content.registerItems([fakeItem, fakeEquip]);
    expect(content.items).toEqual([fakeItem, fakeEquip]);
  });

  it('derives equipment from item templates', () => {
    content.registerItems([fakeItem, fakeEquip]);
    expect(content.equipment).toEqual([fakeEquip]);
  });

  it('derives consumables from item templates', () => {
    content.registerItems([fakeItem, fakeEquip]);
    expect(content.consumables).toEqual([fakeItem]);
  });

  it('re-registration replaces previous templates', () => {
    content.registerEnemies([fakeEnemy]);
    const updated: EntityTemplate = { name: 'new-enemy', components: { fighters: {} } };
    content.registerEnemies([updated]);
    expect(content.enemies).toEqual([updated]);
  });

  it('registers and retrieves the player template', () => {
    content.registerPlayer(fakePlayer);
    expect(content.player).toEqual(fakePlayer);
  });

  it('throws when player template is accessed before registration', async () => {
    vi.resetModules();
    const { content: fresh } = await import('@/content/registry');
    expect(() => fresh.player).toThrow('Player template not registered');
  });
});
