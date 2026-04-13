import { useState } from 'preact/hooks';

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

  function handleContinue(): void {
    if (!mostRecentSave) {
      return;
    }

    try {
      setError(null);
      onLoadSave(mostRecentSave.characterId, mostRecentSave.index);
    }
    catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }

  return (
    <div class="overlay overlay--opaque">
      <div class="overlay__content">
        <pre class="menu-title" aria-label="Roguelike">
          {TITLE_ART}
        </pre>
        <button
          class={`menu-btn ${preview ? '' : 'menu-btn--disabled'}`}
          disabled={!preview}
          onClick={handleContinue}
        >
          Continue
        </button>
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
        {error && <p class="screen-error">{error}</p>}
        <button class="menu-btn" onClick={() => pushScreen('character-creation')}>
          New Game
        </button>
        <button
          class="menu-btn menu-btn--dim"
          onClick={() => {
            loadScreenCharacterOnly.value = false;
            pushScreen('load-screen');
          }}
        >
          Load Game
        </button>
        <button
          class="menu-btn menu-btn--dim"
          onClick={() => pushScreen('settings-screen')}
        >
          Settings
        </button>
        <button class="menu-btn menu-btn--dim" onClick={onStartTestRoom}>
          Test Room
        </button>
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
