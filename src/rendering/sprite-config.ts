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

/**
 * A tile in a preset's `tiles` map. Either a ref to a top-level sprite or an
 * inline concrete descriptor, plus an optional canonical orient declaring
 * which mask the painted tile depicts.
 */
export interface AutotileTile extends SpriteTransform {
  atlas?: string;
  chromakeyColor?: string;
  h?: number;
  index?: number;
  materialChromakey?: boolean;
  /** Canonical orientation of the painted tile. Required for ambiguous roles. */
  orient?: string;
  ref?: string;
  type?: 'atlas' | 'image';
  url?: string;
  w?: number;
  x?: number;
  y?: number;
}

export interface AutotileSource {
  atlas?: string;
  layout?: 'contiguous' | 'scattered';
  /** [col, row] in tile units inside the atlas; only meaningful for contiguous. */
  order?: 'colMajor' | 'rowMajor';
  origin?: [number, number];
  /** [rows, cols]; defaults from preset when omitted. */
  shape?: [number, number];
}

export interface AutotileSymmetry {
  flipX?: boolean;
  flipY?: boolean;
  rotate?: boolean;
}

export interface AutotileConfig {
  /**
   * Default chromakey color for sprites generated from contiguous source.
   * Inline `tiles` entries can override per tile.
   */
  chromakeyColor?: string;
  /** Optional fallback rules for uncovered masks/roles. */
  fallbacks?: Record<string, string>;
  /** Family name from the pack's top-level families map. Required when mode is 'family'. */
  family?: string;
  /** Default materialChromakey for sprites generated from contiguous source. */
  materialChromakey?: boolean;
  /** Connection mode: 'sameSprite' or 'family'. Default: 'sameSprite'. */
  mode?: 'family' | 'sameSprite';
  /**
   * Optional explicit overrides keyed by mask string '0'..'15'. Wins over
   * preset/symmetry-derived entries.
   */
  overrides?: Record<string, AutotileVariantEntry>;
  /** Preset name selecting topology and role vocabulary. */
  preset: string;
  /** Atlas + region for contiguous layouts. */
  source?: AutotileSource;
  /** Opt-in symmetry. With `rotate: true`, one canonical tile per role expands to all rotations. */
  symmetry?: AutotileSymmetry;
  /** Sparse role → tile map for scattered layouts (or overrides on contiguous). */
  tiles?: Record<string, AutotileTile>;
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
  /**
   * Mask topology:
   * - 'wang4': 4-bit cardinal mask (N=1, E=2, S=4, W=8), variants keyed '0'..'15'.
   * - 'blob47': 8-bit extended mask (cardinals + corners), variants keyed '0'..'255'.
   *   Corner bits are cleared by the resolver when their two adjacent cardinals
   *   are not both set, collapsing 256 raw masks to the 47 canonical cases.
   */
  topology: 'blob47' | 'wang4';
  /** Variant table keyed by mask string. Mask space depends on topology. */
  variants: Record<string, AutotileVariantEntry>;
}

export interface LoadedSpriteRule {
  base: string;
  spriteKey: string;
  tags: readonly string[];
}

/** Base canvas + chromakey color for a sprite that supports material chromakey tinting. */
export interface ChromakeyBase {
  canvas: HTMLCanvasElement;
  chromakeyColor: string;
}

export interface LoadedSpriteSource {
  /** Per-sprite-key autotile data. Keys only exist for sprites that declare autotile. */
  autotile: Record<string, LoadedAutotile>;
  /**
   * Per-base-sprite chromakey metadata. Drives lazy generation of `${baseKey}-${tintId}`
   * variants on first lookup. Mutated by `ensureTintedSprite` as variants get cached
   * into `sprites` / `generatedSpriteKeys`.
   */
  chromakeyBases?: Map<string, ChromakeyBase>;
  /** Sprite keys generated from chromakey tinting rather than declared by the pack. */
  generatedSpriteKeys?: Set<string>;
  /** Transform metadata for sprite keys that are transform refs (`{ ref, rotate?, flipX?, flipY? }`). */
  spriteRefs: Record<string, SpriteTransform>;
  spriteRules: LoadedSpriteRule[];
  sprites: SpriteMap;
  terrainVariants?: TerrainVariantConfig;
  /** tintId → fgColor lookup for lazy chromakey colorization. */
  tintColors?: Map<string, string>;
}
