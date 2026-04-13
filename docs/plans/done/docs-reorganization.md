# Docs Reorganization

Restructure `/docs/` so almost nothing lives at root except `INDEX.md`.
Separate game design from technical documentation. Group roadmap/brainstorm.

## Target Structure

```
docs/
  INDEX.md                          # Updated TOC (only file at root)

  technical/                        # Code structure & engine docs
    architecture.md                 # Slimmed: World, stores, systems, rendering, UI — code only
    codebase.md                     # Directory tree + conventions (as-is)
    save-load.md                    # Persistence system (as-is)
    tech-stack.md                   # Languages, runtimes, versions (as-is)
    features.md                     # Implemented feature list (as-is)
    ecs/                            # ECS engine docs (as-is, already clean)
      README.md
      component-store.md
      event-bus.md
      query.md
      scheduler.md
      spatial-index.md
      template.md

  design/                           # Game design & mechanics
    combat-attribute-system.md      # Already here
    race-class.md                   # NEW — extracted from architecture.md §Race/Class System
    material-system.md              # NEW — extracted from architecture.md §Material × Base Type System
    research/                       # Reference studies (moved from docs/research/)
      combat-system-comparison.md

  roadmap/                          # Future planning & brainstorm
    architecture-roadmap.md         # Technical engine roadmap (as-is)
    IDEA-BOX.md                     # Strikethrough implemented items (no deletions)

  agent/                            # Agent operational doc (unchanged)
    README.md

  plans/                            # Feature plans (unchanged lifecycle)
    done/
```

## What Changes

### Moves (file → new location)

| Current Path | New Path |
|---|---|
| `docs/tech-stack.md` | `docs/technical/tech-stack.md` |
| `docs/codebase.md` | `docs/technical/codebase.md` |
| `docs/save-load.md` | `docs/technical/save-load.md` |
| `docs/features.md` | `docs/technical/features.md` |
| `docs/architecture.md` | `docs/technical/architecture.md` (after extraction) |
| `docs/ecs/` (entire folder) | `docs/technical/ecs/` |
| `docs/architecture-roadmap.md` | `docs/roadmap/architecture-roadmap.md` |
| `docs/IDEA-BOX.md` | `docs/roadmap/IDEA-BOX.md` (after strikethrough pass) |
| `docs/research/` (entire folder) | `docs/design/research/` |

### New Files (extracted from architecture.md)

| New File | Source Section(s) in architecture.md |
|---|---|
| `docs/design/race-class.md` | "Race/Class System" paragraph under Entity Factories |
| `docs/design/material-system.md` | "Material × Base Type System" section (stat computation, compatibility, item generation) |

### Edits

| File | Change |
|---|---|
| `docs/technical/architecture.md` | Remove extracted sections; replace with short cross-references to `design/` docs |
| `docs/roadmap/IDEA-BOX.md` | Strikethrough newly-implemented items that aren't already struck (cross-check with features.md) |
| `docs/INDEX.md` | Full rewrite to reflect new folder structure |
| `docs/agent/README.md` | Update any doc path references |

### IDEA-BOX Strikethrough Pass

Cross-reference features.md against IDEA-BOX. Items already struck: Main menu, Pause menu, DnD inventory, Equipment slots, Death screen, Combat log panel, Click-to-move, Tile hover, Settings, Save/load, Save slots, Spatial index, Query DSL, Component validation.

Items that ARE implemented (per features.md) but NOT yet struck in IDEA-BOX:

- **Race & Class system** — implemented ✅, still bold in IDEA-BOX
- **Expanded attributes** — implemented ✅ (8-stat system in features.md), still bold in IDEA-BOX
- **Material × Base Type system** — implemented ✅, still bold in IDEA-BOX
- **Testing utilities** — IDEA-BOX row exists, features.md says ✅; needs check
- **Hot reload for content** — architecture-roadmap says ✅ DONE; needs check in IDEA-BOX

## Checklist

- [x] Create `docs/technical/` folder, move tech-stack, codebase, save-load, features
- [x] Move `docs/ecs/` to `docs/technical/ecs/`
- [x] Extract race-class content → `docs/design/race-class.md`
- [x] Extract material system content → `docs/design/material-system.md`
- [x] Slim `architecture.md` (remove extracted sections, add cross-refs), move to `docs/technical/architecture.md`
- [x] Create `docs/roadmap/`, move architecture-roadmap.md and IDEA-BOX.md
- [x] Strikethrough pass on IDEA-BOX.md (no deletions)
- [x] Rewrite `docs/INDEX.md` with new structure
- [x] Update `docs/agent/README.md` path references
- [x] Update any cross-references inside moved docs (relative links)
- [x] Verify no broken links across all docs
- [x] Split `combat-attribute-system.md` into `design/combat/` (README, attributes, combat-formulas, decisions)
- [x] Move combat interfaces to `technical/architecture.md`
- [x] Update INDEX.md and cross-refs for combat split
- [x] Remove "(confirmed)" markers from combat docs (attributes, combat-formulas, decisions)
- [x] Split `architecture.md` into overview + world.md, systems.md, rendering.md
- [x] Update INDEX.md for architecture split
