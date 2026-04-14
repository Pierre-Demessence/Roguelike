import type { EquipmentSlot } from '@/components/equipment';

export type ActionType
  = | { type: 'move'; dx: number; dy: number }
    | { type: 'wait' }
    | { type: 'pickup' }
    | { type: 'useItem'; itemIndex: number }
    | { type: 'descend' }
    | { type: 'toggleRenderer' }
    | { type: 'equipToSlot'; itemIndex: number; slot: EquipmentSlot }
    | { type: 'unequip'; slot: EquipmentSlot }
    | { type: 'reorderInventory'; fromIndex: number; toIndex: number }
    | { type: 'dropItem'; itemIndex: number }
    | { type: 'examine'; entityId: number };
