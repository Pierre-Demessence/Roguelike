import type { EquipmentSlotInfo, PlayerStatus } from '@/ui/store';

import { describe, expect, it } from 'vitest';

import { materialItem } from '@/content/builders';
import { getGameClass } from '@/content/registry';

import '@/content/loader';

type Equipment = PlayerStatus['equipment'];

const EMPTY_SLOT: EquipmentSlotInfo = { name: null, entityId: null, fgColor: null, glyph: null };

function emptyEquipment(): Equipment {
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

function buildEquipmentPreview(classId: string | undefined): Equipment {
  const eq = emptyEquipment();
  if (!classId)
    return eq;

  for (const entry of getGameClass(classId).startingEquipment) {
    const template = materialItem(entry.baseTypeId, entry.materialId);
    const r = template.components!.renderables as { name: string; glyph: string; fgColor: string; spriteKey?: string; materialId?: string };
    const e = template.components!.equippables as { slot: keyof Equipment; weaponStats?: unknown; armorStats?: unknown; shieldStats?: unknown; requirements?: unknown };
    eq[e.slot] = {
      name: r.name,
      armorStats: e.armorStats,
      entityId: -1,
      fgColor: r.fgColor,
      glyph: r.glyph,
      materialId: r.materialId,
      requirements: e.requirements,
      shieldStats: e.shieldStats,
      spriteKey: r.spriteKey,
      weaponStats: e.weaponStats,
    } as EquipmentSlotInfo;
  }
  return eq;
}

describe('buildEquipmentPreview', () => {
  it('returns all-empty slots when classId is undefined', () => {
    const eq = buildEquipmentPreview(undefined);
    for (const slot of Object.values(eq)) {
      expect(slot.entityId).toBeNull();
      expect(slot.name).toBeNull();
    }
  });

  it('populates correct slots for warrior', () => {
    const eq = buildEquipmentPreview('warrior');
    expect(eq.mainHand.name).toBe('Iron Long Sword');
    expect(eq.mainHand.entityId).toBe(-1);
    expect(eq.mainHand.weaponStats).toBeDefined();
    expect(eq.offHand.name).toBe('Iron Buckler');
    expect(eq.offHand.shieldStats).toBeDefined();
    expect(eq.body.name).toBe('Iron Armor');
    expect(eq.body.armorStats).toBeDefined();
    expect(eq.head.name).toBe('Iron Helmet');
    expect(eq.head.armorStats).toBeDefined();
    expect(eq.feet.entityId).toBeNull();
    expect(eq.feet.name).toBeNull();
  });

  it('populates correct slots for rogue', () => {
    const eq = buildEquipmentPreview('rogue');
    expect(eq.mainHand.name).toBe('Iron Dagger');
    expect(eq.feet.name).toBe('Leather Boots');
    expect(eq.hands.name).toBe('Leather Gloves');
    expect(eq.body.name).toBeNull();
  });

  it('populates correct slots for mage', () => {
    const eq = buildEquipmentPreview('mage');
    expect(eq.mainHand.name).toBe('Wood Club');
    expect(eq.body.name).toBe('Cloth Robe');
    expect(eq.head.name).toBe('Cloth Hat');
    expect(eq.offHand.name).toBeNull();
  });

  it('preserves glyph, fgColor, and spriteKey from template', () => {
    const eq = buildEquipmentPreview('warrior');
    expect(eq.mainHand.glyph).toBeTruthy();
    expect(eq.mainHand.fgColor).toBeTruthy();
    expect(eq.mainHand.spriteKey).toBeTruthy();
  });
});
