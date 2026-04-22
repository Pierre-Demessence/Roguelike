# Prototype Rung 4 — Top-Down Shooter (twin-stick arena)

Follows [prototype-games-roadmap.md](../roadmap/prototype-games-roadmap.md).
Lives at `packages/ecs/examples/top-down-shooter/`. Rule R1: engine stays
byte-identical — no `@pierre/ecs` edits in this plan.

## Assumptions this rung breaks vs prior rungs

- **Continuous mouse-aim input.** Roguelike uses discrete clicks;
  Asteroids/Snake/Platformer only use keyboard. This is the first
  consumer needing continuous pointer *position* (not just
  down/up events mapped to actions). The input module has no pointer
  provider today; this prototype will read `mousemove` in `main.ts`
  directly and store aim-target in game state, producing honest
  postmortem evidence for whether `@pierre/ecs/modules/input` needs
  an axis/pointer API.
- **Scale.** Hundreds of simultaneous bullets + dozens of enemies.
  First real perf stress on `HashGrid2D` broadphase and `TriggerSystem`.

## Scope (one screen, one mechanic — R3)

- 800×600 bounded arena (clamp boundary, no wrap).
- Player at centre on reset: WASD to move, mouse to aim, LMB to fire
  (auto-fire while held, cooldown-gated), R to restart after death.
- Enemies spawn from the arena edges at an accelerating rate; steer
  straight toward the player at constant speed; kill the player on
  contact.
- Bullets are short-lived kinematic projectiles; despawn on enemy hit
  or lifetime expiry.
- Score increments per enemy killed; HUD shows score + FPS + live
  entity count.
- Game-over overlay on death; press R to reset.

## Engine modules exercised

- `tick` — `FixedIntervalTickSource` for logic (60 Hz), `AnimationFrameTickSource` for render.
- `input` — `KeyboardProvider` + `createInput` for WASD/R.
- `motion` — `makeVelocityIntegrationSystem` with clamp boundary + `onMove` grid-sync.
- `lifetime` — `makeLifetimeSystem` for bullets.
- `collision` — `makeTriggerSystem` + `circleVsCircle`.
- `spatial` — `HashGrid2D` + `cellOfPoint`.
- `render-canvas2d` — `RenderableDef`, `RenderOrderDef`, `Canvas2DRenderer`.
- `transform` — `PositionDef`, `VelocityDef`, `RotationDef`.

## Out of scope

- Gamepad support (analog-stick validation is a separate follow-up
  rung or can be a second pass).
- Powerups, weapon variety, enemy variety.
- Audio, menus, save, settings.

## Subtasks

- [x] Scaffold folder (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`) matching platformer/asteroids layout.
- [x] Components: `PlayerTag`, `EnemyTag`, `BulletTag`, local tag/def file; reuse transform/collision/lifetime/render defs.
- [x] `game.ts`: constants, `makeWorld`, spawn helpers (`spawnPlayer`, `spawnEnemy`, `spawnBullet`), `resetGame`, spawner state.
- [x] `systems/input.ts`: WASD → velocity, mouse aim → rotation, fire-held + cooldown → `spawnBullet`.
- [x] `systems/enemy-steer.ts`: each enemy sets velocity toward player.
- [x] `systems/spawner.ts`: tick accumulator → spawn enemies at random edge, rate scales with elapsed time.
- [x] `systems/collision.ts`: bullet↔enemy (despawn both, +score), enemy↔player (set dead flag).
- [x] `main.ts`: wire scheduler (`input → enemy-steer → motion → lifetime → collision → spawner`), DOM mousemove listener, LMB listener, render loop.
- [x] `render.ts`: clear bg, call `Canvas2DRenderer`, draw HUD (score, FPS, entity count), game-over overlay.
- [x] Add prototype entry to `hub/src/main.ts` examples list.
- [x] Build: `npm --workspace @pierre/ecs-example-top-down-shooter run build` passes.
- [x] Write `POSTMORTEM.md` — mouse-aim gap in input module, perf at scale, steering feel, any engine friction.
- [x] Roadmap convention: rung status is not tracked in `prototype-games-roadmap.md` itself; the `POSTMORTEM.md` file serves as the landing record, matching rungs 1–3.
- [x] `docs/INDEX.md` already links the roadmap; prototypes are not individually indexed.
- [x] Move plan to `docs/plans/done/` in the same commit as the prototype landing.

## Validation

- `npm run build` at repo root passes (example included via workspace).
- Hub loads the prototype, player moves/shoots, enemies spawn and chase,
  death triggers overlay, R restarts.
- Entity count exceeds 200 live bullets+enemies sustained without frame
  drops on a recent desktop (informal — postmortem records observation).
