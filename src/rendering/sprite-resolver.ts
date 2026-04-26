import type { LoadedSpriteSource } from './sprite-config';

export interface SpriteKeyRequest {
  glyph: string;
  materialId?: string;
  spriteKey?: string;
  spriteTags?: readonly string[];
}

function hasAllTags(requiredTags: readonly string[], availableTags: ReadonlySet<string>): boolean {
  return requiredTags.every(tag => availableTags.has(tag));
}

function isGeneratedSprite(source: LoadedSpriteSource, key: string): boolean {
  return source.generatedSpriteKeys?.has(key) ?? false;
}

function resolveTintedExact(source: LoadedSpriteSource, key: string, tintId: string): string {
  const tintedKey = `${key}-${tintId}`;
  if (source.sprites[tintedKey] && isGeneratedSprite(source, tintedKey))
    return tintedKey;
  return key;
}

export function resolveSpriteKey(source: LoadedSpriteSource, request: SpriteKeyRequest): string | undefined {
  const { glyph, materialId, spriteKey, spriteTags } = request;
  const { spriteRules, sprites } = source;
  let compositeKey: string | undefined;

  if (spriteKey && materialId) {
    compositeKey = `${spriteKey}-${materialId}`;
    if (sprites[compositeKey] && !isGeneratedSprite(source, compositeKey))
      return resolveTintedExact(source, compositeKey, materialId);
  }

  if (spriteKey && spriteTags && spriteTags.length > 0) {
    const availableTags = new Set(spriteTags);
    for (const rule of spriteRules) {
      if (rule.base !== spriteKey || !hasAllTags(rule.tags, availableTags))
        continue;
      if (materialId) {
        const materialRuleKey = `${rule.spriteKey}-${materialId}`;
        if (sprites[materialRuleKey])
          return materialRuleKey;
      }
      if (sprites[rule.spriteKey])
        return rule.spriteKey;
    }
  }

  if (compositeKey && sprites[compositeKey])
    return compositeKey;

  if (spriteKey && sprites[spriteKey])
    return spriteKey;
  if (sprites[glyph])
    return glyph;
  return undefined;
}
