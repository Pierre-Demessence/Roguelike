import type { LoadedAutotile, SpriteTransform } from './sprite-config';

type NeighbourGetter = (x: number, y: number) => string | null;

export interface AutotileResult {
  /** Sprite key to draw (either a pre-loaded variant key or a ref target). */
  spriteKey: string;
  /** Transform to apply, if the variant was a transform ref. */
  transform?: SpriteTransform;
}

/** 4-bit Wang mask: N=1, E=2, S=4, W=8. */
function computeMask(
  spriteKey: string,
  x: number,
  y: number,
  getNeighbour: NeighbourGetter,
  autotile: LoadedAutotile,
): number {
  const family = autotile.familyMembers;
  let mask = 0;
  if (connects(spriteKey, getNeighbour(x, y - 1), family))
    mask |= 1; // N
  if (connects(spriteKey, getNeighbour(x + 1, y), family))
    mask |= 2; // E
  if (connects(spriteKey, getNeighbour(x, y + 1), family))
    mask |= 4; // S
  if (connects(spriteKey, getNeighbour(x - 1, y), family))
    mask |= 8; // W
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
