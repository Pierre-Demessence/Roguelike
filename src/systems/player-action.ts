import { TileType, type System, type TurnContext } from '@/types';
import { meleeAttack, computeCombatStats } from '@/mechanics/combat';

function movePlayer(ctx: TurnContext, dx: number, dy: number): void {
  const pos = ctx.world.positions.get(ctx.playerId)!;
  const nx = pos.x + dx;
  const ny = pos.y + dy;

  if (ctx.map.isBlocked(nx, ny)) return;

  const blockerId = ctx.world.getBlockingAt(nx, ny);
  if (blockerId !== undefined) {
    const atkStats = computeCombatStats(ctx.world, ctx.playerId);
    const defStats = computeCombatStats(ctx.world, blockerId);
    meleeAttack(ctx.world, ctx.playerId, blockerId, atkStats, defStats);
    return;
  }

  const fromX = pos.x;
  const fromY = pos.y;
  pos.x = nx;
  pos.y = ny;
  ctx.world.events.emit({
    type: 'EntityMoved', entityId: ctx.playerId,
    fromX, fromY, toX: nx, toY: ny,
  });
}

function pickup(ctx: TurnContext): void {
  const pos = ctx.world.positions.get(ctx.playerId)!;
  const itemIds = ctx.world.getItemsAt(pos.x, pos.y);
  if (itemIds.length === 0) {
    ctx.log.add('Nothing to pick up here.', '#aaa');
    return;
  }

  const inv = ctx.world.inventories.get(ctx.playerId)!;
  if (inv.items.length >= 9) {
    ctx.log.add('Inventory is full!', '#fa0');
    return;
  }

  const itemId = itemIds[0];
  inv.items.push(itemId);
  ctx.world.positions.delete(itemId);
  const name = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.log.add(`Picked up ${name}.`, '#0ff');
  ctx.world.events.emit({
    type: 'ItemPickedUp', entityId: ctx.playerId, itemId, itemName: name,
  });
}

function useItem(ctx: TurnContext, index: number): void {
  const inv = ctx.world.inventories.get(ctx.playerId)!;
  if (index < 0 || index >= inv.items.length) return;

  const itemId = inv.items[index];
  const equippable = ctx.world.equippables.get(itemId);

  if (equippable) {
    const slot = equippable.slot;
    const equip = ctx.world.equipments.get(ctx.playerId)!;
    const currentId = equip.slots[slot];
    if (currentId !== null) {
      inv.items.splice(index, 1, currentId);
      const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
      ctx.log.add(`You unequip ${currentName}.`, '#aaa');
    } else {
      inv.items.splice(index, 1);
    }
    equip.slots[slot] = itemId;
    const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`You equip ${itemName}.`, '#0ff');
    return;
  }

  const item = ctx.world.items.get(itemId);
  if (!item) return;

  const effect = item.effect;
  switch (effect.type) {
    case 'heal': {
      const fighter = ctx.world.fighters.get(ctx.playerId);
      if (!fighter) return;
      const healed = Math.min(
        effect.amount,
        fighter.maxHp - fighter.hp,
      );
      if (healed <= 0) {
        ctx.log.add('You are already at full health.', '#aaa');
        return;
      }
      fighter.hp += healed;
      const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
      ctx.log.add(`You drink the ${itemName}, healing ${healed} HP.`, '#0f0');
      break;
    }
  }

  inv.items.splice(index, 1);
  ctx.world.events.emit({
    type: 'ItemUsed', entityId: ctx.playerId, itemId, effectType: effect.type,
  });
  ctx.world.destroyEntity(itemId);
}

function descend(ctx: TurnContext): void {
  const pos = ctx.world.positions.get(ctx.playerId)!;
  const tile = ctx.map.tiles[pos.y][pos.x];
  if (tile.type !== TileType.StairsDown) {
    ctx.log.add('There are no stairs here.', '#aaa');
    return;
  }

  ctx.requestDescend();
}

export const playerActionSystem: System = {
  name: 'PlayerAction',
  run(ctx) {
    const action = ctx.pendingAction;
    if (!action) return;
    ctx.pendingAction = null;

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
        useItem(ctx, action.itemIndex);
        break;
      case 'descend':
        descend(ctx);
        break;
    }
  },
};
