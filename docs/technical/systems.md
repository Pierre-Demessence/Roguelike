# Systems, Events & Turn Flow

## System Interface (`src/types/system.ts`)

The engine uses a formal **System Registration** pattern. Each system
implements a `System` interface and is scheduled via a DAG-based scheduler.

```typescript
interface System {
  readonly name: string;
  readonly runAfter?: readonly string[];
  readonly runBefore?: readonly string[];
  run(ctx: TurnContext): void;
}
```

`TurnContext` is a per-turn bag containing `world`, `playerId`, `activeEntityId`,
`map`, `log`, `renderer`, `dungeonLevel`, `gameState`, `pendingAction`, and
`requestDescend` callback.

- **`playerId`** — the hero entity (`PlayerTag`). Used for FOV origin,
  AI chase target, death = game over, and UI stat display.
- **`activeEntityId`** — the entity with `ActiveTurnTag` right now.
  Used by `player-action.ts` for all input-driven actions (move, pickup,
  equip, etc.). When no summons exist, equals `playerId`.

## System Scheduler

See [ECS Scheduler](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/scheduler.md) for the engine primitive.

The game uses `Scheduler<TurnContext>` — systems declare `runAfter` /
`runBefore` via the `System` interface (which extends `SchedulableSystem<TurnContext>`).

## Registered Systems (turn order)

| # | System | File | runAfter | Purpose |
|---|--------|------|----------|---------|
| 1 | PlayerAction | `src/systems/player-action.ts` | — | Consumes pending action: world actions → generic executor; UI actions handled locally |
| 2 | AI | `src/systems/ai.ts` | PlayerAction | Iterates `world.ais`, calls `processAI` per enemy |
| 3 | Regen | `src/systems/regen.ts` | AI | Passive HP/MP regeneration via fractional accumulation |
| 4 | FOV | `src/systems/fov.ts` | Regen | Iterates `(Position, Vision)`; recomputes per-perceiver shadowcast and writes `visible`/`explored` byte arrays on each entity's `Vision` |
| 5 | Render | `src/systems/render.ts` | FOV | Delegates to `renderer.render()` |

## Event Bus

See [ECS Event Bus](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/event-bus.md) for the engine primitive.

The game instantiates `EventBus<GameEvent>` on `Game` and passes it via
`TurnContext.events` / `ActionContext.events`. Systems emit events during
their turn; `Game.runSystems()` flushes after all systems run.

### Event Types (`src/types/events.ts`)

| Event | Key Fields | Emitted By |
|-------|-----------|------------|
| `EntityMoved` | `entityId`, `fromX/Y`, `toX/Y` | player-action, ai |
| `DamageTaken` | `attackerName`, `defenderName`, `damage`, `hitRoll`, `targetEv` | combat |
| `AttackMissed` | `attackerName`, `defenderName`, `hitRoll`, `targetEv` | combat |
| `EntityDied` | `entityId`, `killerId`, `entityName` | combat |
| `ItemPickedUp` | `entityId`, `itemId`, `itemName` | action-executor |
| `ItemUsed` | `entityId`, `itemId`, `itemName`, `effect` | action-executor |
| `LevelChanged` | `newLevel` | engine |

### Combat Log Listener (`src/game/combat-log-listener.ts`)

Bridges events to the `MessageLog`. Subscribes to `AttackMissed`,
`DamageTaken`, and `EntityDied`, formatting them into the same colored
messages the old direct-call code produced.

### Lifecycle on Descend

When the player descends, a new `World` is created but `Game` keeps its own
`EventBus` — all listener registrations survive level transitions automatically.

## Turn Flow

```
keydown → mapKeyToAction → pendingAction set → runSystems()
  ├─ PlayerActionSystem consumes pendingAction
  ├─ AISystem processes enemies (skipped if player dead)
  ├─ FOVSystem recomputes visibility
  └─ RenderSystem draws frame
→ death check → state update
```

### Why All Systems Are Player-Input-Gated

`runSystems()` is only invoked when the player provides an action (setting
`pendingAction` then calling `runSystems()`). No system ever ticks without
player input — the player is the clock.

This is intentional and correct for a turn-based roguelike:

- **Time is measured in turns, not seconds.** Environmental effects (poison,
  fire, traps), status ticking, monster spawns — all advance per turn.
- **Animations and visual effects are a rendering concern**, not ECS systems.
  They belong in the canvas/UI layer, not in the system scheduler.
- **There is no real-time component.** Unlike hybrid roguelikes (Caves of Qud
  real-time mode, Cogmind optional real-time), this game is purely turn-based.

If the game ever adopts a real-time or hybrid model, a separate continuous
scheduler (e.g. `requestAnimationFrame` loop) would be needed alongside the
turn-based one. Until then, the current design is the standard approach used
by traditional roguelikes (NetHack, DCSS, Brogue).

## Level Transition (Descend)

When the player descends stairs, `PlayerActionSystem` calls
`ctx.requestDescend()`. The engine's `handleDescend()` callback creates a
new `World` and `GameMap`. After `handleDescend` returns, `runSystems()`
detects the world reference changed and rebuilds `TurnContext` so
subsequent systems (FOV, Render) operate on the new level.

## Standalone Logic Functions

These are utility functions that systems call — not systems themselves:
| Combat | `src/mechanics/combat.ts` | `computeCombatStats(world, entityId)`, `meleeAttack(world, atkId, defId, log, atkStats, defStats)` |
| Action Executor | `src/systems/action-executor.ts` | `executeWorldAction(ctx, action)` — entity-agnostic world action dispatch, component-gated |
| AI | `src/systems/ai.ts` | `processAI(world, entityId, playerId, map, log)` |
| FOV | `src/systems/fov.ts` | `recomputePerceiverVision(vision, map, ox, oy, range)` — drives `computeFieldOfView` from `@pierre/ecs/modules/grid-based` and writes the perceiver's `Vision` arrays |

## Spatial Index

See [ECS Spatial Structure](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/spatial-structure.md) for the engine primitive (and [`src/modules/spatial/`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/src/modules/spatial/README.md) for the `HashGrid2D` backend).

World integrates the spatial index by subscribing `set`/`delete` handlers on
the position store (via `EcsWorld.enableSpatial`). `world.move(id, x, y)` is
the only way to move entities — direct position mutation bypasses the index.

## Entity Query DSL

See [ECS Query Builder](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine/blob/main/docs/query.md) for the engine primitive.

`World.query()` provides typed overloads (1-4 component defs) that resolve
defs to stores and return a `QueryBuilder`.
