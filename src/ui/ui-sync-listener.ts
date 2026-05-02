import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameEvent } from '@/types/events';
import type { MessageLog } from '@/ui/message-log';
import type { EntityStatus, EquipmentSlotInfo, InventoryItemInfo, PlayerStatus } from '@/ui/store';

import { EquipmentSlot, getEquippableSlots } from '@/components';
import { DEFAULT_TIME_CONFIG } from '@/config/time';
import { getGameClass, getRace } from '@/content/registry';
import { formatGameTime } from '@/game/game-time';
import { computeCombatStats } from '@/mechanics/combat';
import { getEffectiveAttributes, getEffectiveMaxima } from '@/mechanics/effective-attributes';
import { D } from '@/mechanics/power/difficulty';
import { computeFloorRealizedPower, getCalibratedD0, pEquippableFromEntity, pFighterFromEntity } from '@/mechanics/power/entity-p';
import { breakdownFighterFromEntity } from '@/mechanics/power/p-breakdown';
import { xpRequiredForNextLevel } from '@/mechanics/progression';
import { getCarryCapacity, getEncumbranceTier, getTotalWeight } from '@/mechanics/weight';
import { logMessages, playerStatus, powerBudget } from '@/ui/store';

export function computeEntityStatus(world: World, entityId: EntityId): EntityStatus | null {
  const r = world.renderables.get(entityId);
  const fighter = world.fighters.get(entityId);
  if (!r || !fighter)
    return null;

  const stats = computeCombatStats(world, entityId);
  const attrs = getEffectiveAttributes(world, entityId);
  const maxima = getEffectiveMaxima(world, entityId);
  const weapon = stats.weapon;
  const strMod = stats.strMod;
  const totalDmgBonus = strMod + weapon.damageBonus;
  const maxBlocksPerTurn = stats.shields.reduce((total, shield) => total + shield.maxBlocksPerTurn, 0);

  const raceName = getRace(fighter.raceId).name;
  const className = fighter.classId ? getGameClass(fighter.classId).name : '';

  const equip = world.equipments.get(entityId);
  let equipment: PlayerStatus['equipment'] | undefined;
  if (equip) {
    const slotInfo = (slot: string): EquipmentSlotInfo => {
      const itemId = equip.slots[slot as keyof typeof equip.slots] ?? null;
      if (itemId === null)
        return { name: null, entityId: null, fgColor: null, glyph: null };
      const ir = world.renderables.get(itemId);
      const eqp = world.equippables.get(itemId);
      const item = world.itemEffects.get(itemId);
      return {
        name: ir?.name ?? null,
        armorStats: eqp?.armorStats,
        enchantmentIds: eqp?.enchantmentIds,
        enhancement: eqp?.enhancement,
        entityId: itemId,
        equippableSlots: eqp ? getEquippableSlots(eqp) : [],
        fgColor: ir?.fgColor ?? null,
        glyph: ir?.glyph ?? null,
        itemEffect: item?.effect,
        materialId: ir?.materialId,
        power: import.meta.env.DEV ? pEquippableFromEntity(world, itemId) : undefined,
        requirements: eqp?.requirements,
        shieldStats: eqp?.shieldStats,
        spriteKey: ir?.spriteKey,
        spriteTags: ir?.spriteTags,
        weaponStats: eqp?.weaponStats,
        weight: world.itemInfos.get(itemId)?.weight,
      };
    };
    equipment = {
      amulet: slotInfo(EquipmentSlot.Amulet),
      body: slotInfo(EquipmentSlot.Body),
      cloak: slotInfo(EquipmentSlot.Cloak),
      feet: slotInfo(EquipmentSlot.Feet),
      hands: slotInfo(EquipmentSlot.Hands),
      head: slotInfo(EquipmentSlot.Head),
      mainHand: slotInfo(EquipmentSlot.MainHand),
      offHand: slotInfo(EquipmentSlot.OffHand),
      ring1: slotInfo(EquipmentSlot.Ring1),
      ring2: slotInfo(EquipmentSlot.Ring2),
    };
  }

  return {
    name: r.name,
    accuracy: stats.accuracy,
    agi: attrs.agi,
    armorPenFlat: weapon.armorPenFlat,
    armorPenPercent: weapon.armorPenPercent,
    blockBypass: weapon.blockBypass,
    blockChance: stats.shield?.blockChance ?? 0,
    blockValue: stats.shield?.blockValue ?? 0,
    className,
    con: attrs.con,
    critChance: stats.critChance,
    critMultiplier: weapon.critMultiplier,
    damageBonus: totalDmgBonus,
    damageDice: weapon.damageDice,
    damageSides: weapon.damageSides,
    dex: attrs.dex,
    equipment,
    evasion: stats.evasion,
    fgColor: r.fgColor,
    glyph: r.glyph,
    hp: fighter.hp,
    hpRegen: stats.hpRegen,
    int: attrs.int,
    lck: attrs.lck,
    level: fighter.level,
    materialId: r.materialId,
    maxBlocksPerTurn,
    maxHp: maxima.maxHp,
    maxMp: maxima.maxMp,
    mp: fighter.mp,
    mpRegen: stats.mpRegen,
    per: attrs.per,
    power: import.meta.env.DEV ? pFighterFromEntity(world, entityId) : undefined,
    powerBreakdown: import.meta.env.DEV ? breakdownFighterFromEntity(world, entityId).rows : undefined,
    raceName,
    spriteKey: r.spriteKey,
    spriteTags: r.spriteTags,
    str: attrs.str,
    totalArmor: stats.totalArmor,
    wil: attrs.wil,
    xp: fighter.xp,
    xpToNextLevel: xpRequiredForNextLevel(fighter.level),
  };
}

