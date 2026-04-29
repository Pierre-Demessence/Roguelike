import type { LoadedSpriteSource, SpriteMap } from './sprite-config';

import { resolveSpriteKey } from './sprite-resolver';

let urlCache: Record<string, string> = {};
let customSpriteSource: LoadedSpriteSource | null = null;

function emptySource(): LoadedSpriteSource {
  return { autotile: {}, generatedSpriteKeys: new Set(), spriteRefs: {}, spriteRules: [], sprites: {} };
}

function isLoadedSpriteSource(source: LoadedSpriteSource | SpriteMap): source is LoadedSpriteSource {
  const candidate = source as Partial<LoadedSpriteSource>;
  return !!candidate.sprites && Array.isArray(candidate.spriteRules);
}

function normalizeSpriteSource(source: LoadedSpriteSource | SpriteMap): LoadedSpriteSource {
  if (isLoadedSpriteSource(source))
    return source;
  return { autotile: {}, generatedSpriteKeys: new Set(), spriteRefs: {}, spriteRules: [], sprites: source };
}

function currentSource(): LoadedSpriteSource {
  return customSpriteSource ?? emptySource();
}

function getOrBuildUrl(source: LoadedSpriteSource, key: string): string | null {
  const cached = urlCache[key];
  if (cached)
    return cached;
  const canvas = source.sprites[key];
  if (!canvas)
    return null;
  const url = canvas.toDataURL('image/png');
  urlCache[key] = url;
  return url;
}

/** Return a data-URI for a glyph's sprite. */
export function getSpriteUrl(glyph: string): string | null {
  return getOrBuildUrl(currentSource(), glyph);
}

/**
 * Resolve a sprite URL using the same composite key fallback chain
 * as the tile renderer: spriteKey-materialId → spriteKey → glyph.
 */
export function resolveSpriteUrl(
  glyph: string,
  spriteKey?: string,
  materialId?: string,
  spriteTags?: readonly string[],
): string | null {
  const source = currentSource();
  const key = resolveSpriteKey(source, { glyph, materialId, spriteKey, spriteTags });
  return key ? getOrBuildUrl(source, key) : null;
}

/** Replace the sprite source used for URL generation and clear the cache. */
export function setSpriteSource(source: LoadedSpriteSource | SpriteMap): void {
  customSpriteSource = normalizeSpriteSource(source);
  urlCache = {};
}

/** Force rebuild of the URL cache on next access. */
export function invalidateSpriteUrlCache(): void {
  urlCache = {};
}
