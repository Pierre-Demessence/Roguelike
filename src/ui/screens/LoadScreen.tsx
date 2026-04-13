import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { popScreen } from '../store';
import { useEngine } from '../UIContext';

export function LoadScreen() {
  const actions = useEngine();
  const [saves, setSaves] = useState<SaveSlotSummary[]>(() => actions.getAllSaves());
  const [error, setError] = useState<string | null>(null);

  function refreshSaves(): void {
    setSaves(actions.getAllSaves());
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

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content overlay__content--wide">
        <h2 class="overlay__heading">Load Game</h2>
        <p class="screen-note">All saves across all characters, sorted by most recent.</p>
        {error && <p class="screen-error">{error}</p>}
        {saves.length === 0 && <p class="slot-card__empty">No saves found.</p>}
        <div class="slot-list">
          {saves.map(save => (
            <article class="slot-card" key={`${save.characterId}-${save.index}`}>
              <div class="slot-card__header">
                <div>
                  <div class="slot-card__title">{save.metadata?.characterName ?? 'Unknown'}</div>
                  <div class="slot-card__subtitle">{save.metadata?.name}</div>
                </div>
                {save.isAutoSave && <span class="slot-card__badge">Auto</span>}
                {!save.isAutoSave && <span class="slot-card__badge slot-card__badge--manual">Manual</span>}
              </div>
              {save.metadata && <SlotMetadata slot={save} />}
              <div class="slot-card__actions slot-card__actions--dual">
                <button
                  class="menu-btn"
                  onClick={() => handleLoad(save)}
                >
                  Load
                </button>
                <button
                  class="menu-btn menu-btn--danger"
                  onClick={() => handleDelete(save)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
        <button class="menu-btn menu-btn--dim" onClick={() => popScreen()}>
          Back
        </button>
      </div>
    </div>
  );
}

function SlotMetadata({ slot }: { slot: SaveSlotSummary }) {
  const metadata = slot.metadata;
  if (!metadata) {
    return null;
  }

  return (
    <div class="slot-card__meta">
      <span>
        Depth
        {metadata.dungeonLevel}
      </span>
      <span>
        HP
        {metadata.playerHp}
        /
        {metadata.playerMaxHp}
      </span>
      <span>
        Kills
        {metadata.killCount}
      </span>
      <span>
        Playtime
        {formatElapsedTime(metadata.elapsedTime)}
      </span>
      <span>{formatTimestamp(metadata.savedAt)}</span>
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
