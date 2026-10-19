import type { EntityId } from '@/components';
import type { PathNode } from '@/mechanics/map-pathfinding';
import type { SaveBlob, SavedWorldData } from '@/persistence/save-load';
import type { BaseRenderer } from '@/rendering/base-renderer';
import type { SpritePackConfig } from '@/rendering/sprite-config';
import type { ActionType, CharacterCreationOptions, GameEvent, GameState, TurnContext } from '@/types';
import type { ItemStatus } from '@/ui/store';
import type { EngineActions, TileTooltipData } from '@/ui/UIContext';

import { EventBus } from '@pierre/ecs/event-bus';
import { TurnCycler } from '@pierre/ecs/modules/turn-based';

import { EquipmentSlot } from '@/components/equipment';
import { ActiveTurnTag, CameraTargetTag, PlayerControlledTag } from '@/components/tags';
import { isCellVisible, makeVision } from '@/components/vision';
import { NO_ENTITY } from '@/config/constants';
import { materialItem } from '@/content/builders';
import { content, getAllBaseTypes, getAllClasses, getAllMaterials, getAllRaces } from '@/content/registry';
import { GameMap } from '@/map/game-map';
import { generateTestRoom } from '@/map/test-room';
import { findMapPath } from '@/mechanics/map-pathfinding';
import { pEquippableFromEntity } from '@/mechanics/power/entity-p';
import { breakdownEquippableFromEntity } from '@/mechanics/power/p-breakdown';
import { hasRangedTag, previewRangedShot } from '@/mechanics/ranged';
import { createRunSeed, turnRng } from '@/mechanics/seed';
import { createCharacter, deleteCharacter as deleteCharacterRecord, MAX_CHARACTERS } from '@/persistence/character-registry';
import { generateName } from '@/persistence/name-generator';
import { asEntityId, asNumber, asObject, asString, SAVE_VERSION } from '@/persistence/save-load';
import { saveMode } from '@/persistence/save-mode';
import { buildSlotView, deleteSlot, listAllSaves, loadFromSlot as loadGameFromSlot, saveToSlot as saveGameToSlot } from '@/persistence/save-slots';
import { applySessionSettings, collectSessionSettings } from '@/persistence/settings';
import { recoverOrphanedSaves } from '@/persistence/storage-provider';
import { AsciiRenderer } from '@/rendering/ascii-renderer';
import { MinimapRenderer } from '@/rendering/minimap-renderer';
import { setSpriteSource } from '@/rendering/sprite-urls';
import { TileRenderer } from '@/rendering/tile-renderer';
import { cameraFollowSystem, fovSystem, renderSystem } from '@/systems';
import { isMaterialCompatible } from '@/types/material';
import { isIgnoredKey, mapKeyToAction } from '@/ui/input';
import { clearInspected, registerInspectListeners } from '@/ui/inspect';
import { MessageLog } from '@/ui/message-log';
import { inspectPanelId, itemPanelId, openDynamicPanel } from '@/ui/panel-manager';
import { enterRangedTargeting } from '@/ui/ranged-targeting';
import { autoPathOverlay, contextMenu, deathData, gameState as gameStateSignal, inspectedEntities, inspectedItems, playerStatus, popAllScreens, popScreen, pushScreen, rendererType, saveIndex, targetingState, topScreen } from '@/ui/store';
import { cancelTargeting } from '@/ui/targeting';
import { buildPlayerStatus, computeEntityStatus, flushLogSignal, registerUiSyncListeners } from '@/ui/ui-sync-listener';

import { registerCombatLogListeners } from './combat-log-listener';
import { createDevToolsApi } from './devtools';
import { createPlayer, equipStartingItems, spawnEnemy, spawnItem } from './entity';
import { buildFloor } from './floor';
import { buildTileTooltipData } from './tile-tooltip';
import { TurnPipeline } from './turn-pipeline';
import { World } from './world';

import '@/content/loader';

