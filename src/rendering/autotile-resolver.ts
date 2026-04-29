import type { LoadedAutotile, SpriteTransform } from './sprite-config';

type NeighbourGetter = (x: number, y: number) => string | null;

export interface AutotileResult {
  /** Sprite key to draw (either a pre-loaded variant key or a ref target). */
  spriteKey: string;
  /** Transform to apply, if the variant was a transform ref. */
  transform?: SpriteTransform;
}

/**
 * Compute the autotile mask for a cell.
 *
 * - wang4 topology: 4-bit cardinal mask (N=1, E=2, S=4, W=8).
 * - blob47 topology: 8-bit extended mask. Cardinals occupy bits 0..3, corners
 *   bits 4..7 (NE=16, SE=32, SW=64, NW=128). A corner bit is set only when its
 *   two adjacent cardinals are also set, collapsing the 256 raw combinations
 *   to 47 canonical cases.
 */
function computeMask(
  spriteKey: string,
  x: number,
  y: number,
  getNeighbour: NeighbourGetter,
  autotile: LoadedAutotile,
): number {
  const family = autotile.familyMembers;
  let mask = 0;
  const n = connects(spriteKey, getNeighbour(x, y - 1), family);
  const e = connects(spriteKey, getNeighbour(x + 1, y), family);
  const s = connects(spriteKey, getNeighbour(x, y + 1), family);
  const w = connects(spriteKey, getNeighbour(x - 1, y), family);
  if (n)
    mask |= 1;
  if (e)
    mask |= 2;
  if (s)
    mask |= 4;
  if (w)
    mask |= 8;
  if (autotile.topology === 'blob47') {
    if (n && e && connects(spriteKey, getNeighbour(x + 1, y - 1), family))
      mask |= 16;
    if (s && e && connects(spriteKey, getNeighbour(x + 1, y + 1), family))
      mask |= 32;
    if (s && w && connects(spriteKey, getNeighbour(x - 1, y + 1), family))
      mask |= 64;
    if (n && w && connects(spriteKey, getNeighbour(x - 1, y - 1), family))
      mask |= 128;
  }
  return mask;
}

function connects(
  selfKey: string,
  neighbourKey: string | null,
  family: ReadonlySet<string>,
): boolean {
  if (neighbourKey === null)
    return false;
  if (neighbourKey === selfKey)
    return true;
  return family.has(neighbourKey);
}

/** Synthetic sprite key for a pre-loaded autotile variant. */
export function autotileVariantKey(spriteKey: string, mask: number): string {
  return `__autotile:${spriteKey}:${mask}`;
}

/**
 * Resolve the autotile variant for a sprite at coordinates (x, y).
 *
 * Returns the sprite key to draw (pre-loaded variant or ref target) and
 * optional transform, or `null` if the sprite has no autotile data.
 *
 * @param spriteKey  The sprite key being rendered at (x, y).
 * @param x          Map X coordinate.
 * @param y          Map Y coordinate.
 * @param getNeighbour  Callback returning the sprite key at (nx, ny),
 *                      or `null` if out of bounds / unexplored.
 * @param autotile   The loaded autotile data from the sprite source.
 */
export function resolveAutotileVariant(
  spriteKey: string,
  x: number,
  y: number,
  getNeighbour: NeighbourGetter,
  autotile: Record<string, LoadedAutotile>,
): AutotileResult | null {
  const cfg = autotile[spriteKey];
  if (!cfg)
    return null;

  const mask = computeMask(spriteKey, x, y, getNeighbour, cfg);
  const maskKey = String(mask);
  const entry = cfg.variants[maskKey];

  // Pre-loaded concrete variant → synthetic key.
  if (entry) {
    if ('ref' in entry) {
      return { spriteKey: entry.ref, transform: { flipX: entry.flipX, flipY: entry.flipY, rotate: entry.rotate } };
    }
    return { spriteKey: autotileVariantKey(spriteKey, mask) };
  }

  // Missing mask — fall back to mask 0 variant.
  const fallback = cfg.variants['0'];
  if (fallback) {
    if ('ref' in fallback) {
      return { spriteKey: fallback.ref, transform: { flipX: fallback.flipX, flipY: fallback.flipY, rotate: fallback.rotate } };
    }
    return { spriteKey: autotileVariantKey(spriteKey, 0) };
  }

  return null;
}
