import type { SaveSlotSummary } from '@/persistence/save-slots';

import { useState } from 'preact/hooks';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '../components/Overlay';
import { playerStatus, popScreen } from '../store';
import { useEngine } from '../UIContext';
import styles from './SaveScreen.module.css';

export function SaveScreen() {
  const actions = useEngine();
  const slots = actions.getSaveSlots();
  const [error, setError] = useState<string | null>(null);

  const characterName = playerStatus.value?.characterName
    || (slots[0]?.metadata?.characterName ?? slots[1]?.metadata?.characterName ?? 'Character');

  async function handleSave(slot: SaveSlotSummary): Promise<void> {
    if (!slot.canManualSave) {
      return;
    }

    if (slot.metadata && !window.confirm(`Overwrite ${slot.metadata.name}?`)) {
      return;
    }

    try {
      setError(null);
      await actions.onSaveToSlot(slot.index);
      popScreen();
    }
    catch (saveError) {
      setError(getErrorMessage(saveError));
    }
  }

  return (
    <Overlay variant="translucent">
      <OverlayContent wide>
        <OverlayHeading>
          Save Game —
          {' '}
          {characterName}
        </OverlayHeading>
        <p class={styles.note}>Auto-save is managed automatically. Use the manual slot to save on demand.</p>
        {error && <p class={styles.error}>{error}</p>}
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
                <MenuButton
                  disabled={!slot.canManualSave}
                  onClick={() => void handleSave(slot)}
                >
                  {slot.metadata ? 'Overwrite' : 'Save Here'}
                </MenuButton>
              </div>
            </article>
          ))}
        </div>
        <MenuButton variant="dim" onClick={() => popScreen()}>
          Back
        </MenuButton>
      </OverlayContent>
    </Overlay>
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
