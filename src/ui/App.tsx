import { topScreen, gameState } from './store';
import { UIContext } from './UIContext';
import type { EngineActions } from './UIContext';
import { MainMenu } from './screens/MainMenu';
import { PauseMenu } from './screens/PauseMenu';
import { Settings } from './screens/Settings';
import { DeathScreen } from './screens/DeathScreen';
import { SaveScreen } from './screens/SaveScreen';
import { LoadScreen } from './screens/LoadScreen';
import { CharacterPanel } from './panels/CharacterPanel';
import { InventoryPanel } from './panels/InventoryPanel';
import { MessageLogPanel } from './panels/MessageLogPanel';
import { PanelLauncher } from './panels/PanelLauncher';
import { HudStrip } from './components/HudStrip';

interface AppProps {
  actions: EngineActions;
}

export function App({ actions }: AppProps) {
  const screen = topScreen.value;
  const state = gameState.value;
  const showPanels = state === 'playing' || state === 'paused';

  return (
    <UIContext.Provider value={actions}>
      {showPanels && <CharacterPanel />}
      {showPanels && <InventoryPanel />}
      {showPanels && <MessageLogPanel />}
      {showPanels && <PanelLauncher />}
      {showPanels && <HudStrip />}
      {screen === 'main-menu' && <MainMenu />}
      {screen === 'pause-menu' && <PauseMenu />}
      {screen === 'settings-screen' && <Settings />}
      {screen === 'death-screen' && <DeathScreen />}
      {screen === 'save-screen' && <SaveScreen />}
      {screen === 'load-screen' && <LoadScreen />}
    </UIContext.Provider>
  );
}
