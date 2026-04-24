import type { PlayerStatus } from '@/ui/store';

import { afterEach, describe, expect, it } from 'vitest';

import { playerStatus } from '@/ui/store';

import { HudStrip } from './HudStrip';

function extractText(node: unknown): string {
  if (node == null)
    return '';
  if (typeof node === 'string' || typeof node === 'number')
    return String(node);
  if (Array.isArray(node))
    return node.map(extractText).join('');
  if (typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: unknown } }).props;
    return extractText(props?.children);
  }
  return '';
}

function makeStatus(overrides: Partial<PlayerStatus> = {}): PlayerStatus {
  return {
    accuracy: 0,
    agi: 10,
    armorPenFlat: 0,
    armorPenPercent: 0,
    blockBypass: 0,
    blockChance: 0,
    blockValue: 0,
    carriedWeight: 0,
    carryCapacity: 60,
    characterName: 'Hero',
    className: 'Warrior',
    con: 10,
    critChance: 0,
    critMultiplier: 1.5,
    damageBonus: 0,
    damageDice: 1,
    damageSides: 4,
    dex: 10,
    dungeonLevel: 3,
    encumbranceTier: 'none',
    evasion: 0,
    gameTime: 'Day 1 00:00',
    gold: 25,
    hp: 12,
    hpRegen: 0,
    int: 10,
    inventoryItems: [],
    lck: 10,
    level: 1,
    maxBlocksPerTurn: 0,
    maxHp: 20,
    maxMp: 8,
    mp: 4,
    mpRegen: 0,
    per: 10,
    raceName: 'Human',
    str: 10,
    totalArmor: 0,
    turnNumber: 42,
    wil: 10,
    xp: 25,
    xpToNextLevel: 100,
    equipment: {
      amulet: { name: null, entityId: null, fgColor: null, glyph: null },
      body: { name: null, entityId: null, fgColor: null, glyph: null },
      cloak: { name: null, entityId: null, fgColor: null, glyph: null },
      feet: { name: null, entityId: null, fgColor: null, glyph: null },
      hands: { name: null, entityId: null, fgColor: null, glyph: null },
      head: { name: null, entityId: null, fgColor: null, glyph: null },
      mainHand: { name: null, entityId: null, fgColor: null, glyph: null },
      offHand: { name: null, entityId: null, fgColor: null, glyph: null },
      ring1: { name: null, entityId: null, fgColor: null, glyph: null },
      ring2: { name: null, entityId: null, fgColor: null, glyph: null },
    },
    ...overrides,
  };
}

describe('hudStrip', () => {
  afterEach(() => {
    playerStatus.value = null;
  });

  it('returns null when playerStatus is missing', () => {
    playerStatus.value = null;
    expect(HudStrip()).toBeNull();
  });

  it('renders turn number in HUD text', () => {
    playerStatus.value = makeStatus({ turnNumber: 42 });
    const vnode = HudStrip();

    expect(vnode).not.toBeNull();
    const text = extractText(vnode);
    expect(text).toContain('T:42');
    expect(text).toContain('XP:25/100');
  });
});
