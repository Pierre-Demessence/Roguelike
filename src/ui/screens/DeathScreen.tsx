import { deathData } from '../store';
import { useEngine } from '../UIContext';
import styles from './DeathScreen.module.css';

export function DeathScreen() {
  const { onQuit } = useEngine();
  const data = deathData.value;

  return (
    <div class="overlay overlay--opaque">
      <div class="overlay__content">
        <h2 class="overlay__heading overlay__heading--death">You Died</h2>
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
        <button class="menu-btn" onClick={onQuit}>
          Return to Menu
        </button>
      </div>
    </div>
  );
}
