# Engine Lifetime Module (Path-B promotion)

**Status:** in progress
**Path:** B (Canon)
**Date:** 2026-10-31

## Why

Asteroids' bullet expiry uses a `LifetimeDef { remainingMs }` + one-pass
countdown system. The shape is canonical across game engines:

- Unreal: `AActor::SetLifeSpan(seconds)` auto-destroys actors.
- Unity: `Destroy(obj, t)` schedules destruction after `t` seconds;
  particle systems are built on per-particle lifetimes.
- Bevy ecosystem: `bevy_despawn_timer` / community `Lifetime` components.
- Gregory, *Game Engine Architecture* (3rd ed., §12.5): temps /
  projectiles / particles all use countdown-to-destroy.

Single internal consumer (asteroids), but stable external canon →
qualifies under the new **Path-B** promotion rule
(see [extending-the-engine.md](../../packages/ecs/docs/extending-the-engine.md#the-core-rule)).

The engine M2 round already shipped `simpleComponent<T>` which makes
the component definition one line. All that remains is:
(1) ship the component + a default system in the engine under
`modules/lifetime/`, (2) migrate asteroids, (3) document.

## Scope

**In:**

- `packages/ecs/src/modules/lifetime/lifetime.ts`
  - `interface Lifetime { remainingMs: number }`
  - `LifetimeDef: ComponentDef<Lifetime>` via `simpleComponent`
  - `makeLifetimeSystem<TCtx>(options?)` factory — default behavior
    calls `ctx.world.queueDestroy(id)` on expiry; optional `onExpire`
    hook for consumers that need custom cleanup.
- `packages/ecs/src/modules/lifetime/lifetime.test.ts` — unit tests.
- `packages/ecs/src/modules/lifetime/index.ts` — barrel.
- Migrate `packages/ecs/examples/asteroids/` to import from
  `@pierre/ecs/modules/lifetime` (delete local `components/lifetime.ts`
  and `systems/lifetime.ts`).
- Docs update: `packages/ecs/docs/README.md` module list, and add a
  short section in `extending-the-engine.md` using lifetime as a
  worked Path-B example.
- Mark roadmap's flagged lifetime gap as shipped.

**Out:**

- No auto-despawn on `ComponentStore<TPos>.onDelete` — keep the engine
  spatial-index decoupled from lifetime.
- No "pauseable lifetime" (consumer can control `dtMs` = 0 on pause).
- No elapsed-time tracking (only countdown).
- No event emission on expiry — `world.lifecycle.on('EntityDestroyed')`
  already covers that.

## API (minimal surface)

```ts
export interface Lifetime { remainingMs: number }

export const LifetimeDef: ComponentDef<Lifetime>;

export interface LifetimeTickCtx { dtMs: number; world: EcsWorld }

export interface LifetimeSystemOptions<TCtx extends LifetimeTickCtx> {
  name?: string;       // default 'lifetime'
  runAfter?: string[]; // optional scheduler hints
  onExpire?: (ctx: TCtx, id: EntityId) => void; // default: queueDestroy
}

export function makeLifetimeSystem<TCtx extends LifetimeTickCtx>(
  options?: LifetimeSystemOptions<TCtx>,
): SchedulableSystem<TCtx>;
```

Import: `import { LifetimeDef, makeLifetimeSystem } from '@pierre/ecs/modules/lifetime'`.

## Tasks

- [x] Write `lifetime.ts` + `index.ts`.
- [x] Write `lifetime.test.ts`:
  - countdown decrements by `dtMs`
  - entity queued for destroy when `remainingMs <= 0`
  - `onExpire` override replaces default destroy behavior
  - custom `name` / `runAfter` propagate
  - component with exactly zero `remainingMs` expires this tick
  - non-expired entities survive across multiple ticks
- [x] Migrate asteroids:
  - delete `src/components/lifetime.ts`
  - delete `src/systems/lifetime.ts`
  - update `src/components/index.ts` barrel
  - update `src/systems/index.ts` barrel
  - update `src/main.ts` to construct system via factory with `onExpire: despawn`
  - update `src/game.ts` import of `LifetimeDef`
- [x] Tests: `npm test` (engine + roguelike), asteroids/snake/platformer builds.
- [x] Lint: `npm run lint`.
- [x] Docs:
  - add lifetime row to `packages/ecs/docs/README.md` module list
  - add a short "Path-B worked example" section in `extending-the-engine.md`
  - tick roadmap `LifetimeDef` row in Asteroids postmortem status table
- [x] Peer review (subagent, no askQuestions, no edits).
- [x] Fix findings, re-review until LGTM.
- [x] Tick this plan's checkboxes; move file to `docs/plans/done/` as
      part of the final commit.

## Commit plan

One commit, subject: `feat(ecs): lifetime module (Path-B promotion)`.
Body explains the canon justification and links to this plan.

## Canon references (for commit body)

- Unreal Engine: `AActor::SetLifeSpan` / `LifeSpan` property.
- Unity: `UnityEngine.Object.Destroy(Object, float)`.
- Gregory, *Game Engine Architecture* (3rd ed.), §12.5.
