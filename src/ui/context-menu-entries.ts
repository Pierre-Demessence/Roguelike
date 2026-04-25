import type { TileType } from '@/types/tile';
import type { ContextMenuEntry } from '@/ui/store';
import type { TileTooltipData, TileTooltipEntity } from '@/ui/UIContext';

import { TileType as TT } from '@/types/tile';

export interface ContextMenuCallbacks {
  requestAutoPath: (x: number, y: number) => boolean;
  submitAction: (action: import('@/types/actions').ActionType) => void;
}

interface EntityActionGroup {
  actions: ContextMenuEntry[];
  entity: TileTooltipEntity;
}

function collectEntityActions(
  entity: TileTooltipEntity,
  adjacent: boolean,
  sameTile: boolean,
  dx: number,
  dy: number,
  callbacks: ContextMenuCallbacks,
  grouped: boolean,
): ContextMenuEntry[] {
  const actions: ContextMenuEntry[] = [];
  const suffix = grouped ? '' : ` ${entity.name}`;

  const hasLevel = entity.level != null;
  const isEnemy = hasLevel && !entity.itemCategory;

  if (isEnemy) {
    actions.push({
      label: `🔍 Examine${suffix}`,
      action: () => callbacks.submitAction({ entityId: entity.entityId, type: 'examine' }),
    });

    if (adjacent) {
      actions.push({
        label: `⚔️ Attack${suffix}`,
        action: () => callbacks.submitAction({ dx, dy, type: 'move' }),
      });
    }
  }

  if (entity.itemCategory) {
    actions.push({
      label: `🔍 Examine${suffix}`,
      action: () => callbacks.submitAction({ entityId: entity.entityId, type: 'examine' }),
    });

    if (sameTile) {
      actions.push({
        label: `📦 Pick up${suffix}`,
        action: () => callbacks.submitAction({ targetId: entity.entityId, type: 'pickup' }),
      });
    }
  }

  if (entity.goldAmount != null && sameTile) {
    actions.push({
      label: `💰 Pick up${suffix}`,
      action: () => callbacks.submitAction({ targetId: entity.entityId, type: 'pickup' }),
    });
  }

  return actions;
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
  const dx = tileX - playerX;
  const dy = tileY - playerY;
  const adjacent = Math.max(Math.abs(dx), Math.abs(dy)) <= 1;
  const sameTile = dx === 0 && dy === 0;

  const groups: EntityActionGroup[] = [];
  for (const entity of data.entities) {
    if (entity.dead)
      continue;
    if (entity.isPlayer) {
      const playerActions: ContextMenuEntry[] = [];
      if (tileType === TT.StairsDown && sameTile) {
        playerActions.push({
          label: '🪜 Descend stairs',
          action: () => callbacks.submitAction({ type: 'descend' }),
        });
      }
      if (sameTile) {
        playerActions.push({
          label: '⏳ Wait',
          action: () => callbacks.submitAction({ type: 'wait' }),
        });
      }
      if (playerActions.length > 0)
        groups.push({ actions: playerActions, entity });
      continue;
    }
    const actions = collectEntityActions(entity, adjacent, sameTile, dx, dy, callbacks, false);
    if (actions.length > 0)
      groups.push({ actions, entity });
  }

  const entries: ContextMenuEntry[] = [];
  const useGrouping = groups.length > 1;

  if (useGrouping) {
    for (const group of groups) {
      let children: ContextMenuEntry[];
      let label: string;
      if (group.entity.isPlayer) {
        children = group.actions;
        label = `${group.entity.name} (You)`;
      }
      else {
        children = collectEntityActions(group.entity, adjacent, sameTile, dx, dy, callbacks, true);
        label = group.entity.name;
      }
      entries.push({
        children,
        label,
        icon: {
          fgColor: group.entity.fgColor,
          glyph: group.entity.glyph,
          materialId: group.entity.materialId,
          spriteKey: group.entity.spriteKey,
          spriteTags: group.entity.spriteTags,
        },
        action: () => {},
      });
    }
  }
  else {
    for (const group of groups)
      entries.push(...group.actions);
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

  return entries;
}
