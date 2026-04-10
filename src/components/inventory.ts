import type { ComponentDef } from '@/core/component-store';
import { asArray, asNumber, asObject } from '@/persistence/save-load';
import type { EntityId } from './position';
import type { EquipmentSlot } from './equipment';

export interface Inventory {
  items: EntityId[];
}

export interface Equipment {
  slots: Record<EquipmentSlot, EntityId | null>;
}

export const InventoryDef: ComponentDef<Inventory> = {
  name: 'inventories',
  serialize: (v) => ({ items: [...v.items] }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      items: asArray(p.items, `${label}.items`).map((e, i) => asNumber(e, `${label}.items[${i}]`)),
    };
  },
};

export const EquipmentDef: ComponentDef<Equipment> = {
  name: 'equipments',
  serialize: (v) => ({ slots: { ...v.slots } }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const slots = asObject(p.slots, `${label}.slots`);
    return {
      slots: {
        mainHand: slots.mainHand == null ? null : asNumber(slots.mainHand, `${label}.slots.mainHand`),
        offHand: slots.offHand == null ? null : asNumber(slots.offHand, `${label}.slots.offHand`),
        body: slots.body == null ? null : asNumber(slots.body, `${label}.slots.body`),
        head: slots.head == null ? null : asNumber(slots.head, `${label}.slots.head`),
        feet: slots.feet == null ? null : asNumber(slots.feet, `${label}.slots.feet`),
      },
    };
  },
};
