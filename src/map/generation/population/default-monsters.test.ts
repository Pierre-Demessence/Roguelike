import type { RoleCell, RoleGrid } from '@/map/generation/roles';
import type { Theme } from '@/map/generation/theme';
import type { TileId } from '@/types/tile';

import { describe, expect, it } from 'vitest';

import { getRace } from '@/content/registry';
import { World } from '@/game/world';
import { attributesAtLevel } from '@/mechanics/progression';

import { defaultMonsters } from './default-monsters';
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

function makeContext(_theme: Theme, depth = 1, seed = 42) {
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

describe('defaultMonsters', () => {
  it('empty entries → no placements', () => {
    const ctx = makeContext(baseTheme);
    const report = defaultMonsters.run(baseTheme, ctx);
    expect(report.placed).toBe(0);
    expect(report.dropped).toBe(0);
  });

  it('produces placements for a populated entry list', () => {
    const theme: Theme = {
      ...baseTheme,
      monsters: {
        entries: [{ raceId: 'orc' }, { raceId: 'goblin' }],
      },
    };
    const ctx = makeContext(theme, 3);
    const report = defaultMonsters.run(theme, ctx);
    expect(report.placed).toBeGreaterThan(0);
  });

  it('expands one classless + one-per-compatible-class', () => {
    // Validation: orc is mode='exclude' with empty list, so it can be
    // classless AND every class is compatible. Skeleton, gnome, goblin
    // also use mode='exclude' empty. A theme with just orc should
    // produce placements drawn from {orc, orc-warrior, orc-rogue,
    // orc-mage, ...}. We assert at least one orc placement exists with
    // a creature template carrying orc race.
    const theme: Theme = {
      ...baseTheme,
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme, 5);
    defaultMonsters.run(theme, ctx);

    let orcCount = 0;
    for (const [, renderable] of ctx.world.renderables) {
      if (renderable.name.startsWith('Orc'))
        orcCount++;
    }
    expect(orcCount).toBeGreaterThan(0);
  });

  it('throws on unknown race id', () => {
    const theme: Theme = {
      ...baseTheme,
      monsters: { entries: [{ raceId: 'nonexistent_race' }] },
    };
    const ctx = makeContext(theme);
    expect(() => defaultMonsters.run(theme, ctx)).toThrow(/Unknown race/);
  });

  it('is deterministic for the same seed (monster placement)', () => {
    const theme: Theme = {
      ...baseTheme,
      monsters: { entries: [{ raceId: 'orc' }, { raceId: 'goblin' }] },
    };
    const a = makeContext(theme, 5, 42);
    const b = makeContext(theme, 5, 42);
    const reportA = defaultMonsters.run(theme, a);
    const reportB = defaultMonsters.run(theme, b);
    expect(reportA).toEqual(reportB);

    // Filter to only monsters (have AI component); equipment items
    // also live as renderables but their material/enchantment rolls
    // currently use a non-seeded RNG (separate concern from monster
    // placement determinism).
    const monsterNamesA: string[] = [];
    const monsterNamesB: string[] = [];
    for (const [id, r] of a.world.renderables) {
      if (a.world.ais.has(id))
        monsterNamesA.push(r.name);
    }
    for (const [id, r] of b.world.renderables) {
      if (b.world.ais.has(id))
        monsterNamesB.push(r.name);
    }
    expect(monsterNamesA.sort()).toEqual(monsterNamesB.sort());
  });

  it('respects theme.id when filtering Gated.themes', () => {
    // No race currently declares a `themes` constraint, so this is a
    // smoke test that mismatched theme id still produces output (since
    // un-themed templates are unrestricted). A future race-with-themes
    // entry will tighten this.
    const theme: Theme = {
      ...baseTheme,
      id: 'unrelated-theme',
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme);
    const report = defaultMonsters.run(theme, ctx);
    expect(report.placed + report.dropped).toBeGreaterThan(0);
  });

  it('count tracks floor(density × eligibleCells) — default density', () => {
    const theme: Theme = {
      ...baseTheme,
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme, 3);
    const report = defaultMonsters.run(theme, ctx);
    // 20×20 = 400 cells × 0.012 = 4.8 → floor = 4
    expect(report.diagnostics?.count).toBe(4);
    expect(report.diagnostics?.eligibleCells).toBe(400);
    expect(report.diagnostics?.density).toBeCloseTo(0.012);
  });

  it('theme.monsterDensity overrides default density', () => {
    const theme: Theme = {
      ...baseTheme,
      monsterDensity: 0.05,
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme, 3);
    const report = defaultMonsters.run(theme, ctx);
    // 400 × 0.05 = 20
    expect(report.diagnostics?.count).toBe(20);
    expect(report.diagnostics?.density).toBeCloseTo(0.05);
  });

  it('zero density → 0 placements', () => {
    const theme: Theme = {
      ...baseTheme,
      monsterDensity: 0,
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme, 3);
    const report = defaultMonsters.run(theme, ctx);
    expect(report.placed).toBe(0);
    expect(report.dropped).toBe(0);
  });

  it('deeper floors produce higher monster levels (avg over 10 seeds)', () => {
    const theme: Theme = {
      ...baseTheme,
      monsterDensity: 0.05,
      monsters: { entries: [{ raceId: 'orc' }] },
    };

    function avgLevel(depth: number): number {
      let total = 0;
      let n = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const ctx = makeContext(theme, depth, seed);
        defaultMonsters.run(theme, ctx);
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

    const lowAvg = avgLevel(1);
    const highAvg = avgLevel(40);
    expect(highAvg).toBeGreaterThan(lowAvg);
    expect(lowAvg).toBeGreaterThanOrEqual(1);
  });

  it('gives each monster the attributes a player of its race has after level - 1 level-ups (PM4)', () => {
    const theme: Theme = {
      ...baseTheme,
      monsterDensity: 0.05,
      monsters: { entries: [{ raceId: 'orc' }] },
    };
    const ctx = makeContext(theme, 30);
    defaultMonsters.run(theme, ctx);
    let checked = 0;
    for (const [id] of ctx.world.renderables) {
      const fighter = ctx.world.fighters.get(id);
      if (!fighter || !ctx.world.ais.has(id))
        continue;
      expect(fighter.attributes).toEqual(attributesAtLevel(getRace('orc'), fighter.level));
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
