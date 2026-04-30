import type { World } from './world';
import type { GameMap } from '@/map/game-map';
import type { TileTooltipData, TileTooltipEntity } from '@/ui/UIContext';

import { isCellExplored, isCellVisible } from '@/components';
import { getTileDef } from '@/types/tile';

export function buildTileTooltipData(world: World, map: GameMap, x: number, y: number): TileTooltipData | null {
  if (!map.isInBounds(x, y))
    return null;

  const tile = map.tiles[y][x];
  const tileLabel = getTileDef(tile.tileId).name;

  const [playerId] = world.players;
  const playerVision = playerId !== undefined ? world.visions.get(playerId) : undefined;

  const explored = playerVision ? isCellExplored(playerVision, x, y) : false;
  const visible = playerVision ? isCellVisible(playerVision, x, y) : false;

  if (!explored)
    return null;

  const entities: TileTooltipEntity[] = [];
  const cell = world.spatial.getAt(x, y);
  if (cell) {
    for (const id of cell) {
      const r = world.renderables.get(id);
      if (!r)
        continue;

      // On non-visible (fog) tiles, only include stationary entities
      // (items, corpses, gold). Mobile creatures may have moved since
      // last seen.
      if (!visible) {
        const isStationary = world.itemInfos.has(id) || world.dead.has(id) || world.goldDrops.has(id);
        if (!isStationary)
          continue;
      }

      const entry: TileTooltipEntity = {
        name: r.name,
        entityId: id,
        fgColor: r.fgColor,
        glyph: r.glyph,
        materialId: r.materialId,
        spriteKey: r.spriteKey,
        spriteTags: r.spriteTags,
      };

      if (world.players.has(id))
        entry.isPlayer = true;

      if (world.dead.has(id))
        entry.dead = true;

      const fighter = world.fighters.get(id);
      if (fighter)
        entry.level = fighter.level;

      const info = world.itemInfos.get(id);
      if (info) {
        entry.itemCategory = info.category;
      }

      const gold = world.goldDrops.get(id);
      if (gold)
        entry.goldAmount = gold.amount;

      entities.push(entry);
    }
  }

  if (!visible)
    return { entities, explored: true, tileLabel: `${tileLabel} (out of sight)`, visible: false };

  return { entities, explored: true, tileLabel, visible: true };
}
