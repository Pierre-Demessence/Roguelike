import type { RoleCell, RoleGrid } from '@/map/generation/roles';

import { describe, expect, it } from 'vitest';

import { createPlacementContext } from './placement-context';

function makeRoleGrid(width: number, height: number, fill: RoleCell = { role: 'Wall' }): RoleGrid {
  const grid: RoleGrid = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = { ...fill };
    }
  }
  return grid;
}

function mockWorld() {
  let nextId = 1000;
  return {
    spawn(_template: unknown, _overrides?: Record<string, unknown>): number {
      return nextId++;
    },
  } as unknown as import('@/game/world').World;
}

describe('placementContext', () => {
  it('pre-marks spawn and stairs as occupied', () => {
    const grid = makeRoleGrid(10, 10, { role: 'Floor' });
    const ctx = createPlacementContext({
      depth: 1,
      height: 10,
      roleMap: grid,
      seed: 42,
      spawn: { x: 3, y: 4 },
      stairs: { x: 7, y: 8 },
      width: 10,
      world: mockWorld(),
    });

    expect(ctx.isOccupied(3, 4)).toBe(true);
    expect(ctx.isOccupied(7, 8)).toBe(true);
    expect(ctx.isOccupied(0, 0)).toBe(false);
  });

  it('markOccupied / isOccupied round-trip', () => {
    const grid = makeRoleGrid(10, 10, { role: 'Floor' });
    const ctx = createPlacementContext({
      depth: 1,
      height: 10,
      roleMap: grid,
      seed: 1,
      spawn: { x: 0, y: 0 },
      stairs: { x: 1, y: 1 },
      width: 10,
      world: mockWorld(),
    });

    expect(ctx.isOccupied(5, 5)).toBe(false);
    ctx.markOccupied(5, 5);
    expect(ctx.isOccupied(5, 5)).toBe(true);
  });

  it('roleCellsOf buckets by role', () => {
    const grid = makeRoleGrid(5, 5, { role: 'Wall' });
    grid[1][1] = { role: 'Floor' };
    grid[1][2] = { role: 'Floor' };
    grid[2][1] = { role: 'Floor' };
    grid[3][3] = { role: 'Vault' };

    const ctx = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 1,
      spawn: { x: 0, y: 0 },
      stairs: { x: 1, y: 1 },
      width: 5,
      world: mockWorld(),
    });

    const floors = ctx.roleCellsOf('Floor');
    expect(floors).toHaveLength(3);
    expect(floors).toContainEqual({ x: 1, y: 1 });
    expect(floors).toContainEqual({ x: 1, y: 2 });
    expect(floors).toContainEqual({ x: 2, y: 1 });

    const vaults = ctx.roleCellsOf('Vault');
    expect(vaults).toHaveLength(1);
    expect(vaults[0]).toEqual({ x: 3, y: 3 });

    const voids = ctx.roleCellsOf('Void');
    expect(voids).toHaveLength(0);
  });

  it('variantCellsOf buckets by role+variant', () => {
    const grid = makeRoleGrid(5, 5, { role: 'Floor' });
    grid[1][1] = { role: 'Surface', variant: 'lava' };
    grid[1][3] = { role: 'Surface', variant: 'lava' };
    grid[2][2] = { role: 'Surface', variant: 'chasm' };

    const ctx = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 1,
      spawn: { x: 0, y: 0 },
      stairs: { x: 1, y: 1 },
      width: 5,
      world: mockWorld(),
    });

    const lava = ctx.variantCellsOf('Surface', 'lava');
    expect(lava).toHaveLength(2);
    expect(lava).toContainEqual({ x: 1, y: 1 });
    expect(lava).toContainEqual({ x: 3, y: 1 });

    const chasm = ctx.variantCellsOf('Surface', 'chasm');
    expect(chasm).toHaveLength(1);
    expect(chasm[0]).toEqual({ x: 2, y: 2 });

    const none = ctx.variantCellsOf('Surface', 'water');
    expect(none).toHaveLength(0);
  });

  it('randomFloorTile returns null when no Floor cells exist', () => {
    const grid = makeRoleGrid(5, 5, { role: 'Wall' });
    const ctx = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 1,
      spawn: { x: 0, y: 0 },
      stairs: { x: 1, y: 1 },
      width: 5,
      world: mockWorld(),
    });

    expect(ctx.randomFloorTile()).toBeNull();
  });

  it('randomFloorTile picks from Floor cells', () => {
    const grid = makeRoleGrid(3, 3, { role: 'Wall' });
    grid[1][0] = { role: 'Floor' };
    grid[1][1] = { role: 'Floor' };
    grid[1][2] = { role: 'Floor' };

    const ctx = createPlacementContext({
      depth: 1,
      height: 3,
      roleMap: grid,
      seed: 42,
      spawn: { x: 0, y: 0 },
      stairs: { x: 2, y: 2 },
      width: 3,
      world: mockWorld(),
    });

    const tile = ctx.randomFloorTile();
    expect(tile).not.toBeNull();
    expect(grid[tile!.y][tile!.x].role).toBe('Floor');
  });

  it('deterministic rng produces repeatable results', () => {
    const grid = makeRoleGrid(5, 5, { role: 'Floor' });

    const a = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 12345,
      spawn: { x: 0, y: 0 },
      stairs: { x: 4, y: 4 },
      width: 5,
      world: mockWorld(),
    });

    const b = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 12345,
      spawn: { x: 0, y: 0 },
      stairs: { x: 4, y: 4 },
      width: 5,
      world: mockWorld(),
    });

    // Same seed → same first 10 rng values
    for (let i = 0; i < 10; i++) {
      expect(a.rng()).toBe(b.rng());
    }
  });

  it('spawnAt creates entity and marks occupied', () => {
    const grid = makeRoleGrid(5, 5, { role: 'Floor' });
    const world = mockWorld();
    const ctx = createPlacementContext({
      depth: 1,
      height: 5,
      roleMap: grid,
      seed: 1,
      spawn: { x: 0, y: 0 },
      stairs: { x: 1, y: 1 },
      width: 5,
      world,
    });

    expect(ctx.isOccupied(2, 2)).toBe(false);
    const id = ctx.spawnAt({ name: 'test', components: {} }, 2, 2);
    expect(typeof id).toBe('number');
    expect(id).toBeGreaterThan(0);
    expect(ctx.isOccupied(2, 2)).toBe(true);
  });
});
