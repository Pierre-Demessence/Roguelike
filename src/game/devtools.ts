import type { EventBus } from '@pierre/ecs/event-bus';

import type { EntityId } from '@/components';
import type { World } from '@/game/world';
import type { GameMap } from '@/map/game-map';
import type { GameEvent } from '@/types';

import { PositionDef } from '@/components';
import { materialItem } from '@/content/builders';
import { content, getBaseType, getMaterial } from '@/content/registry';
import { spawnEnemy, spawnItem } from '@/game/entity';
import { killEntity } from '@/mechanics/combat';
import { isPassable } from '@/types/tile';

/** Internal context the dev actions need from the live `Game`. */
export interface DevToolsContext {
  events: EventBus<GameEvent>;
  map: GameMap;
  playerId: EntityId;
  world: World;
  jumpToFloor: (floor: number) => void;
  log: (text: string) => void;
  refresh: () => void;
}

/** Stable façade exposed via `EngineActions.dev` in DEV builds. */
export interface DevToolsApi {
  giveItem: (baseTypeId: string, materialId: string) => void;
  heal: () => void;
  hurt: (amount: number) => void;
  inspectAt: (x: number, y: number) => void;
  jumpToFloor: (floor: number) => void;
  killAllVisible: () => void;
  killAt: (x: number, y: number) => void;
  revealMap: () => void;
  setStat: (stat: DevStat, value: number) => void;
  spawnConsumableAt: (templateName: string, x: number, y: number) => void;
  spawnEnemyAt: (templateName: string, x: number, y: number) => void;
  spawnItemAt: (baseTypeId: string, materialId: string, x: number, y: number) => void;
  teleportTo: (x: number, y: number) => void;
}

/** Numeric fields editable via the DevTools "Set Stat" widget. */
export type DevStat = 'gold' | 'hp' | 'level' | 'maxHp' | 'maxMp' | 'mp' | 'xp';

/**
 * Build the DevTools API. The factory takes a getter so the api always
 * reads the current `World` / `GameMap` even after a level transition
 * swaps them (Game stores them as fields that get reassigned).
 */
