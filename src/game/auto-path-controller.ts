import type { World } from './world';
import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { PathNode } from '@/mechanics/map-pathfinding';
import type { ActionType, GameState } from '@/types';
import type { MessageLog } from '@/ui/message-log';

import { visionIndex } from '@/components/vision';
import { findExploreTarget, isFrontier } from '@/mechanics/explore-target';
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

/** Walks the player along a planned path, one `move` turn per timer tick, and owns the path overlay and the explore state. */
export class AutoPathController {
  /** The floor `skipFrontiers` belongs to; a different map means a new floor or a load. */
  private exploreMap: GameMap | null = null;
  private exploreTarget: PathNode | null = null;
  /** True from `startExplore` until the first `cancel`; the walk then re-plans each time its target is reached. */
  private exploring = false;
  private readonly host: AutoPathHost;
  private lastDirection: PathNode | null = null;
  private path: PathNode[] = [];
  /** Frontier tiles reached without revealing anything, as `visionIndex` values; kept across cancels, reset on a new floor. */
  private readonly skipFrontiers = new Set<number>();
  private timerId = 0;

  constructor(host: AutoPathHost) {
    this.host = host;
  }

  /** Clears the path, the explore walk, the pending timer and the overlay. Safe to call when idle. */
  cancel(): void {
    this.exploring = false;
    this.exploreTarget = null;
    this.lastDirection = null;
    this.path = [];
    // The overlay can outlive the path: an explore walk empties its path before re-planning or stopping.
    if (autoPathOverlay.peek().length > 0)
      autoPathOverlay.value = [];
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = 0;
    }
  }

  get isActive(): boolean {
    return this.path.length > 0 || this.exploring;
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

  /**
   * Starts walking to the nearest unexplored area, re-planning until nothing reachable is left.
   * Returns false, without taking a turn, when the game is not playing, an enemy is in view
   * (logs "Cannot explore: an enemy is in view.") or nothing is left to explore (logs "Nothing left to explore.").
   */
  startExplore(): boolean {
    this.cancel();
    if (this.host.getState() !== 'playing')
      return false;

    if (this.host.getVisibleEnemyIds().size > 0) {
      this.logSystem('Cannot explore: an enemy is in view.');
      return false;
    }

    const map = this.host.getMap();
    if (this.exploreMap !== map) {
      this.exploreMap = map;
      this.skipFrontiers.clear();
    }

    if (!this.planExplore()) {
      this.logSystem('Nothing left to explore.');
      return false;
    }
    this.exploring = true;
    this.scheduleStep();
    return true;
  }

  /** Called after a step of an explore walk: keeps the path while its frontier target is still unseen, else re-plans. */
  private advanceExplore(): void {
    const target = this.exploreTarget;
    const vision = this.host.getWorld().visions.get(this.host.getPlayerId());
    if (!target || !vision) {
      this.cancel();
      return;
    }

    const reached = this.path.length === 0;
    const map = this.host.getMap();
    const stillFrontier = isFrontier(map, vision, target.x, target.y);
    if (reached && stillFrontier) {
      // Standing on it revealed nothing new; never aim for this tile again on this floor.
      this.skipFrontiers.add(visionIndex(vision.width, target.x, target.y));
    }

    if (!reached && stillFrontier) {
      autoPathOverlay.value = [...this.path];
      this.scheduleStep();
      return;
    }

    if (!this.planExplore()) {
      this.cancel();
      this.logSystem('Nothing left to explore.');
      return;
    }
    this.scheduleStep();
  }

  private logSystem(text: string): void {
    const log = this.host.getLog();
    log.add(text, { category: 'system', color: '#aaa', importance: 'minor' });
    flushLogSignal(log);
  }

  /** Picks the next frontier and publishes its path. Returns false when none is reachable. */
  private planExplore(): boolean {
    const world = this.host.getWorld();
    const pos = world.positions.get(this.host.getActiveEntityId());
    const vision = world.visions.get(this.host.getPlayerId());
    if (!pos || !vision)
      return false;

    const found = findExploreTarget({
      itemPositions: [],
      lastDirection: this.lastDirection,
      map: this.host.getMap(),
      skipFrontiers: this.skipFrontiers,
      start: { x: pos.x, y: pos.y },
      vision,
    });
    if (!found || found.path.length === 0)
      return false;

    this.path = found.path;
    this.exploreTarget = found.target;
    autoPathOverlay.value = [...found.path];
    this.host.requestRender();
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

    if (this.exploring) {
      this.lastDirection = { x: dx, y: dy };
      this.advanceExplore();
      return;
    }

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
