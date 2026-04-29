import type { RoleGrid } from '../roles';

import { describe, expect, it } from 'vitest';

import { RoomsCorridorsGenerator } from './rooms-corridors';

function makeCtx(width: number, height: number): {
  grid: RoleGrid;
  rng: () => number;
} {
  let state = 12345;
  const rng = () => {
    state = (state * 16807 + 0) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const grid: RoleGrid = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({ role: 'Wall' as const })));
  return { grid, rng };
}

describe('roomsCorridorsGenerator', () => {
  it('produces deterministic output for a fixed seed', () => {
    const ctxA = makeCtx(60, 40);
    const genA = new RoomsCorridorsGenerator({ maxRooms: 8, roomMaxSize: 10, roomMinSize: 4 });
    genA.run({ ...ctxA, height: 40, width: 60 });

    const ctxB = makeCtx(60, 40);
    const genB = new RoomsCorridorsGenerator({ maxRooms: 8, roomMaxSize: 10, roomMinSize: 4 });
    genB.run({ ...ctxB, height: 40, width: 60 });

    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 60; x++) {
        expect(ctxA.grid[y][x].role).toBe(ctxB.grid[y][x].role);
      }
    }
  });

  it('produces only Wall and Floor roles', () => {
    const ctx = makeCtx(60, 40);
    const gen = new RoomsCorridorsGenerator({ maxRooms: 8, roomMaxSize: 10, roomMinSize: 4 });
    gen.run({ ...ctx, height: 40, width: 60 });

    const roles = new Set<string>();
    for (const row of ctx.grid) {
      for (const cell of row) {
        roles.add(cell.role);
      }
    }
    expect([...roles].sort()).toEqual(['Floor', 'Wall']);
  });

  it('produces connected floor cells (flood-fill reaches all floors)', () => {
    const ctx = makeCtx(60, 40);
    const gen = new RoomsCorridorsGenerator({ maxRooms: 8, roomMaxSize: 10, roomMinSize: 4 });
    gen.run({ ...ctx, height: 40, width: 60 });

    // Find first floor cell
    let start: { x: number; y: number } | null = null;
    for (let y = 0; y < 40 && !start; y++) {
      for (let x = 0; x < 60 && !start; x++) {
        if (ctx.grid[y][x].role === 'Floor')
          start = { x, y };
      }
    }
    expect(start).not.toBeNull();

    // Flood fill from start
    const visited = new Uint8Array(60 * 40);
    const queue = [start!];
    visited[start!.y * 60 + start!.x] = 1;
    let floorCount = 0;
    for (const row of ctx.grid) {
      for (const cell of row) {
        if (cell.role === 'Floor')
          floorCount++;
      }
    }

    let reachable = 0;
    while (queue.length > 0) {
      const p = queue.shift()!;
      reachable++;
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx < 0 || nx >= 60 || ny < 0 || ny >= 40)
          continue;
        if (visited[ny * 60 + nx])
          continue;
        if (ctx.grid[ny][nx].role !== 'Floor')
          continue;
        visited[ny * 60 + nx] = 1;
        queue.push({ x: nx, y: ny });
      }
    }

    // Room-corridor generator produces fully connected dungeons
    expect(reachable).toBe(floorCount);
  });
});
