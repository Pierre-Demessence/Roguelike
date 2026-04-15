export interface ImageSpriteEntry {
  chromakeyColor?: string;
  materialChromakey?: boolean;
  type: 'image';
  url: string;
}

export interface AtlasIndexSpriteEntry {
  atlas: string;
  chromakeyColor?: string;
  index: number;
  materialChromakey?: boolean;
  type: 'atlas';
}

export interface AtlasRegionSpriteEntry {
  atlas: string;
  chromakeyColor?: string;
  h?: number;
  materialChromakey?: boolean;
  type: 'atlas';
  w?: number;
  x: number;
  y: number;
}

export type SpriteEntry = AtlasIndexSpriteEntry | AtlasRegionSpriteEntry | ImageSpriteEntry;

export interface AtlasConfig {
  tileHeight?: number;
  tileWidth?: number;
  /** Pixels matching this color will be made transparent (e.g. '#FF00FF'). */
  transparencyColor?: string;
  url: string;
}

export interface SpritePackConfig {
  name: string;
  atlases?: Record<string, AtlasConfig | string>;
  /**
   * Sprite key → source mapping.
   * Shorthand string values are treated as `{ type: 'image', url: value }`.
   *
   * Keys match the renderer's sprite keys:
   * - Map tiles: `'wall'`, `'floor'`, `'stairsDown'`
   * - Entities: `spriteKey` values (e.g. `'dagger'`, `'human'`, `'orc'`)
   * - Material variants: `'dagger-iron'`, `'longSword-steel'` (hand-crafted overrides)
   * - Glyph fallbacks: `'/'`, `'@'`, `'!'` etc.
   */
  sprites: Record<string, SpriteEntry | string>;
}

export type SpriteMap = Record<string, HTMLCanvasElement>;
