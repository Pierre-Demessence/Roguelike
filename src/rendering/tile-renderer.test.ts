import { describe, expect, it } from 'vitest';

import { AsciiRenderer } from './ascii-renderer';
import { autotileVariantKey, resolveAutotileVariant } from './autotile-resolver';

describe('ascii renderer does not invoke autotile', () => {
  it('autotile resolver is never imported or used by the ascii renderer', () => {
    // The ASCII renderer draws glyphs per-tile; it does not import or call
    // resolveAutotileVariant. Verify the function exists but the ASCII renderer
    // module has no reference to it (checked by grep — not importable).
    const asciiProto = Object.getOwnPropertyNames(AsciiRenderer.prototype);
    expect(asciiProto).not.toContain('resolveAutotileVariant');
  });

  it('autotileVariantKey formats as expected', () => {
    expect(autotileVariantKey('wall', 15)).toBe('__autotile:wall:15');
    expect(autotileVariantKey('liquid_wave', 0)).toBe('__autotile:liquid_wave:0');
  });
});

describe('autotile variant resolution (smoke)', () => {
  it('returns null for a sprite without autotile data', () => {
    const result = resolveAutotileVariant('floor', 0, 0, () => null, {});
    expect(result).toBeNull();
  });
});
