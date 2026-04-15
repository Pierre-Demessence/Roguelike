import type { EntityId, Position } from '@/components';
import type { PathNode } from '@/mechanics/pathfinding';
import type { SaveBlob } from '@/persistence/save-load';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { SpritePackConfig } from '@/rendering/sprite-config';
import type { ActionType, CharacterCreationOptions, GameState, System, TurnContext } from '@/types';
import type { EntityStatus, EquipmentSlotInfo, InventoryItemInfo, ItemStatus } from '@/ui/store';
import type { EngineActions, TileTooltipData } from '@/ui/UIContext';

import { EquipmentSlot } from '@/components';
import { MAP_HEIGHT, MAP_WIDTH, MAX_ITEMS_PER_ROOM, MAX_MONSTERS_PER_ROOM, MAX_ROOMS, ROOM_MAX, ROOM_MIN } from '@/config/constants';
import { DEFAULT_TIME_CONFIG } from '@/config/time';
import { creature, materialItem } from '@/content/builders';
import { content, getAllBaseTypes, getAllClassIds, getAllMaterials, getAllRaces, getGameClass, getRace } from '@/content/registry';
import { Scheduler } from '@/ecs/scheduler';
import { GameMap, generateDungeon } from '@/map/game-map';
import { generateTestRoom } from '@/map/test-room';
import { computeCombatStats } from '@/mechanics/combat';
import { findPath } from '@/mechanics/pathfinding';
import { createCharacter, deleteCharacter as deleteCharacterRecord, MAX_CHARACTERS } from '@/persistence/character-registry';
import { generateName } from '@/persistence/name-generator';
import { asNumber, asObject, asString, SAVE_VERSION } from '@/persistence/save-load';
import { saveMode } from '@/persistence/save-mode';
import { buildSlotView, deleteSlot, listAllSaves, loadFromSlot as loadGameFromSlot, saveToSlot as saveGameToSlot } from '@/persistence/save-slots';
import { applySessionSettings, collectSessionSettings } from '@/persistence/settings';
import { recoverOrphanedSaves } from '@/persistence/storage-provider';
import { AsciiRenderer } from '@/rendering/ascii-renderer';
import { MinimapRenderer } from '@/rendering/minimap-renderer';
import { setSpriteSource } from '@/rendering/sprite-urls';
import { TileRenderer } from '@/rendering/tile-renderer';
import { aiSystem, fovSystem, playerActionSystem, regenSystem, renderSystem } from '@/systems';
import { isMaterialCompatible } from '@/types/material';
import { getValidClassIds, requiresClass } from '@/types/race';
import { mapKeyToAction } from '@/ui/input';
import { MessageLog } from '@/ui/message-log';
import { closeAllDynamic, closeDynamicPanel, inspectPanelId, itemPanelId, openDynamicPanel } from '@/ui/panel-manager';
import { autoPathOverlay, contextMenu, deathData, gameState as gameStateSignal, inspectedEntities, inspectedItems, logMessages, playerStatus, popAllScreens, popScreen, pushScreen, rendererType, saveIndex, topScreen } from '@/ui/store';

import { registerCombatLogListeners } from './combat-log-listener';
import { createPlayer, spawnEnemy, spawnItem } from './entity';
import { formatGameTime } from './game-time';
import { buildTileTooltipData } from './tile-tooltip';
import { World } from './world';

import '@/content/loader';

