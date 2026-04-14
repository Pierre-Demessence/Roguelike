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
export type { SaveEnvelope } from './save-storage';

export {
  AUTO_SAVE_SLOT,
  createCharacter,
  deleteCharacter,
  listCharacters,
  MAX_CHARACTERS,
  SAVE_KEY_PATTERN,
  SLOTS_PER_CHARACTER,
} from './character-registry';
export { IndexedDBBackend } from './indexed-db-backend';
export { MigrationRegistry, migrations } from './migrations';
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
export { computeChecksum, createEnvelope, SaveStorage, verifyEnvelope } from './save-storage';
export { recoverOrphanedSaves, storage } from './storage-provider';
