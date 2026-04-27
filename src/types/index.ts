export type { ActionType, UIAction, WorldAction } from './actions';
export type { GameClass } from './class';
export type { Enchantment, EnchantmentKind, EnchantmentPlacement } from './enchantment';
export type {
  AttackMissedEvent,
  DamageTakenEvent,
  EntityDiedEvent,
  EntityLeveledUpEvent,
  EntityMovedEvent,
  ExperienceGainedEvent,
  GameEvent,
  GameEventType,
  ItemPickedUpEvent,
  ItemThrownEvent,
  ItemUsedEvent,
  LevelChangedEvent,
} from './events';
export type { BaseType, BaseTypeCategory as ItemCategory, Material } from './material';
export type { ClassRestriction, Race } from './race';
export type { CharacterCreationOptions, GameState, System, TurnContext } from './system';
export type { TargetingConfig, TargetValidity } from './targeting';
export type { TerrainMaterialConfig, TerrainMaterialConfigMap, TerrainMaterialPalette, Tile, TileMaterialDefinition } from './tile';

export { BaseTypeTag, formatItemTag, MaterialCompatibilityTag } from './item-tags';
export { computeDisplayName, effectiveItemTags, isMaterialCompatible } from './material';
export { getValidClassIds, isClassAllowed, requiresClass } from './race';
export { DEFAULT_TERRAIN_MATERIALS, DEFAULT_TILE_MATERIALS, defaultMaterialForTileType, getTerrainMaterial, mergeTerrainMaterials, terrainMaterialTintSources, TileMaterialId, TileType } from './tile';
