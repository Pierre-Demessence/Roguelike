import type { EquipmentSlot, EquipRequirements } from '@/components/equipment';
import type { System, TurnContext } from '@/types';

import { EquipmentSlot as ES } from '@/components/equipment';
import { computeCombatStats, meleeAttack, resetBlocksForTurn } from '@/mechanics/combat';
import { TileType } from '@/types';

function movePlayer(ctx: TurnContext, dx: number, dy: number): void {
  const pos = ctx.world.positions.get(ctx.activeEntityId)!;
  const nx = pos.x + dx;
  const ny = pos.y + dy;

  if (ctx.map.isBlocked(nx, ny))
    return;

  const blockerId = ctx.world.getBlockingAt(nx, ny);
  if (blockerId !== undefined) {
    const atkStats = computeCombatStats(ctx.world, ctx.activeEntityId);
    const defStats = computeCombatStats(ctx.world, blockerId);
    meleeAttack(ctx.world, ctx.activeEntityId, blockerId, atkStats, defStats);
    return;
  }

  const fromX = pos.x;
  const fromY = pos.y;
  ctx.world.move(ctx.activeEntityId, nx, ny);
  ctx.world.events.emit({
    entityId: ctx.activeEntityId,
    fromX,
    fromY,
    toX: nx,
    toY: ny,
    type: 'EntityMoved',
  });
}

function pickup(ctx: TurnContext): void {
  const pos = ctx.world.positions.get(ctx.activeEntityId)!;
  const itemIds = ctx.world.getItemsAt(pos.x, pos.y);
  if (itemIds.length === 0) {
    ctx.log.add('Nothing to pick up here.', { category: 'loot', color: '#aaa', importance: 'minor' });
    return;
  }

  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;

  const itemId = itemIds[0];
  inv.items.push(itemId);
  ctx.world.positions.delete(itemId);
  const name = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.world.events.emit({
    entityId: ctx.activeEntityId,
    itemId,
    itemName: name,
    type: 'ItemPickedUp',
  });
}

function meetsRequirements(ctx: TurnContext, reqs: EquipRequirements | undefined): boolean {
  if (!reqs)
    return true;
  const attrs = ctx.world.fighters.get(ctx.activeEntityId)!.attributes;
  if (reqs.str != null && attrs.str < reqs.str)
    return false;
  if (reqs.dex != null && attrs.dex < reqs.dex)
    return false;
  if (reqs.int != null && attrs.int < reqs.int)
    return false;
  if (reqs.agi != null && attrs.agi < reqs.agi)
    return false;
  return true;
}

function unequipSlotToInventory(ctx: TurnContext, slot: EquipmentSlot): void {
  const equip = ctx.world.equipments.get(ctx.activeEntityId)!;
  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;
  const currentId = equip.slots[slot];
  if (currentId === null)
    return;
  equip.slots[slot] = null;
  inv.items.push(currentId);
  const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
  ctx.log.add(`You unequip ${currentName}.`, { category: 'loot', color: '#aaa' });
}

function activateItem(ctx: TurnContext, index: number): void {
  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;
  if (index < 0 || index >= inv.items.length)
    return;

  const itemId = inv.items[index];
  const equippable = ctx.world.equippables.get(itemId);

  if (equippable) {
    if (!meetsRequirements(ctx, equippable.requirements)) {
      const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
      ctx.log.add(`You don't meet the requirements to equip ${itemName}.`, { category: 'loot', color: '#f88' });
      return;
    }

    const slot = equippable.slot;
    const equip = ctx.world.equipments.get(ctx.activeEntityId)!;

    // Two-handed: equipping a 2H weapon also clears offHand
    if (slot === ES.MainHand && equippable.weaponStats?.twoHanded) {
      unequipSlotToInventory(ctx, ES.OffHand);
    }
    // Equipping offHand: clear a 2H main hand if present
    if (slot === ES.OffHand) {
      const mainId = equip.slots[ES.MainHand];
      if (mainId !== null) {
        const mainEq = ctx.world.equippables.get(mainId);
        if (mainEq?.weaponStats?.twoHanded) {
          unequipSlotToInventory(ctx, ES.MainHand);
        }
      }
    }

    const currentId = equip.slots[slot];
    if (currentId !== null) {
      inv.items.splice(index, 1, currentId);
      const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
      ctx.log.add(`You unequip ${currentName}.`, { category: 'loot', color: '#aaa' });
    }
    else {
      inv.items.splice(index, 1);
    }
    equip.slots[slot] = itemId;
    const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`You equip ${itemName}.`, { category: 'loot', color: '#0ff' });
    return;
  }

  const item = ctx.world.items.get(itemId);
  if (!item)
    return;

  const effect = item.effect;
  switch (effect.type) {
    case 'heal': {
      const fighter = ctx.world.fighters.get(ctx.activeEntityId);
      if (!fighter)
        return;
      const healed = Math.min(
        effect.amount,
        fighter.maxHp - fighter.hp,
      );
      fighter.hp += healed;
      const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
      ctx.log.add(`You drink the ${itemName}, healing ${healed} HP.`, { category: 'combat', color: '#0f0', importance: 'important' });
      break;
    }
  }

  inv.items.splice(index, 1);
  ctx.world.events.emit({
    effectType: effect.type,
    entityId: ctx.activeEntityId,
    itemId,
    type: 'ItemUsed',
  });
  ctx.world.destroyEntity(itemId);
}

