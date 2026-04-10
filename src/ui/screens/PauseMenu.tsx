import { useEngine } from '../UIContext';
import { pushScreen } from '../store';

export function PauseMenu() {
  const { onResume, onQuit } = useEngine();

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content">
        <h2 class="overlay__heading">Paused</h2>
        <button class="menu-btn" onClick={onResume}>
          Resume
        </button>
        <button class="menu-btn menu-btn--dim" onClick={() => pushScreen('save-screen')}>
          Save Game
        </button>
        <button
          class="menu-btn menu-btn--dim"
          onClick={() => pushScreen('settings-screen')}
        >
          Settings
        </button>
        <button class="menu-btn menu-btn--danger" onClick={onQuit}>
          Save and Quit
        </button>
      </div>
    </div>
  );
}
