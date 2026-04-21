# AGENTS.md

Project-specific overrides for AI coding agents working in this repo.
Supplements the global instructions in `~/.copilot/instructions/`.

## Project maturity: pre-1.0, no external consumers

This repo has no shipped clients, no frozen save format
(`SAVE_VERSION = 0` in `src/persistence/save-load.ts` — the comment in
`src/persistence/migrations.ts` explicitly says "Old saves can break
freely"), no public API to preserve. The engine package (`@pierre/ecs`
under `packages/ecs/`) is also pre-1.0 with no external consumers.

**Override the conservative defaults from `taming-copilot.instructions.md`
("Surgical Code Modification", "Preserve Existing Code", "Minimal
Necessary Changes", "Integrate, Don't Replace"):**

- When migrating a symbol to a new location, **delete** the old file
  in the same change. Never leave a single-symbol re-export shim "for
  stable import paths".
- When renaming, rename everywhere in one pass. No parallel old/new
  names, no deprecation periods, no `@deprecated` JSDoc.
- Breaking the save format is fine. Bumping `SAVE_VERSION` is optional
  pre-v1; just make sure tests pass.
- Aggregating barrels (e.g. `src/components/index.ts`,
  `packages/ecs/src/index.ts`) that re-export from many sibling files
  are NOT relays — keep them. The rule above only applies to
  single-symbol passthrough files.

The cost-benefit of "minimum diff" is calibrated for production:
review burden, frozen wire formats, bisect history. None of that
applies here. The cheap window to do an aggressive clean rename is
*now*, while no one depends on the import paths or save format. Once
shipped, the same cleanup costs months of deprecation cycles.

When this changes (real consumers, frozen API, public release), update
this file and revert to the conservative defaults.

## See also

- `docs/agent/README.md` — scripts, key paths, invariants (read on demand)
- `docs/INDEX.md` — full docs map
- `~/.copilot/instructions/taming-copilot.instructions.md` — defaults this file overrides
- `~/.copilot/instructions/pierre-workflow.instructions.md` — workflow rules (still apply)
