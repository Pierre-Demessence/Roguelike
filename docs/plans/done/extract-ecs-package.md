# Plan: Extract `@pierre/ecs` to standalone sibling repo

Repo location: `s:\Dev\Web\Games\Entity-Cornponent-System-Engine` (already cloned, sibling of Roguelike).
Consumed via `file:../Entity-Cornponent-System-Engine` so edits in the engine repo are picked up live (its `exports` field already points at `.ts` sources).

## Subtasks

- [x] Add minimal vitest scripts + devDeps to engine repo so its 41 tests run there.
- [x] Roguelike `package.json`: remove `workspaces`, add `"@pierre/ecs": "file:../Entity-Cornponent-System-Engine"`.
- [x] Roguelike `tsconfig.json`: remove `@pierre/ecs*` paths and `packages/ecs/src` include.
- [x] Roguelike `vite.config.ts`: remove three `@pierre/ecs*` alias entries.
- [x] Roguelike `vitest.config.ts`: remove ecs aliases + ecs include/coverage globs.
- [x] Roguelike `eslint.config.ts`: remove engine-purity block (engine is now its own repo).
- [x] `git rm -r packages/ecs`.
- [x] `npm install` (creates symlink to sibling).
- [x] Validate: `npm run lint`, `npm run build`, `npm test`.

## Notes

- Engine repo's `package.json` already has correct `exports` mapping pointing at `src/*.ts` — no build step needed for dev.
- After extraction, future engine work happens directly in the sibling repo. No more `git subtree push` from Roguelike.
- README should note the sibling-folder requirement for fresh clones.
