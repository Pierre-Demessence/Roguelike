import type { Point } from '@pierre/ecs/modules/grid-based';

import type { DevToolsApi } from '@/game/devtools';
import type { GameMap } from '@/map/game-map';
import type { ContextMenuEntry } from '@/ui/store';

import { content, getAllBaseTypes, getAllMaterials } from '@/content/registry';
import { isMaterialCompatible } from '@/types/material';
import { isPassable } from '@/types/tile';
import { contextMenu } from '@/ui/store';
import { enterTargetingMode } from '@/ui/targeting';

interface MenuOpts {
  clientX: number;
  clientY: number;
  dev: DevToolsApi;
  map: GameMap;
  playerPos: Point | null;
}

function validateWalkable(map: GameMap) {
  return (x: number, y: number) => {
    if (!map.isInBounds(x, y))
      return { reason: 'out of bounds', valid: false };
    if (!isPassable(map.tiles[y][x].tileId))
      return { reason: 'impassable', valid: false };
    return { valid: true };
  };
}

function spawnTargetThen(label: string, map: GameMap, onConfirm: (p: Point) => void): void {
  enterTargetingMode({
    label,
    mode: 'dev-spawn',
    validate: validateWalkable(map),
    onCancel: () => {},
    onConfirm: target => onConfirm(target),
  });
}

export function openSpawnEnemyMenu({ clientX, clientY, dev, map }: MenuOpts): void {
  const entries: ContextMenuEntry[] = content.enemies.map(t => ({
    label: t.name,
    action: () => spawnTargetThen(`Spawn ${t.name}`, map, p => dev.spawnEnemyAt(t.name, p.x, p.y)),
  }));
  if (entries.length === 0)
    entries.push({ label: '(no enemies registered)', action: () => {} });
  contextMenu.value = { clientX, clientY, entries };
}

export function openSpawnConsumableMenu({ clientX, clientY, dev, map }: MenuOpts): void {
  const entries: ContextMenuEntry[] = content.consumables.map(t => ({
    label: t.name,
    action: () => spawnTargetThen(`Spawn ${t.name}`, map, p => dev.spawnConsumableAt(t.name, p.x, p.y)),
  }));
  if (entries.length === 0)
    entries.push({ label: '(no consumables registered)', action: () => {} });
  contextMenu.value = { clientX, clientY, entries };
}

function buildItemCategoryEntries(onLeaf: (baseId: string, materialId: string) => void): ContextMenuEntry[] {
  const baseTypes = getAllBaseTypes();
  const materials = getAllMaterials();
  const byCategory = new Map<string, typeof baseTypes[number][]>();
  for (const bt of baseTypes) {
    const list = byCategory.get(bt.category) ?? [];
    list.push(bt);
    byCategory.set(bt.category, list);
  }
  const cats: ContextMenuEntry[] = [];
  for (const [category, bts] of byCategory) {
    const baseEntries: ContextMenuEntry[] = bts.map(bt => ({
      label: bt.name,
      children: materials
        .filter(m => isMaterialCompatible(bt, m))
        .map<ContextMenuEntry>(m => ({
          icon: { fgColor: m.fgColor, glyph: '·' },
          label: m.name,
          action: () => onLeaf(bt.id, m.id),
        })),
      action: () => {},
    })).filter(e => (e.children?.length ?? 0) > 0);
    if (baseEntries.length > 0)
      cats.push({ children: baseEntries, label: category, action: () => {} });
  }
  return cats;
}

export function openSpawnItemMenu({ clientX, clientY, dev, map }: MenuOpts): void {
  const entries = buildItemCategoryEntries((baseId, materialId) => {
    spawnTargetThen(`Spawn ${baseId}`, map, p => dev.spawnItemAt(baseId, materialId, p.x, p.y));
  });
  contextMenu.value = { clientX, clientY, entries };
}

export function openGiveItemMenu({ clientX, clientY, dev }: MenuOpts): void {
  const entries = buildItemCategoryEntries((baseId, materialId) => dev.giveItem(baseId, materialId));
  contextMenu.value = { clientX, clientY, entries };
}

export function startTeleport({ dev, map, playerPos }: MenuOpts): void {
  enterTargetingMode({
    label: 'Teleport',
    mode: 'dev-tp',
    origin: playerPos ?? undefined,
    validate: validateWalkable(map),
    onCancel: () => {},
    onConfirm: target => dev.teleportTo(target.x, target.y),
  });
}

export function startKill({ dev }: MenuOpts): void {
  enterTargetingMode({
    label: 'Kill',
    mode: 'dev-kill',
    onCancel: () => {},
    onConfirm: target => dev.killAt(target.x, target.y),
  });
}

export function startInspect({ dev }: MenuOpts): void {
  enterTargetingMode({
    label: 'Inspect',
    mode: 'dev-inspect',
    onCancel: () => {},
    onConfirm: target => dev.inspectAt(target.x, target.y),
  });
}
