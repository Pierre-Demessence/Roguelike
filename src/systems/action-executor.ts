import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { EquipmentSlot, Equippable, EquipRequirements } from '@/components/equipment';
import type { Equipment, Inventory } from '@/components/inventory';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { WorldAction } from '@/types/actions';
import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';

import { bresenhamLine, hasLineOfSight } from '@pierre/ecs/modules/grid-based';

import { PositionDef } from '@/components';
import { canEquipToSlot, EquipmentSlot as ES, getEquippableSlots, isHandSlot } from '@/components/equipment';
import { DEFAULT_THROW_DICE, DEFAULT_THROW_SIDES } from '@/config/constants';
import { devToggles } from '@/dev/dev-mode';
import { computeCombatStats, killEntity, meleeAttack, resolveAttack } from '@/mechanics/combat';
import { attributeModifier, clampStat } from '@/mechanics/dice';
import { getEffectiveAttributes, getEffectiveMaxima } from '@/mechanics/effective-attributes';
import { hasRangedTag } from '@/mechanics/ranged';
import { computeThrowRange, resolveThrowLanding } from '@/mechanics/throw';
import { getCarryCapacity, getEncumbranceTier, getItemWeight, getTotalWeight, wouldExceedHardCeiling } from '@/mechanics/weight';

export type ActionResult
  = 'ok'
    | 'missing-component'
    | 'invalid'
    | 'blocked';

export interface ActionContext {
  entityId: EntityId;
  events: EventBus<GameEvent>;
  log: MessageLog;
  map: GameMap;
  world: World;
  requestDescend?: () => void;
}

function actorName(ctx: ActionContext): string {
  return ctx.world.renderables.get(ctx.entityId)?.name ?? '?';
}

function moveEntity(ctx: ActionContext, dx: number, dy: number): ActionResult {
  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const carried = getTotalWeight(ctx.world, ctx.entityId);
  const capacity = getCarryCapacity(ctx.world, ctx.entityId);
  const tier = getEncumbranceTier(carried, capacity);
  if (tier === 'overloaded') {
    ctx.log.add('You are too overloaded to move!', { category: 'status', color: '#f44', importance: 'important' });
    return 'invalid';
  }

  const nx = pos.x + dx;
  const ny = pos.y + dy;

  if (ctx.map.isBlocked(nx, ny))
    return 'blocked';

  const blockerId = ctx.world.getBlockingAt(nx, ny);
  if (blockerId !== undefined) {
    const fighter = ctx.world.fighters.get(ctx.entityId);
    if (!fighter)
      return 'missing-component';
    const atkStats = computeCombatStats(ctx.world, ctx.entityId);
    const defStats = computeCombatStats(ctx.world, blockerId);
    meleeAttack(ctx.world, ctx.events, ctx.entityId, blockerId, atkStats, defStats);
    return 'ok';
  }

  const fromX = pos.x;
  const fromY = pos.y;
  ctx.world.move(PositionDef, ctx.entityId, { x: nx, y: ny });
  ctx.events.emit({
    entityId: ctx.entityId,
    fromX,
    fromY,
    toX: nx,
    toY: ny,
    type: 'EntityMoved',
  });
  return 'ok';
}

