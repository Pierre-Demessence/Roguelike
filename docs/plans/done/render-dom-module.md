# Render DOM Module Plan

## Goal

Extract a minimal DOM rendering sibling to canvas rendering under
`@pierre/ecs/modules/render-dom` so DOM-heavy consumers can reuse node lifecycle,
ordering, and reconciliation primitives.

## Scope

- V1 engine module only: core DOM renderer primitives and tests.
- Integrate the module in a small, non-invasive way to prove viability.
- Update roadmap/docs status for shipped V1 and deferred V2 work.

## V1 API Contract

```ts
interface DomRenderContext {
	root: HTMLElement;
	world: EcsWorld;
}

interface DomRenderable {
	tag?: string;
	className?: string;
	text?: string;
	attributes?: Record<string, string>;
	dataset?: Record<string, string>;
	style?: Record<string, string>;
	hidden?: boolean;
}

const DomRenderableDef: ComponentDef<DomRenderable>;

class DomRenderer implements Renderer<DomRenderContext> {
	render(ctx: DomRenderContext): void;
}
```

Behavior contract:

1. Stable `data-entity-id` mapping per entity node.
2. Orphan cleanup when entities disappear or lose required components.
3. Optional ordering via `RenderOrderDef`; otherwise stable component iteration order.
4. No HTML injection support in V1 (`text` only, no `innerHTML` API).

## Checklist

- [x] Define V1 API contract in this plan.
- [x] Implement `packages/ecs/src/modules/render-dom` with `DomRenderer` and `DomRenderableDef`.
- [x] Add unit tests for node creation/update/reorder/orphan cleanup.
- [x] Integrate at least one existing consumer path (or add a focused usage test) without broad UI rewrites.
- [x] Update roadmap/docs with shipped/deferred split and usage notes.
- [x] Run lint, targeted tests, full tests, and build.
- [x] Run peer review loop and address findings.
