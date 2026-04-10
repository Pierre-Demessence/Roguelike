import type { EntityId, Position } from '@/components';
import { EquipmentSlot } from '@/components';
import type { ActionType, System, TurnContext, GameState } from '@/types';
import {
  MAP_WIDTH, MAP_HEIGHT, MAX_ROOMS, ROOM_MIN, ROOM_MAX,
  MAX_MONSTERS_PER_ROOM, MAX_ITEMS_PER_ROOM,
} from '@/config/constants';
import { GameMap, generateDungeon } from '@/map/game-map';
import { createPlayer, spawnItem, spawnEnemy } from './entity';
import { ENEMY_TEMPLATES } from '@/content/enemies';
import { EQUIPMENT_TEMPLATES, getItemTemplate } from '@/content/items';
import { MessageLog } from '@/ui/message-log';
import { AsciiRenderer } from '@/rendering/ascii-renderer';
import { TileRenderer } from '@/rendering/tile-renderer';
import type { BaseRenderer } from '@/rendering/base-renderer';
import { mapKeyToAction } from '@/ui/input';
import { World } from './world';
import {
  playerActionSystem, aiSystem, fovSystem, renderSystem,
} from '@/systems';
import { registerCombatLogListeners } from './combat-log-listener';
import {
  asNumber,
  asObject,
  asString,
  SAVE_VERSION,
  type SaveBlob,
} from '@/persistence/save-load';
import {
  deleteSlot,
  getMostRecentSlot,
  listSlots,
  loadFromSlot as loadGameFromSlot,
  saveToSlot as saveGameToSlot,
} from '@/persistence/save-slots';
import {
  gameState as gameStateSignal, pushScreen, popScreen, popAllScreens,
  topScreen, rendererType, deathData, playerStatus, logMessages,
} from '@/ui/store';
import type { EquipmentSlotInfo, InventoryItemInfo } from '@/ui/store';
import type { EngineActions } from '@/ui/UIContext';
import { computeCombatStats } from '@/mechanics/combat';
import { collectSessionSettings, applySessionSettings } from '@/persistence/settings';
import { Scheduler } from '@/ecs/scheduler';

