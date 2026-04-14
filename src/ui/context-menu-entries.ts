import type { TileType } from '@/types/tile';
import type { ContextMenuEntry } from '@/ui/store';
import type { TileTooltipData } from '@/ui/UIContext';

import { TileType as TT } from '@/types/tile';

export interface ContextMenuCallbacks {
  requestAutoPath: (x: number, y: number) => boolean;
  submitAction: (action: import('@/types/actions').ActionType) => void;
}

export function buildContextMenuEntries(
  tileX: number,
  tileY: number,
  playerX: number,
  playerY: number,
  data: TileTooltipData,
  tileType: TileType,
  callbacks: ContextMenuCallbacks,
): ContextMenuEntry[] {
  const entries: ContextMenuEntry[] = [];
  const dx = tileX - playerX;
  const dy = tileY - playerY;
  const adjacent = Math.max(Math.abs(dx), Math.abs(dy)) <= 1;
  const sameTile = dx === 0 && dy === 0;

  for (const entity of data.entities) {
    if (entity.isPlayer || entity.dead)
      continue;

    const hasLevel = entity.level != null;
    const isEnemy = hasLevel && !entity.itemCategory;

    if (isEnemy) {
      if (adjacent) {
        entries.push({
          label: `⚔️ Attack ${entity.name}`,
          action: () => callbacks.submitAction({ dx, dy, type: 'move' }),
        });
      }
      entries.push({
        label: `🔍 Examine ${entity.name}`,
        action: () => callbacks.submitAction({ entityId: entity.entityId, type: 'examine' }),
      });
    }

    if (entity.itemCategory && sameTile) {
      entries.push({
        label: `📦 Pick up ${entity.name}`,
        action: () => callbacks.submitAction({ type: 'pickup' }),
      });
    }

    if (entity.itemCategory) {
      entries.push({
        label: `🔍 Examine ${entity.name}`,
        action: () => callbacks.submitAction({ entityId: entity.entityId, type: 'examine' }),
      });
    }
  }

  if (tileType === TT.StairsDown && sameTile) {
    entries.push({
      label: '🪜 Descend stairs',
      action: () => callbacks.submitAction({ type: 'descend' }),
    });
  }

  const hasAdjacentEnemy = adjacent && data.entities.some(
    e => !e.isPlayer && !e.dead && e.level != null && !e.itemCategory,
  );

  if (!sameTile && !hasAdjacentEnemy) {
    if (adjacent) {
      entries.push({
        label: '🚶 Move here',
        action: () => callbacks.submitAction({ dx, dy, type: 'move' }),
      });
    }
    else {
      entries.push({
        label: '🚶 Move to',
        action: () => { callbacks.requestAutoPath(tileX, tileY); },
      });
    }
  }

  if (sameTile) {
    entries.push({
      label: '⏳ Wait',
      action: () => callbacks.submitAction({ type: 'wait' }),
    });
  }

  return entries;
}
