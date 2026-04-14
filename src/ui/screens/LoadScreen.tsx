import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { deleteCharacter, listCharacters } from '@/persistence/character-registry';
import { resolveSpriteUrl } from '@/rendering/sprite-urls';

import { loadScreenCharacterOnly, playerStatus, popScreen, rendererType } from '../store';
import { useEngine } from '../UIContext';
import styles from './LoadScreen.module.css';

export function LoadScreen() {
  const actions = useEngine();
  const characterOnly = loadScreenCharacterOnly.value;

  function fetchSaves(): SaveSlotSummary[] {
    const list = characterOnly ? actions.getSaveSlots() : actions.getAllSaves();
    return list.filter(s => s.metadata !== null);
  }

  const [saves, setSaves] = useState<SaveSlotSummary[]>(fetchSaves);
  const [error, setError] = useState<string | null>(null);

  function refreshSaves(): void {
    setSaves(fetchSaves());
  }

  function handleLoad(save: SaveSlotSummary): void {
    try {
      setError(null);
      actions.onLoadSave(save.characterId, save.index);
    }
    catch (loadError) {
      setError(getErrorMessage(loadError));
      refreshSaves();
    }
  }

  function handleDelete(save: SaveSlotSummary): void {
    if (!save.metadata) {
      return;
    }

    if (!window.confirm(`Delete ${save.metadata.characterName} — ${save.metadata.name}?`)) {
      return;
    }

    try {
      setError(null);
      actions.onDeleteSave(save.characterId, save.index);
      refreshSaves();
    }
    catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  }

  function handleDeleteAll(): void {
    if (!window.confirm('DEV: Delete ALL characters and saves? This cannot be undone.')) {
      return;
    }

    void Promise.all(listCharacters().map(char => deleteCharacter(char.id))).then(refreshSaves);
  }

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content">
        <h2 class="overlay__heading">
          Load Game
          {characterOnly && playerStatus.value?.characterName
            ? ` — ${playerStatus.value.characterName}`
            : ''}
        </h2>
        {error && <p class="screen-error">{error}</p>}
        {saves.length === 0 && <p class={styles.empty}>No saves found.</p>}
        <div class={styles.list}>
          {saves.map((save) => {
            const spriteUrl = save.metadata && rendererType.value === 'tiles'
              ? resolveSpriteUrl(save.metadata.playerGlyph, save.metadata.playerSpriteKey, save.metadata.playerMaterialId)
              : null;

            return (
              <div class={styles.rowWrapper} key={`${save.characterId}-${save.index}`}>
                <button class={styles.row} onClick={() => handleLoad(save)}>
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
                    onClick={() => handleDelete(save)}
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
          <button class="menu-btn menu-btn--dim" onClick={() => popScreen()}>
            Back
          </button>
          {!characterOnly && import.meta.env.DEV && (
            <button class="menu-btn menu-btn--small menu-btn--danger" onClick={handleDeleteAll}>
              DEV: Wipe All
            </button>
          )}
        </div>
      </div>
    </div>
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

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Load failed.';
}
