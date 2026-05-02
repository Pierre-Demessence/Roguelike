import type { RoleCell, RoleGrid } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { World } from '@/game/world';

import { createPlacementContext } from './placement-context';
import { spiceMonsters } from './spice-monsters';

import '@/content/loader';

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

function makeContext(depth = 5, seed = 42) {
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

const baseTheme: Theme = {
  id: 'test-theme',
  displayName: 'Test',
  mapSize: { height: 20, width: 20 },
  monsters: { entries: [{ raceId: 'orc' }, { raceId: 'goblin' }] },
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

describe('spiceMonsters', () => {
  it('floor 1 always yields 0 placements', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ctx = makeContext(1, seed);
      const report = spiceMonsters.run(baseTheme, ctx);
      expect(report.placed).toBe(0);
      expect(report.dropped).toBe(0);
    }
  });

  it('depth ≥ 2 produces placements over many seeds (count > 0 at least once)', () => {
    let totalPlaced = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const ctx = makeContext(5, seed);
      const report = spiceMonsters.run(baseTheme, ctx);
      totalPlaced += report.placed;
    }
    expect(totalPlaced).toBeGreaterThan(0);
  });

  it('count distribution roughly matches SPICE_COUNT_WEIGHTS over 200 seeds', () => {
    // SPICE_COUNT_WEIGHTS = [0.10, 0.50, 0.30, 0.10] → expect ~10/100/60/20 over 200 rolls.
    // We collect the rolled count from diagnostics rather than .placed
    // because placement may drop entries, conflating the test.
    const buckets = [0, 0, 0, 0];
    const samples = 200;
    for (let seed = 1; seed <= samples; seed++) {
      const ctx = makeContext(5, seed);
      const report = spiceMonsters.run(baseTheme, ctx);
      const c = (report.diagnostics?.count as number | undefined) ?? 0;
      if (c >= 0 && c <= 3)
        buckets[c]++;
    }
    // Loose bounds — distribution should put count=1 as the modal value.
    expect(buckets[1]).toBeGreaterThan(buckets[0]);
    expect(buckets[1]).toBeGreaterThan(buckets[3]);
    expect(buckets[2]).toBeGreaterThan(buckets[3]);
  });

  it('shifted depth gating: diagnostics.shiftedDepth = depth + SPICE_DEPTH_SHIFT', () => {
    const ctx = makeContext(5, 1);
    const report = spiceMonsters.run(baseTheme, ctx);
    if (report.placed > 0)
      expect(report.diagnostics?.shiftedDepth).toBe(8);
  });

  it('determinism: same seed → identical report', () => {
    const a = spiceMonsters.run(baseTheme, makeContext(5, 17));
    const b = spiceMonsters.run(baseTheme, makeContext(5, 17));
    expect(a).toEqual(b);
  });

  it('no monster entries → no placements', () => {
    const empty: Theme = { ...baseTheme, monsters: { entries: [] } };
    const ctx = makeContext(5, 1);
    const report = spiceMonsters.run(empty, ctx);
    expect(report.placed).toBe(0);
  });

  it('spice monster avg level ≥ regular avg level at same floor', async () => {
    const { defaultMonsters } = await import('./default-monsters');

    function avgLevel(populator: { run: (t: Theme, c: ReturnType<typeof makeContext>) => unknown }, depth: number): number {
      let total = 0;
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const ctx = makeContext(depth, seed);
        populator.run(baseTheme, ctx);
        for (const [id] of ctx.world.renderables) {
          const f = ctx.world.fighters.get(id);
          if (f && ctx.world.ais.has(id)) {
            total += f.level;
            n++;
          }
        }
      }
      return n > 0 ? total / n : 0;
    }

    const regularAvg = avgLevel(defaultMonsters, 10);
    const spiceAvg = avgLevel(spiceMonsters, 10);
    expect(spiceAvg).toBeGreaterThanOrEqual(regularAvg);
  });
});
