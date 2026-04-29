import type { LoadedSpriteSource, SpriteMap } from './sprite-config';

import { resolveSpriteKey } from './sprite-resolver';

let urlCache: Record<string, string> | null = null;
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

function buildCache(): Record<string, string> {
  const { sprites } = currentSource();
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
  spriteTags?: readonly string[],
): string | null {
  if (!urlCache)
    urlCache = buildCache();

  const key = resolveSpriteKey(currentSource(), { glyph, materialId, spriteKey, spriteTags });
  return key ? urlCache[key] ?? null : null;
}

/** Replace the sprite source used for URL generation and clear the cache. */
export function setSpriteSource(source: LoadedSpriteSource | SpriteMap): void {
  customSpriteSource = normalizeSpriteSource(source);
  urlCache = null;
}

/** Force rebuild of the URL cache on next access. */
export function invalidateSpriteUrlCache(): void {
  urlCache = null;
}
