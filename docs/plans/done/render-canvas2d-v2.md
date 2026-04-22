# `modules/render-canvas2d` V2

Grow the default Canvas 2D renderer from `rect + circle` flat fills
into a canon-grade 2D primitive set: polygon, text, anchor, and the
universal-canon transform components (rotation, scale, opacity,
z-order). Scope is driven by **Path-C: universal canon** promotion
— features present in essentially every major 2D engine ship even
when there's no internal consumer yet. See
[../../packages/ecs/docs/extending-the-engine.md](../../packages/ecs/docs/extending-the-engine.md).

Companion to
[../roadmap/ecs-module-backlog.md](../roadmap/ecs-module-backlog.md)
(`RenderableDef extensions` entry) and
[done/ecs-2d-engine-modules.md](done/ecs-2d-engine-modules.md)
(V1 ship).

## Context

V1 shipped with `Renderable = rect | circle` + `fill/stroke/lineWidth`.
Intentionally minimal per rule-of-three. Audit 2026-04-22:

- **Asteroids**: circles for rocks/bullets via module. Ship is
  bespoke — rotated polyline outline + conditional thrust flame.
  Needs a **polygon primitive** and renderer rotation support.
- **Platformer**: rects for platforms/player via module. Coins are
  bespoke — circle needs center-anchor but physics uses top-left
  AABB. Needs an **anchor** field.
- **Snake**: doesn't use module. `PositionDef` holds cell coords;
  render multiplies by `CELL`. Clean migration requires a
  renderer-level coord transform (game-space → screen-space) —
  which is exactly the deferred `modules/camera` V2 zoom/scale
  feature. Without it, migration is either a big in-example
  refactor (drop `enableSpatial`, replace with explicit
  `HashGrid2D`, add `cellFromPixel` conversion at every query
  site) or a conceptually-wrong `ScaleDef { x: CELL, y: CELL }`
  hack. Deferred to land with camera V2.
- **Roguelike**: doesn't use module and won't in this round.
  ~70% of its renderers is structurally app-level: custom
  sprite-atlas pipeline (`sprite-pack.json` + `spriteKey`/
  `materialId` composite resolution), memory-fade 2-pass
  compositing (game-specific fog of war), and narrative-tile
  `GameMap` (distinct from `modules/tilemap`'s authored grid
  concept). V2's new `RenderOrderDef`/`OpacityDef`/`ScaleDef`
  *could* back a future simplified internal composite, but it's
  not a forced migration path — the roguelike's renderers are
  app-level for structural reasons.

## Promotion justification

| Feature | Path | Rationale |
|---|---|---|
| `polygon` variant (with `closed: boolean`) | **C** | Canon in Canvas2D native (path ops), SVG (`<polygon>`/`<polyline>`), Pixi (`Graphics.drawPolygon`), Phaser (`Polygon`), Bevy (`Path`). Consumer-in-hand: asteroids ship. |
| `text` variant | **C** | Canon in Pixi (`Text`), Phaser (`Text`), Unity (`TextMeshPro`/`Text`), Bevy (`Text`), LÖVE (`love.graphics.print`), Canvas2D native (`fillText`). |
| `anchor` on `rect` | **C** | Canon in Pixi (`Sprite.anchor`), Phaser (`setOrigin`), Bevy (`Anchor`), Godot (`offset`). Consumer: platformer coin. |
| Renderer reads `RotationDef` | **C** | Canon universal (Pixi `rotation`, Unity `transform.eulerAngles`, Bevy `Transform`). `RotationDef` already exists in `modules/transform`. |
| `ScaleDef` (sibling component) | **C** | Canon universal (Pixi `Sprite.scale`, Unity `transform.localScale`, Bevy `Transform.scale`). |
| `OpacityDef` | **C** | Canon universal (Pixi `alpha`, Phaser `alpha`, Unity `CanvasGroup.alpha`, Bevy `Visibility`, CSS `opacity`). |
| `RenderOrderDef` | **C** | Canon universal (Pixi `zIndex`, Phaser `depth`, Unity sorting order, Bevy `ZIndex`). |
| `blendMode` on renderable | **C** | Canon in Pixi (`blendMode`), Phaser (`setBlendMode`), Canvas2D native (`globalCompositeOperation`). Unity/Bevy use shader-based but the Pixi/Phaser/Canvas2D shape is unanimous; ship as a thin string-typed passthrough to `globalCompositeOperation`. |

Deferred — canon but structurally incomplete:

- **`sprite` / image variant** — canon universal, but useful only
  with `modules/asset-loader`. Shipping a variant that takes a
  pre-loaded `HTMLImageElement` is half the job and pushes loading
  burden back to the consumer. Land with `asset-loader`.
