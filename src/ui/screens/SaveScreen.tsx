import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { playerStatus, popScreen } from '../store';
import { useEngine } from '../UIContext';
import styles from './SaveScreen.module.css';

export function SaveScreen() {
  const actions = useEngine();
  const [slots, setSlots] = useState<SaveSlotSummary[]>(() => actions.getSaveSlots());
  const [error, setError] = useState<string | null>(null);

  const characterName = playerStatus.value?.characterName
    || (slots[0]?.metadata?.characterName ?? slots[1]?.metadata?.characterName ?? 'Character');

  function refreshSlots(): void {
    setSlots(actions.getSaveSlots());
  }

  function handleSave(slot: SaveSlotSummary): void {
    if (!slot.canManualSave) {
      return;
    }

    if (slot.metadata && !window.confirm(`Overwrite ${slot.metadata.name}?`)) {
      return;
    }

    try {
      setError(null);
      actions.onSaveToSlot(slot.index);
      refreshSlots();
      popScreen();
    }
    catch (saveError) {
      setError(getErrorMessage(saveError));
      refreshSlots();
    }
  }

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content overlay__content--wide">
        <h2 class="overlay__heading">
          Save Game —
          {' '}
          {characterName}
        </h2>
        <p class="screen-note">Auto-save is managed automatically. Use the manual slot to save on demand.</p>
        {error && <p class="screen-error">{error}</p>}
        <div class={styles.list}>
          {slots.map(slot => (
            <article class={`${styles.card} ${slot.canManualSave ? '' : styles.cardDisabled}`} key={slot.index}>
              <div class={styles.header}>
                <div>
                  <div class={styles.title}>{slot.metadata?.name ?? (slot.isAutoSave ? 'Auto-save' : 'Manual Save')}</div>
                </div>
                {slot.isAutoSave && <span class={styles.badge}>Auto</span>}
              </div>
              {slot.metadata ? <SlotMetadata slot={slot} /> : <p class={styles.empty}>Empty slot</p>}
              <div class={styles.actions}>
                <button
                  class={`menu-btn ${slot.canManualSave ? '' : 'menu-btn--disabled'}`}
                  disabled={!slot.canManualSave}
                  onClick={() => handleSave(slot)}
                >
                  {slot.metadata ? 'Overwrite' : 'Save Here'}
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
    <div class={styles.meta}>
      <span>
        Depth
        {' '}
        {metadata.dungeonLevel}
      </span>
      <span>
        HP
        {' '}
        {metadata.playerHp}
        /
        {metadata.playerMaxHp}
      </span>
      <span>
        Kills
        {' '}
        {metadata.killCount}
      </span>
      <span>
        Playtime
        {' '}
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
  return error instanceof Error ? error.message : 'Save failed.';
}
