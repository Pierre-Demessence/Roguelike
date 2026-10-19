import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { resolveSpriteUrl } from '@/rendering/sprite-urls';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '../components/Overlay';
import { loadScreenCharacterOnly, playerStatus, popScreen, rendererType, saveIndex } from '../store';
import { useEngine } from '../UIContext';
import styles from './LoadScreen.module.css';

export function LoadScreen() {
  const actions = useEngine();
  const characterOnly = loadScreenCharacterOnly.value;

  const list = characterOnly ? actions.getSaveSlots() : actions.getAllSaves();
  const saves = list.filter(s => s.metadata !== null);
  const [error, setError] = useState<string | null>(null);

  async function handleLoad(save: SaveSlotSummary): Promise<void> {
    try {
      setError(null);
      await actions.onLoadSave(save.characterId, save.index);
    }
    catch (loadError) {
      setError(getErrorMessage(loadError, 'Load failed.'));
    }
  }

  async function handleDelete(save: SaveSlotSummary): Promise<void> {
    if (!save.metadata) {
      return;
    }

    if (!window.confirm(`Delete ${save.metadata.characterName} — ${save.metadata.name}?`)) {
      return;
    }

    try {
      setError(null);
      await actions.onDeleteSave(save.characterId, save.index);
    }
    catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Delete failed.'));
    }
  }

  async function handleDeleteAll(): Promise<void> {
    if (!window.confirm('DEV: Delete ALL characters and saves? This cannot be undone.')) {
      return;
    }

    try {
      setError(null);
      const uniqueCharIds = [...new Set(saveIndex.value.map(s => s.characterId))];
      for (const id of uniqueCharIds) {
        await actions.onDeleteCharacter(id);
      }
    }
    catch (deleteError) {
      setError(getErrorMessage(deleteError, 'Delete failed.'));
    }
  }

  return (
    <Overlay variant="translucent">
      <OverlayContent>
        <OverlayHeading>
          Load Game
          {characterOnly && playerStatus.value?.characterName
            ? ` — ${playerStatus.value.characterName}`
            : ''}
        </OverlayHeading>
        {error && <p class={styles.error}>{error}</p>}
        {saves.length === 0 && <p class={styles.empty}>No saves found.</p>}
        <div class={styles.list}>
          {saves.map((save) => {
            const spriteUrl = save.metadata && rendererType.value === 'tiles'
              ? resolveSpriteUrl(save.metadata.playerGlyph, save.metadata.playerSpriteKey, save.metadata.playerMaterialId)
              : null;

            return (
              <div class={styles.rowWrapper} key={`${save.characterId}-${save.index}`}>
                <button class={styles.row} onClick={() => void handleLoad(save)}>
                  {spriteUrl && (
                    <img class={styles.sprite} src={spriteUrl} alt="" draggable={false} />
                  )}
                  <div class={styles.content}>
                    <div class={styles.top}>
                      <span class={styles.name}>{save.metadata?.characterName ?? 'Unknown'}</span>
                      {save.metadata && (
                        <span class={styles.stats}>
                          {'Lvl '}
                          {save.metadata.level}
                          {' '}
                          {save.metadata.raceName}
                          {save.metadata.className ? ` ${save.metadata.className}` : ''}
                          {' — Depth '}
                          {save.metadata.dungeonLevel}
                        </span>
                      )}
                      {save.metadata?.mode === 'permadeath' && (
                        <span class={styles.badgePermadeath}>Permadeath</span>
                      )}
                      {save.metadata?.mode === 'adventure' && (
                        <span class={styles.badge}>Adventure</span>
                      )}
                      {save.metadata?.mode !== 'permadeath' && save.metadata?.isAutoSave && (
                        <span class={styles.badge}>Auto</span>
                      )}
                    </div>
                    <div class={styles.bottom}>
                      <span class={styles.time}>
                        {save.metadata
                          ? `${formatTimestamp(save.metadata.savedAt)} — Playtime: ${formatElapsedTime(save.metadata.elapsedTime)}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </button>
                {save.metadata && (
                  <button
                    class={styles.delete}
                    onClick={() => void handleDelete(save)}
                    title="Delete save"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div class={styles.footer}>
          <MenuButton variant="dim" onClick={() => popScreen()}>
            Back
          </MenuButton>
          {!characterOnly && import.meta.env.DEV && (
            <MenuButton variant="danger" small onClick={() => void handleDeleteAll()}>
              DEV: Wipe All
            </MenuButton>
          )}
        </div>
      </OverlayContent>
    </Overlay>
  );
}

function formatElapsedTime(elapsedTime: number): string {
  const totalMinutes = Math.floor(elapsedTime / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

function formatTimestamp(savedAt: string): string {
  const parsed = new Date(savedAt);
  return Number.isNaN(parsed.getTime()) ? savedAt : parsed.toLocaleString();
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