const AUTO_SAVE_INTERVAL_MS = 60000;
const AUTO_PATH_STEP_DELAY_MS = 80;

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
  private handleBeforeUnload = () => {
    if ((this.state === 'playing' || this.state === 'paused') && this.currentCharacterId) {
      this.syncElapsedTime();
      // Best-effort — fire-and-forget since beforeunload can't await
      saveGameToSlot(this.currentCharacterId, 0, this).catch(() => {});
    }
  };

  private handleResize = () => {
    // Both renderers draw on the same canvas, so both refit it.
    this.asciiRenderer.resize();
    this.tileRenderer.resize();
    this.requestRender();
  };

  private killCount = 0;

  private lastAutoSaveElapsed = 0;
  private lastTickTime: number | null = null;
  private log: MessageLog;

  private map: GameMap = null!;
  private minimap = new MinimapRenderer();
  private readonly pipeline: TurnPipeline;
  private playerId: EntityId = NO_ENTITY;
  private renderer: BaseRenderer;
  private state: GameState = 'menu';
  private tileRenderer: TileRenderer;

  private world = new World();

  private worldSeed = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.asciiRenderer = new AsciiRenderer(canvas);
    this.tileRenderer = new TileRenderer(canvas);

    this.renderer = rendererType.value === 'ascii' ? this.asciiRenderer : this.tileRenderer;

    this.pipeline = new TurnPipeline({
      getWorld: () => this.world,
      buildContext: () => {
        this.syncElapsedTime();
        return this.buildContext();
      },
    });

    window.addEventListener('keydown', e => this.handleInput(e));
    window.addEventListener('beforeunload', this.handleBeforeUnload);
    window.addEventListener('resize', this.handleResize);
    this.autoSaveIntervalId = window.setInterval(() => this.handleRealtimeTick(), 1000);

    this.tryAutoLoadSpritePack();
    void recoverOrphanedSaves();
    void this.refreshSaveIndex();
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
    if (!this.tryGenerateLevel(this.dungeonLevel + 1))
      return;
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
  }

  /** Dev-only: jump directly to a specific floor, regenerating the level. */
  private applyJumpToFloor(targetFloor: number): void {
    if (!this.tryGenerateLevel(Math.max(1, Math.floor(targetFloor))))
      return;
    this.refreshMinimapSize();
    this.log.add(`🛠️ Jumped to dungeon level ${this.dungeonLevel}.`, {
      category: 'system',
      color: '#fc6',
      importance: 'important',
    });
    this.events.emit({ newLevel: this.dungeonLevel, type: 'LevelChanged' });
    this.events.flush();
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
      gameSeconds: this.pipeline.gameSeconds,
      log: this.log,
      playerId: this.playerId,
      turnNumber: this.pipeline.turnNumber,
      world: this.world,
    })));
    offs.push(this.events.on('DamageTaken', (event) => {
      if (event.entityId === this.playerId && this.autoPath.length > 0)
        this.cancelAutoPath();
    }));
    offs.push(registerInspectListeners(this.events, () => this.world));
    offs.push(this.events.on('EntityDied', (event) => {
      if (!event.isPlayer) {
        this.killCount++;
        this.pipeline.requestAutoSave();
      }
    }));
    offs.push(this.events.on('ItemPickedUp', () => {
      this.pipeline.requestAutoSave();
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
      pendingAction: null,
      playerId: this.playerId,
      renderer: this.renderer,
      rng: turnRng(this.worldSeed, this.pipeline.turnNumber),
      turnSpent: false,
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

  private computeEntityStatus(entityId: EntityId) {
    return computeEntityStatus(this.world, entityId);
  }

  private async deleteCharacter(id: string): Promise<void> {
    saveIndex.value = saveIndex.value.filter(s => s.characterId !== id);
    try {
      await deleteCharacterRecord(id);
    }
    finally {
      // Also on failure: the optimistic removal above must not outlive a delete that did not happen.
      await this.refreshSaveIndex();
    }
  }

  private async deleteSave(characterId: string, index: number): Promise<void> {
    saveIndex.value = saveIndex.value.filter(s => !(s.characterId === characterId && s.index === index));
    try {
      await deleteSlot(characterId, index);
    }
    finally {
      await this.refreshSaveIndex();
    }
  }

  /** Dev-only: queue a transition to a specific floor (regenerates the level). */
  private devJumpToFloor(targetFloor: number): void {
    this.cancelAutoPath();
    this.pipeline.transitions.replace(() => this.applyJumpToFloor(targetFloor));
  }

  dispose(): void {
    this.cancelAutoPath();
    window.clearInterval(this.autoSaveIntervalId);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    window.removeEventListener('resize', this.handleResize);
    this.detachWorldListeners?.();
  }

  private enterPlayingState(): void {
    this.state = 'playing';
    gameStateSignal.value = 'playing';
    this.lastTickTime = Date.now();
  }

  private examineEntity(entityId: EntityId): void {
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
        power: import.meta.env.DEV ? pEquippableFromEntity(this.world, entityId) : undefined,
        powerBreakdown: import.meta.env.DEV ? breakdownEquippableFromEntity(this.world, entityId).rows : undefined,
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

  /** Commits nothing until `buildFloor` has succeeded, so a generation failure leaves the current floor untouched. */
  private generateLevel(level: number): void {
    const carried = this.playerId !== NO_ENTITY ? { from: this.world, playerId: this.playerId } : undefined;
    const floor = buildFloor(level, this.worldSeed, carried);

    let playerId = this.playerId;
    if (!carried) {
      playerId = createPlayer(floor.world, { ...floor.spawn }, {
        name: this.characterOptions!.name,
        classId: this.characterOptions!.classId,
        raceId: this.characterOptions!.raceId,
      });
      equipStartingItems(floor.world, playerId, this.characterOptions!.classId!, { ...floor.spawn });
      floor.world.visions.set(playerId, makeVision(floor.map.width, floor.map.height));
    }

    this.playerId = playerId;
    this.world = floor.world;
    this.map = floor.map;
    this.dungeonLevel = level;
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
      onDeleteSave: (characterId, index) => this.deleteSave(characterId, index),
      onLoadSave: (characterId, index) => this.loadFromSlot(characterId, index),
      onNewGame: opts => this.startNewGame(opts),
      onPause: () => this.pauseGame(),
      onQuit: () => this.quitToMenu(),
      onResume: () => this.resumeGame(),
      onSetRenderer: type => this.setRenderer(type),
      onStartTestRoom: () => this.startTestRoom(),
      panCamera: (dx, dy) => this.panCamera(dx, dy),
      requestAutoPath: (x, y) => this.requestAutoPath(x, y),
      requestRender: () => this.requestRender(),
      resizeMinimap: () => this.resizeMinimap(),
      setMinimapCanvas: canvas => this.setMinimapCanvas(canvas),
      submitAction: action => this.submitAction(action),
      onSaveToSlot: async (index) => {
        await this.saveToSlot(index);
        await this.refreshSaveIndex();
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
        gameSeconds: this.pipeline.gameSeconds,
        killCount: this.killCount,
        playerId: this.playerId,
        state: 'playing',
        turnNumber: this.pipeline.turnNumber,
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
    this.pipeline.transitions.replace(() => this.applyDescend());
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

    if (!top)
      this.pauseGame();
  }

  private handleInput(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
      return;

    if (isIgnoredKey(event))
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

    if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      this.tryEnterRangedTargeting();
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

    this.runTurn(action);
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
          void this.refreshSaveIndex();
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
    const nextPlayerId = asEntityId(engine.playerId, 'Save engine playerId');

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
    this.pipeline.gameSeconds = typeof engine.gameSeconds === 'number' ? engine.gameSeconds : 0;
    this.pipeline.turnNumber = asNumber(engine.turnNumber, 'Save engine turnNumber');
    this.worldSeed = typeof engine.worldSeed === 'number' ? engine.worldSeed : 0;
    this.lastAutoSaveElapsed = this.elapsedTime;
    deathData.value = null;
    playerStatus.value = null;
    clearInspected();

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
      gameSeconds: this.pipeline.gameSeconds,
      turnNumber: this.pipeline.turnNumber,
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
    // F6 enters the same stacked flow as Pause -> Save so Back returns to pause instead of gameplay.
    this.pauseGame();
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

  /** Stops the clock and all gameplay input, then opens the pause menu. Every way into the pause menu goes through here. */
  private pauseGame(): void {
    if (this.state !== 'playing')
      return;
    this.cancelAutoPath();
    this.syncElapsedTime();
    this.state = 'paused';
    gameStateSignal.value = 'paused';
    if (targetingState.peek())
      cancelTargeting();
    pushScreen('pause-menu');
  }

  private quitToMenu(): void {
    this.cancelAutoPath();
    this.syncElapsedTime();
    this.tryAutoSave();
    popAllScreens();
    playerStatus.value = null;
    clearInspected();
    this.lastTickTime = null;
    this.currentCharacterId = null;
    this.state = 'menu';
    gameStateSignal.value = 'menu';
    if (targetingState.peek())
      cancelTargeting();
    pushScreen('main-menu');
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
      gameSeconds: this.pipeline.gameSeconds,
      turnNumber: this.pipeline.turnNumber,
    });
  }

  private refreshMinimapSize(): void {
    if (!this.map)
      return;
    this.minimap.fit(this.map.width, this.map.height);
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

  private resizeMinimap(): void {
    this.refreshMinimapSize();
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
    this.runTurn({ dx, dy, type: 'move' });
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

  private runTurn(action: ActionType | null): void {
    const outcome = this.pipeline.run(action);

    if (outcome.transitioned) {
      // The scheduler's render in this tick ran on the OLD world.
      // Refresh FOV + render on the NEW world so the transition feels
      // instant, rather than showing a stale frame until next input.
      this.refreshAfterTransition();
    }

    this.renderMinimap();

    if (outcome.playerDied)
      this.handlePlayerDeath();
    else if (outcome.saveDue)
      void this.tryAutoSave();

    if (import.meta.env.DEV && gameStateSignal.value !== this.state) {
      console.warn(`[gameState guard] Signal "${gameStateSignal.value}" diverged from Game.state "${this.state}" after turn ${this.pipeline.turnNumber}`);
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
    if (canvas && this.map)
      this.resizeMinimap();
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
    clearInspected();
    saveMode.value = character.mode;
    this.characterOptions = { ...opts, name: characterName };
    this.world = new World();
    this.world.ensureCameraEntity();
    this.playerId = NO_ENTITY;
    this.currentCharacterId = character.id;
    this.dungeonLevel = 1;
    this.killCount = 0;
    this.pipeline.turnNumber = 0;
    this.elapsedTime = 0;
    this.pipeline.gameSeconds = 0;
    this.worldSeed = opts.seed ?? createRunSeed();
    this.lastAutoSaveElapsed = 0;
    this.log = new MessageLog();

    this.attachWorldListeners();

    this.generateLevel(1);
    this.log.add('Welcome to the dungeon! Arrow keys to move.', { category: 'system', color: '#0ff' });
    this.log.add('g=pickup  >=descend  .=wait  i=inventory  c=status  l=log  F6=save  ESC=pause', { category: 'system', color: '#0ff' });
    this.enterPlayingState();
    this.runTurn(null);
    void this.tryAutoSave();
  }

  private startTestRoom(): void {
    popAllScreens();
    deathData.value = null;
    playerStatus.value = null;
    clearInspected();
    this.world = new World();
    this.world.ensureCameraEntity();
    this.playerId = NO_ENTITY;
    this.currentCharacterId = null;
    this.dungeonLevel = 0;
    this.killCount = 0;
    this.pipeline.turnNumber = 0;
    this.elapsedTime = 0;
    this.pipeline.gameSeconds = 0;
    this.worldSeed = createRunSeed();
    this.lastAutoSaveElapsed = 0;
    this.log = new MessageLog();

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
    this.world.visions.set(this.playerId, makeVision(this.map.width, this.map.height));

    // fovRadius = BASE_FOV_RADIUS (10) + floor((per - 10) / 2). Pick `per`
    // large enough that the radius exceeds the room diagonal (~113 for 80×80).
    const fighter = this.world.fighters.get(this.playerId)!;
    fighter.attributes.per = Math.max(TEST_ROOM_W, TEST_ROOM_H) * 4;

    equipStartingItems(this.world, this.playerId, 'warrior', { x: centerX, y: centerY });

    this.spawnTestRoomItems(centerX, centerY);
    this.spawnTestRoomDummies(centerX, centerY);

    this.log.add('Test Room — all items and dummies spawned.', { category: 'system', color: '#ff0' });
    this.enterPlayingState();
    this.runTurn(null);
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
        gameSeconds: this.pipeline.gameSeconds,
        turnNumber: this.pipeline.turnNumber,
      });
      return;
    }

    this.runTurn(action);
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
    fetch(`${import.meta.env.BASE_URL}sprite-pack.json?t=${Date.now()}`)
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

    // Serialization is synchronous, so a dead hero is never written, whichever path asked (tick end or interval).
    // `handleBeforeUnload` does not come through here; its state check excludes 'dead'.
    if (this.world.dead.has(this.playerId))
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

  private tryEnterRangedTargeting(): void {
    if (this.state !== 'playing')
      return;

    const status = playerStatus.peek();
    if (!status)
      return;

    const mainHand = status.equipment.mainHand;
    const offHand = status.equipment.offHand;

    let slot: EquipmentSlot | null = null;
    let weaponName = '';
    let weaponStats = null;
    if (mainHand.weaponStats && hasRangedTag(mainHand.spriteTags)) {
      slot = EquipmentSlot.MainHand;
      weaponName = mainHand.name ?? 'weapon';
      weaponStats = mainHand.weaponStats;
    }
    else if (offHand.weaponStats && hasRangedTag(offHand.spriteTags)) {
      slot = EquipmentSlot.OffHand;
      weaponName = offHand.name ?? 'weapon';
      weaponStats = offHand.weaponStats;
    }

    if (!slot || !weaponStats) {
      this.log.add('You have no ranged weapon equipped.', { category: 'system', color: '#aaa', importance: 'minor' });
      flushLogSignal(this.log);
      return;
    }

    const playerPos = this.world.positions.get(this.playerId);
    if (!playerPos)
      return;

    enterRangedTargeting(slot, weaponName, weaponStats, (a) => {
      this.runTurn(a);
      this.maybeAutoSave();
    }, { x: playerPos.x, y: playerPos.y }, (x, y) => {
      const vision = this.world.visions.get(this.playerId);
      const origin = this.world.positions.get(this.playerId);
      if (!vision || !origin)
        return null;
      return previewRangedShot(this.world, origin, this.playerId, weaponStats, { x, y }, (vx, vy) => isCellVisible(vision, vx, vy));
    });
  }

  /** Returns false (after logging) when generation fails; the current floor is unchanged. */
  private tryGenerateLevel(level: number): boolean {
    try {
      this.generateLevel(level);
      return true;
    }
    catch (error) {
      console.error('[descent] Floor generation failed:', error);
      this.log.add('The way down is blocked.', {
        category: 'system',
        color: '#f88',
        importance: 'important',
      });
      flushLogSignal(this.log);
      return false;
    }
  }
}

function getSaveFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Save failed.';
}
