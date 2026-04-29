import { describe, expect, it } from 'vitest';

import { blocksSight, defineTile, getMovementCost, getTileDef, isPassable, tryGetTileDef } from './tile-registry';

// Tests operate on a dedicated tile to avoid coupling to defaults.
const TEST_TILE_ID = 'test_tile' as import('./tile-registry').TileId;

describe('tile-registry', () => {
  it('registers a tile and retrieves it', () => {
    defineTile({
      id: TEST_TILE_ID,
      name: 'Test Tile',
      blocksSight: false,
      darkTint: '#000',
      glyph: '?',
      movementCost: 2,
      passable: true,
      sprite: 'test',
      tint: '#fff',
    });

    const def = getTileDef(TEST_TILE_ID);
    expect(def.name).toBe('Test Tile');
    expect(def.passable).toBe(true);
    expect(def.blocksSight).toBe(false);
    expect(def.movementCost).toBe(2);
    expect(def.tint).toBe('#fff');
    expect(def.darkTint).toBe('#000');
  });

  it('throws on duplicate id', () => {
    defineTile({
      id: 'test_duplicate' as import('./tile-registry').TileId,
      name: 'First',
      blocksSight: false,
      glyph: 'f',
      passable: true,
      sprite: 'first',
    });

    expect(() => defineTile({
      id: 'test_duplicate' as import('./tile-registry').TileId,
      name: 'Second',
      blocksSight: true,
      glyph: 's',
      passable: false,
      sprite: 'second',
    })).toThrow(/already registered/);
  });

  it('throws on unknown id', () => {
    expect(() => getTileDef('nonexistent' as import('./tile-registry').TileId))
      .toThrow(/Unknown tile id/);
  });

  it('tryGetTileDef returns undefined for unknown id', () => {
    expect(tryGetTileDef('nonexistent' as import('./tile-registry').TileId)).toBeUndefined();
  });

  it('tryGetTileDef returns the def when registered', () => {
    expect(tryGetTileDef(TEST_TILE_ID)?.name).toBe('Test Tile');
  });

  it('isPassable reads from the registry', () => {
    expect(isPassable(TEST_TILE_ID)).toBe(true);
  });

  it('blocksSight reads from the registry', () => {
    expect(blocksSight(TEST_TILE_ID)).toBe(false);
  });

  it('getMovementCost defaults to 1 when undefined', () => {
    defineTile({
      id: 'test_no_cost' as import('./tile-registry').TileId,
      name: 'No Cost',
      blocksSight: false,
      glyph: 'n',
      passable: true,
      sprite: 'nc',
    });
    expect(getMovementCost('test_no_cost' as import('./tile-registry').TileId)).toBe(1);
  });

  it('getMovementCost returns the set value', () => {
    expect(getMovementCost(TEST_TILE_ID)).toBe(2);
  });
});
