export type { CharacterRecord } from './character-registry';
export type {
  SaveBlob,
  SavedEngineData,
  SavedLogData,
  SavedMapData,
  SavedMapRoom,
  SavedMapTile,
  SavedWorldData,
} from './save-load';
export type { SaveMode } from './save-mode';
export type { SaveSlotMetadata, SaveSlotSummary } from './save-slots';
export type { SaveEnvelope } from '@pierre/ecs/modules/save';

export {
  AUTO_SAVE_SLOT,
  createCharacter,
  deleteCharacter,
  listCharacters,
  MAX_CHARACTERS,
  SAVE_KEY_PATTERN,
  SLOTS_PER_CHARACTER,
} from './character-registry';
export { migrations } from './migrations';
export { generateName } from './name-generator';
export { asArray, asNumber, asObject, parseSaveBlob, SAVE_VERSION } from './save-load';
export { canManualSave, DEFAULT_SAVE_MODE, saveMode } from './save-mode';
export {
  AUTO_SAVE_LABEL,
  buildSlotView,
  deleteSlot,
  getMostRecentSlot,
  listAllSaves,
  loadFromSlot,
  MANUAL_SAVE_SLOT,
  saveToSlot,
} from './save-slots';
export { recoverOrphanedSaves, storage } from './storage-provider';
export { IndexedDBBackend, MigrationRegistry } from '@pierre/ecs/modules/save';
export { computeChecksum, createEnvelope, SaveStorage, verifyEnvelope } from '@pierre/ecs/modules/save';
