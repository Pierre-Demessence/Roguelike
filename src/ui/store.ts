import type { Point } from '@pierre/ecs/modules/grid-based';

import type { EntityId } from '@/components';
import type { ArmorStats, EquipmentSlot, EquipRequirements, ShieldStats, WeaponStats } from '@/components/equipment';
import type { ItemEffect } from '@/components/item-effect';
import type { DiceDisplayMode } from '@/mechanics/dice';
import type { PBreakdownRow } from '@/mechanics/power/p-breakdown';
import type { SaveSlotSummary } from '@/persistence/save-slots';
import type { GameState } from '@/types/system';
import type { TargetingConfig } from '@/types/targeting';
import type { LogCategory, LogImportance } from '@/ui/message-log';

import { computed, signal } from '@preact/signals';

export type ScreenId = 'main-menu' | 'pause-menu' | 'settings-screen' | 'death-screen' | 'save-screen' | 'load-screen' | 'character-creation';

export interface DeathData {
  depth: number;
  kills: number;
}

export interface ScreenDataMap {
  'death-screen': DeathData;
}

type ScreenWithData = keyof ScreenDataMap;
type ScreenWithoutData = Exclude<ScreenId, ScreenWithData>;

export interface EquipmentSlotInfo {
  name: string | null;
  armorStats?: ArmorStats;
  enchantmentIds?: string[];
  enhancement?: number;
  entityId: EntityId | null;
  equippableSlots?: EquipmentSlot[];
  fgColor: string | null;
  glyph: string | null;
  itemEffect?: ItemEffect;
  materialId?: string;
  // dev-only: realized P. undefined outside DEV builds.
  power?: number;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  spriteKey?: string;
  spriteTags?: string[];
  weaponStats?: WeaponStats;
  weight?: number;
}

export interface InventoryItemInfo {
  name: string;
  armorStats?: ArmorStats;
  enchantmentIds?: string[];
  enhancement?: number;
  entityId: EntityId;
  equippableSlot: EquipmentSlot | null;
  equippableSlots: EquipmentSlot[];
  fgColor: string;
  glyph: string;
  itemEffect?: ItemEffect;
  materialId?: string;
  // dev-only: realized P. undefined outside DEV builds.
  power?: number;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  spriteKey?: string;
  spriteTags?: string[];
  weaponStats?: WeaponStats;
  weight: number;
}

/** Reactive snapshot of the player's state for UI rendering — includes raw and computed stats. */
export interface PlayerStatus {
  accuracy: number;
  agi: number;
  armorPenFlat: number;
  armorPenPercent: number;
  blockBypass: number;
  blockChance: number;
  blockValue: number;
  carriedWeight: number;
  carryCapacity: number;
  characterName: string;
  className: string;
  con: number;
  critChance: number;
  critMultiplier: number;
  damageBonus: number;
  damageDice: number;
  damageSides: number;
  dex: number;
  dungeonLevel: number;
  encumbranceTier: string;
  evasion: number;
  gameTime: string;
  gold: number;
  hp: number;
  hpRegen: number;
  int: number;
  inventoryItems: InventoryItemInfo[];
  lck: number;
  level: number;
  maxBlocksPerTurn: number;
  maxHp: number;
  maxMp: number;
  mp: number;
  mpRegen: number;
  per: number;
  // dev-only: realized P (race + level + equipped gear). undefined outside DEV builds.
  power?: number;
  // dev-only: per-stat breakdown of `power`. undefined outside DEV builds.
  powerBreakdown?: PBreakdownRow[];
  raceName: string;
  str: number;
  totalArmor: number;
  turnNumber: number;
  wil: number;
  xp: number;
  xpToNextLevel: number;
  equipment: {
    amulet: EquipmentSlotInfo;
    body: EquipmentSlotInfo;
    cloak: EquipmentSlotInfo;
    feet: EquipmentSlotInfo;
    hands: EquipmentSlotInfo;
    head: EquipmentSlotInfo;
    mainHand: EquipmentSlotInfo;
    offHand: EquipmentSlotInfo;
    ring1: EquipmentSlotInfo;
    ring2: EquipmentSlotInfo;
  };
}

export interface LogEntry {
  id: number;
  category: LogCategory;
  color: string;
  count: number;
  detail?: string;
  importance: LogImportance;
  text: string;
  turn: number;
}

export const screenStack = signal<ScreenId[]>(['main-menu']);
export const gameState = signal<GameState>('menu');
export const rendererType = signal<'ascii' | 'tiles'>('tiles');
export const diceDisplayMode = signal<DiceDisplayMode>('dice');
export const deathData = signal<DeathData | null>(null);
export const playerStatus = signal<PlayerStatus | null>(null);

/** Shared stat snapshot for displaying any entity's combat information in a panel. */
export interface EntityStatus {
  name?: string;
  accuracy: number;
  agi: number;
  armorPenFlat: number;
  armorPenPercent: number;
  blockBypass: number;
  blockChance: number;
  blockValue: number;
  className: string;
  con: number;
  critChance: number;
  critMultiplier: number;
  damageBonus: number;
  damageDice: number;
  damageSides: number;
  dex: number;
  equipment?: PlayerStatus['equipment'];
  evasion: number;
  fgColor?: string;
  glyph?: string;
  hp: number;
  hpRegen: number;
  int: number;
  lck: number;
  level: number;
  materialId?: string;
  maxBlocksPerTurn: number;
  maxHp: number;
  maxMp: number;
  mp: number;
  mpRegen: number;
  per: number;
  // dev-only: realized P (race + level + equipped gear). undefined outside DEV builds.
  power?: number;
  // dev-only: per-stat breakdown of `power`. undefined outside DEV builds.
  powerBreakdown?: PBreakdownRow[];
  raceName: string;
  spriteKey?: string;
  spriteTags?: string[];
  str: number;
  totalArmor: number;
  wil: number;
  xp: number;
  xpToNextLevel: number;
}

