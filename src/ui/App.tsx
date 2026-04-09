import { topScreen } from './store';
import { UIContext } from './UIContext';
import type { EngineActions } from './UIContext';
import { MainMenu } from './screens/MainMenu';
import { PauseMenu } from './screens/PauseMenu';
import { Settings } from './screens/Settings';
import { DeathScreen } from './screens/DeathScreen';

interface AppProps {
  actions: EngineActions;
}

export function App({ actions }: AppProps) {
  const screen = topScreen.value;

  return (
    <UIContext.Provider value={actions}>
      {screen === 'main-menu' && <MainMenu />}
      {screen === 'pause-menu' && <PauseMenu />}
      {screen === 'settings-screen' && <Settings />}
      {screen === 'death-screen' && <DeathScreen />}
    </UIContext.Provider>
  );
}
