import { saveMode } from '@/persistence/save-mode';

import { loadScreenCharacterOnly, pushScreen } from '../store';
import { useEngine } from '../UIContext';

export function PauseMenu() {
  const { onQuit, onResume } = useEngine();

  function openLoad(): void {
    loadScreenCharacterOnly.value = true;
    pushScreen('load-screen');
  }

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content">
        <h2 class="overlay__heading">Paused</h2>
        <button class="menu-btn" onClick={onResume}>
          Resume
        </button>
        {saveMode.value === 'adventure' && (
          <button class="menu-btn menu-btn--dim" onClick={() => pushScreen('save-screen')}>
            Save Game
          </button>
        )}
        {saveMode.value === 'adventure' && (
          <button class="menu-btn menu-btn--dim" onClick={openLoad}>
            Load Game
          </button>
        )}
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
