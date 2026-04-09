import type { EntityId, Position } from '@/components';
import { EquipmentSlot } from '@/components';
import type { ActionType, System, TurnContext, GameState } from '@/types';
import {
  MAP_WIDTH, MAP_HEIGHT, MAX_ROOMS, ROOM_MIN, ROOM_MAX,
  MAX_MONSTERS_PER_ROOM, MAX_ITEMS_PER_ROOM,
} from '@/config/constants';
import { generateDungeon } from '@/map/game-map';
import type { GameMap } from '@/map/game-map';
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
import { registerCombatLogListeners } from '@/systems/combat-log-listener';
import { showScreen, hideScreen, hideAllScreens } from '@/ui/screens';

const RENDERER_PREF_KEY = 'roguelike-renderer';

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class GameEngine {
  private map: GameMap = null!;
  private world = new World();
  private playerId: EntityId = -1;
  private log: MessageLog;
  private renderer: BaseRenderer;
  private asciiRenderer: AsciiRenderer;
  private tileRenderer: TileRenderer;
  private state: GameState = 'menu';
  private dungeonLevel = 1;
  private systems: System[] = [];
  private pendingAction: ActionType | null = null;
  private killCount = 0;
  private settingsParent: 'menu' | 'paused' = 'menu';

  constructor(canvas: HTMLCanvasElement) {
    this.log = new MessageLog();
    this.asciiRenderer = new AsciiRenderer(canvas);
    this.tileRenderer = new TileRenderer(canvas);

    const savedPref = localStorage.getItem(RENDERER_PREF_KEY);
    this.renderer = savedPref === 'ascii' ? this.asciiRenderer : this.tileRenderer;

    this.addSystem(playerActionSystem);
    this.addSystem(aiSystem);
    this.addSystem(fovSystem);
    this.addSystem(renderSystem);

    showScreen('main-menu');
    this.wireButtons();
    window.addEventListener('keydown', (e) => this.handleInput(e));
  }

  addSystem(system: System): void {
    this.systems.push(system);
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
    let ctx = this.buildContext();
    for (const system of this.systems) {
      system.run(ctx);
      // Descend replaces world/map — rebuild context for subsequent systems
      if (ctx.world !== this.world) {
        this.pendingAction = ctx.pendingAction;
        ctx = this.buildContext();
      }
    }
    this.pendingAction = ctx.pendingAction;

    this.world.events.flush();

    if (this.world.dead.has(this.playerId)) {
      this.state = 'dead';
      this.showDeathScreen();
    }
  }

  private handleDescend(): void {
    this.dungeonLevel++;
    this.generateLevel();
    this.log.add(`You descend to dungeon level ${this.dungeonLevel}.`, '#ff0');
    this.world.events.emit({ type: 'LevelChanged', newLevel: this.dungeonLevel });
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
        ? ENEMY_TEMPLATES.find(t => t.id === 'orc')!
        : ENEMY_TEMPLATES.find(t => t.id === 'troll')!;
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

  private handleInput(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.handleEscape();
      return;
    }

    if (this.state !== 'playing') return;

    const action = mapKeyToAction(event);
    if (!action) return;
    event.preventDefault();

    if (action.type === 'toggleRenderer') {
      this.toggleRenderer();
      return;
    }

    this.pendingAction = action;
    this.runSystems();
  }

  private handleEscape(): void {
    const settingsVisible = !document.getElementById('settings-screen')?.hasAttribute('hidden');
    if (settingsVisible) {
      hideScreen('settings-screen');
      if (this.settingsParent === 'paused') {
        showScreen('pause-menu');
      } else {
        showScreen('main-menu');
      }
      return;
    }

    if (this.state === 'playing') {
      this.state = 'paused';
      showScreen('pause-menu');
    } else if (this.state === 'paused') {
      this.resumeGame();
    }
  }

  private resumeGame(): void {
    hideAllScreens();
    this.state = 'playing';
  }

  private toggleRenderer(): void {
    this.renderer = this.renderer === this.asciiRenderer
      ? this.tileRenderer
      : this.asciiRenderer;
    localStorage.setItem(RENDERER_PREF_KEY, this.renderer === this.asciiRenderer ? 'ascii' : 'tiles');
    this.updateRendererButtons();
    const ctx = this.buildContext();
    renderSystem.run(ctx);
  }

  private startNewGame(): void {
    hideAllScreens();
    this.world = new World();
    this.playerId = -1;
    this.dungeonLevel = 1;
    this.killCount = 0;
    this.log = new MessageLog();
    this.pendingAction = null;

    registerCombatLogListeners(this.world.events, this.log);
    this.world.events.on('EntityDied', (e) => { if (!e.isPlayer) this.killCount++; });

    this.generateLevel();
    this.log.add('Welcome to the dungeon! Arrow keys / vi keys to move.', '#0ff');
    this.log.add('g=pickup  1-9=use item  >=descend stairs  .=wait  ESC=pause', '#0ff');
    this.state = 'playing';
    this.runSystems();
  }

  private showDeathScreen(): void {
    const depthEl = document.getElementById('death-depth');
    const killsEl = document.getElementById('death-kills');
    if (depthEl) depthEl.textContent = String(this.dungeonLevel);
    if (killsEl) killsEl.textContent = String(this.killCount);
    showScreen('death-screen');
  }

  private updateRendererButtons(): void {
    const asciiBtn = document.getElementById('btn-renderer-ascii');
    const tilesBtn = document.getElementById('btn-renderer-tiles');
    if (asciiBtn) asciiBtn.classList.toggle('toggle-btn--active', this.renderer === this.asciiRenderer);
    if (tilesBtn) tilesBtn.classList.toggle('toggle-btn--active', this.renderer === this.tileRenderer);
  }

  private wireButtons(): void {
    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      this.startNewGame();
    });

    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.resumeGame();
    });

    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      this.settingsParent = 'paused';
      hideScreen('pause-menu');
      this.updateRendererButtons();
      showScreen('settings-screen');
    });

    document.getElementById('btn-menu-settings')?.addEventListener('click', () => {
      this.settingsParent = 'menu';
      hideScreen('main-menu');
      this.updateRendererButtons();
      showScreen('settings-screen');
    });

    document.getElementById('btn-quit')?.addEventListener('click', () => {
      hideAllScreens();
      this.state = 'menu';
      showScreen('main-menu');
    });

    document.getElementById('btn-settings-back')?.addEventListener('click', () => {
      hideScreen('settings-screen');
      if (this.settingsParent === 'paused') {
        showScreen('pause-menu');
      } else {
        showScreen('main-menu');
      }
    });

    document.getElementById('btn-renderer-ascii')?.addEventListener('click', () => {
      this.renderer = this.asciiRenderer;
      localStorage.setItem(RENDERER_PREF_KEY, 'ascii');
      this.updateRendererButtons();
      if (this.state === 'playing' || this.state === 'paused') {
        const ctx = this.buildContext();
        renderSystem.run(ctx);
      }
    });

    document.getElementById('btn-renderer-tiles')?.addEventListener('click', () => {
      this.renderer = this.tileRenderer;
      localStorage.setItem(RENDERER_PREF_KEY, 'tiles');
      this.updateRendererButtons();
      if (this.state === 'playing' || this.state === 'paused') {
        const ctx = this.buildContext();
        renderSystem.run(ctx);
      }
    });

    document.getElementById('btn-return-menu')?.addEventListener('click', () => {
      hideAllScreens();
      this.state = 'menu';
      showScreen('main-menu');
    });
  }
}