const AUTO_SAVE_INTERVAL_MS = 60000;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class Game {
  private map: GameMap = null!;
  private world = new World();
  private playerId: EntityId = -1;
  private log: MessageLog;
  private renderer: BaseRenderer;
  private asciiRenderer: AsciiRenderer;
  private tileRenderer: TileRenderer;
  private state: GameState = 'menu';
  private dungeonLevel = 1;
  private systems = new Scheduler<TurnContext>();
  private pendingAction: ActionType | null = null;
  private killCount = 0;
  private turnNumber = 0;
  private elapsedTime = 0;
  private lastTickTime: number | null = null;
  private lastAutoSaveElapsed = 0;
  private autoSaveIntervalId: number;
  private handleBeforeUnload = () => {
    if (this.state === 'playing' || this.state === 'paused') {
      this.syncElapsedTime();
      try { saveGameToSlot(0, this); } catch { /* best-effort */ }
    }
  };

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.asciiRenderer = new AsciiRenderer(canvas);
    this.tileRenderer = new TileRenderer(canvas);

    this.renderer = rendererType.value === 'ascii' ? this.asciiRenderer : this.tileRenderer;

    this.addSystem(playerActionSystem);
    this.addSystem(aiSystem);
    this.addSystem(fovSystem);
    this.addSystem(renderSystem);

    window.addEventListener('keydown', (e) => this.handleInput(e));
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    this.autoSaveIntervalId = window.setInterval(() => this.handleRealtimeTick(), 1000);
  }

  dispose(): void {
    window.clearInterval(this.autoSaveIntervalId);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
  }

  getActions(): EngineActions {
    return {
      onNewGame: () => this.startNewGame(),
      onResume: () => this.resumeGame(),
      onQuit: () => this.quitToMenu(),
      onSetRenderer: (type) => this.setRenderer(type),
      onSaveToSlot: (index) => this.saveToSlot(index),
      onLoadFromSlot: (index) => this.loadFromSlot(index),
      onDeleteSaveSlot: (index) => deleteSlot(index),
      getSaveSlots: () => listSlots(),
      getMostRecentSave: () => getMostRecentSlot(),
      submitAction: (action) => this.submitAction(action),
      getCamera: () => this.renderer.getCamera(),
      requestRender: () => this.requestRender(),
    };
  }

  addSystem(system: System): void {
    this.systems.add(system);
  }

  private buildContext(): TurnContext {
    return {
      world: this.world,
      playerId: this.playerId,
      map: this.map,
      log: this.log,
      renderer: this.renderer,
      dungeonLevel: this.dungeonLevel,
      gameState: this.state,
      pendingAction: this.pendingAction,
      requestDescend: () => this.handleDescend(),
    };
  }

  private runSystems(): void {
    this.syncElapsedTime();
    this.turnNumber++;
    this.log.turn = this.turnNumber;

    let ctx = this.buildContext();
    for (const system of this.systems) {
      system.run(ctx);
      if (ctx.world !== this.world) {
        this.pendingAction = ctx.pendingAction;
        ctx = this.buildContext();
      }
    }
    this.pendingAction = ctx.pendingAction;

    this.world.events.flush();
    this.world.clearAllDirty();
    this.syncPlayerStatus();
    this.syncLogMessages();

    if (this.world.dead.has(this.playerId)) {
      this.lastTickTime = null;
      this.state = 'dead';
      gameStateSignal.value = 'dead';
      pushScreen('death-screen', { depth: this.dungeonLevel, kills: this.killCount });
    }
  }

  private syncPlayerStatus(): void {
    const fighter = this.world.fighters.get(this.playerId);
    if (!fighter) return;

    const stats = computeCombatStats(this.world, this.playerId);
    const equip = this.world.equipments.get(this.playerId);

    const slotInfo = (slot: string): EquipmentSlotInfo => {
      const itemId = equip?.slots[slot as keyof typeof equip.slots] ?? null;
      if (itemId === null) return { name: null, glyph: null, fgColor: null, entityId: null };
      const r = this.world.renderables.get(itemId);
      return { name: r?.name ?? null, glyph: r?.glyph ?? null, fgColor: r?.fgColor ?? null, entityId: itemId };
    };

    const inv = this.world.inventories.get(this.playerId);
    const inventoryItems: InventoryItemInfo[] = (inv?.items ?? []).map((itemId) => {
      const r = this.world.renderables.get(itemId);
      const eq = this.world.equippables.get(itemId);
      return {
        entityId: itemId,
        name: r?.name ?? '?',
        glyph: r?.glyph ?? '?',
        fgColor: r?.fgColor ?? '#fff',
        equippableSlot: eq?.slot ?? null,
      };
    });

    playerStatus.value = {
      hp: fighter.hp,
      maxHp: fighter.maxHp,
      mp: fighter.mp,
      maxMp: fighter.maxMp,
      str: fighter.attributes?.str ?? 10,
      dex: fighter.attributes?.dex ?? 10,
      int: fighter.attributes?.int ?? 10,
      effectiveAc: stats.totalAc,
      effectiveEv: stats.totalEv,
      dungeonLevel: this.dungeonLevel,
      equipment: {
        mainHand: slotInfo(EquipmentSlot.MainHand),
        offHand: slotInfo(EquipmentSlot.OffHand),
        body: slotInfo(EquipmentSlot.Body),
        head: slotInfo(EquipmentSlot.Head),
        feet: slotInfo(EquipmentSlot.Feet),
      },
      inventoryItems,
    };
  }

  private logEntryId = 0;

  private syncLogMessages(): void {
    const recent = this.log.getRecent(50);
    logMessages.value = recent.map(m => ({
      id: this.logEntryId++,
      text: m.text,
      color: m.color,
      count: m.count,
      turn: m.turn,
      category: m.category,
      importance: m.importance,
      detail: m.detail,
    }));
  }

  private handleDescend(): void {
    this.dungeonLevel++;
    this.generateLevel();
    this.log.add(`You descend to dungeon level ${this.dungeonLevel}.`, {
      color: '#ff0',
      category: 'system',
      importance: 'important',
    });
    this.world.events.emit({ type: 'LevelChanged', newLevel: this.dungeonLevel });
    this.tryAutoSave();
  }

  private generateLevel(): void {
    this.map = generateDungeon(MAP_WIDTH, MAP_HEIGHT, MAX_ROOMS, ROOM_MIN, ROOM_MAX);

    const firstRoom = this.map.rooms[0];
    const spawnPos: Position = {
      x: Math.floor((firstRoom.x1 + firstRoom.x2) / 2),
      y: Math.floor((firstRoom.y1 + firstRoom.y2) / 2),
    };

    if (this.playerId >= 0) {
      const oldWorld = this.world;
      this.world = new World();
      this.world.events = oldWorld.events;
      this.world.transferPlayer(this.playerId, oldWorld);
      this.world.positions.set(this.playerId, spawnPos);
    } else {
      this.playerId = createPlayer(this.world, spawnPos);
      const dagger = getItemTemplate('dagger')!;
      const daggerId = spawnItem(this.world, dagger, spawnPos);
      // Auto-equip starting dagger
      this.world.positions.delete(daggerId);
      const equip = this.world.equipments.get(this.playerId)!;
      equip.slots[EquipmentSlot.MainHand] = daggerId;
    }

    for (let i = 1; i < this.map.rooms.length; i++) {
      this.populateRoom(this.map.rooms[i]);
    }
  }

  private populateRoom(room: { x1: number; y1: number; x2: number; y2: number }): void {
    const monsterCount = randomInt(0, MAX_MONSTERS_PER_ROOM);
    const itemCount = randomInt(0, MAX_ITEMS_PER_ROOM);

    for (let i = 0; i < monsterCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y)) continue;
      const template = Math.random() < 0.8
        ? ENEMY_TEMPLATES.find(t => t.name === 'orc')!
        : ENEMY_TEMPLATES.find(t => t.name === 'troll')!;
      spawnEnemy(this.world, template, pos);
    }

    for (let i = 0; i < itemCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y)) continue;
      if (Math.random() < 0.4) {
        const template = EQUIPMENT_TEMPLATES[Math.floor(Math.random() * EQUIPMENT_TEMPLATES.length)];
        spawnItem(this.world, template, pos);
      } else {
        const potion = getItemTemplate('healPotion')!;
        spawnItem(this.world, potion, pos);
      }
    }
  }

  private randomInRoom(room: { x1: number; y1: number; x2: number; y2: number }): Position {
    return {
      x: randomInt(room.x1 + 1, room.x2 - 1),
      y: randomInt(room.y1 + 1, room.y2 - 1),
    };
  }

  private submitAction(action: ActionType): void {
    if (this.state !== 'playing') return;
    this.pendingAction = action;
    this.runSystems();
    this.maybeAutoSave();
  }

  private requestRender(): void {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const ctx = this.buildContext();
    renderSystem.run(ctx);
  }

  private handleInput(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      this.handleEscape();
      return;
    }

    if (this.state !== 'playing') return;

    if (event.key === 'F6') {
      event.preventDefault();
      this.openSaveScreen();
      return;
    }

    const action = mapKeyToAction(event);
    if (!action) return;
    event.preventDefault();

    if (action.type === 'toggleRenderer') {
      const newType = this.renderer === this.asciiRenderer ? 'tiles' : 'ascii';
      this.setRenderer(newType);
      return;
    }

    this.pendingAction = action;
    this.runSystems();
    this.maybeAutoSave();
  }

  private handleEscape(): void {
    const top = topScreen.value;

    if (top === 'settings-screen' || top === 'save-screen' || top === 'load-screen') {
      popScreen();
      return;
    }

    if (top === 'pause-menu') {
      this.resumeGame();
      return;
    }

    if (this.state === 'playing' && !top) {
      this.state = 'paused';
      gameStateSignal.value = 'paused';
      pushScreen('pause-menu');
    }
  }

  private resumeGame(): void {
    popAllScreens();
    this.enterPlayingState();
  }

  private quitToMenu(): void {
    this.syncElapsedTime();
    this.tryAutoSave();
    popAllScreens();
    playerStatus.value = null;
    this.pendingAction = null;
    this.lastTickTime = null;
    this.state = 'menu';
    gameStateSignal.value = 'menu';
    pushScreen('main-menu');
  }

  private setRenderer(type: 'ascii' | 'tiles'): void {
    this.renderer = type === 'ascii' ? this.asciiRenderer : this.tileRenderer;
    rendererType.value = type;
    if (this.state === 'playing' || this.state === 'paused') {
      const ctx = this.buildContext();
      renderSystem.run(ctx);
    }
  }

  private startNewGame(): void {
    popAllScreens();
    deathData.value = null;
    playerStatus.value = null;
    this.world = new World();
    this.playerId = -1;
    this.dungeonLevel = 1;
    this.killCount = 0;
    this.turnNumber = 0;
    this.elapsedTime = 0;
    this.lastAutoSaveElapsed = 0;
    this.logEntryId = 0;
    this.log = new MessageLog();
    this.pendingAction = null;

    this.attachWorldListeners();

    this.generateLevel();
    this.log.add('Welcome to the dungeon! Arrow keys to move.', { color: '#0ff', category: 'system' });
    this.log.add('g=pickup  >=descend  .=wait  i=inventory  c=status  l=log  F6=save  ESC=pause', { color: '#0ff', category: 'system' });
    this.enterPlayingState();
    this.runSystems();
  }

  getSerializableState(): SaveBlob {
    this.syncElapsedTime();

    return {
      version: SAVE_VERSION,
      savedAt: new Date().toISOString(),
      engine: {
        dungeonLevel: this.dungeonLevel,
        playerId: this.playerId,
        killCount: this.killCount,
        elapsedTime: this.elapsedTime,
        turnNumber: this.turnNumber,
        state: 'playing',
      },
      world: this.world.toJSON(),
      map: this.map.toJSON(),
      log: this.log.toJSON(),
      session: collectSessionSettings(),
    };
  }

  loadFromState(blob: SaveBlob): void {
    const engine = asObject(blob.engine, 'Save engine payload');
    const state = asString(engine.state, 'Save engine state');
    if (state !== 'playing') {
      throw new Error(`Unsupported saved game state: ${state}.`);
    }

    const nextWorld = World.fromJSON(blob.world);
    const nextMap = GameMap.fromJSON(blob.map);
    const nextLog = MessageLog.fromJSON(blob.log);
    const nextPlayerId = asNumber(engine.playerId, 'Save engine playerId');

    if (!nextWorld.players.has(nextPlayerId)) {
      throw new Error('Save data is missing the player entity.');
    }

    if (nextWorld.dead.has(nextPlayerId)) {
      throw new Error('Save data cannot resume a dead player.');
    }

    this.world = nextWorld;
    this.map = nextMap;
    this.log = nextLog;
    this.playerId = nextPlayerId;
    this.dungeonLevel = asNumber(engine.dungeonLevel, 'Save engine dungeonLevel');
    this.killCount = asNumber(engine.killCount, 'Save engine killCount');
    this.elapsedTime = asNumber(engine.elapsedTime, 'Save engine elapsedTime');
    this.turnNumber = asNumber(engine.turnNumber, 'Save engine turnNumber');
    this.pendingAction = null;
    this.logEntryId = 0;
    this.lastAutoSaveElapsed = this.elapsedTime;
    deathData.value = null;
    playerStatus.value = null;

    this.attachWorldListeners();
    popAllScreens();
    this.enterPlayingState();
    this.syncPlayerStatus();
    this.syncLogMessages();

    if (blob.session) {
      applySessionSettings(blob.session);
      this.renderer = blob.session.renderer === 'ascii' ? this.asciiRenderer : this.tileRenderer;
    }

    const ctx = this.buildContext();
    fovSystem.run(ctx);
    renderSystem.run(ctx);
  }

  private saveToSlot(index: number): void {
    if (this.state !== 'playing' && this.state !== 'paused') {
      throw new Error('You can only save while a game is in progress.');
    }

    if (index === 0) {
      throw new Error('The auto-save slot is reserved.');
    }

    saveGameToSlot(index, this);
  }

  private loadFromSlot(index: number): void {
    loadGameFromSlot(index, this);
  }

  private enterPlayingState(): void {
    this.state = 'playing';
    gameStateSignal.value = 'playing';
    this.lastTickTime = Date.now();
  }

  private attachWorldListeners(): void {
    registerCombatLogListeners(this.world.events, this.log);
    this.world.events.on('EntityDied', (event) => {
      if (!event.isPlayer) {
        this.killCount++;
        this.tryAutoSave();
      }
    });
    this.world.events.on('ItemPickedUp', () => {
      this.tryAutoSave();
    });
  }

  private handleRealtimeTick(): void {
    if (this.state !== 'playing') {
      return;
    }

    this.syncElapsedTime();
    this.maybeAutoSave();
  }

  private syncElapsedTime(now = Date.now()): void {
    if (this.state !== 'playing' || this.lastTickTime === null) {
      return;
    }

    const delta = Math.max(0, now - this.lastTickTime);
    this.elapsedTime += delta;
    this.lastTickTime = now;
  }

  private maybeAutoSave(): void {
    if (this.elapsedTime - this.lastAutoSaveElapsed < AUTO_SAVE_INTERVAL_MS) {
      return;
    }

    this.tryAutoSave();
  }

  private tryAutoSave(): void {
    try {
      saveGameToSlot(0, this);
      this.lastAutoSaveElapsed = this.elapsedTime;
      this.log.add('Game auto-saved.', {
        color: '#4a9',
        category: 'system',
        importance: 'minor',
      });
      this.syncLogMessages();
    } catch (error) {
      if (this.state === 'playing') {
        this.log.add(getSaveFailureMessage(error), {
          color: '#f88',
          category: 'system',
          importance: 'important',
        });
        this.syncLogMessages();
      }
    }
  }

  private openSaveScreen(): void {
    this.syncElapsedTime();
    this.state = 'paused';
    gameStateSignal.value = 'paused';
    // F6 enters the same stacked flow as Pause -> Save so Back returns to pause instead of gameplay.
    pushScreen('pause-menu');
    pushScreen('save-screen');
  }
}

function getSaveFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Save failed.';
}
