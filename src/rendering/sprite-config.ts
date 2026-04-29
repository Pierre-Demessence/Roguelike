import type { TerrainMaterialConfigMap, TerrainMaterialPalette } from '@/types';

export interface ImageSpriteEntry {
  autotile?: AutotileConfig;
  chromakeyColor?: string;
  materialChromakey?: boolean;
  type: 'image';
  url: string;
}

export interface AtlasIndexSpriteEntry {
  atlas: string;
  autotile?: AutotileConfig;
  chromakeyColor?: string;
  index: number;
  materialChromakey?: boolean;
  type: 'atlas';
}

export interface AtlasRegionSpriteEntry {
  atlas: string;
  autotile?: AutotileConfig;
  chromakeyColor?: string;
  h?: number;
  materialChromakey?: boolean;
  type: 'atlas';
  w?: number;
  x: number;
  y: number;
}

/** Sprite transform: flip order is flipX → flipY → rotate, tile centre pivot. */
export interface SpriteTransform {
  flipX?: boolean;
  flipY?: boolean;
  rotate?: 0 | 90 | 180 | 270;
}

/** Reference to another sprite key with optional transform. */
export interface SpriteRefEntry extends SpriteTransform {
  ref: string;
}

export type SpriteEntry = AtlasIndexSpriteEntry | AtlasRegionSpriteEntry | ImageSpriteEntry | SpriteRefEntry;

/** A concrete (non-ref) sprite entry — image, atlas index, or atlas region. */
export type ConcreteSpriteEntry = AtlasIndexSpriteEntry | AtlasRegionSpriteEntry | ImageSpriteEntry;

/** A variant inside an autotile table — either a concrete sprite or a transform reference. */
export type AutotileVariantEntry = SpriteEntry | SpriteRefEntry;

export interface AutotileConfig {
  /** Family name from the pack's top-level families map. Required when mode is 'family'. */
  family?: string;
  /** Connection mode: 'sameSprite' or 'family'. */
  mode: 'sameSprite' | 'family';
  /** Mask shape. V1: 'wang4' (4-bit, 16 variants). */
  shape?: 'wang4';
  /** Variant table keyed by 4-bit mask string '0'..'15'. */
  variants: Record<string, AutotileVariantEntry>;
}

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
   * Optional sprite families. A sprite with autotile mode 'family' connects
   * to neighbours rendering any sprite key in the same family.
   */
  families?: Record<string, string[]>;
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

/** Resolved autotile data for a sprite key, ready for the renderer. */
export interface LoadedAutotile {
  /** Resolved set of sprite keys that this sprite autotiles against. */
  familyMembers: ReadonlySet<string>;
  /** Connection mode: 'sameSprite' or 'family'. */
  mode: 'sameSprite' | 'family';
  /** Variant table keyed by 4-bit mask string '0'..'15'. */
  variants: Record<string, AutotileVariantEntry>;
}

export interface LoadedSpriteRule {
  base: string;
  spriteKey: string;
  tags: readonly string[];
}

export interface LoadedSpriteSource {
  /** Per-sprite-key autotile data. Keys only exist for sprites that declare autotile. */
  autotile: Record<string, LoadedAutotile>;
  /** Sprite keys generated from chromakey tinting rather than declared by the pack. */
  generatedSpriteKeys?: ReadonlySet<string>;
  /** Transform metadata for sprite keys that are transform refs (`{ ref, rotate?, flipX?, flipY? }`). */
  spriteRefs: Record<string, SpriteTransform>;
  spriteRules: LoadedSpriteRule[];
  sprites: SpriteMap;
  terrainMaterials?: TerrainMaterialPalette;
  terrainVariants?: TerrainVariantConfig;
}
