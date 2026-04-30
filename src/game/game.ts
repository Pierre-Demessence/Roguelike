import type { EntityId, Position } from '@/components';
import type { Theme } from '@/map/generation/theme';
import type { PathNode } from '@/mechanics/map-pathfinding';
import type { SpawnTemplate } from '@/mechanics/power/spawn-planner';
import type { SaveBlob, SavedWorldData } from '@/persistence/save-load';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { SpritePackConfig } from '@/rendering/sprite-config';
import type { ActionType, CharacterCreationOptions, GameEvent, GameState, System, TurnContext } from '@/types';
import type { ItemStatus } from '@/ui/store';
import type { EngineActions, TileTooltipData } from '@/ui/UIContext';

import { EventBus } from '@pierre/ecs/event-bus';
import { SceneTransitionQueue } from '@pierre/ecs/modules/scene-transition';
import { ManualTickSource } from '@pierre/ecs/modules/tick';
import { TurnCycler } from '@pierre/ecs/modules/turn-based';
import { Scheduler } from '@pierre/ecs/scheduler';
import { TickRunner } from '@pierre/ecs/tick-runner';

import { ActiveTurnTag, CameraTargetTag, PlayerControlledTag } from '@/components/tags';
import { makeVision } from '@/components/vision';
import { DEFAULT_TIME_CONFIG } from '@/config/time';
import { creature, materialItem } from '@/content/builders';
import { DEFAULT_FLOOR_SCHEDULE } from '@/content/floor-schedule';
import { content, getAllBaseTypes, getAllClasses, getAllClassIds, getAllMaterials, getAllRaces, getGameClass } from '@/content/registry';
import { GameMap, generateDungeon } from '@/map/game-map';
import { selectThemeForFloor } from '@/map/generation/floor-schedule';
import { evaluateScalable } from '@/map/generation/scalable';
import { DEFAULT_LOOT_ITEMS_PER_ROOM } from '@/map/generation/theme';
import { getTheme } from '@/map/generation/theme-registry';
import { generateTestRoom } from '@/map/test-room';
import { findMapPath } from '@/mechanics/map-pathfinding';
import { D as Dfloor, subBudgets } from '@/mechanics/power/difficulty';
import { getCalibratedD0 } from '@/mechanics/power/entity-p';
import { equipEnemy } from '@/mechanics/power/equip-enemy';
import { generateItem } from '@/mechanics/power/item-gen';
import { pBaseRace } from '@/mechanics/power/p';
import { poolForFloor } from '@/mechanics/power/range-gating';
import { spawnEnemiesForFloor } from '@/mechanics/power/spawn-planner';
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
import { aiSystem, cameraFollowSystem, fovSystem, playerActionSystem, regenSystem, renderSystem } from '@/systems';
import { isMaterialCompatible } from '@/types/material';
import { getValidClassIds, requiresClass } from '@/types/race';
import { mapKeyToAction } from '@/ui/input';
import { MessageLog } from '@/ui/message-log';
import { closeAllDynamic, closeDynamicPanel, inspectPanelId, itemPanelId, openDynamicPanel } from '@/ui/panel-manager';
import { autoPathOverlay, contextMenu, deathData, gameState as gameStateSignal, inspectedEntities, inspectedItems, playerStatus, popAllScreens, popScreen, pushScreen, rendererType, saveIndex, targetingState, topScreen } from '@/ui/store';
import { cancelTargeting } from '@/ui/targeting';
import { buildPlayerStatus, computeEntityStatus, flushLogSignal, registerUiSyncListeners } from '@/ui/ui-sync-listener';

