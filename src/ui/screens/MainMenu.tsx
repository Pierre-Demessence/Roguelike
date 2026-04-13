import { useState } from 'preact/hooks';

import { loadScreenCharacterOnly, pushScreen } from '../store';
import { useEngine } from '../UIContext';

const TITLE_ART = ` ____                        _ _ _        
|  _ \\ ___   __ _ _   _  ___| (_) | _____ 
| |_) / _ \\ / _\` | | | |/ _ \\ | | |/ / _ \\
|  _ < (_) | (_| | |_| |  __/ | |   <  __/
|_| \\_\\___/ \\__, |\\__,_|\\___|_|_|_|\\_\\___|
            |___/                          `;

export function MainMenu() {
  const { getMostRecentSave, onLoadSave, onNewGame, onStartTestRoom } = useEngine();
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
          <p class="menu-preview">
            {preview.characterName}
            {' '}
            | Depth
            {' '}
            {preview.dungeonLevel}
            {' '}
            |
            {' '}
            {formatElapsedTime(preview.elapsedTime)}
            {' '}
            |
            {' '}
            {formatTimestamp(preview.savedAt)}
          </p>
        )}
        {error && <p class="screen-error">{error}</p>}
        <button class="menu-btn" onClick={onNewGame}>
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
