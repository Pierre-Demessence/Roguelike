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

export function resolveSpriteKey(source: LoadedSpriteSource, request: SpriteKeyRequest): string | undefined {
  const { glyph, materialId, spriteKey, spriteTags } = request;
  const { spriteRules, sprites } = source;

  if (spriteKey && materialId) {
    const compositeKey = `${spriteKey}-${materialId}`;
    if (sprites[compositeKey])
      return compositeKey;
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

  if (spriteKey && sprites[spriteKey])
    return spriteKey;
  if (sprites[glyph])
    return glyph;
  return undefined;
}
