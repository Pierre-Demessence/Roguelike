import type { World } from './world';
import type { GameMap } from '@/map/game-map';
import type { TileTooltipData, TileTooltipEntity } from '@/ui/UIContext';

import { TileType } from '@/types/tile';

const tileLabels: Record<number, string> = {
  [TileType.Floor]: 'Floor',
  [TileType.StairsDown]: 'Stairs Down',
  [TileType.Wall]: 'Wall',
};

export function buildTileTooltipData(world: World, map: GameMap, x: number, y: number): TileTooltipData | null {
  if (!map.isInBounds(x, y))
    return null;

  const tile = map.tiles[y][x];
  const tileLabel = tileLabels[tile.type] ?? 'Unknown';

  if (!tile.explored)
    return null;

  if (!tile.visible)
    return { entities: [], explored: true, tileLabel: `${tileLabel} (out of sight)`, visible: false };

  const entities: TileTooltipEntity[] = [];
  const cell = world.spatial.getAt(x, y);
  if (cell) {
    for (const id of cell) {
      const r = world.renderables.get(id);
      if (!r)
        continue;

      const entry: TileTooltipEntity = {
        name: r.name,
        entityId: id,
        fgColor: r.fgColor,
        glyph: r.glyph,
        materialId: r.materialId,
        spriteKey: r.spriteKey,
      };

      if (world.players.has(id))
        entry.isPlayer = true;

      if (world.dead.has(id))
        entry.dead = true;

      const fighter = world.fighters.get(id);
      if (fighter)
        entry.level = fighter.level;

      const eq = world.equippables.get(id);
      if (eq) {
        if (eq.weaponStats)
          entry.itemCategory = 'weapon';
        else if (eq.shieldStats)
          entry.itemCategory = 'shield';
        else if (eq.armorStats)
          entry.itemCategory = 'armor';
        else
          entry.itemCategory = 'accessory';
      }
      else if (world.items.has(id)) {
        entry.itemCategory = 'consumable';
      }

      const gold = world.goldDrops.get(id);
      if (gold)
        entry.goldAmount = gold.amount;

      entities.push(entry);
    }
  }

  return { entities, explored: true, tileLabel, visible: true };
}
