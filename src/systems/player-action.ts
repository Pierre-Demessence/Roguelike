import type { System, TurnContext } from '@/types';
import type { WorldAction } from '@/types/actions';

import { EquipmentDef, FighterDef, InventoryDef, PositionDef } from '@/components';
import { resetBlocksForTurn } from '@/mechanics/combat';

import { executeWorldAction } from './action-executor';

function reorderInventory(ctx: TurnContext, fromIndex: number, toIndex: number): void {
  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;
  if (fromIndex < 0 || fromIndex >= inv.items.length)
    return;
  if (toIndex < 0 || toIndex >= inv.items.length)
    return;
  if (fromIndex === toIndex)
    return;

  const [item] = inv.items.splice(fromIndex, 1);
  inv.items.splice(toIndex, 0, item);
}

const WORLD_ACTION_TYPES = new Set<string>([
  'move',
  'wait',
  'pickup',
  'useItem',
  'descend',
  'equipToSlot',
  'moveEquipment',
  'unequip',
  'dropItem',
  'throwItem',
  'rangedAttack',
]);

/** Consume the pending player action — delegates world actions to the generic executor, handles UI actions locally. */
export const playerActionSystem: System = {
  name: 'PlayerAction',
  reads: [PositionDef, FighterDef, InventoryDef, EquipmentDef],
  writes: [PositionDef, FighterDef, InventoryDef, EquipmentDef],
  run(ctx) {
    const action = ctx.pendingAction;
    if (!action)
      return;
    ctx.pendingAction = null;

    resetBlocksForTurn(ctx.world, ctx.activeEntityId);

    if (WORLD_ACTION_TYPES.has(action.type)) {
      ctx.turnSpent = executeWorldAction({
        entityId: ctx.activeEntityId,
        events: ctx.events,
        log: ctx.log,
        map: ctx.map,
        requestDescend: ctx.requestDescend,
        rng: ctx.rng,
        world: ctx.world,
      }, action as WorldAction) === 'ok';
      return;
    }

    switch (action.type) {
      case 'reorderInventory':
        reorderInventory(ctx, action.fromIndex, action.toIndex);
        break;
      case 'toggleRenderer':
      case 'examine':
        break;
    }
  },
};
