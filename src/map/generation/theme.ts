import type { Role, RoleCell, RoleGrid } from './roles';
import type { TileId } from '@/types/tile';

export interface ThemeRule {
  tileId: TileId;
  matches: (cell: RoleCell) => boolean;
}

export interface Theme {
  readonly id: string;
  readonly rules: ReadonlyArray<{
    role: Role;
    rules: ReadonlyArray<ThemeRule>;
  }>;
}

export function applyTheme(
  theme: Theme,
  grid: RoleGrid,
): { tiles: TileId[][] } | { error: string } {
  const tiles: TileId[][] = [];

  for (let y = 0; y < grid.length; y++) {
    tiles[y] = [];
    for (let x = 0; x < grid[y].length; x++) {
      const cell = grid[y][x];
      const roleRules = theme.rules.find(r => r.role === cell.role);
      if (!roleRules) {
        return { error: `No theme rules defined for role "${cell.role}"` };
      }
      const match = roleRules.rules.find(r => r.matches(cell));
      if (!match) {
        return { error: `No matching theme rule for role "${cell.role}" at (${x}, ${y})` };
      }
      tiles[y][x] = match.tileId;
    }
  }

  return { tiles };
}
