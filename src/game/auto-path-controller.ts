import type { World } from './world';
import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { PathNode } from '@/mechanics/map-pathfinding';
import type { ActionType, GameState } from '@/types';
import type { MessageLog } from '@/ui/message-log';

import { findMapPath } from '@/mechanics/map-pathfinding';
import { autoPathOverlay } from '@/ui/store';
import { flushLogSignal } from '@/ui/ui-sync-listener';

export const AUTO_PATH_STEP_DELAY_MS = 80;

/**
 * What the controller needs from the game. Every member is read lazily because
 * the world, map and log are swapped on floor changes and loads.
 */
export interface AutoPathHost {
  getActiveEntityId: () => EntityId;
  getLog: () => MessageLog;
  getMap: () => GameMap;
  getPlayerId: () => EntityId;
  getState: () => GameState;
  getVisibleEnemyIds: () => Set<number>;
  getWorld: () => World;
  maybeAutoSave: () => void;
  requestRender: () => void;
  runTurn: (action: ActionType | null) => void;
}

/** Walks the player along a planned path, one `move` turn per timer tick, and owns the path overlay. */
export class AutoPathController {
  private readonly host: AutoPathHost;
  private path: PathNode[] = [];
  private timerId = 0;

  constructor(host: AutoPathHost) {
    this.host = host;
  }

  /** Clears the path, the pending timer and the overlay. */
  cancel(): void {
    if (this.path.length === 0)
      return;
    this.path = [];
    autoPathOverlay.value = [];
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = 0;
    }
  }

  get isActive(): boolean {
    return this.path.length > 0;
  }

  /** Plans a path to the tile and starts walking it. Returns false when the game is not playing or no path exists (logs "No path to that tile."). */
  request(tx: number, ty: number): boolean {
    this.cancel();
    if (this.host.getState() !== 'playing')
      return false;

    const world = this.host.getWorld();
    const pos = world.positions.get(this.host.getActiveEntityId());
    if (!pos)
      return false;

    const path = findMapPath(this.host.getMap(), { x: pos.x, y: pos.y }, { x: tx, y: ty }, { fogOfWar: world.visions.get(this.host.getPlayerId()) });
    if (!path || path.length === 0) {
      const log = this.host.getLog();
      log.add('No path to that tile.', { category: 'system', color: '#aaa', importance: 'minor' });
      flushLogSignal(log);
      return false;
    }

    this.path = path;
    autoPathOverlay.value = [...path];
    this.host.requestRender();
    this.scheduleStep();
    return true;
  }

  private runStep(): void {
    if (this.host.getState() !== 'playing' || this.path.length === 0)
      return;

    const world = this.host.getWorld();
    const map = this.host.getMap();
    const activeId = this.host.getActiveEntityId();
    const pos = world.positions.get(activeId);
    if (!pos) {
      this.cancel();
      return;
    }

    const next = this.path[0];
    const dx = next.x - pos.x;
    const dy = next.y - pos.y;

    // Validate the next step is still walkable and unblocked by entity
    if (map.isBlocked(next.x, next.y) || world.getBlockingAt(next.x, next.y) !== undefined) {
      this.cancel();
      return;
    }

    // Execute one step
    this.host.runTurn({ dx, dy, type: 'move' });
    this.host.maybeAutoSave();

    // The turn may have swapped the world (descend); read it again for the interrupt checks.
    const worldAfter = this.host.getWorld();

    // Check interrupts after systems run
    if (worldAfter.dead.has(activeId)) {
      this.cancel();
      return;
    }

    // If active entity didn't end up where expected (e.g. bump attack, teleport), cancel
    const posAfter = worldAfter.positions.get(activeId);
    if (!posAfter || posAfter.x !== next.x || posAfter.y !== next.y) {
      this.cancel();
      return;
    }

    // Cancel if any enemy is currently visible. This gives the expected
    // "click a far tile near an enemy → move exactly one step, then stop"
    // behavior, and still stops mid-path when an enemy newly enters FOV.
    if (this.host.getVisibleEnemyIds().size > 0) {
      this.cancel();
      return;
    }

    // Pop the consumed step and update overlay
    this.path.shift();
    autoPathOverlay.value = [...this.path];

    if (this.path.length === 0) {
      this.cancel();
      return;
    }

    this.scheduleStep();
  }

  private scheduleStep(): void {
    this.timerId = window.setTimeout(() => {
      this.timerId = 0;
      this.runStep();
    }, AUTO_PATH_STEP_DELAY_MS) as unknown as number;
  }
}
