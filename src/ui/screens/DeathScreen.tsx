import { deathData } from '../store';
import { useEngine } from '../UIContext';

export function DeathScreen() {
  const { onQuit } = useEngine();
  const data = deathData.value;

  return (
    <div class="overlay overlay--opaque">
      <div class="overlay__content">
        <h2 class="overlay__heading overlay__heading--death">You Died</h2>
        <div class="death-stats">
          <div class="death-stat">
            <span class="death-stat__label">Depth Reached</span>
            <span class="death-stat__value">{data?.depth ?? 1}</span>
          </div>
          <div class="death-stat">
            <span class="death-stat__label">Enemies Slain</span>
            <span class="death-stat__value">{data?.kills ?? 0}</span>
          </div>
        </div>
        <button class="menu-btn" onClick={onQuit}>
          Return to Menu
        </button>
      </div>
    </div>
  );
}
