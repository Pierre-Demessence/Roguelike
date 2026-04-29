import type { AutotileVariantEntry, LoadedAutotile } from './sprite-config';

import { describe, expect, it } from 'vitest';

import { autotileVariantKey, resolveAutotileVariant } from './autotile-resolver';

const wallSprite: AutotileVariantEntry = { atlas: 'test', index: 0, type: 'atlas' };
const wallFull: AutotileVariantEntry = { atlas: 'test', index: 5, type: 'atlas' };
const refVariant: AutotileVariantEntry = { ref: 'wall_corner', rotate: 90 };

/** Build a full 16-variant table from stub entries. */
function wallVariants(): Record<string, AutotileVariantEntry> {
  const v: Record<string, AutotileVariantEntry> = {};
  for (let m = 0; m < 16; m++) v[String(m)] = wallSprite;
  return v;
}

function familyMembers(keys: string[]): ReadonlySet<string> {
  return new Set(keys);
}

function autotileRecord(entries: Record<string, LoadedAutotile>): Record<string, LoadedAutotile> {
  return entries;
}

describe('resolveAutotileVariant', () => {
  it('returns null when sprite has no autotile data', () => {
    const result = resolveAutotileVariant('floor', 0, 0, () => null, {});
    expect(result).toBeNull();
  });

  it('returns the synthetic variant key for a concrete variant', () => {
    const result = resolveAutotileVariant('wall', 1, 1, () => 'floor', autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: wallVariants() },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('wall', 0));
    expect(result!.transform).toBeUndefined();
  });

  it('returns correct mask key for surrounded wall (mask 15)', () => {
    const result = resolveAutotileVariant('wall', 0, 0, () => 'wall', autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: wallVariants() },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('wall', 15));
  });

  it('correctly computes mask for partial neighbours', () => {
    // Place wall at (1,1). N=floor, E=wall, S=floor, W=wall → mask = 2 | 8 = 10
    const getNeighbour = (x: number, y: number) => {
      if (x === 2 && y === 1)
        return 'wall'; // E
      if (x === 0 && y === 1)
        return 'wall'; // W
      return 'floor';
    };
    const result = resolveAutotileVariant('wall', 1, 1, getNeighbour, autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: wallVariants() },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('wall', 10));
  });

  it('treats out-of-bounds (null) neighbours as disconnected', () => {
    const getNeighbour = (x: number, _y: number) => {
      if (x < 0)
        return null; // out of bounds
      return 'wall';
    };
    const result = resolveAutotileVariant('wall', 0, 0, getNeighbour, autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: wallVariants() },
    }));
    // W is null → mask bit 8=0. N,E,S are wall → mask 1|2|4 = 7
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('wall', 7));
  });

  it('connects family members when mode is family', () => {
    const getNeighbour = (_x: number, _y: number) => 'basalt_wall';
    const result = resolveAutotileVariant('ice_wall', 0, 0, getNeighbour, autotileRecord({
      ice_wall: {
        familyMembers: familyMembers(['basalt_wall', 'ice_wall']),
        mode: 'family',
        topology: 'wang4',
        variants: wallVariants(),
      },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('ice_wall', 15));
  });

  it('does not connect family members in sameSprite mode', () => {
    const getNeighbour = (_x: number, _y: number) => 'basalt_wall';
    const result = resolveAutotileVariant('ice_wall', 0, 0, getNeighbour, autotileRecord({
      ice_wall: {
        familyMembers: familyMembers(['ice_wall']),
        mode: 'sameSprite',
        topology: 'wang4',
        variants: wallVariants(),
      },
    }));
    // basalt_wall not in family → mask 0
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('ice_wall', 0));
  });

  it('falls back to mask 0 when computed mask is missing from table', () => {
    const incompleteVariants: Record<string, AutotileVariantEntry> = {
      0: wallSprite,
      15: wallFull,
    };
    const getNeighbour = (x: number, _y: number) => {
      if (_y === -1)
        return 'wall'; // N
      if (x === 1)
        return 'wall'; // E
      return 'floor';
    };
    const result = resolveAutotileVariant('wall', 0, 0, getNeighbour, autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: incompleteVariants },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('wall', 0));
  });

  it('returns ref target and transform for ref variants', () => {
    const variantsWithRef: Record<string, AutotileVariantEntry> = {};
    for (let m = 0; m < 16; m++) variantsWithRef[String(m)] = wallFull;
    variantsWithRef['3'] = refVariant; // N+E corner → rotated variant

    const getNeighbour = (x: number, _y: number) => {
      if (_y === -1)
        return 'wall'; // N
      if (x === 1)
        return 'wall'; // E
      return 'floor';
    };
    const result = resolveAutotileVariant('wall', 0, 0, getNeighbour, autotileRecord({
      wall: { familyMembers: familyMembers(['wall']), mode: 'sameSprite', topology: 'wang4', variants: variantsWithRef },
    }));
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe('wall_corner');
    expect(result!.transform).toEqual({ flipX: undefined, flipY: undefined, rotate: 90 });
  });
});

