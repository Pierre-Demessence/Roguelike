import type { LoadedSpriteRule, LoadedSpriteSource } from './sprite-config';

import { describe, expect, it } from 'vitest';

import { resolveSpriteKey } from './sprite-resolver';

const canvas = {} as HTMLCanvasElement;

function source(keys: string[], spriteRules: LoadedSpriteRule[] = []): LoadedSpriteSource {
  return {
    spriteRules,
    sprites: Object.fromEntries(keys.map(key => [key, canvas])),
  };
}

describe('resolveSpriteKey', () => {
  it('uses exact base-material sprites before tag rules', () => {
    const spriteSource = source(['armor-iron', '__spriteRule:0', 'armor'], [
      { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
    ]);

    expect(resolveSpriteKey(spriteSource, {
      glyph: '[',
      materialId: 'iron',
      spriteKey: 'armor',
      spriteTags: ['material.metal', 'armor.heavy'],
    })).toBe('armor-iron');
  });

  it('uses the first matching ordered rule', () => {
    const spriteSource = source(['__spriteRule:0', '__spriteRule:1', 'armor'], [
      { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
      { base: 'armor', spriteKey: '__spriteRule:1', tags: ['armor.heavy'] },
    ]);

    expect(resolveSpriteKey(spriteSource, {
      glyph: '[',
      materialId: 'iron',
      spriteKey: 'armor',
      spriteTags: ['material.metal', 'armor.heavy'],
    })).toBe('__spriteRule:0');
  });

  it('requires every tag in a rule to be present', () => {
    const spriteSource = source(['__spriteRule:0', '__spriteRule:1', 'armor'], [
      { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal', 'armor.heavy'] },
      { base: 'armor', spriteKey: '__spriteRule:1', tags: ['armor.heavy'] },
    ]);

    expect(resolveSpriteKey(spriteSource, {
      glyph: '[',
      materialId: 'bone',
      spriteKey: 'armor',
      spriteTags: ['armor.heavy'],
    })).toBe('__spriteRule:1');
  });

  it('uses material chromakey variants generated for matching rules', () => {
    const spriteSource = source(['__spriteRule:0', '__spriteRule:0-iron'], [
      { base: 'helmet', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
    ]);

    expect(resolveSpriteKey(spriteSource, {
      glyph: '^',
      materialId: 'iron',
      spriteKey: 'helmet',
      spriteTags: ['material.metal'],
    })).toBe('__spriteRule:0-iron');
  });

  it('falls back to base and glyph sprites when rules do not match', () => {
    expect(resolveSpriteKey(source(['armor', '[']), {
      glyph: '[',
      materialId: 'leather',
      spriteKey: 'armor',
      spriteTags: ['material.leather'],
    })).toBe('armor');

    expect(resolveSpriteKey(source(['[']), {
      glyph: '[',
      materialId: 'leather',
      spriteKey: 'armor',
      spriteTags: ['material.leather'],
    })).toBe('[');
  });

  it('does not apply rules when renderables have no sprite tags', () => {
    const spriteSource = source(['__spriteRule:0', 'armor'], [
      { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
    ]);

    expect(resolveSpriteKey(spriteSource, { glyph: '[', materialId: 'iron', spriteKey: 'armor' })).toBe('armor');
  });
});
