import type { EquipmentSlot } from '@/components/equipment';
import type { ActionType } from '@/types/actions';
import type { ContextMenuEntry, EquipmentSlotInfo, InventoryItemInfo } from '@/ui/store';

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

  if (item.equippableSlot) {
    entries.push({
      label: `🛡️ Equip ${item.name}`,
      action: () => submitAction({ itemIndex: index, slot: item.equippableSlot!, type: 'equipToSlot' }),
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
