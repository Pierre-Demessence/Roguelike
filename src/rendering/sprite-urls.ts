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

export function getSpriteUrl(glyph: string): string | null {
  if (!urlCache) urlCache = buildCache();
  return urlCache[glyph] ?? null;
}