import { registerCombatLogListeners } from './combat-log-listener';
import { createDevToolsApi } from './devtools';
import { createPlayer, equipStartingItems, spawnEnemy, spawnItem } from './entity';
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
  /** Composite unsubscribe for handlers registered by {@link attachWorldListeners}. Called before re-attaching on a world swap to prevent duplicate-handler accumulation. */
  private detachWorldListeners: (() => void) | null = null;
  private dungeonLevel = 1;
  private elapsedTime = 0;
  /** Session-level event bus. Owned by Game (not World) so it survives world swaps. */
  private readonly events = new EventBus<GameEvent>();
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

  private map: GameMap = null!;
  private minimap = new MinimapRenderer();
  private pendingAction: ActionType | null = null;
  private playerId: EntityId = -1;
  private renderer: BaseRenderer;
  private state: GameState = 'menu';
  private systems = new Scheduler<TurnContext>();
  /** Theme active for the current floor; set in `generateLevel`. */
  private theme: Theme = null!;
  private readonly tickRunner: TickRunner<TurnContext>;
  private readonly tickSource = new ManualTickSource();
  private tileRenderer: TileRenderer;
  /** Queued world-transitions applied between ticks (e.g. descend). */
  private readonly transitionQueue = new SceneTransitionQueue();
  private turnNumber = 0;

  private world = new World();

  private worldSeed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.asciiRenderer = new AsciiRenderer(canvas);
    this.tileRenderer = new TileRenderer(canvas);

    this.renderer = rendererType.value === 'ascii' ? this.asciiRenderer : this.tileRenderer;

    this.addSystem(playerActionSystem);
    this.addSystem(aiSystem);
    this.addSystem(regenSystem);
    this.addSystem(fovSystem);
    this.addSystem(cameraFollowSystem);
    this.addSystem(renderSystem);

    this.tickRunner = new TickRunner<TurnContext>({
      scheduler: this.systems,
      source: this.tickSource,
      getEvents: ctx => ctx.events,
      getWorld: () => this.world,
      contextFactory: () => {
        this.syncElapsedTime();
        this.turnNumber++;
        this.gameSeconds += DEFAULT_TIME_CONFIG.secondsPerTurn;
        this.log.turn = this.turnNumber;
        return this.buildContext();
      },
      onBeforeFlush: () => {
        // Emit tick-boundary events so they drain in the same flush as
        // events produced by systems during the tick (rather than sitting
        // queued until the next tick).
        this.events.emit({ turnNumber: this.turnNumber, type: 'TurnCompleted' });
      },
      onTickComplete: (ctx) => {
        this.pendingAction = ctx.pendingAction;

        if (this.transitionQueue.applyNext()) {
          // The scheduler's render in this tick ran on the OLD world.
          // Refresh FOV + render on the NEW world so the transition feels
          // instant, rather than showing a stale frame until next input.
          this.refreshAfterTransition();
        }

        this.renderMinimap();

        if (this.world.dead.has(this.playerId)) {
          this.handlePlayerDeath();
        }

        if (import.meta.env.DEV && gameStateSignal.value !== this.state) {
          console.warn(`[gameState guard] Signal "${gameStateSignal.value}" diverged from Game.state "${this.state}" after turn ${this.turnNumber}`);
        }
      },
    });
    this.tickRunner.start();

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
    return this.makeTurnCycler().advance();
  }

  /** True when every PlayerControlled entity has acted this round. */
  allControlledEntitiesActed(): boolean {
    return this.makeTurnCycler().allControlledEntitiesActed;
  }

  private applyDescend(): void {
    this.dungeonLevel++;
    this.generateLevel();
    this.refreshMinimapSize();
    this.log.add(`You descend to dungeon level ${this.dungeonLevel}.`, {
      category: 'system',
      color: '#ff0',
      importance: 'important',
    });
    this.events.emit({ newLevel: this.dungeonLevel, type: 'LevelChanged' });
    // Drain LevelChanged immediately so listeners (e.g. log) fire on this transition,
    // not on the next tick.
    this.events.flush();
    this.tryAutoSave();
  }

  /** Dev-only: jump directly to a specific floor, regenerating the level. */
  private applyJumpToFloor(targetFloor: number): void {
    this.dungeonLevel = Math.max(1, Math.floor(targetFloor));
    this.generateLevel();
    this.refreshMinimapSize();
    this.log.add(`🛠️ Jumped to dungeon level ${this.dungeonLevel}.`, {
      category: 'system',
      color: '#fc6',
      importance: 'important',
    });
    this.events.emit({ newLevel: this.dungeonLevel, type: 'LevelChanged' });
    this.events.flush();
    this.tryAutoSave();
  }

  private attachWorldListeners(): void {
    // Detach any previously-registered handlers first so repeated calls
    // (new-game → load save → descend) don't stack duplicate handlers on
    // the Game-lifetime `this.events` bus.
    this.detachWorldListeners?.();

    const offs: Array<() => void> = [];
    offs.push(registerCombatLogListeners(this.events, this.log));
    offs.push(registerUiSyncListeners(this.events, () => ({
      characterName: this.characterOptions?.name ?? '',
      dungeonLevel: this.dungeonLevel,
      gameSeconds: this.gameSeconds,
      log: this.log,
      playerId: this.playerId,
      turnNumber: this.turnNumber,
      world: this.world,
    })));
    offs.push(this.events.on('DamageTaken', (event) => {
      if (event.entityId === this.playerId && this.autoPath.length > 0)
        this.cancelAutoPath();
    }));
    offs.push(this.events.on('EntityDied', (event) => {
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
    }));
    offs.push(this.events.on('ItemPickedUp', (event) => {
      this.tryAutoSave();
      if (inspectedItems.value.has(event.itemId)) {
        const map = new Map(inspectedItems.value);
        map.delete(event.itemId);
        inspectedItems.value = map;
        closeDynamicPanel(itemPanelId(event.itemId));
      }
    }));

    this.detachWorldListeners = () => {
      for (const off of offs) off();
      this.detachWorldListeners = null;
    };
  }

  private buildContext(): TurnContext {
    return {
      activeEntityId: this.getActiveEntityId(),
      dungeonLevel: this.dungeonLevel,
      events: this.events,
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

  /** Build the dev-only cheats API. Closes over `this` so actions always see the latest world/map. */
  private buildDevToolsApi() {
    return createDevToolsApi(() => ({
      events: this.events,
      map: this.map,
      playerId: this.playerId,
      world: this.world,
      jumpToFloor: floor => this.devJumpToFloor(floor),
      refresh: () => this.refreshAfterTransition(),
      log: (text) => {
        this.log.add(text, { category: 'system', color: '#fc6', importance: 'minor' });
        flushLogSignal(this.log);
      },
    }));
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

  private computeEntityStatus(entityId: number) {
    return computeEntityStatus(this.world, entityId);
  }

  private async deleteCharacter(id: string): Promise<void> {
    saveIndex.value = saveIndex.value.filter(s => s.characterId !== id);
    await deleteCharacterRecord(id);
    await this.refreshSaveIndex();
  }

  /** Dev-only: queue a transition to a specific floor (regenerates the level). */
  private devJumpToFloor(targetFloor: number): void {
    this.cancelAutoPath();
    this.transitionQueue.replace(() => this.applyJumpToFloor(targetFloor));
  }

  dispose(): void {
    this.tickRunner.stop();
    this.cancelAutoPath();
    window.clearInterval(this.autoSaveIntervalId);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    this.detachWorldListeners?.();
  }

  private enterPlayingState(): void {
    this.state = 'playing';
    gameStateSignal.value = 'playing';
    this.lastTickTime = Date.now();
  }

  /**
   * Allocate `equipBudget` of gear to an already-spawned enemy.
   * Calls `equipEnemy` (pure pick) then instantiates each picked
   * modified material item via `materialItem(...)` and slots it into
   * the enemy's `Equipment` component.
   *
   * The freshly spawned item entity is created by `spawnItem` at
   * the enemy's position, then its `Position` is removed (worn
   * items have no map presence) and the slot reference is set —
   * mirroring `equipStartingItems` for the player.
   */
  private equipFromBudget(enemyId: EntityId, equipBudget: number, floorD: number): void {
    if (equipBudget <= 0)
      return;
    const equip = this.world.equipments.get(enemyId);
    if (!equip)
      return;
    const enemyPos = this.world.positions.get(enemyId);
    if (!enemyPos)
      return;
    const result = equipEnemy({ equipBudget, floorD });
    for (const picked of result.items) {
      if (equip.slots[picked.slot] !== null)
        continue;
      const itemTemplate = materialItem(picked.baseTypeId, picked.materialId, {
        enchantmentIds: picked.enchantmentIds,
        enhancement: picked.enhancement,
      });
      const itemId = spawnItem(this.world, itemTemplate, enemyPos);
      this.world.positions.delete(itemId);
      equip.slots[picked.slot] = itemId;
    }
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
    else if (this.world.itemInfos.has(entityId)) {
      const item = this.world.itemEffects.get(entityId);
      const eq = this.world.equippables.get(entityId);

      const status: ItemStatus = {
        name: r.name,
        armorStats: eq?.armorStats,
        enchantmentIds: eq?.enchantmentIds,
        enhancement: eq?.enhancement,
        fgColor: r.fgColor,
        glyph: r.glyph,
        itemEffect: item?.effect,
        materialId: r.materialId,
        requirements: eq?.requirements,
        shieldStats: eq?.shieldStats,
        slot: eq?.slot,
        spriteKey: r.spriteKey,
        spriteTags: r.spriteTags,
        weaponStats: eq?.weaponStats,
        weight: this.world.itemInfos.get(entityId)?.weight,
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

    flushLogSignal(this.log);
    this.requestRender();
  }

  private generateLevel(): void {
    const { themeId } = selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, this.dungeonLevel);
    this.theme = getTheme(themeId);
    const generated = generateDungeon(this.theme, this.dungeonLevel);
    this.map = generated.map;

    const spawnPos: Position = { x: generated.spawn.x, y: generated.spawn.y };

    if (this.playerId >= 0) {
      const oldWorld = this.world;
      this.world = new World();
      this.world.ensureCameraEntity();
      this.world.transferPlayer(this.playerId, oldWorld);
      this.world.positions.set(this.playerId, spawnPos);
    }
    else {
      this.playerId = createPlayer(this.world, spawnPos, {
        name: this.characterOptions!.name,
        classId: this.characterOptions!.classId,
        raceId: this.characterOptions!.raceId,
      });
      equipStartingItems(this.world, this.playerId, this.characterOptions!.classId!, spawnPos);
    }

    this.world.visions.set(this.playerId, makeVision(this.map.width, this.map.height));

    for (let i = 1; i < this.map.rooms.length; i++) {
      this.populateRoom(this.map.rooms[i]);
    }
    this.populateEnemies();
  }

  getActions(): EngineActions {
    return {
      dev: import.meta.env.DEV ? this.buildDevToolsApi() : undefined,
      cancelAutoPath: () => this.cancelAutoPath(),
      getAllSaves: () => saveIndex.value,
      getCamera: () => this.renderer.getCamera(),
      getMap: () => this.map ?? null,
      getMostRecentSave: () => saveIndex.value[0] ?? null,
      getPlayerPosition: () => this.world?.positions.get(this.playerId) ?? null,
      getSaveSlots: () => this.currentCharacterId ? buildSlotView(this.currentCharacterId, saveIndex.value) : [],
      getTileTooltipData: (x, y) => this.getTileTooltipData(x, y),
      getTileType: (x, y) => this.map?.isInBounds(x, y) ? this.map.tiles[y][x].tileId : null,
      loadSpritePack: config => this.loadSpritePack(config),
      onDeleteCharacter: id => this.deleteCharacter(id),
      onLoadSave: (characterId, index) => { void this.loadFromSlot(characterId, index); },
      onNewGame: opts => this.startNewGame(opts),
      onQuit: () => this.quitToMenu(),
      onResume: () => this.resumeGame(),
      onSaveToSlot: (index) => { void this.saveToSlot(index).then(() => this.refreshSaveIndex()); },
      onSetRenderer: type => this.setRenderer(type),
      onStartTestRoom: () => this.startTestRoom(),
      panCamera: (dx, dy) => this.panCamera(dx, dy),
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
    return this.makeTurnCycler().activeEntityId ?? this.playerId;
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
      world: this.world.toJSON() as unknown as SavedWorldData,
      engine: {
        dungeonLevel: this.dungeonLevel,
        elapsedTime: this.elapsedTime,
        gameSeconds: this.gameSeconds,
        killCount: this.killCount,
        playerId: this.playerId,
        state: 'playing',
        turnNumber: this.turnNumber,
        worldSeed: this.worldSeed,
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
    const playerVision = this.world.visions.get(this.playerId);
    if (!playerVision)
      return ids;
    for (const [id] of this.world.ais) {
      if (this.world.dead.has(id))
        continue;
      const pos = this.world.positions.get(id);
      if (!pos)
        continue;
      if (!this.map.isInBounds(pos.x, pos.y))
        continue;
      if (playerVision.visible[pos.y * playerVision.width + pos.x] !== 0)
        ids.add(id);
    }
    return ids;
  }

  private handleDescend(): void {
    this.cancelAutoPath();
    // Queue the world-swap — the tick is atomic, so the transition runs between ticks.
    // The current tick finishes (and renders) on the old level one last time.
    this.transitionQueue.replace(() => this.applyDescend());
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
      if (targetingState.peek())
        cancelTargeting();
      pushScreen('pause-menu');
    }
  }

  private handleInput(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      return;

    // Targeting mode intercepts all input
    if (targetingState.peek()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelTargeting();
      }
      return;
    }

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

  private handlePlayerDeath(): void {
    this.lastTickTime = null;
    this.state = 'dead';
    gameStateSignal.value = 'dead';
    if (targetingState.peek())
      cancelTargeting();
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
    nextWorld.ensureCameraEntity();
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
    this.theme = getTheme(selectThemeForFloor(DEFAULT_FLOOR_SCHEDULE, this.dungeonLevel).themeId);
    this.killCount = asNumber(engine.killCount, 'Save engine killCount');
    this.elapsedTime = asNumber(engine.elapsedTime, 'Save engine elapsedTime');
    this.gameSeconds = typeof engine.gameSeconds === 'number' ? engine.gameSeconds : 0;
    this.turnNumber = asNumber(engine.turnNumber, 'Save engine turnNumber');
    this.worldSeed = typeof engine.worldSeed === 'number' ? engine.worldSeed : 0;
    this.pendingAction = null;
    this.lastAutoSaveElapsed = this.elapsedTime;
    deathData.value = null;
    playerStatus.value = null;
    inspectedEntities.value = new Map();
    inspectedItems.value = new Map();
    closeAllDynamic();

    const fighter = this.world.fighters.get(this.playerId);
    const renderable = this.world.renderables.get(this.playerId);
    this.characterOptions = fighter
      ? { name: renderable?.name ?? '', classId: fighter.classId, mode: saveMode.value, raceId: fighter.raceId }
      : null;

    this.attachWorldListeners();
    popAllScreens();
    this.enterPlayingState();
    playerStatus.value = buildPlayerStatus(this.world, this.playerId, {
      characterName: this.characterOptions?.name ?? '',
      dungeonLevel: this.dungeonLevel,
      gameSeconds: this.gameSeconds,
      turnNumber: this.turnNumber,
    });
    flushLogSignal(this.log);

    if (blob.session) {
      applySessionSettings(blob.session);
      this.renderer = blob.session.renderer === 'ascii' ? this.asciiRenderer : this.tileRenderer;
    }

    const ctx = this.buildContext();
    fovSystem.run(ctx);
    // Camera was loaded from save, but ensureCameraEntity() falls back to
    // (0,0) if the save predates camera persistence. Snap to player so the
    // first frame is centered.
    cameraFollowSystem.run(ctx);
    renderSystem.run(ctx);
  }

  private async loadSpritePack(config: SpritePackConfig): Promise<void> {
    const tintSources = [
      ...getAllMaterials().map(m => ({ id: m.id, fgColor: m.fgColor })),
      ...getAllRaces().map(r => ({ id: r.id, fgColor: r.fgColor })),
      ...getAllClasses().map(c => ({ id: c.id, fgColor: c.fgColor })),
    ];
    await this.tileRenderer.applySpritePack(config, tintSources);
    setSpriteSource(this.tileRenderer.getSpriteSource());
    if (this.renderer === this.tileRenderer) {
      this.requestRender();
    }
  }

  /** Resolve the active theme's loot density for the current floor. */
  private lootItemsPerRoomMax(): number {
    const raw = evaluateScalable(
      this.theme.loot.density?.itemsPerRoom ?? DEFAULT_LOOT_ITEMS_PER_ROOM,
      this.dungeonLevel,
    );
    return Math.max(0, Math.floor(raw));
  }

  /** Build a fresh cycler bound to the current world's tag stores. Cheap — captures 3 refs. */
  private makeTurnCycler(): TurnCycler {
    return new TurnCycler(this.world, {
      activeTurn: ActiveTurnTag,
      cameraTarget: CameraTargetTag,
      controlled: PlayerControlledTag,
    });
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

  /**
   * Pan the camera by a world-unit delta. The player's CameraTargetTag
   * stays intact, so on the next player tick the follow system snaps
   * the camera back onto the player automatically.
   */
  private panCamera(dx: number, dy: number): void {
    if (this.state !== 'playing')
      return;
    const [cameraId] = this.world.cameraTag;
    if (cameraId === undefined)
      return;
    const cam = this.world.cameras.get(cameraId);
    if (!cam)
      return;
    cam.x += dx;
    cam.y += dy;
    this.requestRender();
  }

  /**
   * Plan and place all enemies for the current floor in a single pass.
   *
   * The bin-packer (`spawnEnemiesForFloor`) is run **once per floor**
   * with the floor-wide `subBudgets(D).enemy` budget and the static
   * `playerBand = D(floor, D0)` (§5.1). Picks are then distributed
   * round-robin across rooms (skipping the first room, which holds the
   * player spawn) so each room gets a roughly even share without
   * shrinking the per-pick overshoot tolerance below a single enemy's
   * cost — the failure mode of slicing the budget per-room.
   *
   * Each pick requests `hasEquipment + hasInventory`; race capability flags
   * can still opt bodies out. Gear-capable enemies are then outfitted via
   * `equipFromBudget`, which calls the per-enemy equipper and slots the
   * resulting items.
   */
  private populateEnemies(): void {
    const D = this.dungeonLevel;
    const allClassIds = getAllClassIds();
    const spawnableRaces = poolForFloor(getAllRaces(), D).filter(r => r.id !== 'construct');

    interface EnemySpawnTemplate extends SpawnTemplate {
      readonly classId?: string;
      readonly displayName: string;
      readonly raceId: string;
      readonly spawnWeight: number;
    }
    const spawnPool: EnemySpawnTemplate[] = [];

    for (const race of spawnableRaces) {
      const raceWeight = race.spawnWeight ?? 1;
      const racePower = pBaseRace(race, 1);
      if (!requiresClass(race)) {
        spawnPool.push({
          id: race.id,
          displayName: race.name,
          P: racePower,
          raceId: race.id,
          spawnWeight: raceWeight,
        });
      }
      const validClasses = getValidClassIds(race, allClassIds);
      for (const cid of validClasses) {
        const cls = getGameClass(cid);
        spawnPool.push({
          id: `${race.id}-${cid}`,
          classId: cid,
          displayName: `${race.name} ${cls.name}`,
          P: racePower,
          raceId: race.id,
          spawnWeight: raceWeight,
        });
      }
    }

    const D0 = getCalibratedD0().D_0;
    const Dthis = Dfloor(D, D0);
    const enemyBudget = subBudgets(Dthis).enemy;
    const playerBand = Dthis;

    const picks = spawnEnemiesForFloor<EnemySpawnTemplate>({
      D,
      enemyBudget,
      playerBand,
      pool: spawnPool,
    });

    const rooms = this.map.rooms.slice(1);
    if (rooms.length === 0)
      return;

    for (let p = 0; p < picks.length; p++) {
      const pick = picks[p];
      const room = rooms[p % rooms.length];
      // A few placement attempts before giving up on this pick — keeps
      // dense rooms from black-holing later picks.
      let placed = false;
      for (let attempt = 0; attempt < 8 && !placed; attempt++) {
        const pos = this.randomInRoom(room);
        if (this.map.isBlocked(pos.x, pos.y))
          continue;
        if (this.world.isOccupied(pos.x, pos.y))
          continue;
        const template = creature({
          id: pick.template.id,
          name: pick.template.displayName,
          aiType: 'basic',
          classId: pick.template.classId,
          gold: 10,
          hasEquipment: true,
          hasInventory: true,
          raceId: pick.template.raceId,
        });
        const enemyId = spawnEnemy(this.world, template, pos);
        this.equipFromBudget(enemyId, pick.equipBudget, D);
        placed = true;
      }
    }
  }

  private populateRoom(room: { x1: number; y1: number; x2: number; y2: number }): void {
    const itemCount = randomInt(0, this.lootItemsPerRoomMax());

    for (let i = 0; i < itemCount; i++) {
      const pos = this.randomInRoom(room);
      if (this.map.isBlocked(pos.x, pos.y))
        continue;
      if (this.world.isOccupied(pos.x, pos.y))
        continue;
      if (Math.random() < 0.4) {
        const template = this.randomMaterialItem();
        if (template)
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
    if (targetingState.peek())
      cancelTargeting();
    pushScreen('main-menu');
  }

  private randomInRoom(room: { x1: number; y1: number; x2: number; y2: number }): Position {
    return {
      x: randomInt(room.x1 + 1, room.x2 - 1),
      y: randomInt(room.y1 + 1, room.y2 - 1),
    };
  }

  private randomMaterialItem() {
    const D = this.dungeonLevel;
    const D0 = getCalibratedD0().D_0;
    const Dthis = Dfloor(D, D0);
    const targetP = subBudgets(Dthis).loot / Math.max(1, this.lootItemsPerRoomMax());
    const pick = generateItem({ floorD: D, targetP });
    if (!pick)
      return null;
    return materialItem(pick.baseTypeId, pick.materialId, {
      enchantmentIds: pick.enchantmentIds,
      enhancement: pick.enhancement,
    });
  }

  /**
   * Refresh FOV + main render on the current world. Called after a queued
   * world-swap (level descent) is applied in `onTickComplete`, so the new
   * world is visible immediately rather than on the user's next input.
   */
  private refreshAfterTransition(): void {
    const ctx = this.buildContext();
    fovSystem.run(ctx);
    // Snap camera to the (new) player before rendering, otherwise the
    // freshly created camera sits at (0,0) and the first frame after a
    // floor change is a black screen until the next tick.
    cameraFollowSystem.run(ctx);
    renderSystem.run(ctx);
    playerStatus.value = buildPlayerStatus(this.world, this.playerId, {
      characterName: this.characterOptions?.name ?? '',
      dungeonLevel: this.dungeonLevel,
      gameSeconds: this.gameSeconds,
      turnNumber: this.turnNumber,
    });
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

    const activeId = this.getActiveEntityId();
    const pos = this.world.positions.get(activeId);
    if (!pos)
      return false;

    const path = findMapPath(this.map, { x: pos.x, y: pos.y }, { x: tx, y: ty }, { fogOfWar: this.world.visions.get(this.playerId) });
    if (!path || path.length === 0) {
      this.log.add('No path to that tile.', { category: 'system', color: '#aaa', importance: 'minor' });
      flushLogSignal(this.log);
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
    // Camera follow runs in the tick pipeline (and explicitly in transition
    // paths). Doing it here would snap the camera back to the player on every
    // hover-driven render and break drag-pan / look-mode.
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

    // Cancel if any enemy is currently visible. This gives the expected
    // "click a far tile near an enemy → move exactly one step, then stop"
    // behavior, and still stops mid-path when an enemy newly enters FOV.
    if (this.getVisibleEnemyIds().size > 0) {
      this.cancelAutoPath();
      return;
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
    this.tickSource.tick();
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
    const cols = 15;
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
    if (MAX_CHARACTERS > 0 && uniqueCharIds.size >= MAX_CHARACTERS) {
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
    this.world.ensureCameraEntity();
    this.playerId = -1;
    this.currentCharacterId = character.id;
    this.dungeonLevel = 1;
    this.killCount = 0;
    this.turnNumber = 0;
    this.elapsedTime = 0;
    this.gameSeconds = 0;
    this.worldSeed = Math.floor(Math.random() * 0x100000000);
    this.lastAutoSaveElapsed = 0;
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
    this.world.ensureCameraEntity();
    this.playerId = -1;
    this.currentCharacterId = null;
    this.dungeonLevel = 0;
    this.killCount = 0;
    this.turnNumber = 0;
    this.elapsedTime = 0;
    this.gameSeconds = 0;
    this.lastAutoSaveElapsed = 0;
    this.log = new MessageLog();
    this.pendingAction = null;

    this.attachWorldListeners();

    const TEST_ROOM_W = 80;
    const TEST_ROOM_H = 80;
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

    equipStartingItems(this.world, this.playerId, 'warrior', { x: centerX, y: centerY });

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
      playerStatus.value = buildPlayerStatus(this.world, this.playerId, {
        characterName: this.characterOptions?.name ?? '',
        dungeonLevel: this.dungeonLevel,
        gameSeconds: this.gameSeconds,
        turnNumber: this.turnNumber,
      });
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
      flushLogSignal(this.log);
    }
    catch (error) {
      if (this.state === 'playing') {
        this.log.add(getSaveFailureMessage(error), {
          category: 'system',
          color: '#f88',
          importance: 'important',
        });
        flushLogSignal(this.log);
      }
    }
  }
}

function getSaveFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Save failed.';
}
