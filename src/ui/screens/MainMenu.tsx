import { useState } from 'preact/hooks';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent } from '../components/Overlay';
import { loadScreenCharacterOnly, pushScreen } from '../store';
import { useEngine } from '../UIContext';
import styles from './MainMenu.module.css';

const TITLE_ART = ` ____                        _ _ _        
|  _ \\ ___   __ _ _   _  ___| (_) | _____ 
| |_) / _ \\ / _\` | | | |/ _ \\ | | |/ / _ \\
|  _ < (_) | (_| | |_| |  __/ | |   <  __/
|_| \\_\\___/ \\__, |\\__,_|\\___|_|_|_|\\_\\___|
            |___/                          `;

export function MainMenu() {
  const { getMostRecentSave, onLoadSave, onStartTestRoom } = useEngine();
  const [error, setError] = useState<string | null>(null);
  const mostRecentSave = getMostRecentSave();
  const preview = mostRecentSave?.metadata;

  async function handleContinue(): Promise<void> {
    if (!mostRecentSave) {
      return;
    }

    try {
      setError(null);
      await onLoadSave(mostRecentSave.characterId, mostRecentSave.index);
    }
    catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }

  return (
    <Overlay variant="opaque">
      <OverlayContent>
        <pre class={styles.title} aria-label="Roguelike">
          {TITLE_ART}
        </pre>
        <MenuButton disabled={!preview} onClick={() => void handleContinue()}>
          Continue
        </MenuButton>
        {preview && (
          <div class={styles.preview}>
            <div class={styles.previewTop}>
              <span class={styles.previewName}>{preview.characterName}</span>
              <span class={styles.previewStats}>
                {'Lvl '}
                {preview.level}
                {' '}
                {preview.raceName}
                {preview.className ? ` ${preview.className}` : ''}
                {' — Depth '}
                {preview.dungeonLevel}
              </span>
              {preview.mode === 'permadeath' && (
                <span class={styles.previewBadgePermadeath}>Permadeath</span>
              )}
              {preview.mode === 'adventure' && (
                <span class={styles.previewBadge}>Adventure</span>
              )}
            </div>
            <div class={styles.previewBottom}>
              {formatTimestamp(preview.savedAt)}
              {' — Playtime: '}
              {formatElapsedTime(preview.elapsedTime)}
            </div>
          </div>
        )}
        {error && <p class={styles.error}>{error}</p>}
        <MenuButton onClick={() => pushScreen('character-creation')}>
          New Game
        </MenuButton>
        <MenuButton
          variant="dim"
          onClick={() => {
            loadScreenCharacterOnly.value = false;
            pushScreen('load-screen');
          }}
        >
          Load Game
        </MenuButton>
        <MenuButton
          variant="dim"
          onClick={() => pushScreen('settings-screen')}
        >
          Settings
        </MenuButton>
        <MenuButton variant="dim" onClick={onStartTestRoom}>
          Test Room
        </MenuButton>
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

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Load failed.';
}