const AUTO_SAVE_INTERVAL_MS = 60000;
const AUTO_PATH_STEP_DELAY_MS = 80;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class Game {
  private asciiRenderer: AsciiRenderer;
  private autoPath: PathNode[] = [];
  private autoPathRafId = 0;
  private autoSaveIntervalId: number;
  private characterOptions: CharacterCreationOptions | null = null;
  private currentCharacterId: string | null = null;
  private dungeonLevel = 1;
  private elapsedTime = 0;
  private gameSeconds = 0;
  private handleBeforeUnload = () => {
    if ((this.state === 'playing' || this.state === 'paused') && this.currentCharacterId) {
      this.syncElapsedTime();
      // Best-effort — fire-and-forget since beforeunload can't await
      saveGameToSlot(this.currentCharacterId, 0, this).catch(() => {});
    }
  };

  private killCount = 0;
  private lastAutoSaveElapsed = 0;
  private lastTickTime: number | null = null;
  private log: MessageLog;
  private logEntryId = 0;
  private map: GameMap = null!;
  private minimap = new MinimapRenderer();
  private pendingAction: ActionType | null = null;
  private playerId: EntityId = -1;
  private renderer: BaseRenderer;
  private state: GameState = 'menu';
  private systems = new Scheduler<TurnContext>();
  private tileRenderer: TileRenderer;
  private turnNumber = 0;

  private world = new World();

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.asciiRenderer = new AsciiRenderer(canvas);
    this.tileRenderer = new TileRenderer(canvas);

    this.renderer = rendererType.value === 'ascii' ? this.asciiRenderer : this.tileRenderer;

    this.addSystem(playerActionSystem);
    this.addSystem(aiSystem);
    this.addSystem(regenSystem);
    this.addSystem(fovSystem);
    this.addSystem(renderSystem);

    window.addEventListener('keydown', e => this.handleInput(e));
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    this.autoSaveIntervalId = window.setInterval(() => this.handleRealtimeTick(), 1000);

    this.tryAutoLoadSpritePack();
    void recoverOrphanedSaves();
    void this.refreshSaveIndex();
  }

  addSystem(system: System): void {
    this.systems.add(system);
  }

  /**
   * Cycle ActiveTurnTag + CameraTargetTag to the next PlayerControlled entity.
   * When all controlled entities have acted, returns true (AI turn should run).
   * With only one controlled entity this is a no-op that returns true immediately.
   */
  advanceTurn(): boolean {
    const controlled = [...this.world.playerControlled];
    if (controlled.length <= 1)
      return true;

    const currentActive = this.getActiveEntityId();
    const idx = controlled.indexOf(currentActive);
    if (idx === -1)
      return true;
    const nextIdx = (idx + 1) % controlled.length;

    this.world.activeTurn.delete(currentActive);
    this.world.cameraTarget.delete(currentActive);

    const next = controlled[nextIdx]!;
    this.world.activeTurn.add(next);
    this.world.cameraTarget.add(next);

    // Wrapped around to first entity → all have acted
    return nextIdx === 0;
  }

  /** True when every PlayerControlled entity has acted this round. */
  allControlledEntitiesActed(): boolean {
    const controlled = [...this.world.playerControlled];
    if (controlled.length <= 1)
      return true;
    // If ActiveTurnTag is back on the first controlled entity, all have acted
    const currentActive = this.getActiveEntityId();
    return controlled[0] === currentActive;
  }

  private attachWorldListeners(): void {
    registerCombatLogListeners(this.world.events, this.log);
    this.world.events.on('DamageTaken', (event) => {
      if (event.entityId === this.playerId && this.autoPath.length > 0)
        this.cancelAutoPath();
    });
    this.world.events.on('EntityDied', (event) => {
      if (!event.isPlayer) {
        this.killCount++;
        this.tryAutoSave();
      }
      if (inspectedEntities.value.has(event.entityId)) {
        const map = new Map(inspectedEntities.value);
        map.delete(event.entityId);
        inspectedEntities.value = map;
        closeDynamicPanel(inspectPanelId(event.entityId));
      }
    });
    this.world.events.on('ItemPickedUp', (event) => {
      this.tryAutoSave();
      if (inspectedItems.value.has(event.itemId)) {
        const map = new Map(inspectedItems.value);
        map.delete(event.itemId);
        inspectedItems.value = map;
        closeDynamicPanel(itemPanelId(event.itemId));
      }
    });
  }

  private buildContext(): TurnContext {
    return {
      activeEntityId: this.getActiveEntityId(),
      dungeonLevel: this.dungeonLevel,
      gameState: this.state,
      log: this.log,
      map: this.map,
      pendingAction: this.pendingAction,
      playerId: this.playerId,
      renderer: this.renderer,
      world: this.world,
      requestDescend: () => this.handleDescend(),
    };
  }

  private cancelAutoPath(): void {
    if (this.autoPath.length === 0)
      return;
    this.autoPath = [];
    autoPathOverlay.value = [];
    if (this.autoPathRafId) {
      clearTimeout(this.autoPathRafId);
      this.autoPathRafId = 0;
    }
  }

  private computeEntityStatus(entityId: number): EntityStatus | null {
    const r = this.world.renderables.get(entityId);
    const fighter = this.world.fighters.get(entityId);
    if (!r || !fighter)
      return null;

    const stats = computeCombatStats(this.world, entityId);
    const weapon = stats.weapon;
    const strMod = stats.strMod;
    const totalDmgBonus = strMod + weapon.damageBonus;

    const raceName = getRace(fighter.raceId).name;
    const className = fighter.classId ? getGameClass(fighter.classId).name : '';

    const equip = this.world.equipments.get(entityId);
    let equipment: import('@/ui/store').PlayerStatus['equipment'] | undefined;
    if (equip) {
      const slotInfo = (slot: string): EquipmentSlotInfo => {
        const itemId = equip.slots[slot as keyof typeof equip.slots] ?? null;
        if (itemId === null)
          return { name: null, entityId: null, fgColor: null, glyph: null };
        const ir = this.world.renderables.get(itemId);
        const eqp = this.world.equippables.get(itemId);
        const item = this.world.items.get(itemId);
        return {
          name: ir?.name ?? null,
          armorStats: eqp?.armorStats,
          entityId: itemId,
          fgColor: ir?.fgColor ?? null,
          glyph: ir?.glyph ?? null,
          itemEffect: item?.effect,
          materialId: ir?.materialId,
          requirements: eqp?.requirements,
          shieldStats: eqp?.shieldStats,
          spriteKey: ir?.spriteKey,
          weaponStats: eqp?.weaponStats,
        };
      };
      equipment = {
        amulet: slotInfo(EquipmentSlot.Amulet),
        body: slotInfo(EquipmentSlot.Body),
        cloak: slotInfo(EquipmentSlot.Cloak),
        feet: slotInfo(EquipmentSlot.Feet),
        hands: slotInfo(EquipmentSlot.Hands),
        head: slotInfo(EquipmentSlot.Head),
        mainHand: slotInfo(EquipmentSlot.MainHand),
        offHand: slotInfo(EquipmentSlot.OffHand),
        ring1: slotInfo(EquipmentSlot.Ring1),
        ring2: slotInfo(EquipmentSlot.Ring2),
      };
    }

    return {
      name: r.name,
      accuracy: stats.accuracy,
      agi: fighter.attributes.agi,
      armorPenFlat: weapon.armorPenFlat,
      armorPenPercent: weapon.armorPenPercent,
      blockBypass: weapon.blockBypass,
      blockChance: stats.shield?.blockChance ?? 0,
      blockValue: stats.shield?.blockValue ?? 0,
      className,
      con: fighter.attributes.con,
      critChance: stats.critChance,
      critMultiplier: weapon.critMultiplier,
      damageBonus: totalDmgBonus,
      damageDice: weapon.damageDice,
      damageSides: weapon.damageSides,
      dex: fighter.attributes.dex,
      equipment,
      evasion: stats.evasion,
      fgColor: r.fgColor,
      glyph: r.glyph,
      hp: fighter.hp,
      hpRegen: stats.hpRegen,
      int: fighter.attributes.int,
      lck: fighter.attributes.lck,
      level: fighter.level,
      materialId: r.materialId,
      maxBlocksPerTurn: stats.shield?.maxBlocksPerTurn ?? 0,
      maxHp: fighter.maxHp,
      maxMp: fighter.maxMp,
      mp: fighter.mp,
      mpRegen: stats.mpRegen,
      per: fighter.attributes.per,
      raceName,
      spriteKey: r.spriteKey,
      str: fighter.attributes.str,
      totalArmor: stats.totalArmor,
      wil: fighter.attributes.wil,
    };
  }

  private async deleteCharacter(id: string): Promise<void> {
    saveIndex.value = saveIndex.value.filter(s => s.characterId !== id);
    await deleteCharacterRecord(id);
    await this.refreshSaveIndex();
  }

  dispose(): void {
    this.cancelAutoPath();
    window.clearInterval(this.autoSaveIntervalId);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
  }

  private enterPlayingState(): void {
    this.state = 'playing';
    gameStateSignal.value = 'playing';
    this.lastTickTime = Date.now();
  }

  private examineEntity(entityId: number): void {
    const r = this.world.renderables.get(entityId);
    if (!r)
      return;

    const fighter = this.world.fighters.get(entityId);
    if (fighter) {
      const status = this.computeEntityStatus(entityId);
      if (status) {
        const map = new Map(inspectedEntities.value);
        map.set(entityId, status);
        inspectedEntities.value = map;
        contextMenu.value = null;

        const panelId = inspectPanelId(entityId);
        const count = inspectedEntities.value.size;
        const stagger = ((count - 1) % 5) * 30;
        openDynamicPanel(panelId, {
          x: Math.floor((window.innerWidth - 350) / 2) + stagger,
          y: Math.floor((window.innerHeight - 360) / 2) + stagger,
        });
      }
    }
    else {
      const item = this.world.items.get(entityId);
      const eq = this.world.equippables.get(entityId);

      const status: ItemStatus = {
        name: r.name,
        armorStats: eq?.armorStats,
        fgColor: r.fgColor,
        glyph: r.glyph,
        itemEffect: item?.effect,
        materialId: r.materialId,
        requirements: eq?.requirements,
        shieldStats: eq?.shieldStats,
        slot: eq?.slot,
        spriteKey: r.spriteKey,
        weaponStats: eq?.weaponStats,
      };

      const map = new Map(inspectedItems.value);
      map.set(entityId, status);
      inspectedItems.value = map;
      contextMenu.value = null;

      const panelId = itemPanelId(entityId);
      const count = inspectedItems.value.size;
      const stagger = ((count - 1) % 5) * 30;
      openDynamicPanel(panelId, {
        h: 200,
        w: 280,
        x: Math.floor((window.innerWidth - 280) / 2) + stagger,
        y: Math.floor((window.innerHeight - 200) / 2) + stagger,
      });
    }

    this.syncLogMessages();
    this.requestRender();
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
    }
    else {
      this.playerId = createPlayer(this.world, spawnPos, {
        name: this.characterOptions!.name,
        classId: this.characterOptions!.classId,
        raceId: this.characterOptions!.raceId,
      });
      const dagger = materialItem('dagger', 'iron');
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

  getActions(): EngineActions {
    return {
      cancelAutoPath: () => this.cancelAutoPath(),
      getAllSaves: () => saveIndex.value,
      getCamera: () => this.renderer.getCamera(),
      getMostRecentSave: () => saveIndex.value[0] ?? null,
      getSaveSlots: () => this.currentCharacterId ? buildSlotView(this.currentCharacterId, saveIndex.value) : [],
      getTileTooltipData: (x, y) => this.getTileTooltipData(x, y),
      getTileType: (x, y) => this.map?.isInBounds(x, y) ? this.map.tiles[y][x].type : null,
      loadSpritePack: config => this.loadSpritePack(config),
      onDeleteCharacter: id => this.deleteCharacter(id),
      onLoadSave: (characterId, index) => { void this.loadFromSlot(characterId, index); },
      onNewGame: opts => this.startNewGame(opts),
      onQuit: () => this.quitToMenu(),
      onResume: () => this.resumeGame(),
      onSaveToSlot: (index) => { void this.saveToSlot(index).then(() => this.refreshSaveIndex()); },
      onSetRenderer: type => this.setRenderer(type),
      onStartTestRoom: () => this.startTestRoom(),
      requestAutoPath: (x, y) => this.requestAutoPath(x, y),
      requestRender: () => this.requestRender(),
      setMinimapCanvas: canvas => this.setMinimapCanvas(canvas),
      submitAction: action => this.submitAction(action),
      onDeleteSave: (characterId, index) => {
        saveIndex.value = saveIndex.value.filter(s => !(s.characterId === characterId && s.index === index));
        void deleteSlot(characterId, index).then(() => this.refreshSaveIndex());
      },
    };
  }

  /** Resolve the entity with ActiveTurnTag; falls back to playerId if no tag is set. */
  private getActiveEntityId(): EntityId {
    const [first] = this.world.activeTurn;
    return first !== undefined ? first : this.playerId;
  }

  getSerializableState(): SaveBlob {
    this.syncElapsedTime();

    return {
      characterId: this.currentCharacterId ?? '',
      log: this.log.toJSON(),
      map: this.map.toJSON(),
      savedAt: new Date().toISOString(),
      session: collectSessionSettings(),
      version: SAVE_VERSION,
      world: this.world.toJSON(),
      engine: {
        dungeonLevel: this.dungeonLevel,
        elapsedTime: this.elapsedTime,
        gameSeconds: this.gameSeconds,
        killCount: this.killCount,
        playerId: this.playerId,
        state: 'playing',
        turnNumber: this.turnNumber,
      },
    };
  }

  private getTileTooltipData(x: number, y: number): TileTooltipData | null {
    if (!this.map)
      return null;
    return buildTileTooltipData(this.world, this.map, x, y);
  }

  private getVisibleEnemyIds(): Set<number> {
    const ids = new Set<number>();
    for (const [id] of this.world.ais) {
      if (this.world.dead.has(id))
        continue;
      const pos = this.world.positions.get(id);
      if (!pos)
        continue;
      if (this.map.isInBounds(pos.x, pos.y) && this.map.tiles[pos.y][pos.x].visible)
        ids.add(id);
    }
    return ids;
  }

  private handleDescend(): void {
    this.cancelAutoPath();
    this.dungeonLevel++;
    this.generateLevel();
    this.refreshMinimapSize();
    this.log.add(`You descend to dungeon level ${this.dungeonLevel}.`, {
      category: 'system',
      color: '#ff0',
      importance: 'important',
    });
    this.world.events.emit({ newLevel: this.dungeonLevel, type: 'LevelChanged' });
    this.tryAutoSave();
  }

  private handleEscape(): void {
    const top = topScreen.value;

    if (top === 'settings-screen' || top === 'save-screen' || top === 'load-screen' || top === 'character-creation') {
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

  private handleInput(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      return;

    const hadContextMenu = contextMenu.peek() !== null;
    if (hadContextMenu)
      contextMenu.value = null;

    this.cancelAutoPath();

    if (event.key === 'Escape') {
      if (hadContextMenu)
        return;
      event.preventDefault();
      this.handleEscape();
      return;
    }

    if (event.key === 'F7') {
      event.preventDefault();
      this.tryAutoLoadSpritePack();
      return;
    }

    if (this.state !== 'playing')
      return;

    if (event.key === 'F6') {
      event.preventDefault();
      this.openSaveScreen();
      return;
    }

    const action = mapKeyToAction(event);
    if (!action)
      return;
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

  private handleRealtimeTick(): void {
    if (this.state !== 'playing') {
      return;
    }

    this.syncElapsedTime();
    this.maybeAutoSave();
  }

  private async loadFromSlot(characterId: string, index: number): Promise<void> {
    await loadGameFromSlot(characterId, index, this);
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
    this.cancelAutoPath();
    this.playerId = nextPlayerId;
    this.currentCharacterId = blob.characterId ?? null;
    saveMode.value = blob.mode ?? 'adventure';
    this.dungeonLevel = asNumber(engine.dungeonLevel, 'Save engine dungeonLevel');
    this.killCount = asNumber(engine.killCount, 'Save engine killCount');
    this.elapsedTime = asNumber(engine.elapsedTime, 'Save engine elapsedTime');
    this.gameSeconds = typeof engine.gameSeconds === 'number' ? engine.gameSeconds : 0;
    this.turnNumber = asNumber(engine.turnNumber, 'Save engine turnNumber');
    this.pendingAction = null;
    this.logEntryId = 0;
    this.lastAutoSaveElapsed = this.elapsedTime;
    deathData.value = null;
    playerStatus.value = null;
    inspectedEntities.value = new Map();
    inspectedItems.value = new Map();
    closeAllDynamic();

    this.attachWorldListeners();
    popAllScreens();
    this.enterPlayingState();
    this.syncPlayerStatus();
    this.syncLogMessages();

    const fighter = this.world.fighters.get(this.playerId);
    const renderable = this.world.renderables.get(this.playerId);
    this.characterOptions = fighter
      ? { name: renderable?.name ?? '', classId: fighter.classId, mode: saveMode.value, raceId: fighter.raceId }
      : null;

    if (blob.session) {
      applySessionSettings(blob.session);
      this.renderer = blob.session.renderer === 'ascii' ? this.asciiRenderer : this.tileRenderer;
    }

    const ctx = this.buildContext();
    fovSystem.run(ctx);
    renderSystem.run(ctx);
  }

  private async loadSpritePack(config: SpritePackConfig): Promise<void> {
    const materials = getAllMaterials().map(m => ({ id: m.id, fgColor: m.fgColor }));
    await this.tileRenderer.applySpritePack(config, materials);
    setSpriteSource(this.tileRenderer.getSprites());
    if (this.renderer === this.tileRenderer) {
      this.requestRender();
    }
  }

  private maybeAutoSave(): void {
    if (this.elapsedTime - this.lastAutoSaveElapsed < AUTO_SAVE_INTERVAL_MS) {
      return;
    }

    void this.tryAutoSave();
  }

  private openSaveScreen(): void {
    this.syncElapsedTime();
    this.state = 'paused';
    gameStateSignal.value = 'paused';
    // F6 enters the same stacked flow as Pause -> Save so Back returns to pause instead of gameplay.
    pushScreen('pause-menu');
    pushScreen('save-screen');
  }

  private populateRoom(room: { x1: number; y1: number; x2: number; y2: number }): void {
    const monsterCount = randomInt(0, MAX_MONSTERS_PER_ROOM);
    const itemCount = randomInt(0, MAX_ITEMS_PER_ROOM);

    const allClassIds = getAllClassIds();
    const spawnableRaces = getAllRaces().filter(r => r.id !== 'construct');
    const combos: { raceId: string; classId?: string; name: string }[] = [];

    for (const race of spawnableRaces) {
      if (!requiresClass(race)) {
        combos.push({ name: race.name, raceId: race.id });
      }
      const validClasses = getValidClassIds(race, allClassIds);
      for (const cid of validClasses) {
        const cls = getGameClass(cid);
        combos.push({ name: `${race.name} ${cls.name}`, classId: cid, raceId: race.id });
      }
    }

    for (let i = 0; i < monsterCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y))
        continue;
      const combo = combos[Math.floor(Math.random() * combos.length)];
      const template = creature({
        id: `${combo.raceId}${combo.classId ? `-${combo.classId}` : ''}`,
        name: combo.name,
        aiType: 'basic',
        classId: combo.classId,
        gold: 10,
        raceId: combo.raceId,
      });
      spawnEnemy(this.world, template, pos);
    }

    for (let i = 0; i < itemCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.world.isOccupied(pos.x, pos.y))
        continue;
      if (Math.random() < 0.4) {
        const template = this.randomMaterialItem();
        spawnItem(this.world, template, pos);
      }
      else {
        const potion = content.items.find(t => t.name === 'healPotion')!;
        spawnItem(this.world, potion, pos);
      }
    }
  }

  private quitToMenu(): void {
    this.cancelAutoPath();
    this.syncElapsedTime();
    this.tryAutoSave();
    popAllScreens();
    playerStatus.value = null;
    inspectedEntities.value = new Map();
    inspectedItems.value = new Map();
    closeAllDynamic();
    this.pendingAction = null;
    this.lastTickTime = null;
    this.currentCharacterId = null;
    this.state = 'menu';
    gameStateSignal.value = 'menu';
    pushScreen('main-menu');
  }

  private randomInRoom(room: { x1: number; y1: number; x2: number; y2: number }): Position {
    return {
      x: randomInt(room.x1 + 1, room.x2 - 1),
      y: randomInt(room.y1 + 1, room.y2 - 1),
    };
  }

  private randomMaterialItem() {
    const baseTypes = getAllBaseTypes();
    const materials = getAllMaterials();
    let validMats: typeof materials = [];
    let bt: typeof baseTypes[number];
    do {
      bt = baseTypes[Math.floor(Math.random() * baseTypes.length)];
      validMats = materials.filter(m => isMaterialCompatible(bt, m));
    } while (validMats.length === 0);
    const mat = validMats[Math.floor(Math.random() * validMats.length)];
    return materialItem(bt.id, mat.id);
  }

  private refreshMinimapSize(): void {
    if (!this.map)
      return;
    const canvas = this.minimap.getCanvas();
    if (canvas) {
      this.minimap.updateSize(canvas.width || 200, canvas.height || 200, this.map.width, this.map.height);
    }
  }

  private async refreshSaveIndex(): Promise<void> {
    saveIndex.value = await listAllSaves();
  }

  private renderMinimap(): void {
    if (!this.map)
      return;
    this.minimap.render(this.map, this.world, this.playerId, this.renderer.getCamera());
  }

  private requestAutoPath(tx: number, ty: number): boolean {
    this.cancelAutoPath();
    if (this.state !== 'playing')
      return false;

    if (this.getVisibleEnemyIds().size > 0)
      return false;

    const activeId = this.getActiveEntityId();
    const pos = this.world.positions.get(activeId);
    if (!pos)
      return false;

    const path = findPath(this.map, pos.x, pos.y, tx, ty);
    if (!path || path.length === 0) {
      this.log.add('No path to that tile.', { category: 'system', color: '#aaa', importance: 'minor' });
      this.syncLogMessages();
      return false;
    }

    this.autoPath = path;
    autoPathOverlay.value = [...path];
    this.requestRender();
    this.scheduleAutoPathStep();
    return true;
  }

  private requestRender(): void {
    if (this.state !== 'playing' && this.state !== 'paused')
      return;
    const ctx = this.buildContext();
    renderSystem.run(ctx);
    this.renderMinimap();
  }

  private resumeGame(): void {
    popAllScreens();
    this.enterPlayingState();
  }

  private runAutoPathStep(): void {
    if (this.state !== 'playing' || this.autoPath.length === 0)
      return;

    const activeId = this.getActiveEntityId();
    const pos = this.world.positions.get(activeId);
    if (!pos) {
      this.cancelAutoPath();
      return;
    }

    const next = this.autoPath[0];
    const dx = next.x - pos.x;
    const dy = next.y - pos.y;

    // Validate the next step is still walkable and unblocked by entity
    if (this.map.isBlocked(next.x, next.y) || this.world.getBlockingAt(next.x, next.y) !== undefined) {
      this.cancelAutoPath();
      return;
    }

    // Snapshot visible enemies before this step
    const enemiesBefore = this.getVisibleEnemyIds();

    // Execute one step
    this.pendingAction = { dx, dy, type: 'move' };
    this.runSystems();
    this.maybeAutoSave();

    // Check interrupts after systems run
    if (this.world.dead.has(activeId)) {
      this.cancelAutoPath();
      return;
    }

    // If active entity didn't end up where expected (e.g. bump attack, teleport), cancel
    const posAfter = this.world.positions.get(activeId);
    if (!posAfter || posAfter.x !== next.x || posAfter.y !== next.y) {
      this.cancelAutoPath();
      return;
    }

    // Check for new enemies in FOV
    const enemiesAfter = this.getVisibleEnemyIds();
    for (const id of enemiesAfter) {
      if (!enemiesBefore.has(id)) {
        this.cancelAutoPath();
        return;
      }
    }

    // Pop the consumed step and update overlay
    this.autoPath.shift();
    autoPathOverlay.value = [...this.autoPath];

    if (this.autoPath.length === 0) {
      this.cancelAutoPath();
      return;
    }

    this.scheduleAutoPathStep();
  }

  private runSystems(): void {
    this.syncElapsedTime();
    this.turnNumber++;
    this.gameSeconds += DEFAULT_TIME_CONFIG.secondsPerTurn;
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
    this.renderMinimap();

    if (this.world.dead.has(this.playerId)) {
      this.lastTickTime = null;
      this.state = 'dead';
      gameStateSignal.value = 'dead';
      pushScreen('death-screen', { depth: this.dungeonLevel, kills: this.killCount });

      if (saveMode.value === 'permadeath' && this.currentCharacterId) {
        saveIndex.value = saveIndex.value.filter(s => s.characterId !== this.currentCharacterId);
        deleteCharacterRecord(this.currentCharacterId)
          .then(() => this.refreshSaveIndex())
          .catch((err) => {
            console.error('[permadeath] Failed to delete character saves:', err);
          });
      }
    }
  }

  private async saveToSlot(index: number): Promise<void> {
    if (this.state !== 'playing' && this.state !== 'paused') {
      throw new Error('You can only save while a game is in progress.');
    }

    if (index === 0) {
      throw new Error('The auto-save slot is reserved.');
    }

    if (!this.currentCharacterId) {
      throw new Error('No active character.');
    }

    await saveGameToSlot(this.currentCharacterId, index, this);
  }

  private scheduleAutoPathStep(): void {
    this.autoPathRafId = window.setTimeout(() => {
      this.autoPathRafId = 0;
      this.runAutoPathStep();
    }, AUTO_PATH_STEP_DELAY_MS) as unknown as number;
  }

  private setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimap.setCanvas(canvas);
    if (canvas && this.map) {
      this.minimap.updateSize(canvas.width || 200, canvas.height || 200, this.map.width, this.map.height);
      this.renderMinimap();
    }
  }

  private setRenderer(type: 'ascii' | 'tiles'): void {
    this.renderer = type === 'ascii' ? this.asciiRenderer : this.tileRenderer;
    rendererType.value = type;
    if (this.state === 'playing' || this.state === 'paused') {
      const ctx = this.buildContext();
      renderSystem.run(ctx);
    }
  }

  // --- Auto-path ---

  private spawnTestRoomDummies(playerX: number, playerY: number): void {
    const targetDummy = content.enemies.find(t => t.name === 'targetDummy');
    const combatDummy = content.enemies.find(t => t.name === 'combatDummy');
    if (targetDummy)
      spawnEnemy(this.world, targetDummy, { x: playerX + 3, y: playerY });
    if (combatDummy)
      spawnEnemy(this.world, combatDummy, { x: playerX - 3, y: playerY });
  }

  private spawnTestRoomItems(_playerX: number, _playerY: number): void {
    const startX = 2;
    const startY = 2;
    const cols = 12;
    let col = 0;
    let row = 0;

    const place = (template: ReturnType<typeof materialItem>) => {
      spawnItem(this.world, template, { x: startX + col * 2, y: startY + row * 2 });
      col++;
      if (col >= cols) {
        col = 0;
        row++;
      }
    };

    for (const template of content.items) {
      place(template);
    }

    const baseTypes = getAllBaseTypes();
    const materials = getAllMaterials();
    for (const bt of baseTypes) {
      for (const mat of materials) {
        if (isMaterialCompatible(bt, mat)) {
          place(materialItem(bt.id, mat.id));
        }
      }
    }
  }

  private startNewGame(opts: CharacterCreationOptions): void {
    const uniqueCharIds = new Set(saveIndex.value.map(s => s.characterId));
    if (uniqueCharIds.size >= MAX_CHARACTERS) {
      return;
    }

    const usedNames = new Set(saveIndex.value.filter(s => s.metadata).map(s => s.metadata!.characterName));
    const characterName = opts.name.trim() || generateName(usedNames);
    const character = createCharacter(characterName, opts.mode);

    popAllScreens();
    deathData.value = null;
    playerStatus.value = null;
    inspectedEntities.value = new Map();
    inspectedItems.value = new Map();
    closeAllDynamic();
    saveMode.value = character.mode;
    this.characterOptions = { ...opts, name: characterName };
    this.world = new World();
    this.playerId = -1;
    this.currentCharacterId = character.id;
    this.dungeonLevel = 1;
    this.killCount = 0;
    this.turnNumber = 0;
    this.elapsedTime = 0;
    this.gameSeconds = 0;
    this.lastAutoSaveElapsed = 0;
    this.logEntryId = 0;
    this.log = new MessageLog();
    this.pendingAction = null;

    this.attachWorldListeners();

    this.generateLevel();
    this.log.add('Welcome to the dungeon! Arrow keys to move.', { category: 'system', color: '#0ff' });
    this.log.add('g=pickup  >=descend  .=wait  i=inventory  c=status  l=log  F6=save  ESC=pause', { category: 'system', color: '#0ff' });
    this.enterPlayingState();
    this.runSystems();
    void this.tryAutoSave();
  }

  private startTestRoom(): void {
    popAllScreens();
    deathData.value = null;
    playerStatus.value = null;
    inspectedEntities.value = new Map();
    inspectedItems.value = new Map();
    closeAllDynamic();
    this.world = new World();
    this.playerId = -1;
    this.currentCharacterId = null;
    this.dungeonLevel = 0;
    this.killCount = 0;
    this.turnNumber = 0;
    this.elapsedTime = 0;
    this.gameSeconds = 0;
    this.lastAutoSaveElapsed = 0;
    this.logEntryId = 0;
    this.log = new MessageLog();
    this.pendingAction = null;

    this.attachWorldListeners();

    const TEST_ROOM_W = 50;
    const TEST_ROOM_H = 40;
    this.map = generateTestRoom(TEST_ROOM_W, TEST_ROOM_H);

    const centerX = Math.floor(TEST_ROOM_W / 2);
    const centerY = Math.floor(TEST_ROOM_H / 2);
    this.playerId = createPlayer(this.world, { x: centerX, y: centerY }, {
      name: 'Test Player',
      classId: 'warrior',
      raceId: 'human',
    });

    // Max out perception so FOV covers the entire test room
    const fighter = this.world.fighters.get(this.playerId)!;
    fighter.attributes.per = Math.max(TEST_ROOM_W, TEST_ROOM_H);

    const dagger = materialItem('dagger', 'iron');
    const daggerId = spawnItem(this.world, dagger, { x: centerX, y: centerY });
    this.world.positions.delete(daggerId);
    const equip = this.world.equipments.get(this.playerId)!;
    equip.slots[EquipmentSlot.MainHand] = daggerId;

    this.spawnTestRoomItems(centerX, centerY);
    this.spawnTestRoomDummies(centerX, centerY);

    this.log.add('Test Room — all items and dummies spawned.', { category: 'system', color: '#ff0' });
    this.enterPlayingState();
    this.runSystems();
  }

  private submitAction(action: ActionType): void {
    if (this.state !== 'playing')
      return;

    if (action.type === 'examine') {
      this.examineEntity(action.entityId);
      return;
    }

    if (action.type === 'reorderInventory') {
      const inv = this.world.inventories.get(this.playerId);
      if (inv) {
        const { fromIndex, toIndex } = action;
        if (fromIndex >= 0 && fromIndex < inv.items.length && toIndex >= 0 && toIndex < inv.items.length && fromIndex !== toIndex) {
          const [item] = inv.items.splice(fromIndex, 1);
          inv.items.splice(toIndex, 0, item);
        }
      }
      this.syncPlayerStatus();
      return;
    }

    this.pendingAction = action;
    this.runSystems();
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

  private syncLogMessages(): void {
    const recent = this.log.getRecent(50);
    logMessages.value = recent.map(m => ({
      id: this.logEntryId++,
      category: m.category,
      color: m.color,
      count: m.count,
      detail: m.detail,
      importance: m.importance,
      text: m.text,
      turn: m.turn,
    }));
  }

  private syncPlayerStatus(): void {
    const base = this.computeEntityStatus(this.playerId);
    if (!base)
      return;

    const inv = this.world.inventories.get(this.playerId);
    const inventoryItems: InventoryItemInfo[] = (inv?.items ?? []).map((itemId) => {
      const r = this.world.renderables.get(itemId);
      const eq = this.world.equippables.get(itemId);
      const item = this.world.items.get(itemId);
      return {
        name: r?.name ?? '?',
        armorStats: eq?.armorStats,
        entityId: itemId,
        equippableSlot: eq?.slot ?? null,
        fgColor: r?.fgColor ?? '#fff',
        glyph: r?.glyph ?? '?',
        itemEffect: item?.effect,
        materialId: r?.materialId,
        requirements: eq?.requirements,
        shieldStats: eq?.shieldStats,
        spriteKey: r?.spriteKey,
        weaponStats: eq?.weaponStats,
      };
    });

    playerStatus.value = {
      ...base,
      characterName: this.characterOptions?.name ?? '',
      dungeonLevel: this.dungeonLevel,
      gameTime: formatGameTime(this.gameSeconds, DEFAULT_TIME_CONFIG),
      gold: this.world.fighters.get(this.playerId)?.gold ?? 0,
      inventoryItems,
      equipment: base.equipment ?? {
        amulet: { name: null, entityId: null, fgColor: null, glyph: null },
        body: { name: null, entityId: null, fgColor: null, glyph: null },
        cloak: { name: null, entityId: null, fgColor: null, glyph: null },
        feet: { name: null, entityId: null, fgColor: null, glyph: null },
        hands: { name: null, entityId: null, fgColor: null, glyph: null },
        head: { name: null, entityId: null, fgColor: null, glyph: null },
        mainHand: { name: null, entityId: null, fgColor: null, glyph: null },
        offHand: { name: null, entityId: null, fgColor: null, glyph: null },
        ring1: { name: null, entityId: null, fgColor: null, glyph: null },
        ring2: { name: null, entityId: null, fgColor: null, glyph: null },
      },
    };
  }

  private tryAutoLoadSpritePack(): void {
    fetch(`/sprite-pack.json?t=${Date.now()}`)
      .then((res) => {
        if (!res.ok) {
          console.warn('[sprite-pack] No sprite-pack.json found:', res.status);
          return;
        }
        return res.json();
      })
      .then((config) => {
        if (config)
          return this.loadSpritePack(config as SpritePackConfig);
      })
      .catch((err) => {
        console.warn('[sprite-pack] Failed to load:', err);
      });
  }

  private async tryAutoSave(): Promise<void> {
    if (!this.currentCharacterId)
      return;

    if (this.state !== 'playing' && this.state !== 'paused')
      return;

    try {
      await saveGameToSlot(this.currentCharacterId, 0, this);
      this.lastAutoSaveElapsed = this.elapsedTime;
      await this.refreshSaveIndex();
      this.log.add('Game auto-saved.', {
        category: 'system',
        color: '#4a9',
        importance: 'minor',
      });
      this.syncLogMessages();
    }
    catch (error) {
      if (this.state === 'playing') {
        this.log.add(getSaveFailureMessage(error), {
          category: 'system',
          color: '#f88',
          importance: 'important',
        });
        this.syncLogMessages();
      }
    }
  }
}

function getSaveFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Save failed.';
}