- **`tilemap` / grid variant** — canon in Pixi (tilemap plugin),
  Phaser (`Tilemap`), Unity (`Tilemap`). Benefits from Tiled import
  which is `modules/asset-loader` territory. Land together.

## Scope

In scope:

- New `polygon` variant on `Renderable` with `closed: boolean`.
- New `text` variant on `Renderable`.
- New `anchor` field on `rect` variant (default `'top-left'`,
  preserving V1 behavior).
- New `blendMode?` field on every variant (passthrough to
  `ctx2d.globalCompositeOperation`).
- `Canvas2DRenderer` reads `RotationDef` from `modules/transform`
  optionally; rotates around the anchor.
- New `ScaleDef` in `modules/transform` (scale is geometric,
  sibling to position/rotation).
- New `OpacityDef` in `modules/render-canvas2d`; renderer applies
  via `globalAlpha`.
- New `RenderOrderDef` in `modules/render-canvas2d`; renderer
  iterates in sorted order, ties break on store-insertion order.
- Migrate asteroids ship → `polygon` + `RotationDef`.
- Migrate platformer coin → `circle` with `anchor: 'top-left'`
  (PositionDef stays at the AABB top-left; the renderer draws
  the circle with its bounding box top-left at that position).
  Preserves the AABB-based pickup collision byte-identically.

Out of scope:

- `sprite` / image variant — lands with `modules/asset-loader`.
- `tilemap` / grid variant — lands with `modules/asset-loader`.
- Filters / shaders / post-processing — not universally canon.
- Roguelike rendering migration — app-level for structural reasons.
- Snake migration — requires `modules/camera` V2 zoom/scale to
  map game-space (cells) → screen-space (pixels) cleanly. Deferred.

## Design decisions

### Transforms: hybrid (anchor on variant, rotation/scale/opacity/order as sibling components)

**Decision.** `anchor` lives on the `Renderable` variant as a
geometry property. `RotationDef` / `ScaleDef` / `OpacityDef`
/ `RenderOrderDef` are separate components the renderer reads
optionally.

**Rationale.**

- `anchor` is intrinsic geometry: a circle "anchored at top-left"
  is a different shape than one at center. Same category as
  `radius`. Matches Pixi `Sprite.anchor`.
- Rotation/scale/opacity/z-order are extrinsic overlays. Matches
  Bevy `Transform` + `Visibility` + `ZIndex`, Unity's component
  split, Pixi's DisplayObject properties.
- Pay-for-what-you-use: entities without these components pay
  nothing.
- Animation / tween systems can target a single axis without
  cloning the whole `Renderable` value.

**`ScaleDef` placement.** Lives in `modules/transform` next
to `PositionDef`/`RotationDef`. Scale is a geometric transform —
future physics, AI-vision, or non-render systems could read it.

**Rejected alternative.** Flattening all fields onto `Renderable`
bloats the hot-path value, complicates partial updates, and
collides with `RotationDef` which already exists in transform.

### Polygon: unified variant with `closed: boolean`

**Decision.** `{ kind: 'polygon', points, closed, fill?, stroke?,
lineWidth? }`.

**Rationale.** Canvas2D treats polygon/polyline as one path modulo
`closePath`. Asteroids uses both shapes (ship outline closed, thrust
flame open) in the same file — splitting the variant doubles the
surface for a boolean's worth of difference.

