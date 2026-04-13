import { resetLayout } from '../panel-manager';
import { gameState, popScreen, rendererType } from '../store';
import { useEngine } from '../UIContext';
import styles from './Settings.module.css';

export function Settings() {
  const { onSetRenderer } = useEngine();
  const current = rendererType.value;
  const inGame = gameState.value === 'playing' || gameState.value === 'paused';

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content">
        <h2 class="overlay__heading">Settings</h2>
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
            <button class="menu-btn menu-btn--dim" onClick={resetLayout}>
              Reset UI Layout
            </button>
          </>
        )}
        {!inGame && (
          <p class={styles.label} style="opacity: 0.5; text-align: center;">
            No global settings available yet.
          </p>
        )}
        <button class="menu-btn menu-btn--dim" onClick={() => popScreen()}>
          Back
        </button>
      </div>
    </div>
  );
}
