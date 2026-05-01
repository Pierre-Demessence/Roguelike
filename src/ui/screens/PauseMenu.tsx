import { saveMode } from '@/persistence/save-mode';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '../components/Overlay';
import { loadScreenCharacterOnly, pushScreen } from '../store';
import { useEngine } from '../UIContext';

export function PauseMenu() {
  const { onQuit, onResume } = useEngine();

  function openLoad(): void {
    loadScreenCharacterOnly.value = true;
    pushScreen('load-screen');
  }

  return (
    <Overlay variant="translucent">
      <OverlayContent>
        <OverlayHeading>Paused</OverlayHeading>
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
      </OverlayContent>
    </Overlay>
  );
}