**Edge case.** `fill` with `closed: false` rejected at deserialize
(Canvas2D's auto-close is a silent footgun).

### Text primitive: minimal

**Decision.** `{ kind: 'text', text, font, align?, baseline?,
fill?, stroke?, lineWidth? }`.

**Rationale.** Matches the minimum every engine ships: string,
font, alignment, fill. No layout / word-wrap / multi-line — those
are separate primitives (Pixi `BitmapText`, Unity `TextMeshPro`).

### Anchor: per-variant handling

**Decision.** `anchor` appears on `rect` **and** `circle` variants;
`polygon` and `text` do not expose anchor (their geometry is
local-space-relative to position, see below).

| Variant | anchor values | default | offset applied |
|---|---|---|---|
| `rect` | `'top-left' \| 'center'` | `'top-left'` (V1 behavior) | `center` shifts draw origin by `(-w/2, -h/2)` |
| `circle` | `'top-left' \| 'center'` | `'center'` (V1 behavior) | `top-left` shifts draw origin by `(+radius, +radius)` |
| `polygon` | — | — | position is `(0,0)` in polygon-local space; points define the shape |
| `text` | — (use `align` + `baseline`) | `align: 'left'`, `baseline: 'alphabetic'` (Canvas2D defaults) | per Canvas2D text alignment |

**Rotation / scale pivot** is always at the logical anchor point
(after offset). For `rect anchor:'center'` and `circle
anchor:'center'`, that's the geometric center. For `rect
anchor:'top-left'` and `circle anchor:'top-left'`, that's the
bounding-box top-left. For `polygon`, the pivot is `PositionDef`
(polygon points rotate around position in local space).

**V1 consumers render byte-identically.** Existing rects default to
top-left, existing circles default to center, no transform
components are required.

## Task plan

### Phase 1 — `ScaleDef` in `modules/transform`

- [x] `packages/ecs/src/modules/transform/scale.ts`:
  - `interface Scale { x: number; y: number }`, `ScaleDef`
    via `simpleComponent`.
- [x] Export from transform `index.ts`.
- [x] Update `packages/ecs/src/modules/transform/README.md` to
  document the new component alongside `PositionDef` and
  `RotationDef`.
- [x] Unit tests in existing transform test file.

### Phase 2 — Engine: `polygon` + `text` + `anchor` + `blendMode`

- [x] Extend `Renderable` union in `render-canvas2d/renderable.ts`:
  - `polygon` variant (`points`, `closed`, stroke/fill/lineWidth;
    validator rejects `fill` when `closed === false` with error
    message like: "Cannot apply `fill` to an open polygon;
    Canvas2D auto-closes for fill. Use `closed: true` or remove
    `fill`.").
  - `text` variant (`text`, `font`, optional `align`, `baseline`,
    fill/stroke/lineWidth).
  - `anchor?: 'top-left' | 'center'` on `rect` (default
    `'top-left'`) and on `circle` (default `'center'`).
  - `blendMode?: GlobalCompositeOperation` on all variants.
- [x] Update serialize/deserialize. Ensure defaults are applied so
  existing serialized V1 payloads deserialize unchanged.
- [x] Unit tests: polygon open/closed, `fill + open` rejected with
  error message; text rendering; rect anchor offset (top-left vs
  center); circle anchor offset (top-left vs center); blendMode
  apply/restore; V1 serialized payload round-trips.

### Phase 3 — Engine: transform component reads + OpacityDef + RenderOrderDef

- [x] `OpacityDef` in `render-canvas2d/opacity.ts`
  (`value` ∈ [0, 1]).
- [x] `RenderOrderDef` in `render-canvas2d/render-order.ts`
  (`value: number`).
- [x] Export both from module index.
- [x] `Canvas2DRenderer.render` refactor:
  - Collect entities (pos + renderable + optional rotation + scale
    - opacity + renderOrder).
  - Stable-sort by renderOrder (default 0). No sort call when no
    entity has `RenderOrderDef` (short-circuit to V1 iteration
    order).
  - Per entity, compute the anchor offset for the variant (see the
    "Anchor: per-variant handling" table), then: save → translate
    to `(pos + anchorOffset)` → rotate → scale → translate back by
    `-anchorOffset` → apply `globalAlpha` → apply
    `globalCompositeOperation` → draw at (pos + anchorOffset) →
    restore.
  - Optional store lookups (`store?.get(id)` pattern) so
    registering the optional components is genuinely opt-in; when
    a store isn't registered, the renderer skips the whole axis.
  - V1 (no transform components registered, no renderOrder on any
    entity) produces byte-identical output to V1's draw loop.
- [x] Unit tests:
  - Sort order correct; ties preserve insertion order.
  - Opacity applies and restores.
  - Scale around anchor; V1-without-components unchanged.
  - Rotation + scale + opacity + order compose correctly.
  - Renderer works when optional components aren't registered.

### Phase 4 — Module docs

- [x] Update `render-canvas2d/README.md`: polygon, text, anchor,
  blendMode, transform reads, canon citations, V1-preserved note.
- [x] Verify `packages/ecs/README.md` module table.

### Phase 5 — Migrate asteroids ship

- [x] Update `makeWorld()` in asteroids to register
  `RenderOrderDef` (ship should draw over rocks) and verify
  `RotationDef` is already registered.
- [x] Replace bespoke `drawShip` with `RenderableDef`:
  - Ship outline: polygon, points `[{x: r, y: 0}, {x: -r*0.7, y: r*0.7},
    {x: -r*0.4, y: 0}, {x: -r*0.7, y: -r*0.7}]`, `closed: true`,
    stroke `#8cf`, `lineWidth: 2`. Points are in ship-local space;
    renderer rotates around position via `RotationDef`.
  - `RenderOrderDef { value: 10 }` on the ship so it draws over rocks
    (default 0).
- [x] Thrust flame lifecycle (revised post-review to showcase
  `OpacityDef`):
  - Persistent entity created once alongside the ship in `spawnShip`
    and tagged with `ThrustFlameTag`. Starts with
    `OpacityDef { value: 0 }`; the renderer skips invisible entities
    visually while keeping the entity alive. No edge-triggered
    create/destroy — no `thrustFlameId` pointer on `GameState`.
  - Flame has its own `PositionDef` + `RotationDef` + `RenderableDef`
    (polygon, `closed: false`, stroke `#fa4`, points in
    ship-local space: `[{x: -r*0.4, y: r*0.35}, {x: -r*1.1, y: 0},
    {x: -r*0.4, y: -r*0.35}]`) + `RenderOrderDef { value: 9 }` (under
    the ship) + `OpacityDef { value: 0 }`.
  - `thrustFlameSystem` (runs after ship movement, before render)
    iterates `ThrustFlameTag` entities, syncs each flame's
    position/rotation to the ship, and sets
    `opacity.value = (!ctx.dead && ctx.input.isDown('thrust')) ? 1 : 0`.
- [x] Remove bespoke `drawShip` from `render.ts`.
- [x] Manual run: ship + thrust flame visually identical to V1.

### Phase 6 — Migrate platformer coin

- [x] **Keep** coin's `PositionDef` at the AABB top-left (pickup
  collision in `systems/pickup.ts` uses `aabbVsAabb` with
  `{x: pos, w, h}` — must stay top-left-anchored to avoid
  breaking pickup byte-identically).
