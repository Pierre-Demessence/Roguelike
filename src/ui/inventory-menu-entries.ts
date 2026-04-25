import type { ActionType } from '@/types/actions';
import type { ContextMenuEntry, EquipmentSlotInfo, InventoryItemInfo } from '@/ui/store';

import { EquipmentSlot } from '@/components/equipment';

const EQUIPMENT_SLOT_LABEL: Partial<Record<EquipmentSlot, string>> = {
  [EquipmentSlot.MainHand]: 'Right Hand',
  [EquipmentSlot.OffHand]: 'Left Hand',
  [EquipmentSlot.Ring1]: 'Ring 1',
  [EquipmentSlot.Ring2]: 'Ring 2',
};

function slotLabel(slot: EquipmentSlot): string {
  return EQUIPMENT_SLOT_LABEL[slot] ?? slot;
}

function equipSlotsForItem(item: InventoryItemInfo): EquipmentSlot[] {
  if (item.equippableSlots.length > 0)
    return item.equippableSlots;
  return item.equippableSlot ? [item.equippableSlot] : [];
}

export interface InventoryMenuCallbacks {
  onThrow?: (index: number, item: InventoryItemInfo) => void;
  submitAction: (a: ActionType) => void;
}

export function buildInventoryMenuEntries(
  index: number,
  item: InventoryItemInfo,
  callbacks: InventoryMenuCallbacks,
): ContextMenuEntry[] {
  const entries: ContextMenuEntry[] = [];
  const { submitAction } = callbacks;

  if (item.itemEffect) {
    entries.push({
      label: `🧪 Use ${item.name}`,
      action: () => submitAction({ itemIndex: index, type: 'useItem' }),
    });
  }

  const equippableSlots = equipSlotsForItem(item);
  if (equippableSlots.length > 1) {
    for (const slot of equippableSlots) {
      entries.push({
        label: `🛡️ Equip ${item.name} (${slotLabel(slot)})`,
        action: () => submitAction({ itemIndex: index, slot, type: 'equipToSlot' }),
      });
    }
  }
  else if (equippableSlots.length > 0) {
    const slot = equippableSlots[0]!;
    entries.push({
      label: `🛡️ Equip ${item.name}`,
      action: () => submitAction({ itemIndex: index, slot, type: 'equipToSlot' }),
    });
  }

  entries.push({
    label: `❓ Examine ${item.name}`,
    action: () => submitAction({ entityId: item.entityId, type: 'examine' }),
  });

  if (callbacks.onThrow) {
    const onThrow = callbacks.onThrow;
    entries.push({
      label: `🎯 Throw ${item.name}`,
      action: () => onThrow(index, item),
    });
  }

  entries.push({
    label: `🗑️ Drop ${item.name}`,
    action: () => submitAction({ itemIndex: index, type: 'dropItem' }),
  });

  return entries;
}

export function buildEquipmentMenuEntries(
  slot: EquipmentSlot,
  info: EquipmentSlotInfo,
  submitAction: (a: ActionType) => void,
): ContextMenuEntry[] {
  if (info.entityId === null)
    return [];

  return [
    {
      label: `📤 Unequip ${info.name}`,
      action: () => submitAction({ slot, type: 'unequip' }),
    },
    {
      label: `🔍 Examine ${info.name}`,
      action: () => submitAction({ entityId: info.entityId!, type: 'examine' }),
    },
  ];
}
