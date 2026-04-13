import type { SpriteMap } from './tiles';

import { generateSprites } from './tiles';

let urlCache: Record<string, string> | null = null;
let customSprites: SpriteMap | null = null;

function buildCache(): Record<string, string> {
  const sprites = customSprites ?? generateSprites();
  const urls: Record<string, string> = {};
  for (const [key, canvas] of Object.entries(sprites)) {
    urls[key] = canvas.toDataURL('image/png');
  }
  return urls;
}

/** Return a data-URI for a glyph's sprite (lazily generates all sprites on first call). */
export function getSpriteUrl(glyph: string): string | null {
  if (!urlCache)
    urlCache = buildCache();
  return urlCache[glyph] ?? null;
}

/**
 * Resolve a sprite URL using the same composite key fallback chain
 * as the tile renderer: spriteKey-materialId → spriteKey → glyph.
 */
export function resolveSpriteUrl(
  glyph: string,
  spriteKey?: string,
  materialId?: string,
): string | null {
  if (!urlCache)
    urlCache = buildCache();

  if (spriteKey && materialId) {
    const composite = urlCache[`${spriteKey}-${materialId}`];
    if (composite)
      return composite;
  }
  if (spriteKey) {
    const keyed = urlCache[spriteKey];
    if (keyed)
      return keyed;
  }
  return urlCache[glyph] ?? null;
}

/** Replace the sprite source used for URL generation and clear the cache. */
export function setSpriteSource(sprites: SpriteMap): void {
  customSprites = sprites;
  urlCache = null;
}

/** Force rebuild of the URL cache on next access. */
export function invalidateSpriteUrlCache(): void {
  urlCache = null;
}