- [x] Update `spawnCoin` in `game.ts` to set `RenderableDef`:
  `{ kind: 'circle', radius: COIN_W / 2, anchor: 'top-left',
  fill: '#f4c542' }`. The renderer draws the circle with its
  bounding-box top-left at `PositionDef` — identical visual
  result to the bespoke `ctx2d.arc(pos.x + w/2, pos.y + h/2,
  w/2, ...)` call.
- [x] Remove bespoke `drawCoins` from `render.ts`.
- [x] No changes to `ShapeAabbDef` or `pickupSystem` required.
- [x] Manual run: coins visually identical, pickup triggers
  byte-identically.

### Phase 7 — Backlog + roadmap updates

- [x] Update
  [../roadmap/ecs-module-backlog.md](../roadmap/ecs-module-backlog.md):
  - `RenderableDef extensions — deferred` → split into V2-shipped
    list (polygon, text, anchor, blendMode, rotation-read, scale,
    opacity, renderOrder) and V3-deferred (sprite/tilemap variants
    — land with `modules/asset-loader`; filters/shaders — Path-A
    only).
  - Add new entry: **Snake ↔ modules/render-canvas2d migration**,
    deferred pending `modules/camera` V2 zoom/scale. Document the
    game-space → screen-space transform requirement.
  - Update `modules/camera` V2 entry promotion triggers to include
    "snake migration to Canvas2DRenderer" as one unblock signal.
  - Promotion paths per feature (Path-C).
- [x] Verify `general-purpose-ecs-roadmap.md` M-series render entry
  is consistent.

### Phase 8 — Final checks

- [x] `npm run test` (all packages + examples).
- [x] `npm run typecheck` / `npm run lint`.
- [x] Manual smoke: asteroids (ship + thrust flame data-driven),
  platformer (coin data-driven, pickup works), snake (unchanged
  — deferred), roguelike (unchanged).
- [x] Peer review via `runSubagent`. LGTM criteria:
  - V1 byte-identical rendering verified for all pre-existing
    `RenderableDef` consumers (rocks, bullets, platforms, player).
  - Asteroids ship + thrust flame visually match V1.
  - Platformer coins + pickup timing match V1.
  - All unit tests pass including the new anchor/rotation/scale/
    opacity/renderOrder tests.
  - No console errors in any example.
  - Module zero-dep invariant holds (only PositionDef required).
- [x] Stage plan file as move to `docs/plans/done/` in the final
  commit.

## Invariants

- V1 consumers (rocks, bullets, platforms, player) render
  **byte-identically** post-migration.
- Module zero-dep from a registration perspective: only
  `RenderableDef` + `PositionDef` required. All transform components
  (`RotationDef`, `ScaleDef`, `OpacityDef`, `RenderOrderDef`)
  are opt-in.
- `RenderableDef.requires` stays `['position']`.

## Rollout note

After this round, asteroids and platformer fully consume the module
(including asteroids' previously-bespoke ship rendering). Snake
defers until `modules/camera` V2 lands the game-space → screen-space
transform. Roguelike renderers remain app-level by design (custom
atlas pipeline + game-specific fog composite). V2's primitives are
available if a simplified internal composite is ever wanted — no
migration planned or needed.
