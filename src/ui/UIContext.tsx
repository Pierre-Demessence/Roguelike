import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { ActionType } from '@/types/actions';

export interface EngineActions {
  onNewGame: () => void;
  onResume: () => void;
  onQuit: () => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  submitAction: (action: ActionType) => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
