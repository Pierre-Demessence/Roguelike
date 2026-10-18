import type { EquipmentSlotInfo, PlayerStatus } from '@/ui/store';

import { eid } from '@pierre/ecs/test-utils';
import { describe, expect, it } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';

import { getEquipmentSlotDisplay } from './equipment-grid';

const EMPTY_SLOT: EquipmentSlotInfo = { name: null, entityId: null, fgColor: null, glyph: null };

function emptyEquipment(): PlayerStatus['equipment'] {
  return {
    amulet: EMPTY_SLOT,
    body: EMPTY_SLOT,
    cloak: EMPTY_SLOT,
    feet: EMPTY_SLOT,
    hands: EMPTY_SLOT,
    head: EMPTY_SLOT,
    mainHand: EMPTY_SLOT,
    offHand: EMPTY_SLOT,
    ring1: EMPTY_SLOT,
    ring2: EMPTY_SLOT,
  };
}

describe('getEquipmentSlotDisplay', () => {
  it('ghosts a two-handed main-hand weapon into the off-hand display', () => {
    const greatsword: EquipmentSlotInfo = {
      name: 'Greatsword',
      entityId: eid(10),
      fgColor: '#ccc',
      glyph: '/',
      weaponStats: {
        accuracyBonus: -1,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 4,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 2,
        damageSides: 6,
        twoHanded: true,
      },
    };
    const equipment = { ...emptyEquipment(), mainHand: greatsword };

    expect(getEquipmentSlotDisplay(equipment, EquipmentSlot.OffHand)).toEqual({
      ghost: true,
      info: greatsword,
    });
  });

  it('does not ghost when the off hand has a real item', () => {
    const greatsword: EquipmentSlotInfo = {
      name: 'Greatsword',
      entityId: eid(10),
      fgColor: '#ccc',
      glyph: '/',
      weaponStats: {
        accuracyBonus: -1,
        armorPenFlat: 0,
        armorPenPercent: 0,
        baseCritChance: 4,
        blockBypass: 0,
        critMultiplier: 2,
        damageBonus: 0,
        damageDice: 2,
        damageSides: 6,
        twoHanded: true,
      },
    };
    const buckler: EquipmentSlotInfo = { name: 'Buckler', entityId: eid(11), fgColor: '#ccc', glyph: ')' };
    const equipment = { ...emptyEquipment(), mainHand: greatsword, offHand: buckler };

    expect(getEquipmentSlotDisplay(equipment, EquipmentSlot.OffHand)).toEqual({
      ghost: false,
      info: buckler,
    });
  });
});