export function createDevToolsApi(getCtx: () => DevToolsContext): DevToolsApi {
  return {
    giveItem: (baseTypeId, materialId) => {
      const ctx = getCtx();
      const inv = ctx.world.inventories.get(ctx.playerId);
      if (!inv) {
        ctx.log(`🛠️ Player has no inventory`);
        return;
      }
      try {
        const tpl = materialItem(baseTypeId, materialId);
        const itemId = ctx.world.spawn(tpl);
        inv.items.push(itemId);
        const bt = getBaseType(baseTypeId);
        const mat = getMaterial(materialId);
        ctx.log(`🛠️ Gave ${mat.name} ${bt.name}`);
        ctx.refresh();
      }
      catch (err) {
        ctx.log(`🛠️ Give failed: ${(err as Error).message}`);
      }
    },
    heal: () => {
      const ctx = getCtx();
      const fighter = ctx.world.fighters.get(ctx.playerId);
      if (!fighter)
        return;
      fighter.hp = fighter.maxHp;
      ctx.log(`🛠️ Healed to full (${fighter.maxHp} HP)`);
      ctx.refresh();
    },
    hurt: (amount) => {
      const ctx = getCtx();
      const fighter = ctx.world.fighters.get(ctx.playerId);
      if (!fighter)
        return;
      const dmg = Math.max(0, Math.floor(amount));
      // Cap at 1 HP so the cheat never accidentally kills the player. Use Kill All / world tools for that.
      const before = fighter.hp;
      fighter.hp = Math.max(1, fighter.hp - dmg);
      ctx.log(`🛠️ Hurt: ${before} → ${fighter.hp} HP (-${before - fighter.hp})`);
      ctx.refresh();
    },
    inspectAt: (x, y) => {
      const ctx = getCtx();
      const id = occupantAt(ctx.world, x, y);
      if (id === null) {
        ctx.log(`🛠️ Inspect (${x}, ${y}): no entity`);
        return;
      }
      const r = ctx.world.renderables.get(id);
      const f = ctx.world.fighters.get(id);
      const name = r?.name ?? `entity#${id}`;
      const lines = [`🛠️ ${name} @(${x}, ${y}) #${id}`];
      if (f)
        lines.push(`HP ${f.hp}/${f.maxHp} · MP ${f.mp}/${f.maxMp} · Lv ${f.level}`);
      for (const line of lines) ctx.log(line);
    },
    jumpToFloor: (floor) => {
      const target = Math.max(1, Math.floor(floor));
      const ctx = getCtx();
      ctx.log(`🛠️ Jumping to floor ${target}`);
      ctx.jumpToFloor(target);
    },
    killAllVisible: () => {
      const ctx = getCtx();
      const playerVision = ctx.world.visions.get(ctx.playerId);
      let count = 0;
      for (const [id] of ctx.world.ais) {
        if (ctx.world.dead.has(id))
          continue;
        const pos = ctx.world.positions.get(id);
        if (!pos || !ctx.map.isInBounds(pos.x, pos.y))
          continue;
        if (!playerVision || playerVision.visible[pos.y * playerVision.width + pos.x] === 0)
          continue;
        killEntity(ctx.world, ctx.events, id, ctx.playerId);
        count++;
      }
      ctx.log(count === 0 ? '🛠️ No visible enemies' : `🛠️ Killed ${count} visible enem${count === 1 ? 'y' : 'ies'}`);
      ctx.refresh();
    },
    killAt: (x, y) => {
      const ctx = getCtx();
      const id = occupantAt(ctx.world, x, y);
      if (id === null || id === ctx.playerId) {
        ctx.log(`🛠️ No valid kill target at (${x}, ${y})`);
        return;
      }
      const r = ctx.world.renderables.get(id);
      killEntity(ctx.world, ctx.events, id, ctx.playerId);
      ctx.log(`🛠️ Killed ${r?.name ?? `entity#${id}`}`);
      ctx.refresh();
    },
    revealMap: () => {
      const ctx = getCtx();
      const playerVision = ctx.world.visions.get(ctx.playerId);
      if (!playerVision) {
        ctx.log('🛠️ No player vision to reveal');
        return;
      }
      let count = 0;
      const explored = playerVision.explored;
      for (let i = 0; i < explored.length; i++) {
        if (explored[i] === 0) {
          explored[i] = 1;
          count++;
        }
      }
      ctx.log(`🛠️ Revealed ${count} tile${count === 1 ? '' : 's'}`);
      ctx.refresh();
    },
    setStat: (stat, value) => {
      const ctx = getCtx();
      const fighter = ctx.world.fighters.get(ctx.playerId);
      if (!fighter)
        return;
      const v = Math.max(0, Math.floor(value));
      switch (stat) {
        case 'gold':
          fighter.gold = v;
          break;
        case 'hp':
          fighter.hp = Math.min(v, fighter.maxHp);
          break;
        case 'level':
          fighter.level = Math.max(1, v);
          break;
        case 'maxHp':
          fighter.maxHp = Math.max(1, v);
          if (fighter.hp > fighter.maxHp)
            fighter.hp = fighter.maxHp;
          break;
        case 'maxMp':
          fighter.maxMp = Math.max(0, v);
          if (fighter.mp > fighter.maxMp)
            fighter.mp = fighter.maxMp;
          break;
        case 'mp':
          fighter.mp = Math.min(v, fighter.maxMp);
          break;
        case 'xp':
          fighter.xp = v;
          break;
      }
      ctx.log(`🛠️ Set ${stat} = ${v}`);
      ctx.refresh();
    },
    spawnConsumableAt: (templateName, x, y) => {
      const ctx = getCtx();
      const tpl = content.consumables.find(t => t.name === templateName);
      if (!tpl) {
        ctx.log(`🛠️ Unknown consumable: ${templateName}`);
        return;
      }
      if (!ctx.map.isInBounds(x, y)) {
        ctx.log(`🛠️ Target outside map`);
        return;
      }
      if (!isPassable(ctx.map.tiles[y][x].tileId)) {
        ctx.log(`🛠️ Cannot spawn on impassable tile`);
        return;
      }
      spawnItem(ctx.world, tpl, { x, y });
      ctx.log(`🛠️ Spawned ${templateName} at (${x}, ${y})`);
      ctx.refresh();
    },
    spawnEnemyAt: (templateName, x, y) => {
      const ctx = getCtx();
      const tpl = content.enemies.find(t => t.name === templateName);
      if (!tpl) {
        ctx.log(`🛠️ Unknown enemy: ${templateName}`);
        return;
      }
      if (!ctx.map.isInBounds(x, y)) {
        ctx.log(`🛠️ Target outside map`);
        return;
      }
      if (!isPassable(ctx.map.tiles[y][x].tileId)) {
        ctx.log(`🛠️ Cannot spawn on impassable tile`);
        return;
      }
      if (occupantAt(ctx.world, x, y) !== null) {
        ctx.log(`🛠️ Tile already occupied`);
        return;
      }
      spawnEnemy(ctx.world, tpl, { x, y });
      ctx.log(`🛠️ Spawned ${templateName} at (${x}, ${y})`);
      ctx.refresh();
    },
    spawnItemAt: (baseTypeId, materialId, x, y) => {
      const ctx = getCtx();
      if (!ctx.map.isInBounds(x, y)) {
        ctx.log(`🛠️ Target outside map`);
        return;
      }
      if (!isPassable(ctx.map.tiles[y][x].tileId)) {
        ctx.log(`🛠️ Cannot spawn on impassable tile`);
        return;
      }
      try {
        const tpl = materialItem(baseTypeId, materialId);
        spawnItem(ctx.world, tpl, { x, y });
        const bt = getBaseType(baseTypeId);
        const mat = getMaterial(materialId);
        ctx.log(`🛠️ Spawned ${mat.name} ${bt.name} at (${x}, ${y})`);
        ctx.refresh();
      }
      catch (err) {
        ctx.log(`🛠️ Spawn failed: ${(err as Error).message}`);
      }
    },
    teleportTo: (x, y) => {
      const ctx = getCtx();
      if (!ctx.map.isInBounds(x, y)) {
        ctx.log(`🛠️ Target outside map`);
        return;
      }
      if (!isPassable(ctx.map.tiles[y][x].tileId)) {
        ctx.log(`🛠️ Cannot teleport to impassable tile`);
        return;
      }
      const occupant = occupantAt(ctx.world, x, y);
      if (occupant !== null && occupant !== ctx.playerId) {
        ctx.log(`🛠️ Destination occupied`);
        return;
      }
      if (!ctx.world.positions.has(ctx.playerId))
        return;
      ctx.world.move(PositionDef, ctx.playerId, { x, y });
      ctx.log(`🛠️ Teleported to (${x}, ${y})`);
      ctx.refresh();
    },
  };
}

function occupantAt(world: World, x: number, y: number): EntityId | null {
  for (const [id, pos] of world.positions) {
    if (pos.x === x && pos.y === y && !world.dead.has(id))
      return id;
  }
  return null;
}
