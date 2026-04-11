import { generateSprites } from './tiles';

let urlCache: Record<string, string> | null = null;

function buildCache(): Record<string, string> {
  const sprites = generateSprites();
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