describe('resolveAutotileVariant - blob47 topology', () => {
  // Build a stub blob47 variant table that includes only specific masks we care about.
  const lakeBare: AutotileVariantEntry = { atlas: 'test', index: 100, type: 'atlas' };
  const lakeFull: AutotileVariantEntry = { atlas: 'test', index: 200, type: 'atlas' };
  const lakeMissingNW: AutotileVariantEntry = { atlas: 'test', index: 256, type: 'atlas' };

  function lake8(getNeighbour: (x: number, y: number) => string | null) {
    const variants: Record<string, AutotileVariantEntry> = {
      15: lakeBare, // 4 cards, 0 corners
      127: lakeMissingNW, // 4 cards + NE+SE+SW (missing NW)
      255: lakeFull, // 4 cards + 4 corners
    };
    return resolveAutotileVariant('lake', 0, 0, getNeighbour, {
      lake: { familyMembers: familyMembers(['lake']), mode: 'sameSprite', topology: 'blob47', variants },
    });
  }

  it('clears corner bits when adjacent cardinals are missing', () => {
    // Only N and E cardinals, plus NE corner. Mask should be 3 | 16 = 19.
    // S, W are floor so SE/SW/NW corner bits stay clear.
    const getNeighbour = (x: number, y: number) => {
      if (x === 0 && y === -1)
        return 'lake'; // N
      if (x === 1 && y === 0)
        return 'lake'; // E
      if (x === 1 && y === -1)
        return 'lake'; // NE
      return 'floor';
    };
    const variants: Record<string, AutotileVariantEntry> = { 19: lakeBare };
    const result = resolveAutotileVariant('lake', 0, 0, getNeighbour, {
      lake: { familyMembers: familyMembers(['lake']), mode: 'sameSprite', topology: 'blob47', variants },
    });
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('lake', 19));
  });

  it('produces mask 255 (full interior) when all 8 neighbours connect', () => {
    const result = lake8(() => 'lake');
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('lake', 255));
  });

  it('produces mask 15 (cross) when only the 4 cardinals connect', () => {
    const result = lake8((x, y) => {
      if (x === 0 && y === -1)
        return 'lake';
      if (x === 1 && y === 0)
        return 'lake';
      if (x === 0 && y === 1)
        return 'lake';
      if (x === -1 && y === 0)
        return 'lake';
      return 'floor';
    });
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('lake', 15));
  });

  it('produces mask 127 (interior minus NW corner) when NW is missing', () => {
    const result = lake8((x, y) => {
      // 4 cardinals + NE + SE + SW corners; NW is floor.
      if (x === -1 && y === -1)
        return 'floor'; // NW empty
      return 'lake';
    });
    expect(result).not.toBeNull();
    expect(result!.spriteKey).toBe(autotileVariantKey('lake', 127));
  });

  it('falls back to base sprite when blob47 mask is not in the table', () => {
    // Mask 0 (isolated) is not in the table → resolver returns null and the
    // caller renders the base sprite key.
    const variants: Record<string, AutotileVariantEntry> = { 255: lakeFull };
    const result = resolveAutotileVariant('lake', 0, 0, () => 'floor', {
      lake: { familyMembers: familyMembers(['lake']), mode: 'sameSprite', topology: 'blob47', variants },
    });
    expect(result).toBeNull();
  });
});
