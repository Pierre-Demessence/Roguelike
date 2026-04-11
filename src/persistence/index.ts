export type {
  SaveBlob,
  SavedEngineData,
  SavedLogData,
  SavedMapData,
  SavedMapRoom,
  SavedMapTile,
  SavedWorldData,
} from './save-load';
export type { SaveSlotMetadata, SaveSlotSummary } from './save-slots';

export { MigrationRegistry, migrations } from './migrations';
export { asArray, asNumber, asObject, parseSaveBlob, SAVE_VERSION } from './save-load';
export {
  AUTO_SAVE_LABEL,
  AUTO_SAVE_SLOT,
  deleteSlot,
  getMostRecentSlot,
  listSlots,
  loadFromSlot,
  MANUAL_SAVE_SLOTS,
  SAVE_SLOT_COUNT,
  saveToSlot,
} from './save-slots';
