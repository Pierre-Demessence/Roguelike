import { savePreferences } from '@/persistence/settings';

import { MenuButton } from '../components/MenuButton';
import { Overlay, OverlayContent, OverlayHeading } from '../components/Overlay';
import { resetLayout } from '../panel-manager';
import { diceDisplayMode, gameState, popScreen, rendererType } from '../store';
import { useEngine } from '../UIContext';
import styles from './Settings.module.css';

export function Settings() {
  const { onSetRenderer } = useEngine();
  const current = rendererType.value;
  const diceMode = diceDisplayMode.value;
  const inGame = gameState.value === 'playing' || gameState.value === 'paused';

  function setDiceDisplay(mode: 'dice' | 'range') {
    diceDisplayMode.value = mode;
    savePreferences({ diceDisplay: mode });
  }

  return (
    <Overlay variant="translucent">
      <OverlayContent>
        <OverlayHeading>Settings</OverlayHeading>

        <div class={styles.row}>
          <span class={styles.label}>Dice Display</span>
          <div class={styles.toggle}>
            <button
              class={`${styles.toggleBtn} ${diceMode === 'dice' ? styles.toggleBtnActive : ''}`}
              onClick={() => setDiceDisplay('dice')}
            >
              Dice Notation
            </button>
            <button
              class={`${styles.toggleBtn} ${diceMode === 'range' ? styles.toggleBtnActive : ''}`}
              onClick={() => setDiceDisplay('range')}
            >
              Range
            </button>
          </div>
        </div>

        {inGame && (
          <>
            <div class={styles.row}>
              <span class={styles.label}>Renderer</span>
              <div class={styles.toggle}>
                <button
                  class={`${styles.toggleBtn} ${current === 'ascii' ? styles.toggleBtnActive : ''}`}
                  onClick={() => onSetRenderer('ascii')}
                >
                  ASCII
                </button>
                <button
                  class={`${styles.toggleBtn} ${current === 'tiles' ? styles.toggleBtnActive : ''}`}
                  onClick={() => onSetRenderer('tiles')}
                >
                  Tiles
                </button>
              </div>
            </div>
            <MenuButton variant="dim" onClick={resetLayout}>
              Reset UI Layout
            </MenuButton>
          </>
        )}
        <MenuButton variant="dim" onClick={() => popScreen()}>
          Back
        </MenuButton>
      </OverlayContent>
    </Overlay>
  );
}
