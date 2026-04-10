import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { ActionType } from '@/types/actions';
import type { CameraInfo } from '@/rendering/base-renderer';

export interface EngineActions {
  onNewGame: () => void;
  onResume: () => void;
  onQuit: () => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  submitAction: (action: ActionType) => void;
  getCamera: () => CameraInfo;
  requestRender: () => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