function equipToSlot(ctx: TurnContext, itemIndex: number, slot: EquipmentSlot): void {
  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;
  if (itemIndex < 0 || itemIndex >= inv.items.length)
    return;

  const itemId = inv.items[itemIndex];
  const equippable = ctx.world.equippables.get(itemId);
  if (!equippable || equippable.slot !== slot) {
    ctx.log.add('That item cannot go in that slot.', { category: 'loot', color: '#aaa', importance: 'minor' });
    return;
  }

  if (!meetsRequirements(ctx, equippable.requirements)) {
    const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`You don't meet the requirements to equip ${itemName}.`, { category: 'loot', color: '#f88' });
    return;
  }

  const equip = ctx.world.equipments.get(ctx.activeEntityId)!;

  if (slot === ES.MainHand && equippable.weaponStats?.twoHanded) {
    unequipSlotToInventory(ctx, ES.OffHand);
  }
  if (slot === ES.OffHand) {
    const mainId = equip.slots[ES.MainHand];
    if (mainId !== null) {
      const mainEq = ctx.world.equippables.get(mainId);
      if (mainEq?.weaponStats?.twoHanded) {
        unequipSlotToInventory(ctx, ES.MainHand);
      }
    }
  }

  const currentId = equip.slots[slot];
  if (currentId !== null) {
    inv.items.splice(itemIndex, 1, currentId);
    const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
    ctx.log.add(`You unequip ${currentName}.`, { category: 'loot', color: '#aaa' });
  }
  else {
    inv.items.splice(itemIndex, 1);
  }
  equip.slots[slot] = itemId;
  const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.log.add(`You equip ${itemName}.`, { category: 'loot', color: '#0ff' });
}

function unequipToInventory(ctx: TurnContext, slot: EquipmentSlot): void {
  unequipSlotToInventory(ctx, slot);
}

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

function dropItem(ctx: TurnContext, itemIndex: number): void {
  const inv = ctx.world.inventories.get(ctx.activeEntityId)!;
  if (itemIndex < 0 || itemIndex >= inv.items.length)
    return;

  const itemId = inv.items[itemIndex];
  inv.items.splice(itemIndex, 1);
  const pos = ctx.world.positions.get(ctx.activeEntityId)!;
  ctx.world.positions.set(itemId, { x: pos.x, y: pos.y });
  const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.log.add(`You drop ${itemName}.`, { category: 'loot', color: '#aaa' });
}

function descend(ctx: TurnContext): void {
  const pos = ctx.world.positions.get(ctx.activeEntityId)!;
  const tile = ctx.map.tiles[pos.y][pos.x];
  if (tile.type !== TileType.StairsDown) {
    ctx.log.add('There are no stairs here.', { category: 'system', color: '#aaa', importance: 'minor' });
    return;
  }

  ctx.requestDescend();
}

/** Consume the pending player action — handles movement (with bump-attack), item use, equipment, and descend. */
export const playerActionSystem: System = {
  name: 'PlayerAction',
  run(ctx) {
    const action = ctx.pendingAction;
    if (!action)
      return;
    ctx.pendingAction = null;

    resetBlocksForTurn(ctx.world, ctx.activeEntityId);

    switch (action.type) {
      case 'move':
        movePlayer(ctx, action.dx, action.dy);
        break;
      case 'wait':
        break;
      case 'pickup':
        pickup(ctx);
        break;
      case 'useItem':
        activateItem(ctx, action.itemIndex);
        break;
      case 'descend':
        descend(ctx);
        break;
      case 'equipToSlot':
        equipToSlot(ctx, action.itemIndex, action.slot);
        break;
      case 'unequip':
        unequipToInventory(ctx, action.slot);
        break;
      case 'reorderInventory':
        reorderInventory(ctx, action.fromIndex, action.toIndex);
        break;
      case 'dropItem':
        dropItem(ctx, action.itemIndex);
        break;
    }
  },
};
