import type { World } from './world';
import type { ActionType, System, TurnContext } from '@/types';

import { SceneTransitionQueue } from '@pierre/ecs/modules/scene-transition';
import { ManualTickSource } from '@pierre/ecs/modules/tick';
import { Scheduler } from '@pierre/ecs/scheduler';
import { TickRunner } from '@pierre/ecs/tick-runner';

import { DEFAULT_TIME_CONFIG } from '@/config/time';
import { aiSystem, cameraFollowSystem, fovSystem, playerActionSystem, regenSystem, renderSystem } from '@/systems';

export const TURN_SYSTEMS: readonly System[] = [playerActionSystem, fovSystem, aiSystem, regenSystem, cameraFollowSystem, renderSystem];

export interface TurnOutcome {
  playerDied: boolean;
  /** An autosave was requested this tick or a transition applied, and the player is alive. */
  saveDue: boolean;
  /** A queued transition was applied; never true when the player died. */
  transitioned: boolean;
  turnSpent: boolean;
}

export interface TurnPipelineOptions {
  /** Called once per tick. The pipeline sets `pendingAction`, `turnSpent` and `log.turn` on the result. */
  buildContext: () => TurnContext;
  /** Read at the tick boundary, because a transition swaps the world. */
  systems?: readonly System[];
  getWorld: () => World;
}

/**
 * Owns the tick machinery of one player action: the scheduler, the tick
 * source and runner, the transition queue and the turn counters. Lives
 * outside `Game` so tests drive the same code path through `run`.
 */
export class TurnPipeline {
  private autoSaveRequested = false;
  gameSeconds = 0;
  private outcome: TurnOutcome | null = null;

  private pendingAction: ActionType | null = null;
  private readonly source = new ManualTickSource();
  readonly transitions = new SceneTransitionQueue();
  turnNumber = 0;

  constructor(options: TurnPipelineOptions) {
    const scheduler = new Scheduler<TurnContext>();
    for (const system of options.systems ?? TURN_SYSTEMS)
      scheduler.add(system);

    new TickRunner<TurnContext>({
      getWorld: options.getWorld,
      scheduler,
      source: this.source,
      getEvents: ctx => ctx.events,
      contextFactory: () => {
        const ctx = options.buildContext();
        ctx.pendingAction = this.pendingAction;
        ctx.turnSpent = false;
        // The turn has not happened yet, so even a rejected action's messages carry the upcoming number.
        ctx.log.turn = this.turnNumber + 1;
        return ctx;
      },
      onBeforeFlush: (ctx) => {
        if (ctx.turnSpent) {
          this.turnNumber++;
          this.gameSeconds += DEFAULT_TIME_CONFIG.secondsPerTurn;
        }
        // Emitted before the flush so it drains with the events the systems produced.
        ctx.events.emit({ turnNumber: this.turnNumber, turnSpent: ctx.turnSpent, type: 'TickCompleted' });
      },
      onTickComplete: (ctx) => {
        const playerDied = options.getWorld().dead.has(ctx.playerId);
        // A dead player must not descend or autosave: the transition would carry the corpse to a new floor.
        let transitioned = false;
        if (playerDied)
          this.transitions.clear();
        else
          transitioned = this.transitions.applyNext();
        this.outcome = {
          playerDied,
          saveDue: !playerDied && (this.autoSaveRequested || transitioned),
          transitioned,
          turnSpent: ctx.turnSpent,
        };
        this.autoSaveRequested = false;
      },
    }).start();
  }

  requestAutoSave(): void {
    this.autoSaveRequested = true;
  }

  /** Runs one tick and returns what happened. A system error propagates after the runner's flush. */
  run(action: ActionType | null): TurnOutcome {
    this.pendingAction = action;
    this.outcome = null;
    this.source.tick();
    // TypeScript keeps the `null` narrowing from the reset above; onTickComplete assigned it during the tick.
    const outcome = this.outcome as TurnOutcome | null;
    if (!outcome)
      throw new Error('Turn pipeline produced no outcome');
    return outcome;
  }
}
