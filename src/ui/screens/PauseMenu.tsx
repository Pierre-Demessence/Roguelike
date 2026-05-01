import { saveMode } from '@/persistence/save-mode';

import { MenuButton } from '../components/MenuButton';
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
        <MenuButton onClick={onResume}>
          Resume
        </MenuButton>
        {saveMode.value === 'adventure' && (
          <MenuButton variant="dim" onClick={() => pushScreen('save-screen')}>
            Save Game
          </MenuButton>
        )}
        {saveMode.value === 'adventure' && (
          <MenuButton variant="dim" onClick={openLoad}>
            Load Game
          </MenuButton>
        )}
        <MenuButton
          variant="dim"
          onClick={() => pushScreen('settings-screen')}
        >
          Settings
        </MenuButton>
        <MenuButton variant="danger" onClick={onQuit}>
          Save and Quit
        </MenuButton>
      </div>
    </div>
  );
}
