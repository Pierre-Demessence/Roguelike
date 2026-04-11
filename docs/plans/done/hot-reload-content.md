---
post_title: Hot-Reload for Content Plan
author1: pierre
post_slug: hot-reload-content
microsoft_alias: n/a
featured_image: n/a
categories: []
tags: [content, hmr, vite, dx]
ai_note: AI-assisted
summary: Vite HMR wiring for content templates so enemy/item/player stats can be
  tuned without full page refresh.
post_date: 2025-07-14
---

## Hot-Reload for Content (Roadmap 4.3)

Enable Vite HMR on content files so template changes take effect
on the **next spawn** without a browser refresh.

### Problem

Changing enemy/item/player templates in `src/content/*.ts` requires a full
page refresh. Every tweak to stats, glyphs, or colors loses the current game
state, slowing content iteration.

### Current state

- `ENEMY_TEMPLATES`, `ITEM_TEMPLATES`, `PLAYER_TEMPLATE` are `const` arrays/objects
  exported from `src/content/{enemies,items,player}.ts`.
- Consumers (`game.ts`, `entity.ts`) import these constants directly.
- Derived arrays (`EQUIPMENT_TEMPLATES`) and lookup functions (`getItemTemplate`)
  live in `items.ts`.
- No barrel export (`src/content/index.ts` does not exist).

### Design

**Core idea:** insert a mutable content registry between the content definitions
and their consumers. On HMR, content files re-register their templates into
the registry; consumers always read from the registry.

**New file: `src/content/registry.ts` (~20 lines)**

```ts
import type { EntityTemplate } from '@/ecs/template';

let enemyTemplates: EntityTemplate[] = [];
let itemTemplates: EntityTemplate[] = [];
let playerTemplate: EntityTemplate | null = null;

export const content = {
  get enemies() { return enemyTemplates; },
  get equipment() { return itemTemplates.filter(t => t.components?.equippables); },
  get items() { return itemTemplates; },
  get player() { return playerTemplate!; },

  registerEnemies(t: EntityTemplate[]) { enemyTemplates = t; },
  registerItems(t: EntityTemplate[]) { itemTemplates = t; },
  registerPlayer(t: EntityTemplate) { playerTemplate = t; },
};
```

Getters ensure consumers always see the latest registered templates.
`equipment` is derived on access (cheap — small array, infrequent calls).

**HMR handlers (~5 lines per content file)**

Each content file calls `content.registerX(...)` at module level (first load),
then adds `import.meta.hot?.accept()` for self-accepting HMR (Vite re-executes
the module, which re-runs the registration call).

Example in `enemies.ts`:

```ts
import { content } from './registry';

export const ENEMY_TEMPLATES = [ ... ];
content.registerEnemies(ENEMY_TEMPLATES);

if (import.meta.hot) {
  import.meta.hot.accept();
}
```

**Consumer updates**

| File | Current import | New import |
|---|---|---|
| `game.ts` | `ENEMY_TEMPLATES` from `@/content/enemies` | `content` from `@/content/registry` |
| `game.ts` | `EQUIPMENT_TEMPLATES, getItemTemplate` from `@/content/items` | `content` from `@/content/registry` |
| `entity.ts` | `PLAYER_TEMPLATE` from `@/content/player` | `content` from `@/content/registry` |

Consumer code changes are minimal — replace `ENEMY_TEMPLATES` with
`content.enemies`, `EQUIPMENT_TEMPLATES` with `content.equipment`,
`getItemTemplate(id)` with `content.items.find(t => t.name === id)`,
`PLAYER_TEMPLATE` with `content.player`.

**Existing entities keep old stats.** Only new spawns use updated templates.
This is inherent — `world.spawn()` copies component data from the template
into stores at spawn time.

### What doesn't change

- `builders.ts` — pure builder functions, not content data. No HMR needed.
- `world.spawn()` — already generic, template-agnostic.
- Test files — tests import templates directly (OK, tests don't use HMR).

### Checklist

- [x] Create `src/content/registry.ts`
- [x] Add HMR handlers + registration to `enemies.ts`, `items.ts`, `player.ts`
- [x] Update `game.ts` to import from registry
- [x] Update `entity.ts` to import from registry
- [x] Update `docs/architecture-roadmap.md` — mark 4.3 done
- [x] Run lint + tests + build
