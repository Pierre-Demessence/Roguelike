import type { LoadedSpriteSource, TerrainSpriteBaseKey, TerrainSpriteVariantConfig } from './sprite-config';
import type { Tile } from '@/types';

import { getTileDef } from '@/types';

const TERRAIN_SPRITE_KEYS: Record<string, TerrainSpriteBaseKey> = {
  basalt_wall: 'wall',
  flagstone_floor: 'floor',
  stairs_down: 'stairsDown',
};

export function terrainSeedUnit(visualSeed: number): number {
  return ((visualSeed >>> 0) + 0.5) / 0x100000000;
}

function terrainSpriteKey(tile: Tile): TerrainSpriteBaseKey | string {
  return TERRAIN_SPRITE_KEYS[tile.tileId] ?? getTileDef(tile.tileId).sprite;
}

function terrainSpriteExists(source: LoadedSpriteSource, spriteKey: string): boolean {
  return !!source.sprites[spriteKey];
}

function eligibleVariants(
  source: LoadedSpriteSource,
  variants: readonly TerrainSpriteVariantConfig[],
): TerrainSpriteVariantConfig[] {
  return variants.filter(variant => variant.weight > 0 && terrainSpriteExists(source, variant.spriteKey));
}

export function resolveTerrainSpriteKey(source: LoadedSpriteSource, tile: Tile): TerrainSpriteBaseKey | string {
  const baseKey = terrainSpriteKey(tile);
  const variants = eligibleVariants(source, source.terrainVariants?.[baseKey as TerrainSpriteBaseKey] ?? []);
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
