import { AUTO_SAVE_SLOT, createCharacter, getCharacter, getMetaKey, getSlotKey, SLOTS_PER_CHARACTER } from './character-registry';
import { parseSaveBlob, SAVE_VERSION } from './save-load';

const LEGACY_META_KEY = 'roguelike_save_meta';
const LEGACY_KEY_PREFIX = 'roguelike_save_';
const LEGACY_SLOT_COUNT = 5;
const MIGRATION_DONE_KEY = 'roguelike_legacy_migrated';

export function migrateLegacySaves(): void {
  if (localStorage.getItem(MIGRATION_DONE_KEY))
    return;

  const legacyMeta = localStorage.getItem(LEGACY_META_KEY);
  const hasLegacySlots = Array.from({ length: LEGACY_SLOT_COUNT }, (_, i) =>
    localStorage.getItem(`${LEGACY_KEY_PREFIX}${i}`)).some(Boolean);

  if (!legacyMeta && !hasLegacySlots) {
    localStorage.setItem(MIGRATION_DONE_KEY, '1');
    return;
  }

  // Group legacy slots: auto-save (0) and first occupied manual slot migrate together
  // Remaining manual slots each become a separate character
  const occupiedSlots: { index: number; raw: string }[] = [];
  for (let i = 0; i < LEGACY_SLOT_COUNT; i++) {
    const raw = localStorage.getItem(`${LEGACY_KEY_PREFIX}${i}`);
    if (raw) {
      occupiedSlots.push({ index: i, raw });
    }
  }

  if (occupiedSlots.length === 0) {
    cleanupLegacyKeys();
    return;
  }

  // Strategy: auto-save (slot 0) pairs with the first manual slot to form one character.
  // Each additional manual slot becomes its own character.
  const autoSlot = occupiedSlots.find(s => s.index === 0);
  const manualSlots = occupiedSlots.filter(s => s.index !== 0);

  if (autoSlot || manualSlots.length > 0) {
    // First character: auto-save + first manual (if any)
    const firstCharacter = createCharacter();
    if (autoSlot) {
      migrateSlot(firstCharacter.id, AUTO_SAVE_SLOT, autoSlot.raw);
    }
    if (manualSlots.length > 0) {
      migrateSlot(firstCharacter.id, 1, manualSlots[0].raw);
      manualSlots.shift();
    }

    // Remaining manual slots become separate characters with auto-save slot
    for (const slot of manualSlots) {
      const character = createCharacter();
      migrateSlot(character.id, AUTO_SAVE_SLOT, slot.raw);
    }
  }

  cleanupLegacyKeys();
}

function migrateSlot(characterId: string, targetIndex: number, raw: string): void {
  try {
    const blob = parseSaveBlob(raw);
    const blobWithCharId = { ...blob, characterId };
    localStorage.setItem(getSlotKey(characterId, targetIndex), JSON.stringify(blobWithCharId));

    const playerEntry = blob.world?.fighters?.find(([id]: [number, unknown]) => id === blob.engine?.playerId);
    const fighter = playerEntry?.[1] as { hp: number; maxHp: number } | undefined;

    const characterName = getCharacter(characterId)?.name ?? 'Unknown';

    const meta = {
      name: targetIndex === AUTO_SAVE_SLOT ? 'Auto-save' : 'Manual Save',
      characterId,
      characterName,
      dungeonLevel: blob.engine?.dungeonLevel ?? 1,
      elapsedTime: blob.engine?.elapsedTime ?? 0,
      index: targetIndex,
      isAutoSave: targetIndex === AUTO_SAVE_SLOT,
      killCount: blob.engine?.killCount ?? 0,
      playerHp: fighter?.hp ?? 0,
      playerMaxHp: fighter?.maxHp ?? 0,
      savedAt: blob.savedAt ?? new Date().toISOString(),
      version: SAVE_VERSION,
    };

    const metaKey = getMetaKey(characterId);
    const existingRaw = localStorage.getItem(metaKey);
    const store = existingRaw
      ? JSON.parse(existingRaw) as { slots: unknown[] }
      : { slots: Array.from({ length: SLOTS_PER_CHARACTER }).fill(null) };
    store.slots[targetIndex] = meta;
    localStorage.setItem(metaKey, JSON.stringify(store));
  }
  catch (err) {
    console.warn('[legacy-migration] Skipped corrupt save:', err);
  }
}

function cleanupLegacyKeys(): void {
  localStorage.removeItem(LEGACY_META_KEY);
  for (let i = 0; i < LEGACY_SLOT_COUNT; i++) {
    localStorage.removeItem(`${LEGACY_KEY_PREFIX}${i}`);
  }
  localStorage.setItem(MIGRATION_DONE_KEY, '1');
}
