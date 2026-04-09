import type { EntityId } from './position';
import type { EquipmentSlot } from './equipment';

export interface Inventory {
  items: EntityId[];
}

export interface Equipment {
  slots: Record<EquipmentSlot, EntityId | null>;
}
