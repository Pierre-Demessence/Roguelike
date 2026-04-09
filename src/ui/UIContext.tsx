import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export interface EngineActions {
  onNewGame: () => void;
  onResume: () => void;
  onQuit: () => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
