export const TileType = {
  Floor: 1,
  StairsDown: 2,
  Wall: 0,
} as const;
export type TileType = (typeof TileType)[keyof typeof TileType];

export const TileMaterialId = {
  Basalt: 'basalt',
  Flagstone: 'flagstone',
  Marble: 'marble',
  Stairs: 'stairs',
} as const;
export type TileMaterialId = (typeof TileMaterialId)[keyof typeof TileMaterialId] | (string & {});

export interface TileMaterialDefinition {
  id: TileMaterialId;
  name: string;
  darkFgColor: string;
  fgColor: string;
}

export interface TerrainMaterialConfig {
  name?: string;
  darkFgColor?: string;
  fgColor: string;
}

export type TerrainMaterialConfigMap = Record<string, TerrainMaterialConfig>;

export type TerrainMaterialPalette = Record<string, TileMaterialDefinition>;

export const DEFAULT_TERRAIN_MATERIALS: TerrainMaterialPalette = {
  [TileMaterialId.Basalt]: {
    id: TileMaterialId.Basalt,
    name: 'Basalt',
    darkFgColor: '#252b30',
    fgColor: '#74808a',
  },
  [TileMaterialId.Flagstone]: {
    id: TileMaterialId.Flagstone,
    name: 'Flagstone',
    darkFgColor: '#202326',
    fgColor: '#595f64',
  },
  [TileMaterialId.Marble]: {
    id: TileMaterialId.Marble,
    name: 'Marble',
    darkFgColor: '#363735',
    fgColor: '#b8b8aa',
  },
  [TileMaterialId.Stairs]: {
    id: TileMaterialId.Stairs,
    name: 'Weathered stair stone',
    darkFgColor: '#4a3a10',
    fgColor: '#c9a63a',
  },
};

export const DEFAULT_TILE_MATERIALS: Record<TileType, TileMaterialId> = {
  [TileType.Floor]: TileMaterialId.Flagstone,
  [TileType.StairsDown]: TileMaterialId.Stairs,
  [TileType.Wall]: TileMaterialId.Basalt,
};

export interface Tile {
  blocked: boolean;
  blocksSight: boolean;
  explored: boolean;
  materialId: TileMaterialId;
  type: TileType;
  visible: boolean;
  visualSeed: number;
}

export function defaultMaterialForTileType(type: TileType): TileMaterialId {
  return DEFAULT_TILE_MATERIALS[type];
}

export function mergeTerrainMaterials(overrides: TerrainMaterialConfigMap = {}): TerrainMaterialPalette {
  const palette: TerrainMaterialPalette = { ...DEFAULT_TERRAIN_MATERIALS };
  for (const [id, material] of Object.entries(overrides)) {
    const existing = palette[id];
    palette[id] = {
      id,
      name: material.name ?? existing?.name ?? id,
      darkFgColor: material.darkFgColor ?? existing?.darkFgColor ?? material.fgColor,
      fgColor: material.fgColor,
    };
  }
  return palette;
}

export function terrainMaterialTintSources(overrides: TerrainMaterialConfigMap = {}): { fgColor: string; id: string }[] {
  return Object.values(mergeTerrainMaterials(overrides)).map(material => ({
    id: material.id,
    fgColor: material.fgColor,
  }));
}

export function getTerrainMaterial(
  materialId: string | undefined,
  fallbackId: TileMaterialId,
  palette: TerrainMaterialPalette = DEFAULT_TERRAIN_MATERIALS,
): TileMaterialDefinition {
  return palette[materialId ?? ''] ?? DEFAULT_TERRAIN_MATERIALS[materialId ?? ''] ?? palette[fallbackId] ?? DEFAULT_TERRAIN_MATERIALS[fallbackId];
}