const EMPTY_SLOT: EquipmentSlotInfo = { name: null, entityId: null, fgColor: null, glyph: null };

export interface BuildPlayerStatusOpts {
  characterName: string;
  dungeonLevel: number;
  gameSeconds: number;
  turnNumber: number;
}

export function buildPlayerStatus(world: World, playerId: EntityId, opts: BuildPlayerStatusOpts): PlayerStatus | null {
  const base = computeEntityStatus(world, playerId);
  if (!base)
    return null;

  const inv = world.inventories.get(playerId);
  const inventoryItems: InventoryItemInfo[] = (inv?.items ?? []).map((itemId) => {
    const r = world.renderables.get(itemId);
    const eq = world.equippables.get(itemId);
    const item = world.itemEffects.get(itemId);
    const info = world.itemInfos.get(itemId);
    return {
      name: r?.name ?? '?',
      armorStats: eq?.armorStats,
      enchantmentIds: eq?.enchantmentIds,
      enhancement: eq?.enhancement,
      entityId: itemId,
      equippableSlot: eq?.slot ?? null,
      equippableSlots: eq ? getEquippableSlots(eq) : [],
      fgColor: r?.fgColor ?? '#fff',
      glyph: r?.glyph ?? '?',
      itemEffect: item?.effect,
      materialId: r?.materialId,
      power: import.meta.env.DEV ? pEquippableFromEntity(world, itemId) : undefined,
      requirements: eq?.requirements,
      shieldStats: eq?.shieldStats,
      spriteKey: r?.spriteKey,
      spriteTags: r?.spriteTags,
      weaponStats: eq?.weaponStats,
      weight: info?.weight ?? 0,
    };
  });

  const carriedWeight = getTotalWeight(world, playerId);
  const carryCapacity = getCarryCapacity(world, playerId);
  const encumbranceTier = getEncumbranceTier(carriedWeight, carryCapacity);

  return {
    ...base,
    carriedWeight,
    carryCapacity,
    characterName: opts.characterName,
    dungeonLevel: opts.dungeonLevel,
    encumbranceTier,
    gameTime: formatGameTime(opts.gameSeconds, DEFAULT_TIME_CONFIG),
    gold: world.fighters.get(playerId)?.gold ?? 0,
    inventoryItems,
    turnNumber: opts.turnNumber,
    equipment: base.equipment ?? {
      amulet: EMPTY_SLOT,
      body: EMPTY_SLOT,
      cloak: EMPTY_SLOT,
      feet: EMPTY_SLOT,
      hands: EMPTY_SLOT,
      head: EMPTY_SLOT,
      mainHand: EMPTY_SLOT,
      offHand: EMPTY_SLOT,
      ring1: EMPTY_SLOT,
      ring2: EMPTY_SLOT,
    },
  };
}

export function flushLogSignal(log: MessageLog): void {
  if (!log.dirty)
    return;
  const recent = log.getRecent(50);
  logMessages.value = recent.map(m => ({
    id: m.id,
    category: m.category,
    color: m.color,
    count: m.count,
    detail: m.detail,
    importance: m.importance,
    text: m.text,
    turn: m.turn,
  }));
  log.dirty = false;
}

export interface UiSyncContext {
  characterName: string;
  dungeonLevel: number;
  gameSeconds: number;
  log: MessageLog;
  playerId: EntityId;
  turnNumber: number;
  world: World;
}

/**
 * Wire up EventBus → Preact signal bridge.
 * Subscribes to TurnCompleted to reactively update playerStatus and logMessages signals.
 * Must be called after world/log are initialized (e.g., in attachWorldListeners).
 * Returns a composite unsubscribe function that detaches every registered
 * handler — call it before re-attaching on a world swap.
 */
export function registerUiSyncListeners(events: EventBus<GameEvent>, getContext: () => UiSyncContext): () => void {
  return events.on('TurnCompleted', () => {
    const ctx = getContext();
    const status = buildPlayerStatus(ctx.world, ctx.playerId, ctx);
    if (status)
      playerStatus.value = status;
    flushLogSignal(ctx.log);
    if (import.meta.env.DEV)
      updatePowerBudgetSignal(ctx);
  });
}

/**
 * Per-turn dev-overlay snapshot. Computes `D(floor)`, sub-budgets, and
 * realized `P` across player + floor entities. Cheap (one pass over
 * fighters and equippables); only runs in DEV builds.
 */
function updatePowerBudgetSignal(ctx: UiSyncContext): void {
  const calibration = getCalibratedD0();
  const Dfloor = D(ctx.dungeonLevel, calibration.D_0);
  const realized = computeFloorRealizedPower(ctx.world, ctx.playerId);
  powerBudget.value = {
    D_0: calibration.D_0,
    D_floor: Dfloor,
    dungeonLevel: ctx.dungeonLevel,
    pPlayer: pFighterFromEntity(ctx.world, ctx.playerId),
    realizedEnemies: realized.enemies,
    realizedEnemyCount: realized.enemyCount,
    realizedHazards: realized.hazards,
    realizedLoot: realized.loot,
    realizedLootCount: realized.lootCount,
    spread: calibration.spread,
    startingComboMax: calibration.max,
    startingComboMean: calibration.mean,
    startingComboMin: calibration.min,
  };
}
