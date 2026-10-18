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
  onDeleteCharacter: (characterId: string) => void;
  onDeleteSave: (characterId: string, index: number) => void;
  onLoadSave: (characterId: string, index: number) => void;
  onNewGame: (opts: CharacterCreationOptions) => void;
  onQuit: () => void;
  onResume: () => void;
  onSaveToSlot: (index: number) => void;
  onSetRenderer: (type: 'ascii' | 'tiles') => void;
  onStartTestRoom: () => void;
  panCamera: (dx: number, dy: number) => void;
  requestAutoPath: (x: number, y: number) => boolean;
  requestRender: () => void;
  setMinimapCanvas: (canvas: HTMLCanvasElement | null) => void;
  submitAction: (action: ActionType) => void;
}

export const UIContext = createContext<EngineActions>(null!);

export function useEngine(): EngineActions {
  return useContext(UIContext);
}
