import type { SaveSlotSummary } from '@/persistence/save-slots';
import type { CameraInfo } from '@/rendering/base-renderer';
import type { ActionType } from '@/types/actions';

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

/** Façade of game engine actions exposed to the Preact UI layer via context. */
export interface EngineActions {
  getCamera: () => CameraInfo;
  getMostRecentSave: () => SaveSlotSummary | null;
  getSaveSlots: () => SaveSlotSummary[];
  onDeleteSaveSlot: (index: number) => void;
  onLoadFromSlot: (index: number) => void;
  onNewGame: () => void;
  onQuit: () => void;
  onResume: () => void;
  onSaveToSlot: (index: number) => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  onStartTestRoom: () => void;
  requestRender: () => void;
  submitAction: (action: ActionType) => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
