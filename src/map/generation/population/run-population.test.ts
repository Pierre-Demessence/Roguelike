import type { RoleCell, RoleGrid } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';

import { runPopulation } from './run-population';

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

const theme: Theme = {
  id: 'integration-theme',
  displayName: 'Integration',
  lootDensity: 0.05,
  mapSize: { height: 20, width: 20 },
  monsters: { entries: [{ raceId: 'orc' }] },
  pipeline: [],
  validation: { requireConnected: false, stairsReachable: 'always' },
  loot: {
    entries: [{ source: { id: 'healPotion', kind: 'template' }, weight: 1 }],
  },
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

function args() {
  return {
    depth: 3,
    height: 20,
    roleMap: makeRoleGrid(20, 20),
    seed: 42,
    spawn: { x: 0, y: 0 },
    stairs: { x: 19, y: 19 },
    width: 20,
    world: new World(),
  };
}

describe('runPopulation', () => {
  it('returns reports keyed by all four populator ids in fixed order', () => {
    const result = runPopulation(theme, args());
    const keys = Object.keys(result.reports);
    expect(keys).toEqual(['default_monsters', 'default_monster_spice', 'default_loot', 'prefab_stamp']);
  });

  it('every populator returns a PopulatorReport with placed/dropped counters', () => {
    const result = runPopulation(theme, args());
    for (const id of ['default_monsters', 'default_monster_spice', 'default_loot', 'prefab_stamp']) {
      const r = result.reports[id];
      expect(r).toBeDefined();
      expect(typeof r.placed).toBe('number');
      expect(typeof r.dropped).toBe('number');
    }
  });

  it('is deterministic for the same seed (monster placement)', () => {
    const a = runPopulation(theme, args());
    const b = runPopulation(theme, args());
    expect(a.reports.default_monsters).toEqual(b.reports.default_monsters);
  });
});
