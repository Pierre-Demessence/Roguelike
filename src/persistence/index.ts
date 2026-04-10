export { SAVE_VERSION, parseSaveBlob, asObject, asArray, asNumber } from './save-load';
export type {
  SaveBlob,
  SavedWorldData,
  SavedMapData,
  SavedMapTile,
  SavedMapRoom,
  SavedLogData,
  SavedEngineData,
} from './save-load';

export {
  SAVE_SLOT_COUNT,
  AUTO_SAVE_SLOT,
  MANUAL_SAVE_SLOTS,
  AUTO_SAVE_LABEL,
  listSlots,
  getMostRecentSlot,
  saveToSlot,
  loadFromSlot,
  deleteSlot,
} from './save-slots';
export type { SaveSlotMetadata, SaveSlotSummary } from './save-slots';
