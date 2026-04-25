import type { EntityTemplate } from '@pierre/ecs/template';

import type { Enchantment } from '@/types/enchantment';

import { describe, expect, it, vi } from 'vitest';

import { content, getAllEnchantments, getEnchantment } from '@/content/registry';

const fakeEnemy: EntityTemplate = { name: 'test-enemy', components: { fighters: {} }, tags: ['blockers'] };
const fakeItem: EntityTemplate = { name: 'test-item', components: { itemEffects: { effect: { amount: 5, type: 'heal' } }, itemInfos: { category: 'consumable' } } };
const fakeEquip: EntityTemplate = { name: 'test-equip', components: { equippables: { slot: 'main' }, itemInfos: { category: 'equipment' } } };
const fakePlayer: EntityTemplate = { name: 'player', components: { fighters: {} }, tags: ['players'] };
const fakeEnchantment: Enchantment = { id: 'sparkly', name: 'Sparkly', kind: 'boon', placement: 'prefix' };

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

  it('registers and retrieves enchantments', () => {
    content.registerEnchantments([fakeEnchantment]);
    expect(getAllEnchantments()).toEqual([fakeEnchantment]);
    expect(getEnchantment('sparkly')).toEqual(fakeEnchantment);
  });

  it('throws for unknown enchantments', () => {
    content.registerEnchantments([]);
    expect(() => getEnchantment('missing')).toThrow('Unknown enchantment');
  });

  it('throws when player template is accessed before registration', async () => {
    vi.resetModules();
    const { content: fresh } = await import('@/content/registry');
    expect(() => fresh.player).toThrow('Player template not registered');
  });
});