export const inspectedEntities = signal<Map<number, EntityStatus>>(new Map());

export interface ItemStatus {
  name: string;
  armorStats?: ArmorStats;
  enchantmentIds?: string[];
  enhancement?: number;
  fgColor: string;
  glyph?: string;
  itemEffect?: ItemEffect;
  materialId?: string;
  // dev-only: realized P. undefined outside DEV builds.
  power?: number;
  // dev-only: per-stat breakdown of `power`. undefined outside DEV builds.
  powerBreakdown?: PBreakdownRow[];
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  slot?: EquipmentSlot;
  spriteKey?: string;
  spriteTags?: string[];
  weaponStats?: WeaponStats;
  weight?: number;
}

export const inspectedItems = signal<Map<number, ItemStatus>>(new Map());
export const logMessages = signal<LogEntry[]>([]);
export const hoveredTile = signal<{ x: number; y: number } | null>(null);
export const mouseClientPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
export const autoPathOverlay = signal<{ x: number; y: number }[]>([]);
export const loadScreenCharacterOnly = signal(false);
export const saveIndex = signal<SaveSlotSummary[]>([]);

/**
 * Reactive snapshot of the current power-budget calibration & realized
 * power on the active floor. Populated each turn while the dev overlay
 * is enabled (see `PowerBudgetPanel`). `null` when the panel is closed
 * or before the first turn has been processed.
 *
 * See docs/gamedesign/power-budget.md and docs/agent/README.md.
 */
export interface PowerBudgetSnapshot {
  D_0: number;
  D_floor: number;
  dungeonLevel: number;
  pPlayer: number;
  realizedEnemies: number;
  realizedEnemyCount: number;
  realizedHazards: number;
  realizedLoot: number;
  realizedLootCount: number;
  spread: number;
  startingComboMax: number;
  startingComboMean: number;
  startingComboMin: number;
}
export const powerBudget = signal<PowerBudgetSnapshot | null>(null);

export interface HoveredItemData {
  name: string;
  armorStats?: ArmorStats;
  enchantmentIds?: string[];
  enhancement?: number;
  fgColor: string;
  isEmpty?: boolean;
  itemEffect?: ItemEffect;
  // dev-only: realized P. undefined outside DEV builds.
  power?: number;
  requirements?: EquipRequirements;
  shieldStats?: ShieldStats;
  slot?: EquipmentSlot;
  slotKey?: string;
  weaponStats?: WeaponStats;
  weight?: number;
}
export const hoveredItemTooltip = signal<HoveredItemData | null>(null);

export interface ContextMenuIcon {
  fgColor: string;
  glyph: string;
  materialId?: string;
  spriteKey?: string;
  spriteTags?: string[];
}

export interface ContextMenuEntry {
  children?: ContextMenuEntry[];
  icon?: ContextMenuIcon;
  label: string;
  action: () => void;
}

export interface ContextMenuState {
  clientX: number;
  clientY: number;
  entries: ContextMenuEntry[];
}

export const contextMenu = signal<ContextMenuState | null>(null);

export const targetingState = signal<TargetingConfig | null>(null);
export const targetingTrajectory = signal<Point[]>([]);
export const targetingAoETiles = signal<Point[]>([]);

export const logFilters = signal<Set<LogCategory>>(new Set());
export const logSearchQuery = signal('');
export const logViewMode = signal<'compact' | 'detailed'>('detailed');

export const filteredLogMessages = computed(() => {
  const msgs = logMessages.value;
  const filters = logFilters.value;
  const query = logSearchQuery.value.toLowerCase();

  return msgs.filter((m) => {
    if (filters.size > 0 && !filters.has(m.category))
      return false;
    if (query && !m.text.toLowerCase().includes(query))
      return false;
    return true;
  });
});

export function toggleLogFilter(cat: LogCategory): void {
  const next = new Set(logFilters.value);
  if (next.has(cat))
    next.delete(cat);
  else next.add(cat);
  logFilters.value = next;
}

export function toggleLogViewMode(): void {
  const next = logViewMode.value === 'compact' ? 'detailed' : 'compact';
  logViewMode.value = next;
}

export const topScreen = computed(() => screenStack.value.at(-1) ?? null);

/** Push a screen onto the navigation stack — some screens (death-screen) require associated data. */
export function pushScreen<T extends ScreenWithData>(id: T, data: ScreenDataMap[T]): void;
export function pushScreen(id: ScreenWithoutData): void;
export function pushScreen(id: ScreenId, data?: ScreenDataMap[keyof ScreenDataMap]): void {
  if (topScreen.value === id)
    return;
  screenStack.value = [...screenStack.value, id];
  if (id === 'death-screen' && data) {
    deathData.value = data as DeathData;
  }
}

export function popScreen(): ScreenId | undefined {
  const stack = screenStack.value;
  if (stack.length === 0)
    return undefined;
  const removed = stack.at(-1);
  screenStack.value = stack.slice(0, -1);
  return removed;
}

export function popAllScreens(): void {
  screenStack.value = [];
}
