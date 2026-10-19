import type { EntityId } from '@/components';
import type { ItemCategory } from '@/components/item-info';
import type { DevToolsApi } from '@/game/devtools';
import type { GameMap } from '@/map/game-map';
import type { SaveSlotSummary } from '@/persistence/save-slots';
import type { CameraInfo } from '@/rendering/base-renderer';
import type { SpritePackConfig } from '@/rendering/sprite-config';
import type { ActionType, CharacterCreationOptions } from '@/types';
import type { TileId } from '@/types/tile';

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export interface TileTooltipEntity {
  name: string;
  dead?: boolean;
  entityId: EntityId;
  fgColor: string;
  glyph: string;
  goldAmount?: number;
  isPlayer?: boolean;
  itemCategory?: ItemCategory;
  level?: number;
  materialId?: string;
  spriteKey?: string;
  spriteTags?: string[];
}

export interface TileTooltipData {
  entities: TileTooltipEntity[];
  explored: boolean;
  tileLabel: string;
  visible: boolean;
}

/** Façade of game engine actions exposed to the Preact UI layer via context. */
export interface EngineActions {
  /** Dev-only cheat/debug API. Present only when `import.meta.env.DEV`. */
  dev?: DevToolsApi;
  cancelAutoPath: () => void;
  getAllSaves: () => SaveSlotSummary[];
  getCamera: () => CameraInfo;
  getMap: () => GameMap | null;
  getMostRecentSave: () => SaveSlotSummary | null;
  getPlayerPosition: () => { x: number; y: number } | null;
  getSaveSlots: () => SaveSlotSummary[];
  getTileTooltipData: (x: number, y: number) => TileTooltipData | null;
  getTileType: (x: number, y: number) => TileId | null;
  loadSpritePack: (config: SpritePackConfig) => Promise<void>;
  /** Rejects when storage fails; the screen shows the error. */
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onDeleteSave: (characterId: string, index: number) => Promise<void>;
  /** Rejects when the slot is empty, corrupted or unsupported; the screen shows the error. */
  onLoadSave: (characterId: string, index: number) => Promise<void>;
  onNewGame: (opts: CharacterCreationOptions) => void;
  /** Pauses the game and opens the pause menu. */
  onPause: () => void;
  onQuit: () => void;
  onResume: () => void;
  onSaveToSlot: (index: number) => Promise<void>;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  onStartTestRoom: () => void;
  panCamera: (dx: number, dy: number) => void;
  requestAutoPath: (x: number, y: number) => boolean;
  requestRender: () => void;
  /** Refits the minimap's drawing buffer to its displayed size. */
  resizeMinimap: () => void;
  setMinimapCanvas: (canvas: HTMLCanvasElement | null) => void;
  submitAction: (action: ActionType) => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
