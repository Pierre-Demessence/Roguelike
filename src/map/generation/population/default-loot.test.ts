import type { RoleCell, RoleGrid } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';

import { defaultLoot } from './default-loot';
import { createPlacementContext } from './placement-context';

function makeRoleGrid(width: number, height: number, fill: RoleCell = { role: 'Floor' }): RoleGrid {
  const grid: RoleGrid = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = { ...fill };
    }
  }
  return grid;
}

const baseTheme: Theme = {
  id: 'test-theme',
  displayName: 'Test',
  mapSize: { height: 20, width: 20 },
  monsters: { entries: [] },
  pipeline: [],
  validation: { requireConnected: false, stairsReachable: 'always' },
  tileFor: {
    Decoration: { default: 'flagstone_floor' as TileId },
    Door: { default: 'oak_door_closed' as TileId },
    Floor: 'flagstone_floor' as TileId,
    StairsDown: 'stairs_down' as TileId,
    StairsUp: { default: 'flagstone_floor' as TileId },
    Surface: { default: 'flagstone_floor' as TileId },
    Vault: { default: 'flagstone_floor' as TileId },
    Void: 'void' as TileId,
    Wall: 'basalt_wall' as TileId,
  },
};

function makeContext(_theme: Theme, depth = 1, seed = 7) {
  const grid = makeRoleGrid(20, 20, { role: 'Floor' });
  return createPlacementContext({
    depth,
    height: 20,
    roleMap: grid,
    seed,
    spawn: { x: 0, y: 0 },
    stairs: { x: 19, y: 19 },
    width: 20,
    world: new World(),
  });
}

describe('defaultLoot', () => {
  it('zero density → 0 placements', () => {
    const theme: Theme = {
      ...baseTheme,
      loot: {
        density: { base: 0 },
        entries: [{ source: { kind: 'material' }, weight: 1 }],
      },
    };
    const ctx = makeContext(theme);
    const report = defaultLoot.run(theme, ctx);
    expect(report.placed).toBe(0);
  });

  it('no loot table → no placements (and no error)', () => {
    const theme: Theme = { ...baseTheme, loot: undefined };
    const ctx = makeContext(theme);
    const report = defaultLoot.run(theme, ctx);
    expect(report.placed).toBe(0);
    expect(report.dropped).toBe(0);
  });

  it('template source kind resolves a known item id', () => {
    const theme: Theme = {
      ...baseTheme,
      loot: {
        density: { base: 0.1 },
        entries: [{ source: { id: 'healPotion', kind: 'template' }, weight: 1 }],
      },
    };
    const ctx = makeContext(theme, 1);
    const report = defaultLoot.run(theme, ctx);
    expect(report.placed).toBeGreaterThan(0);

    let healFound = false;
    for (const [id, info] of ctx.world.itemInfos) {
      if (info.category === 'consumable' && ctx.world.renderables.get(id)?.name === 'Health Potion')
        healFound = true;
    }
    expect(healFound).toBe(true);
  });

  it('material source kind generates items', () => {
    const theme: Theme = {
      ...baseTheme,
      loot: {
        density: { base: 0.1 },
        entries: [{ source: { kind: 'material' }, weight: 1 }],
      },
    };
    const ctx = makeContext(theme, 3);
    const report = defaultLoot.run(theme, ctx);
    expect(report.placed).toBeGreaterThan(0);
  });

  it('unknown template id throws (or drops gracefully)', () => {
    const theme: Theme = {
      ...baseTheme,
      loot: {
        density: { base: 0.1 },
        entries: [{ source: { id: 'no_such_item', kind: 'template' }, weight: 1 }],
      },
    };
    const ctx = makeContext(theme);
    const report = defaultLoot.run(theme, ctx);
    expect(report.placed).toBe(0);
  });
});
