import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { popScreen } from '../store';
import { useEngine } from '../UIContext';

export function LoadScreen() {
  const actions = useEngine();
  const [slots, setSlots] = useState<SaveSlotSummary[]>(() => actions.getSaveSlots());
  const [error, setError] = useState<string | null>(null);

  function refreshSlots(): void {
    setSlots(actions.getSaveSlots());
  }

  function handleLoad(index: number): void {
    try {
      setError(null);
      actions.onLoadFromSlot(index);
    }
    catch (loadError) {
      setError(getErrorMessage(loadError));
      refreshSlots();
    }
  }

  function handleDelete(slot: SaveSlotSummary): void {
    if (!slot.metadata) {
      return;
    }

    if (!window.confirm(`Delete ${slot.metadata.name}?`)) {
      return;
    }

    try {
      setError(null);
      actions.onDeleteSaveSlot(slot.index);
      refreshSlots();
    }
    catch (deleteError) {
      setError(getErrorMessage(deleteError));
    }
  }

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content overlay__content--wide">
        <h2 class="overlay__heading">Load Game</h2>
        <p class="screen-note">All five slots are shown, including the dedicated auto-save slot.</p>
        {error && <p class="screen-error">{error}</p>}
        <div class="slot-list">
          {slots.map(slot => (
            <article class={`slot-card ${slot.metadata ? '' : 'slot-card--empty-card'}`} key={slot.index}>
              <div class="slot-card__header">
                <div>
                  <div class="slot-card__title">{slot.metadata?.name ?? `Save Slot ${slot.index}`}</div>
                  <div class="slot-card__subtitle">
                    Slot
                    {slot.index}
                  </div>
                </div>
                {slot.isAutoSave && <span class="slot-card__badge">Auto</span>}
              </div>
              {slot.metadata ? <SlotMetadata slot={slot} /> : <p class="slot-card__empty">Empty slot</p>}
              <div class="slot-card__actions slot-card__actions--dual">
                <button
                  class={`menu-btn ${slot.metadata ? '' : 'menu-btn--disabled'}`}
                  disabled={!slot.metadata}
                  onClick={() => handleLoad(slot.index)}
                >
                  Load
                </button>
                <button
                  class={`menu-btn menu-btn--danger ${slot.metadata ? '' : 'menu-btn--disabled'}`}
                  disabled={!slot.metadata}
                  onClick={() => handleDelete(slot)}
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
