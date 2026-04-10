import { useEngine } from '../UIContext';
import { rendererType, popScreen } from '../store';
import { resetLayout } from '../panel-manager';

export function Settings() {
  const { onSetRenderer } = useEngine();
  const current = rendererType.value;

  return (
    <div class="overlay overlay--translucent">
      <div class="overlay__content">
        <h2 class="overlay__heading">Settings</h2>
        <div class="setting-row">
          <span class="setting-label">Renderer</span>
          <div class="setting-toggle">
            <button
              class={`toggle-btn ${current === 'ascii' ? 'toggle-btn--active' : ''}`}
              onClick={() => onSetRenderer('ascii')}
            >
              ASCII
            </button>
            <button
              class={`toggle-btn ${current === 'tiles' ? 'toggle-btn--active' : ''}`}
              onClick={() => onSetRenderer('tiles')}
            >
              Tiles
            </button>
          </div>
        </div>
        <button class="menu-btn menu-btn--dim" onClick={resetLayout}>
          Reset UI Layout
        </button>
        <button class="menu-btn menu-btn--dim" onClick={() => popScreen()}>
          Back
        </button>
      </div>
    </div>
  );
}
