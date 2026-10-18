import type { ComponentDef } from '@pierre/ecs/component-store';
import type { EntityId } from '@pierre/ecs/entity-id';

import type { EquipmentSlot } from './equipment';

import { asArray, asEntityId, asObject } from '@pierre/ecs/validation';

export interface Inventory {
  items: EntityId[];
}

export interface Equipment {
  slots: Record<EquipmentSlot, EntityId | null>;
}

export const InventoryDef: ComponentDef<Inventory> = {
  name: 'inventories',
  serialize: v => ({ items: [...v.items] }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    return {
      items: asArray(p.items, `${label}.items`).map((e, i) => asEntityId(e, `${label}.items[${i}]`)),
    };
  },
};

export const EquipmentDef: ComponentDef<Equipment> = {
  name: 'equipments',
  serialize: v => ({ slots: { ...v.slots } }),
  deserialize(raw, label) {
    const p = asObject(raw, label);
    const slots = asObject(p.slots, `${label}.slots`);
    const slot = (key: string) => slots[key] == null ? null : asEntityId(slots[key], `${label}.slots.${key}`);
    return {
      slots: {
        amulet: slot('amulet'),
        body: slot('body'),
        cloak: slot('cloak'),
        feet: slot('feet'),
        hands: slot('hands'),
        head: slot('head'),
        mainHand: slot('mainHand'),
        offHand: slot('offHand'),
        ring1: slot('ring1'),
        ring2: slot('ring2'),
      },
    };
  },
};
