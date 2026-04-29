import type { LoadedSpriteSource } from './sprite-config';

import { afterEach, describe, expect, it } from 'vitest';

import { resolveSpriteUrl, setSpriteSource } from './sprite-urls';

function canvas(url: string): HTMLCanvasElement {
  return { toDataURL: () => url } as HTMLCanvasElement;
}

function setSource(source: LoadedSpriteSource): void {
  setSpriteSource(source);
}

afterEach(() => {
  setSource({ autotile: {}, spriteRefs: {}, spriteRules: [], sprites: {} });
});

describe('resolveSpriteUrl', () => {
  it('uses ordered tag rules between exact pair and base fallback', () => {
    setSource({
      autotile: {},
      spriteRefs: {},
      spriteRules: [
        { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
      ],
      sprites: {
        '__spriteRule:0': canvas('rule'),
        'armor': canvas('base'),
      },
    });

    expect(resolveSpriteUrl('[', 'armor', 'iron', ['material.metal', 'armor.heavy'])).toBe('rule');
  });

  it('keeps exact pair lookup ahead of ordered tag rules', () => {
    setSource({
      autotile: {},
      spriteRefs: {},
      spriteRules: [
        { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
      ],
      sprites: {
        '__spriteRule:0': canvas('rule'),
        'armor': canvas('base'),
        'armor-iron': canvas('exact'),
      },
    });

    expect(resolveSpriteUrl('[', 'armor', 'iron', ['material.metal', 'armor.heavy'])).toBe('exact');
  });

  it('uses ordered tag rules before generated exact pairs', () => {
    setSource({
      autotile: {},
      generatedSpriteKeys: new Set(['armor-iron']),
      spriteRefs: {},
      spriteRules: [
        { base: 'armor', spriteKey: '__spriteRule:0', tags: ['material.metal'] },
      ],
      sprites: {
        '__spriteRule:0': canvas('rule'),
        'armor': canvas('base'),
        'armor-iron': canvas('generated'),
      },
    });

    expect(resolveSpriteUrl('[', 'armor', 'iron', ['material.metal', 'armor.heavy'])).toBe('rule');
  });
});
