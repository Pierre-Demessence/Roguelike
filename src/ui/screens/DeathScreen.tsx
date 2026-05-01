import { saveMode } from '@/persistence/save-mode';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '../components/Overlay';
import { deathData, loadScreenCharacterOnly, pushScreen } from '../store';
import { useEngine } from '../UIContext';
import styles from './DeathScreen.module.css';

export function DeathScreen() {
  const { onQuit } = useEngine();
  const data = deathData.value;

  function openLoad(): void {
    loadScreenCharacterOnly.value = true;
    pushScreen('load-screen');
  }

  return (
    <Overlay variant="opaque">
      <OverlayContent>
        <OverlayHeading tone="death">You Died</OverlayHeading>
        <div class={styles.stats}>
          <div class={styles.stat}>
            <span class={styles.label}>Depth Reached</span>
            <span class={styles.value}>{data?.depth ?? 1}</span>
          </div>
          <div class={styles.stat}>
            <span class={styles.label}>Enemies Slain</span>
            <span class={styles.value}>{data?.kills ?? 0}</span>
          </div>
        </div>
        {saveMode.value === 'adventure' && (
          <MenuButton variant="dim" onClick={openLoad}>
            Load Game
          </MenuButton>
        )}
        <MenuButton onClick={onQuit}>
          Return to Menu
        </MenuButton>
      </OverlayContent>
    </Overlay>
  );
}
