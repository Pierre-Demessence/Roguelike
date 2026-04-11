import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { ActionType } from '@/types/actions';
import type { CameraInfo } from '@/rendering/base-renderer';
import type { SaveSlotSummary } from '@/persistence/save-slots';

/** Façade of game engine actions exposed to the Preact UI layer via context. */
export interface EngineActions {
  onNewGame: () => void;
  onResume: () => void;
  onQuit: () => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  onSaveToSlot: (index: number) => void;
  onLoadFromSlot: (index: number) => void;
  onDeleteSaveSlot: (index: number) => void;
  getSaveSlots: () => SaveSlotSummary[];
  getMostRecentSave: () => SaveSlotSummary | null;
  submitAction: (action: ActionType) => void;
  getCamera: () => CameraInfo;
  requestRender: () => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
