import { useEngine } from '../UIContext';
import { pushScreen } from '../store';

const TITLE_ART = ` ____                        _ _ _        
|  _ \\ ___   __ _ _   _  ___| (_) | _____ 
| |_) / _ \\ / _\` | | | |/ _ \\ | | |/ / _ \\
|  _ < (_) | (_| | |_| |  __/ | |   <  __/
|_| \\_\\___/ \\__, |\\__,_|\\___|_|_|_|\\_\\___|
            |___/                          `;

export function MainMenu() {
  const { onNewGame } = useEngine();

  return (
    <div class="overlay overlay--opaque">
      <div class="overlay__content">
        <pre class="menu-title" aria-label="Roguelike">
          {TITLE_ART}
        </pre>
        <button class="menu-btn" onClick={onNewGame}>
          New Game
        </button>
        <button
          class="menu-btn menu-btn--dim"
          onClick={() => pushScreen('settings-screen')}
        >
          Settings
        </button>
      </div>
    </div>
  );
}
