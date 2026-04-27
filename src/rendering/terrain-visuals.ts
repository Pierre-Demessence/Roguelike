import type { LoadedSpriteSource, TerrainSpriteBaseKey, TerrainSpriteVariantConfig } from './sprite-config';
import type { Tile } from '@/types';

import { defaultMaterialForTileType, TileType } from '@/types';

export const TERRAIN_SPRITE_KEYS: Record<TileType, TerrainSpriteBaseKey> = {
  [TileType.Floor]: 'floor',
  [TileType.StairsDown]: 'stairsDown',
  [TileType.Wall]: 'wall',
};

export function terrainSeedUnit(visualSeed: number): number {
  return ((visualSeed >>> 0) + 0.5) / 0x100000000;
}

function terrainSpriteExists(source: LoadedSpriteSource, tile: Tile, spriteKey: string): boolean {
  const materialId = tile.materialId ?? defaultMaterialForTileType(tile.type);
  return !!source.sprites[`${spriteKey}-${materialId}`] || !!source.sprites[spriteKey];
}

function eligibleVariants(
  source: LoadedSpriteSource,
  tile: Tile,
  variants: readonly TerrainSpriteVariantConfig[],
): TerrainSpriteVariantConfig[] {
  return variants.filter(variant => variant.weight > 0 && terrainSpriteExists(source, tile, variant.spriteKey));
}

export function resolveTerrainSpriteKey(source: LoadedSpriteSource, tile: Tile): TerrainSpriteBaseKey | string {
  const baseKey = TERRAIN_SPRITE_KEYS[tile.type];
  const variants = eligibleVariants(source, tile, source.terrainVariants?.[baseKey] ?? []);
  if (variants.length === 0)
    return baseKey;

  const totalWeight = variants.reduce((sum, variant) => sum + variant.weight, 0);
  const target = terrainSeedUnit(tile.visualSeed) * totalWeight;
  let cursor = 0;

  for (const variant of variants) {
    cursor += variant.weight;
    if (target < cursor)
      return variant.spriteKey;
  }

  return variants.at(-1)!.spriteKey;
}
