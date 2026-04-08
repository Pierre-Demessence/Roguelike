# Codebase

## Structure

```
src/
  types.ts          — Shared types, interfaces, constants
  main.ts           — Entry point, canvas setup
  engine.ts         — Game engine, turn loop, state management
  game-map.ts       — Map data structure + dungeon generation
  fov.ts            — Recursive shadowcasting FOV
  entity.ts         — Entity creation helpers
  data.ts           — Monster and item templates
  input.ts          — Keyboard → action mapping
  combat.ts         — Melee attack resolution
  ai.ts             — Monster AI (chase behavior)
  renderer.ts       — ASCII canvas renderer
  message-log.ts    — Message log with color and stacking
  style.css         — Minimal page styling
```

## Conventions

- `as const` objects instead of enums (required by `erasableSyntaxOnly`)
- Flat file structure — no nested folders for the prototype
- Entities are plain objects conforming to the `Entity` interface
- Turn-based loop: player action → enemy turns → FOV update → render
