import type { EntityId } from '@/components';
import type { EquipmentSlot } from '@/components/equipment';

export type WorldAction
  = | { type: 'move'; dx: number; dy: number }
    | { type: 'wait' }
    | { type: 'pickup'; targetId?: EntityId }
    | { type: 'useItem'; itemIndex: number }
    | { type: 'descend' }
    | { type: 'equipToSlot'; itemIndex: number; slot: EquipmentSlot }
    | { type: 'moveEquipment'; fromSlot: EquipmentSlot; toSlot: EquipmentSlot }
    | { type: 'unequip'; slot: EquipmentSlot }
    | { type: 'dropItem'; itemIndex: number }
    | { type: 'throwItem'; itemIndex: number; targetX: number; targetY: number }
    | { type: 'rangedAttack'; weaponSlot: EquipmentSlot; targetX: number; targetY: number };

export type UIAction
  = | { type: 'toggleRenderer' }
    | { type: 'reorderInventory'; fromIndex: number; toIndex: number }
    | { type: 'examine'; entityId: EntityId };

export type ActionType = WorldAction | UIAction;
