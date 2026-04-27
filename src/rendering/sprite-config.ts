import type { TerrainMaterialConfigMap, TerrainMaterialPalette } from '@/types';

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

export interface SpriteRuleConfig {
  base: string;
  sprite: SpriteEntry | string;
  tags: string[];
}

export type TerrainSpriteBaseKey = 'floor' | 'stairsDown' | 'wall';

export interface TerrainSpriteVariantConfig {
  spriteKey: string;
  weight: number;
}

export type TerrainVariantConfig = Partial<Record<TerrainSpriteBaseKey, TerrainSpriteVariantConfig[]>>;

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
   * Ordered fallback rules for item sprites. First matching rule wins.
   * Rules match a renderable's base sprite key and effective item tags.
   */
  spriteRules?: SpriteRuleConfig[];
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
  /**
   * Optional terrain material color overrides. These colors drive chromakey
   * tinting for terrain sprites and glyph fallback colors.
   */
  terrainMaterials?: TerrainMaterialConfigMap;
  /**
   * Weighted terrain sprite variants by base terrain key. The renderer picks a
   * stable variant per tile from the tile's persisted visual seed.
   */
  terrainVariants?: TerrainVariantConfig;
}

export type SpriteMap = Record<string, HTMLCanvasElement>;

export interface LoadedSpriteRule {
  base: string;
  spriteKey: string;
  tags: readonly string[];
}

export interface LoadedSpriteSource {
  /** Sprite keys generated from chromakey tinting rather than declared by the pack. */
  generatedSpriteKeys?: ReadonlySet<string>;
  spriteRules: LoadedSpriteRule[];
  sprites: SpriteMap;
  terrainMaterials?: TerrainMaterialPalette;
  terrainVariants?: TerrainVariantConfig;
}
