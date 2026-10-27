import type { World } from './world';
import type { EntityId } from '@/components';
import type { GameMap } from '@/map/game-map';
import type { ExploreTargetKind } from '@/mechanics/explore-target';
import type { PathNode } from '@/mechanics/map-pathfinding';
import type { ActionType, GameState } from '@/types';
import type { MessageLog } from '@/ui/message-log';

import { isCellVisible, visionIndex } from '@/components/vision';
import { findExploreTarget, isFrontier } from '@/mechanics/explore-target';
import { findMapPath } from '@/mechanics/map-pathfinding';
import { getCarryCapacity, getItemWeight, getTotalWeight } from '@/mechanics/weight';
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
  private exploreTargetKind: ExploreTargetKind = 'frontier';
  /** True from `startExplore` until the first `cancel`; the walk then re-plans each time its target is reached. */
  private exploring = false;
  private readonly host: AutoPathHost;
  /** Ground items and gold explore never picks up on this floor: dropped by the player, left as too heavy, or whose pickup failed. */
  private readonly ignoredItems = new Set<EntityId>();
  private lastDirection: PathNode | null = null;
  private path: PathNode[] = [];
  /** Ground items and gold that were on a visible tile at some point on this floor; only these are walked to. */
  private readonly seenItems = new Set<EntityId>();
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

  /** Marks an item so explore never picks it up on this floor (the player dropped it). */
  ignoreItem(itemId: EntityId): void {
    this.syncFloor();
    this.ignoredItems.add(itemId);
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

    this.syncFloor();
    if (!this.planExplore()) {
      this.logSystem('Nothing left to explore.');
      return false;
    }
    this.exploring = true;
    // An item under the player has an empty path: pick it up right away.
    if (this.path.length === 0)
      this.arriveAtItems();
    else
      this.scheduleStep();
    return true;
  }

  /**
   * Called after a step of an explore walk. An item target keeps its path until
   * the player stands on it, then picks up. A frontier target keeps
   * its path while it is still unseen and no new item caught the eye, else re-plans.
   */
  private advanceExplore(sawNewItem: boolean): void {
    const target = this.exploreTarget;
    const vision = this.host.getWorld().visions.get(this.host.getPlayerId());
    if (!target || !vision) {
      this.cancel();
      return;
    }

    const reached = this.path.length === 0;
    if (this.exploreTargetKind === 'item') {
      if (reached) {
        this.arriveAtItems();
        return;
      }
      autoPathOverlay.value = [...this.path];
      this.scheduleStep();
      return;
    }

    const stillFrontier = isFrontier(this.host.getMap(), vision, target.x, target.y);
    if (reached && stillFrontier) {
      // Standing on it revealed nothing new; never aim for this tile again on this floor.
      this.skipFrontiers.add(visionIndex(vision.width, target.x, target.y));
    }

    if (!reached && stillFrontier && !sawNewItem) {
      autoPathOverlay.value = [...this.path];
      this.scheduleStep();
      return;
    }

    this.replanOrFinish();
  }

  /** On the item target's tile: one pickup turn per fitting item, gold first, then back to exploring. */
  private arriveAtItems(): void {
    const activeId = this.host.getActiveEntityId();
    for (;;) {
      const world = this.host.getWorld();
      const pos = world.positions.get(activeId);
      if (!pos) {
        this.cancel();
        return;
      }

      const itemId = this.nextPickupAt(pos.x, pos.y);
      if (itemId === undefined)
        break;

      this.host.runTurn({ targetId: itemId, type: 'pickup' });
      this.host.maybeAutoSave();

      const worldAfter = this.host.getWorld();
      if (worldAfter.dead.has(activeId) || this.host.getVisibleEnemyIds().size > 0) {
        this.cancel();
        return;
      }
      // A pickup that left the item on the floor was refused; never try it again.
      if (worldAfter.positions.has(itemId))
        this.ignoredItems.add(itemId);
    }

    this.replanOrFinish();
  }

  /** True when the item is worth walking to: gold always, an item only if carrying it stays within capacity (logs once when it does not). */
  private canTake(world: World, itemId: EntityId): boolean {
    if (this.ignoredItems.has(itemId))
      return false;
    if (world.goldDrops.has(itemId))
      return true;

    const carrierId = this.host.getActiveEntityId();
    if (getTotalWeight(world, carrierId) + getItemWeight(world, itemId) <= getCarryCapacity(world, carrierId))
      return true;

    this.ignoredItems.add(itemId);
    this.logSystem(`You leave the ${world.renderables.get(itemId)?.name ?? 'item'}: too heavy.`);
    return false;
  }

  /** The next thing to pick up on a tile: gold first, then the first item that fits. */
  private nextPickupAt(x: number, y: number): EntityId | undefined {
    const world = this.host.getWorld();
    const goldId = world.getGoldAt(x, y);
    if (goldId !== undefined && !this.ignoredItems.has(goldId))
      return goldId;
    return world.getItemsAt(x, y).find(id => this.canTake(world, id));
  }

  /** Adds ground items and gold on currently visible tiles to the seen set. True when one of them is worth walking to. */
  private refreshSeen(): boolean {
    const world = this.host.getWorld();
    const vision = world.visions.get(this.host.getPlayerId());
    if (!vision)
      return false;

    let found = false;
    const consider = (id: EntityId): void => {
      if (this.seenItems.has(id) || world.dead.has(id))
        return;
      const pos = world.positions.get(id);
      if (!pos || !isCellVisible(vision, pos.x, pos.y))
        return;
      this.seenItems.add(id);
      if (this.canTake(world, id))
        found = true;
    };
    for (const [id] of world.itemInfos) consider(id);
    for (const [id] of world.goldDrops) consider(id);
    return found;
  }

  /** Plans the next target; stops the walk with "Nothing left to explore." when there is none. */
  private logSystem(text: string): void {
    const log = this.host.getLog();
    log.add(text, { category: 'system', color: '#aaa', importance: 'minor' });
    flushLogSignal(log);
  }

  private replanOrFinish(): void {
    if (!this.planExplore()) {
      this.cancel();
      this.logSystem('Nothing left to explore.');
      return;
    }
    // Only an item the pickup loop just refused can be left underfoot; stop rather than spin on it.
    if (this.path.length === 0) {
      this.cancel();
      return;
    }
    this.scheduleStep();
  }

  /** Forgets the per-floor explore memory when the map object changed (new floor or load). */
  private syncFloor(): void {
    const map = this.host.getMap();
    if (this.exploreMap === map)
      return;
    this.exploreMap = map;
    this.skipFrontiers.clear();
    this.seenItems.clear();
    this.ignoredItems.clear();
  }

  /** Picks the next item or frontier and publishes its path. Returns false when none is reachable. */
  private planExplore(): boolean {
    const world = this.host.getWorld();
    const pos = world.positions.get(this.host.getActiveEntityId());
    const vision = world.visions.get(this.host.getPlayerId());
    if (!pos || !vision)
      return false;

    this.refreshSeen();
    const itemPositions: PathNode[] = [];
    for (const id of this.seenItems) {
      const itemPos = world.positions.get(id);
      if (itemPos && !world.dead.has(id) && this.canTake(world, id))
        itemPositions.push({ x: itemPos.x, y: itemPos.y });
    }

    const found = findExploreTarget({
      itemPositions,
      lastDirection: this.lastDirection,
      map: this.host.getMap(),
      skipFrontiers: this.skipFrontiers,
      start: { x: pos.x, y: pos.y },
      vision,
    });
    if (!found)
      return false;

    this.path = found.path;
    this.exploreTarget = found.target;
    this.exploreTargetKind = found.kind;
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
      this.advanceExplore(this.refreshSeen());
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
