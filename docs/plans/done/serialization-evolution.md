---
post_title: Serialization Evolution Plan
author1: pierre
post_slug: serialization-evolution
microsoft_alias: n/a
featured_image: n/a
categories: []
tags: [persistence, serialization, migration, save-system]
ai_note: AI-assisted
summary: Migration registry infrastructure for save format evolution. Builds the chain runner but registers no migrations — version 0 signals dev mode.
post_date: 2025-07-14
---

## Serialization Evolution (Roadmap 2.3)

Build the migration infrastructure without creating actual migrations.
Dev saves use version `0`; production bumps to `1+`.

### Requirements

- WHEN a save blob is loaded with a version different from the current SAVE_VERSION,
  THE SYSTEM SHALL run registered migration functions in sequence to upgrade the blob.
- WHEN no migration path exists between the saved version and the current version,
  THE SYSTEM SHALL throw a descriptive error.
- WHILE in dev mode (version 0), THE SYSTEM SHALL NOT register any migrations —
  incompatible saves are simply rejected.
- THE SYSTEM SHALL use sequential integer versions (not semver) for save format versioning.

### Design

**New file:** `src/persistence/migrations.ts`

- `MigrationRegistry` class:
  - `register(fromVersion, toVersion, migrateFn)` — adds a step
  - `run(blob, savedVersion, targetVersion)` — chains steps or throws if no path
- Migration function signature: `(blob: Record<string, unknown>) => Record<string, unknown>`

**Changes to `save-load.ts`:**

- `SAVE_VERSION` changes from `2` to `0`
- `parseSaveBlob()` delegates version upgrade to `MigrationRegistry.run()`
- Drop hardcoded v1/v2 handling

### Checklist

- [x] Create `src/persistence/migrations.ts` with `MigrationRegistry`
- [x] Update `src/persistence/save-load.ts` — VERSION=0, use registry
- [x] Update `src/persistence/index.ts` exports
- [x] Write tests for `MigrationRegistry`
- [x] Update `docs/architecture-roadmap.md` — mark 2.3 approach
- [x] Run full test suite + build
