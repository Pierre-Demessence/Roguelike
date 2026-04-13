import type { AtlasIndexSpriteEntry, AtlasRegionSpriteEntry, ImageSpriteEntry, SpriteEntry } from './sprite-config';

import { describe, expect, it } from 'vitest';

import { isAtlasIndex, normalizeAtlas, normalizeEntry, parseHexColor } from './sprite-loader';

// ---------------------------------------------------------------------------
// parseHexColor
// ---------------------------------------------------------------------------
describe('parseHexColor', () => {
  it('parses white', () => {
    expect(parseHexColor('#FFFFFF')).toEqual([255, 255, 255]);
  });

  it('parses black', () => {
    expect(parseHexColor('#000000')).toEqual([0, 0, 0]);
  });

  it('parses arbitrary color', () => {
    expect(parseHexColor('#1A2B3C')).toEqual([26, 43, 60]);
  });

  it('is case-insensitive', () => {
    expect(parseHexColor('#aabbcc')).toEqual([170, 187, 204]);
  });

  it('expands shorthand #RGB to full values', () => {
    expect(parseHexColor('#fff')).toEqual([255, 255, 255]);
    expect(parseHexColor('#a86')).toEqual([170, 136, 102]);
    expect(parseHexColor('#000')).toEqual([0, 0, 0]);
  });

  it('throws on missing hash', () => {
    expect(() => parseHexColor('FFFFFF')).toThrow('Invalid hex color');
  });

  it('throws on 4- or 5-digit hex', () => {
    expect(() => parseHexColor('#abcd')).toThrow('Invalid hex color');
  });

  it('throws on invalid hex digits', () => {
    expect(() => parseHexColor('#GGGGGG')).toThrow('Invalid hex color');
  });

  it('throws on empty string', () => {
    expect(() => parseHexColor('')).toThrow('Invalid hex color');
  });
});

// ---------------------------------------------------------------------------
// normalizeEntry
// ---------------------------------------------------------------------------
describe('normalizeEntry', () => {
  it('converts string to ImageSpriteEntry', () => {
    const result = normalizeEntry('/sprites/player.png');
    expect(result).toEqual({ type: 'image', url: '/sprites/player.png' });
  });

  it('passes through image entry unchanged', () => {
    const entry: ImageSpriteEntry = { type: 'image', url: '/a.png' };
    expect(normalizeEntry(entry)).toBe(entry);
  });

  it('passes through atlas index entry unchanged', () => {
    const entry: AtlasIndexSpriteEntry = { atlas: 'main', index: 5, type: 'atlas' };
    expect(normalizeEntry(entry)).toBe(entry);
  });

  it('passes through atlas region entry unchanged', () => {
    const entry: AtlasRegionSpriteEntry = { atlas: 'main', type: 'atlas', x: 0, y: 0 };
    expect(normalizeEntry(entry)).toBe(entry);
  });
});

// ---------------------------------------------------------------------------
// normalizeAtlas
// ---------------------------------------------------------------------------
describe('normalizeAtlas', () => {
  it('converts string to AtlasConfig', () => {
    expect(normalizeAtlas('/tileset.png')).toEqual({ url: '/tileset.png' });
  });

  it('passes through object unchanged', () => {
    const cfg = { tileHeight: 16, tileWidth: 16, url: '/tileset.png' };
    expect(normalizeAtlas(cfg)).toBe(cfg);
  });
});

// ---------------------------------------------------------------------------
// isAtlasIndex
// ---------------------------------------------------------------------------
describe('isAtlasIndex', () => {
  it('returns true for atlas entry with index', () => {
    const entry: SpriteEntry = { atlas: 'main', index: 3, type: 'atlas' };
    expect(isAtlasIndex(entry)).toBe(true);
  });

  it('returns false for atlas entry with x/y', () => {
    const entry: SpriteEntry = { atlas: 'main', type: 'atlas', x: 0, y: 0 };
    expect(isAtlasIndex(entry)).toBe(false);
  });

  it('returns false for image entry', () => {
    const entry: SpriteEntry = { type: 'image', url: '/a.png' };
    expect(isAtlasIndex(entry)).toBe(false);
  });
});
