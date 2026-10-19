import type { Generator } from './generator';
import type { RoleGrid } from './roles';
import type { Theme } from './theme';
import type { TileId } from '@/types/tile';

import { makeSeededRng } from '@pierre/ecs/modules/rng';

import { applyTheme } from './theme';

export interface PipelineConfig {
  height: number;
  seed: number;
  steps: Generator[];
  theme: Theme;
  width: number;
}

export interface PipelineResult {
  /** Final role grid after all generators and before tile resolution. */
  grid: RoleGrid;
  spawn: { x: number; y: number };
  stairs: { x: number; y: number };
  tiles: TileId[][];
}

export function runPipeline(
  config: PipelineConfig,
): PipelineResult | { error: string } {
  const { height, steps, theme, width } = config;

  const grid: RoleGrid = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = { role: 'Wall' };
    }
  }

  const rng = makeSeededRng(config.seed);

  for (const step of steps) {
    const contract = step.contract;

    for (const required of contract.requires ?? []) {
      if (!roleExistsInGrid(grid, required)) {
        return { error: `Step "${step.id}" requires role "${required}" but it is not present in the grid.` };
      }
    }

    // Generators with writeMode 'crop' (e.g. trim_to_floor) resize the grid
    // in place. Read dims from the grid each step so post-crop generators
    // see the cropped bounds rather than the original config dims.
    const ctxHeight = grid.length;
    const ctxWidth = grid[0]?.length ?? 0;
    const ctx = { grid, height: ctxHeight, rng, width: ctxWidth };
    const result = step.run(ctx);
    if (result && 'error' in result) {
      return { error: `Step "${step.id}" failed: ${result.error}` };
    }

    for (const produced of contract.produces ?? []) {
      if (!roleExistsInGrid(grid, produced)) {
        return { error: `Step "${step.id}" contract violation: "produces" role "${produced}" was not found in grid after execution.` };
      }
    }
  }

  const themeResult = applyTheme(theme, grid);
  if ('error' in themeResult)
    return themeResult;

  const spawn = findRolePosition(grid, 'Floor');
  if (!spawn)
    return { error: 'No Floor cell found in final grid.' };

  const stairs = findRolePosition(grid, 'StairsDown');
  if (!stairs)
    return { error: 'No StairsDown cell found in final grid.' };

  return { grid, spawn, stairs, tiles: themeResult.tiles };
}

function roleExistsInGrid(grid: RoleGrid, role: string): boolean {
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x].role === role)
        return true;
    }
  }
  return false;
}

function findRolePosition(grid: RoleGrid, role: string): { x: number; y: number } | null {
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x].role === role)
        return { x, y };
    }
  }
  return null;
}
