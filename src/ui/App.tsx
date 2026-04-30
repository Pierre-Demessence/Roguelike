import type { EngineActions } from './UIContext';

import { ContextMenu } from './components/ContextMenu';
import { HudStrip } from './components/HudStrip';
import { ItemTooltipOverlay } from './components/ItemTooltip';
import { MapTooltip } from './components/MapTooltip';
import { CharacterPanel } from './panels/CharacterPanel';
import { DevToolsPanel } from './panels/DevToolsPanel';
import { EncyclopediaPanel } from './panels/encyclopedia/EncyclopediaPanel';
import { InspectPanel } from './panels/InspectPanel';
import { InventoryPanel } from './panels/InventoryPanel';
import { ItemInspectPanel } from './panels/ItemInspectPanel';
import { MessageLogPanel } from './panels/MessageLogPanel';
import { MinimapPanel } from './panels/MinimapPanel';
import { PanelLauncher } from './panels/PanelLauncher';
import { PowerBudgetPanel } from './panels/PowerBudgetPanel';
import { CharacterCreation } from './screens/CharacterCreation';
import { DeathScreen } from './screens/DeathScreen';
import { LoadScreen } from './screens/LoadScreen';
import { MainMenu } from './screens/MainMenu';
import { PauseMenu } from './screens/PauseMenu';
import { SaveScreen } from './screens/SaveScreen';
import { Settings } from './screens/Settings';
import { gameState, inspectedEntities, inspectedItems, topScreen } from './store';
import { UIContext } from './UIContext';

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
      {showPanels && <EncyclopediaPanel />}
      {showPanels && Array.from(inspectedEntities.value.keys(), eid =>
        <InspectPanel key={eid} entityId={eid} />)}
      {showPanels && Array.from(inspectedItems.value.keys(), eid =>
        <ItemInspectPanel key={eid} entityId={eid} />)}
      {showPanels && <InventoryPanel />}
      {showPanels && <MessageLogPanel />}
      {showPanels && <MinimapPanel />}
      {showPanels && <PanelLauncher />}
      {showPanels && import.meta.env.DEV && <PowerBudgetPanel />}
      {showPanels && import.meta.env.DEV && <DevToolsPanel />}
      {showPanels && <HudStrip />}
      {showPanels && <MapTooltip />}
      {showPanels && <ContextMenu />}
      {showPanels && <ItemTooltipOverlay />}
      {screen === 'main-menu' && <MainMenu />}
      {screen === 'character-creation' && <CharacterCreation />}
      {screen === 'pause-menu' && <PauseMenu />}
      {screen === 'settings-screen' && <Settings />}
      {screen === 'death-screen' && <DeathScreen />}
      {screen === 'save-screen' && <SaveScreen />}
      {screen === 'load-screen' && <LoadScreen />}
    </UIContext.Provider>
  );
}