function pickup(ctx: ActionContext, targetId?: EntityId): ActionResult {
  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const goldId = ctx.world.getGoldAt(pos.x, pos.y);
  if (goldId !== undefined && (targetId == null || targetId === goldId)) {
    const fighter = ctx.world.fighters.get(ctx.entityId);
    if (!fighter)
      return 'missing-component';
    const drop = ctx.world.goldDrops.get(goldId)!;
    fighter.gold += drop.amount;
    ctx.world.destroyEntity(goldId);
    ctx.events.emit({
      amount: drop.amount,
      entityId: ctx.entityId,
      goldId,
      totalGold: fighter.gold,
      type: 'GoldPickedUp',
    });
    return 'ok';
  }

  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';

  const itemIds = ctx.world.getItemsAt(pos.x, pos.y);
  if (itemIds.length === 0) {
    ctx.log.add(`${actorName(ctx)} finds nothing to pick up.`, { category: 'loot', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  const itemId = targetId != null ? (itemIds.includes(targetId) ? targetId : itemIds[0]) : itemIds[0];
  const carried = getTotalWeight(ctx.world, ctx.entityId);
  const capacity = getCarryCapacity(ctx.world, ctx.entityId);
  const itemWeight = getItemWeight(ctx.world, itemId);

  if (wouldExceedHardCeiling(carried, itemWeight, capacity)) {
    const name = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`You can't pick up the ${name}. Too heavy!`, { category: 'loot', color: '#f88', importance: 'normal' });
    return 'invalid';
  }

  inv.items.push(itemId);
  ctx.world.positions.delete(itemId);
  const name = ctx.world.renderables.get(itemId)?.name ?? '?';

  const newCarried = carried + itemWeight;
  const tier = getEncumbranceTier(newCarried, capacity);
  if (tier === 'burdened') {
    ctx.log.add('You are burdened.', { category: 'status', color: '#ff8', importance: 'normal' });
  }
  else if (tier === 'strained') {
    ctx.log.add('You are strained by the weight!', { category: 'status', color: '#f84', importance: 'important' });
  }
  else if (tier === 'overloaded') {
    ctx.log.add(`${actorName(ctx)} is overloaded and cannot move!`, { category: 'status', color: '#f44', importance: 'critical' });
  }

  ctx.events.emit({
    entityId: ctx.entityId,
    itemId,
    itemName: name,
    type: 'ItemPickedUp',
  });
  return 'ok';
}

function meetsRequirements(ctx: ActionContext, reqs: EquipRequirements | undefined): boolean {
  if (!reqs)
    return true;
  const fighter = ctx.world.fighters.get(ctx.entityId);
  if (!fighter)
    return false;
  const attrs = getEffectiveAttributes(ctx.world, ctx.entityId);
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

function preserveMissingResource(current: number, oldMax: number, newMax: number): number {
  if (newMax <= 0)
    return 0;
  const missing = Math.max(0, oldMax - current);
  return Math.min(newMax, Math.max(0, newMax - missing));
}

function currentMaxima(ctx: ActionContext): { maxHp: number; maxMp: number } | null {
  if (!ctx.world.fighters.has(ctx.entityId))
    return null;
  return getEffectiveMaxima(ctx.world, ctx.entityId);
}

function preserveMissingPools(ctx: ActionContext, before: { maxHp: number; maxMp: number } | null): void {
  if (!before)
    return;
  const fighter = ctx.world.fighters.get(ctx.entityId);
  if (!fighter)
    return;
  const after = getEffectiveMaxima(ctx.world, ctx.entityId);
  fighter.hp = preserveMissingResource(fighter.hp, before.maxHp, after.maxHp);
  fighter.mp = preserveMissingResource(fighter.mp, before.maxMp, after.maxMp);
}

function unequipSlotToInventory(ctx: ActionContext, slot: EquipmentSlot, adjustPools = true): ActionResult {
  const equip = ctx.world.equipments.get(ctx.entityId);
  if (!equip)
    return 'missing-component';
  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';

  const currentId = equip.slots[slot];
  if (currentId === null)
    return 'ok';

  const before = adjustPools ? currentMaxima(ctx) : null;
  equip.slots[slot] = null;
  inv.items.push(currentId);
  preserveMissingPools(ctx, before);
  const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
  ctx.log.add(`${actorName(ctx)} unequips ${currentName}.`, { category: 'loot', color: '#aaa' });
  return 'ok';
}

interface EquipSlotArgs {
  ctx: ActionContext;
  equip: Equipment;
  equippable: Equippable;
  inv: Inventory;
  itemId: EntityId;
  itemIndex: number;
  slot: EquipmentSlot;
}

function chooseDefaultEquipSlot(equip: Equipment, equippable: Equippable): EquipmentSlot {
  const slots = getEquippableSlots(equippable);
  const preferredSlot = slots.includes(equippable.slot) ? equippable.slot : slots[0]!;
  if (slots.length === 1)
    return preferredSlot;
  if (equip.slots[preferredSlot] === null)
    return preferredSlot;
  return slots.find(slot => equip.slots[slot] === null) ?? preferredSlot;
}

function unequipTwoHandedMainHandForHandEquip(ctx: ActionContext, equip: Equipment, slot: EquipmentSlot): void {
  if (!isHandSlot(slot))
    return;
  const mainId = equip.slots[ES.MainHand];
  if (mainId === null)
    return;
  const mainEq = ctx.world.equippables.get(mainId);
  if (mainEq?.weaponStats?.twoHanded)
    unequipSlotToInventory(ctx, ES.MainHand, false);
}

function clearDuplicateHandReference(equip: Equipment, itemId: EntityId, targetSlot: EquipmentSlot): void {
  if (!isHandSlot(targetSlot))
    return;
  // Corrupt or legacy states can point both hand slots at one item.
  // Clear the stale reference so equipment remains single-owner.
  for (const slot of [ES.MainHand, ES.OffHand]) {
    if (slot !== targetSlot && equip.slots[slot] === itemId)
      equip.slots[slot] = null;
  }
}

function performSlotEquip({ ctx, equip, equippable, inv, itemId, itemIndex, slot }: EquipSlotArgs): ActionResult {
  const before = currentMaxima(ctx);
  unequipTwoHandedMainHandForHandEquip(ctx, equip, slot);
  if (slot === ES.MainHand && equippable.weaponStats?.twoHanded) {
    unequipSlotToInventory(ctx, ES.OffHand, false);
  }
  clearDuplicateHandReference(equip, itemId, slot);

  const currentId = equip.slots[slot];
  if (currentId !== null) {
    inv.items.splice(itemIndex, 1, currentId);
    const currentName = ctx.world.renderables.get(currentId)?.name ?? '?';
    ctx.log.add(`${actorName(ctx)} unequips ${currentName}.`, { category: 'loot', color: '#aaa' });
  }
  else {
    inv.items.splice(itemIndex, 1);
  }
  equip.slots[slot] = itemId;
  preserveMissingPools(ctx, before);
  const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.log.add(`${actorName(ctx)} equips ${itemName}.`, { category: 'loot', color: '#0ff' });
  return 'ok';
}

function activateItem(ctx: ActionContext, index: number): ActionResult {
  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';
  if (index < 0 || index >= inv.items.length)
    return 'invalid';

  const itemId = inv.items[index];
  const equippable = ctx.world.equippables.get(itemId);

  if (equippable) {
    const equip = ctx.world.equipments.get(ctx.entityId);
    if (!equip)
      return 'missing-component';

    if (!meetsRequirements(ctx, equippable.requirements)) {
      const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
      ctx.log.add(`${actorName(ctx)} doesn't meet the requirements to equip ${itemName}.`, { category: 'loot', color: '#f88' });
      return 'invalid';
    }

    return performSlotEquip({ ctx, equip, equippable, inv, itemId, itemIndex: index, slot: chooseDefaultEquipSlot(equip, equippable) });
  }

  const item = ctx.world.itemEffects.get(itemId);
  if (!item) {
    const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`${actorName(ctx)} can't use the ${itemName}.`, { category: 'loot', color: '#888' });
    return 'invalid';
  }

  const effect = item.effect;
  switch (effect.type) {
    case 'heal': {
      const fighter = ctx.world.fighters.get(ctx.entityId);
      if (!fighter)
        return 'missing-component';
      const healed = Math.min(effect.amount, fighter.maxHp - fighter.hp);
      fighter.hp += healed;
      const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
      ctx.log.add(`${actorName(ctx)} drinks the ${itemName}, healing ${healed} HP.`, { category: 'combat', color: '#0f0', importance: 'important' });
      break;
    }
  }

  inv.items.splice(index, 1);
  ctx.events.emit({
    effectType: effect.type,
    entityId: ctx.entityId,
    itemId,
    type: 'ItemUsed',
  });
  ctx.world.destroyEntity(itemId);
  return 'ok';
}

function equipToSlot(ctx: ActionContext, itemIndex: number, slot: EquipmentSlot): ActionResult {
  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';
  if (itemIndex < 0 || itemIndex >= inv.items.length)
    return 'invalid';

  const equip = ctx.world.equipments.get(ctx.entityId);
  if (!equip)
    return 'missing-component';

  const itemId = inv.items[itemIndex];
  const equippable = ctx.world.equippables.get(itemId);
  if (!equippable || !canEquipToSlot(equippable, slot)) {
    ctx.log.add('That item cannot go in that slot.', { category: 'loot', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  if (!meetsRequirements(ctx, equippable.requirements)) {
    const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
    ctx.log.add(`${actorName(ctx)} doesn't meet the requirements to equip ${itemName}.`, { category: 'loot', color: '#f88' });
    return 'invalid';
  }

  return performSlotEquip({ ctx, equip, equippable, inv, itemId, itemIndex, slot });
}

function moveEquipment(ctx: ActionContext, fromSlot: EquipmentSlot, toSlot: EquipmentSlot): ActionResult {
  if (fromSlot === toSlot)
    return 'ok';

  const equip = ctx.world.equipments.get(ctx.entityId);
  if (!equip)
    return 'missing-component';

  const sourceId = equip.slots[fromSlot];
  if (sourceId === null)
    return 'invalid';
  const sourceEquippable = ctx.world.equippables.get(sourceId);
  if (!sourceEquippable || !canEquipToSlot(sourceEquippable, toSlot)) {
    ctx.log.add('That item cannot go in that slot.', { category: 'loot', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  const targetId = equip.slots[toSlot];
  if (targetId !== null) {
    const targetEquippable = ctx.world.equippables.get(targetId);
    if (!targetEquippable || !canEquipToSlot(targetEquippable, fromSlot)) {
      ctx.log.add('Those items cannot be swapped.', { category: 'loot', color: '#aaa', importance: 'minor' });
      return 'invalid';
    }
  }

  equip.slots[fromSlot] = targetId;
  equip.slots[toSlot] = sourceId;

  const sourceName = ctx.world.renderables.get(sourceId)?.name ?? '?';
  if (targetId !== null) {
    const targetName = ctx.world.renderables.get(targetId)?.name ?? '?';
    ctx.log.add(`${actorName(ctx)} swaps ${sourceName} with ${targetName}.`, { category: 'loot', color: '#0ff' });
  }
  else {
    ctx.log.add(`${actorName(ctx)} moves ${sourceName}.`, { category: 'loot', color: '#0ff' });
  }

  return 'ok';
}

function dropItem(ctx: ActionContext, itemIndex: number): ActionResult {
  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';
  if (itemIndex < 0 || itemIndex >= inv.items.length)
    return 'invalid';

  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const itemId = inv.items[itemIndex];
  inv.items.splice(itemIndex, 1);
  ctx.world.positions.set(itemId, { x: pos.x, y: pos.y });
  const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
  ctx.log.add(`${actorName(ctx)} drops ${itemName}.`, { category: 'loot', color: '#aaa' });
  return 'ok';
}

function descend(ctx: ActionContext): ActionResult {
  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const tile = ctx.map.tiles[pos.y][pos.x];
  if (tile.tileId !== ('stairs_down' as import('@/types/tile').TileId)) {
    ctx.log.add('There are no stairs here.', { category: 'system', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  if (!ctx.requestDescend)
    return 'invalid';
  ctx.requestDescend();
  return 'ok';
}

function throwItem(ctx: ActionContext, itemIndex: number, targetX: number, targetY: number): ActionResult {
  const inv = ctx.world.inventories.get(ctx.entityId);
  if (!inv)
    return 'missing-component';
  if (itemIndex < 0 || itemIndex >= inv.items.length)
    return 'invalid';

  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const fighter = ctx.world.fighters.get(ctx.entityId);
  if (!fighter)
    return 'missing-component';

  const strMod = attributeModifier(clampStat(fighter.attributes.str));
  const dexMod = attributeModifier(clampStat(fighter.attributes.dex));
  const maxRange = computeThrowRange(strMod);
  const distance = Math.max(Math.abs(targetX - pos.x), Math.abs(targetY - pos.y));

  if (distance < 1) {
    ctx.log.add('Use "Drop" to place items at your feet.', { category: 'system', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  if (distance > maxRange) {
    ctx.log.add('Too far to throw.', { category: 'system', color: '#f88' });
    return 'invalid';
  }

  if (!hasLineOfSight(ctx.map, pos.x, pos.y, targetX, targetY)) {
    ctx.log.add('No line of sight.', { category: 'system', color: '#f88' });
    return 'invalid';
  }

  const itemId = inv.items[itemIndex]!;
  const itemName = ctx.world.renderables.get(itemId)?.name ?? '?';
  const trajectory = bresenhamLine(pos.x, pos.y, targetX, targetY);

  const landing = resolveThrowLanding(
    trajectory,
    distance,
    maxRange,
    dexMod,
    (x, y) => ctx.map.isBlocked(x, y),
  );

  // Remove from inventory
  inv.items.splice(itemIndex, 1);

  // Emit throw event before combat resolution so log order is: "Threw X" → "hits Y"
  ctx.events.emit({
    accurate: landing.accurate,
    itemId,
    itemName,
    landingX: landing.x,
    landingY: landing.y,
    targetX,
    targetY,
    throwerId: ctx.entityId,
    type: 'ItemThrown',
  });

  const throwSuffix = landing.accurate ? '' : ' (it veered off course!)';
  ctx.log.add(`Threw ${itemName}.${throwSuffix}`, { category: 'combat', color: '#ff8' });

  // Check for entity at landing tile
  const targetEntityId = ctx.world.getBlockingAt(landing.x, landing.y);
  let hitEntity = false;

  if (targetEntityId !== undefined && ctx.world.fighters.get(targetEntityId)) {
    // Resolve throw combat
    const attackerStats = computeCombatStats(ctx.world, ctx.entityId);
    const defenderStats = computeCombatStats(ctx.world, targetEntityId);

    // Build throw weapon stats: use item's weaponStats if available, else default
    const equippable = ctx.world.equippables.get(itemId);
    const throwWeapon = equippable?.weaponStats
      ? { ...equippable.weaponStats }
      : {
          accuracyBonus: 0,
          armorPenFlat: 0,
          armorPenPercent: 0,
          baseCritChance: 0,
          blockBypass: 0,
          critMultiplier: 2,
          damageBonus: 0,
          damageDice: DEFAULT_THROW_DICE,
          damageSides: DEFAULT_THROW_SIDES,
          twoHanded: false,
        };

    const throwStats: typeof attackerStats = {
      ...attackerStats,
      isDualWielding: false,
      offHandWeapon: null,
      weapon: throwWeapon,
    };

    const defFighter = ctx.world.fighters.get(targetEntityId)!;
    const result = resolveAttack(throwStats, defenderStats, defFighter.blocksRemaining);
    const defName = ctx.world.renderables.get(targetEntityId)?.name ?? '?';
    const isPlayer = ctx.world.players.has(ctx.entityId);

    if (!result.hit) {
      ctx.events.emit({
        attackerId: ctx.entityId,
        attackerName: actorName(ctx),
        defenderId: targetEntityId,
        defenderName: defName,
        hitChance: result.hitChance,
        isPlayerAttacker: isPlayer,
        type: 'AttackMissed',
        weaponName: itemName,
      });
    }
    else {
      hitEntity = true;
      if (result.blocked)
        defFighter.blocksRemaining--;
      // Dev god-mode: clamp incoming damage on the player to zero.
      const damage = (import.meta.env.DEV && devToggles.godMode.value && ctx.world.players.has(targetEntityId))
        ? 0
        : result.damage;
      defFighter.hp -= damage;

      ctx.events.emit({
        amount: damage,
        attackerId: ctx.entityId,
        attackerName: actorName(ctx),
        blockBypassed: result.blockBypassed,
        blocked: result.blocked,
        blockReduction: result.blockReduction,
        critMultiplier: result.critMultiplier,
        defenderName: defName,
        effectiveArmor: result.effectiveArmor,
        entityId: targetEntityId,
        hitChance: result.hitChance,
        isCrit: result.isCrit,
        isPlayerAttacker: isPlayer,
        negatedBy: result.negatedBy,
        newHp: defFighter.hp,
        preCritDamage: result.preCritDamage,
        rawDamage: result.rawDamage,
        totalArmor: result.totalArmor,
        type: 'DamageTaken',
        weaponName: itemName,
      });

      // Check death BEFORE potion — impact damage can kill even if potion would heal
      if (defFighter.hp <= 0 && !ctx.world.dead.has(targetEntityId)) {
        killEntity(ctx.world, ctx.events, targetEntityId, ctx.entityId);
      }

      // Apply potion effect on hit (only if target survived impact)
      const usable = ctx.world.itemEffects.get(itemId);
      if (usable && !ctx.world.dead.has(targetEntityId)) {
        const effect = usable.effect;
        if (effect.type === 'heal') {
          const healed = Math.min(effect.amount, defFighter.maxHp - defFighter.hp);
          defFighter.hp += healed;
          ctx.log.add(`The ${itemName} heals ${defName} for ${healed} HP!`, { category: 'combat', color: '#0f0' });
        }
        ctx.world.destroyEntity(itemId);
        hitEntity = true;
      }
      else if (usable) {
        // Target died from impact — destroy the potion anyway
        ctx.world.destroyEntity(itemId);
        hitEntity = true;
      }
    }
  }

  // Place item at landing tile (unless destroyed by potion effect)
  if (!hitEntity || ctx.world.renderables.has(itemId)) {
    ctx.world.positions.set(itemId, { x: landing.x, y: landing.y });
  }

  return 'ok';
}

function rangedAttack(ctx: ActionContext, weaponSlot: EquipmentSlot, targetX: number, targetY: number): ActionResult {
  const equipment = ctx.world.equipments.get(ctx.entityId);
  if (!equipment)
    return 'missing-component';

  const weaponItemId = equipment.slots[weaponSlot];
  if (weaponItemId === null || weaponItemId === undefined)
    return 'invalid';

  const weaponEquippable = ctx.world.equippables.get(weaponItemId);
  const weaponStats = weaponEquippable?.weaponStats;
  if (!weaponStats)
    return 'invalid';

  const weaponRenderable = ctx.world.renderables.get(weaponItemId);
  if (!hasRangedTag(weaponRenderable?.spriteTags)) {
    ctx.log.add('That weapon cannot fire.', { category: 'system', color: '#f88' });
    return 'invalid';
  }

  const pos = ctx.world.positions.get(ctx.entityId);
  if (!pos)
    return 'missing-component';

  const fighter = ctx.world.fighters.get(ctx.entityId);
  if (!fighter)
    return 'missing-component';

  const distance = Math.max(Math.abs(targetX - pos.x), Math.abs(targetY - pos.y));
  if (distance < 1) {
    ctx.log.add('You cannot fire at your own tile.', { category: 'system', color: '#aaa', importance: 'minor' });
    return 'invalid';
  }

  const maxRange = weaponStats.range ?? 1;
  if (distance > maxRange) {
    ctx.log.add('Out of range.', { category: 'system', color: '#f88' });
    return 'invalid';
  }

  if (!hasLineOfSight(ctx.map, pos.x, pos.y, targetX, targetY)) {
    ctx.log.add('No line of sight.', { category: 'system', color: '#f88' });
    return 'invalid';
  }

  // Strict friendly fire: trajectory hits the FIRST blocking entity along the line.
  // Walk the Bresenham line skipping the origin; first fighter found takes the shot.
  const trajectory = bresenhamLine(pos.x, pos.y, targetX, targetY);
  let hitId: EntityId | undefined;
  let hitX = targetX;
  let hitY = targetY;
  for (let i = 1; i < trajectory.length; i++) {
    const p = trajectory[i]!;
    const blockerId = ctx.world.getBlockingAt(p.x, p.y);
    if (blockerId !== undefined && ctx.world.fighters.get(blockerId)) {
      hitId = blockerId;
      hitX = p.x;
      hitY = p.y;
      break;
    }
  }

  const weaponName = weaponRenderable?.name ?? 'weapon';
  const isPlayer = ctx.world.players.has(ctx.entityId);

  // Apply distance accuracy falloff as a flat malus to the attacker's accuracy stat
  // (DEX-driven via the same shape as throw accuracy, baked into the weapon's accuracyBonus path).
  const falloffPerTile = weaponStats.accuracyFalloffPerTile ?? 0;

  ctx.events.emit({
    accurate: hitId !== undefined,
    itemId: weaponItemId,
    itemName: weaponName,
    landingX: hitX,
    landingY: hitY,
    targetX,
    targetY,
    throwerId: ctx.entityId,
    type: 'ItemThrown',
  });
  ctx.log.add(`Fired ${weaponName}.`, { category: 'combat', color: '#ff8' });

  if (hitId === undefined) {
    // Shot into open space — no hit.
    return 'ok';
  }

  // Resolve combat. Reuse the attacker's normal stats (STR damage) but override
  // the weapon's accuracyBonus to bake in the distance falloff so resolveAttack
  // sees the right accuracy without needing a new field.
  const attackerStats = computeCombatStats(ctx.world, ctx.entityId);
  const adjustedWeapon = {
    ...weaponStats,
    accuracyBonus: weaponStats.accuracyBonus - distance * falloffPerTile,
  };
  const rangedStats: typeof attackerStats = {
    ...attackerStats,
    isDualWielding: false,
    offHandWeapon: null,
    weapon: adjustedWeapon,
  };

  const defenderStats = computeCombatStats(ctx.world, hitId);
  const defFighter = ctx.world.fighters.get(hitId)!;
  const defName = ctx.world.renderables.get(hitId)?.name ?? '?';
  const result = resolveAttack(rangedStats, defenderStats, defFighter.blocksRemaining);

  if (!result.hit) {
    ctx.events.emit({
      attackerId: ctx.entityId,
      attackerName: actorName(ctx),
      defenderId: hitId,
      defenderName: defName,
      hitChance: result.hitChance,
      isPlayerAttacker: isPlayer,
      type: 'AttackMissed',
      weaponName,
    });
    return 'ok';
  }

  if (result.blocked)
    defFighter.blocksRemaining--;

  const damage = (import.meta.env.DEV && devToggles.godMode.value && ctx.world.players.has(hitId))
    ? 0
    : result.damage;
  defFighter.hp -= damage;

  ctx.events.emit({
    amount: damage,
    attackerId: ctx.entityId,
    attackerName: actorName(ctx),
    blockBypassed: result.blockBypassed,
    blocked: result.blocked,
    blockReduction: result.blockReduction,
    critMultiplier: result.critMultiplier,
    defenderName: defName,
    effectiveArmor: result.effectiveArmor,
    entityId: hitId,
    hitChance: result.hitChance,
    isCrit: result.isCrit,
    isPlayerAttacker: isPlayer,
    negatedBy: result.negatedBy,
    newHp: defFighter.hp,
    preCritDamage: result.preCritDamage,
    rawDamage: result.rawDamage,
    totalArmor: result.totalArmor,
    type: 'DamageTaken',
    weaponName,
  });

  if (defFighter.hp <= 0 && !ctx.world.dead.has(hitId)) {
    killEntity(ctx.world, ctx.events, hitId, ctx.entityId);
  }

  return 'ok';
}

export function executeWorldAction(ctx: ActionContext, action: WorldAction): ActionResult {
  switch (action.type) {
    case 'move':
      return moveEntity(ctx, action.dx, action.dy);
    case 'wait':
      return 'ok';
    case 'pickup':
      return pickup(ctx, action.targetId);
    case 'useItem':
      return activateItem(ctx, action.itemIndex);
    case 'descend':
      return descend(ctx);
    case 'equipToSlot':
      return equipToSlot(ctx, action.itemIndex, action.slot);
    case 'moveEquipment':
      return moveEquipment(ctx, action.fromSlot, action.toSlot);
    case 'unequip':
      return unequipSlotToInventory(ctx, action.slot);
    case 'dropItem':
      return dropItem(ctx, action.itemIndex);
    case 'throwItem':
      return throwItem(ctx, action.itemIndex, action.targetX, action.targetY);
    case 'rangedAttack':
      return rangedAttack(ctx, action.weaponSlot, action.targetX, action.targetY);
  }
}
