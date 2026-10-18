import type { ActionType } from '@/types/actions';
import type { EquipmentSlotInfo, InventoryItemInfo } from '@/ui/store';

import { eid } from '@pierre/ecs/test-utils';
import { describe, expect, it, vi } from 'vitest';

import { EquipmentSlot } from '@/components/equipment';
import { buildEquipmentMenuEntries, buildInventoryMenuEntries } from '@/ui/inventory-menu-entries';

function makeItem(overrides: Partial<InventoryItemInfo> = {}): InventoryItemInfo {
  return {
    name: 'Potion',
    entityId: eid(10),
    equippableSlot: null,
    equippableSlots: [],
    fgColor: '#fff',
    glyph: '!',
    weight: 0,
    ...overrides,
  };
}

function makeSlotInfo(overrides: Partial<EquipmentSlotInfo> = {}): EquipmentSlotInfo {
  return {
    name: null,
    entityId: null,
    fgColor: null,
    glyph: null,
    ...overrides,
  };
}

describe('buildInventoryMenuEntries', () => {
  it('shows Use for consumable items', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({ itemEffect: { amount: 5, type: 'heal' } });
    const entries = buildInventoryMenuEntries(0, item, { submitAction: submit });

    const useEntry = entries.find(e => e.label.includes('Use'));
    expect(useEntry).toBeDefined();
    useEntry!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 0, type: 'useItem' });
  });

  it('shows Equip for equippable items', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({ name: 'Sword', equippableSlot: EquipmentSlot.MainHand });
    const entries = buildInventoryMenuEntries(2, item, { submitAction: submit });

    const equipEntry = entries.find(e => e.label.includes('Equip'));
    expect(equipEntry).toBeDefined();
    equipEntry!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 2, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });
  });

  it('shows explicit hand choices for one-handed equipment', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({
      name: 'Dagger',
      equippableSlot: EquipmentSlot.MainHand,
      equippableSlots: [EquipmentSlot.MainHand, EquipmentSlot.OffHand],
    });
    const entries = buildInventoryMenuEntries(1, item, { submitAction: submit });

    const rightHand = entries.find(e => e.label.includes('Right Hand'));
    const leftHand = entries.find(e => e.label.includes('Left Hand'));
    expect(rightHand).toBeDefined();
    expect(leftHand).toBeDefined();

    rightHand!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 1, slot: EquipmentSlot.MainHand, type: 'equipToSlot' });
    submit.mockClear();

    leftHand!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 1, slot: EquipmentSlot.OffHand, type: 'equipToSlot' });
  });

  it('shows explicit ring choices for rings', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({
      name: 'Ruby Ring',
      equippableSlot: EquipmentSlot.Ring1,
      equippableSlots: [EquipmentSlot.Ring1, EquipmentSlot.Ring2],
    });
    const entries = buildInventoryMenuEntries(3, item, { submitAction: submit });

    const ring1 = entries.find(e => e.label.includes('Ring 1'));
    const ring2 = entries.find(e => e.label.includes('Ring 2'));
    expect(ring1).toBeDefined();
    expect(ring2).toBeDefined();

    ring2!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 3, slot: EquipmentSlot.Ring2, type: 'equipToSlot' });
  });

  it('always shows Drop', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem();
    const entries = buildInventoryMenuEntries(1, item, { submitAction: submit });

    const dropEntry = entries.find(e => e.label.includes('Drop'));
    expect(dropEntry).toBeDefined();
    dropEntry!.action();
    expect(submit).toHaveBeenCalledWith({ itemIndex: 1, type: 'dropItem' });
  });

  it('shows all options for a consumable equippable', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({
      name: 'Magic Robe',
      equippableSlot: EquipmentSlot.Body,
      itemEffect: { amount: 10, type: 'heal' },
    });
    const entries = buildInventoryMenuEntries(0, item, { submitAction: submit });

    expect(entries).toHaveLength(4);
    expect(entries[0].label).toContain('Use');
    expect(entries[1].label).toContain('Equip');
    expect(entries[2].label).toContain('Examine');
    expect(entries[3].label).toContain('Drop');
  });

  it('plain item shows Drop and Examine', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({ name: 'Rock' });
    const entries = buildInventoryMenuEntries(0, item, { submitAction: submit });

    expect(entries).toHaveLength(2);
    expect(entries[0].label).toContain('Examine');
    expect(entries[1].label).toContain('Drop');
  });

  it('examine dispatches examine action with entityId', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const item = makeItem({ name: 'Gem', entityId: eid(42) });
    const entries = buildInventoryMenuEntries(0, item, { submitAction: submit });

    const examineEntry = entries.find(e => e.label.includes('Examine'));
    expect(examineEntry).toBeDefined();
    examineEntry!.action();
    expect(submit).toHaveBeenCalledWith({ entityId: eid(42), type: 'examine' });
  });
});

describe('buildEquipmentMenuEntries', () => {
  it('shows Unequip and Examine for occupied slot', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const info = makeSlotInfo({ name: 'Iron Sword', entityId: eid(5), fgColor: '#f00', glyph: '†' });
    const entries = buildEquipmentMenuEntries(EquipmentSlot.MainHand, info, submit);

    expect(entries).toHaveLength(2);
    expect(entries[0].label).toContain('Unequip');
    entries[0].action();
    expect(submit).toHaveBeenCalledWith({ slot: EquipmentSlot.MainHand, type: 'unequip' });

    submit.mockClear();
    expect(entries[1].label).toContain('Examine');
    entries[1].action();
    expect(submit).toHaveBeenCalledWith({ entityId: eid(5), type: 'examine' });
  });

  it('returns empty for empty slot', () => {
    const submit = vi.fn<(a: ActionType) => void>();
    const info = makeSlotInfo();
    const entries = buildEquipmentMenuEntries(EquipmentSlot.Head, info, submit);

    expect(entries).toHaveLength(0);
  });
});
