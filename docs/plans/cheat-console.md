# Plan: Cheat Console (DevTools)

## Summary

Expose a `window.cheat` namespace with developer/debug commands that can be
called directly from the browser DevTools console. This avoids building yet
another in-game panel — the Chrome console is already a perfect command
interpreter with autocomplete, history, and JS evaluation.

Since this is a single-player game, there is no reason to restrict cheats
behind a build flag. They are always available via the console.

## Requirements (EARS)

- THE SYSTEM SHALL expose a global `window.cheat` object with helper methods
  for common debug/test operations.
- WHEN a cheat method mutates game state, THE SYSTEM SHALL re-run systems so
  the change is immediately visible on screen.
- WHEN a cheat method is called outside of an active game (`state !== 'playing'`),
  THE SYSTEM SHALL log a warning and return without acting.
- THE SYSTEM SHALL log a brief confirmation message to the browser console
  after each successful cheat action.
- WHEN `window.cheat.help()` is called, THE SYSTEM SHALL print a formatted
  list of all available commands and their signatures.

## Cheat Commands (v1)

| Command | Signature | Description |
|---------|-----------|-------------|
| `help` | `help()` | Print all available commands |
| `heal` | `heal(amount?: number)` | Heal player (default: full heal) |
| `hurt` | `hurt(amount: number)` | Deal damage to player |
| `kill` | `kill()` | Kill all visible enemies |
| `god` | `god(on?: boolean)` | Toggle god mode (invulnerable) |
| `spawn` | `spawn(templateId: string, dx?: number, dy?: number)` | Spawn enemy/item near player |
| `give` | `give(itemId: string)` | Add item directly to inventory |
| `tp` | `tp(x: number, y: number)` | Teleport player to coordinates |
| `descend` | `descend()` | Go to next dungeon level |
| `reveal` | `reveal()` | Reveal entire map (remove fog) |
| `stats` | `stats(attr: string, value: number)` | Set a player attribute |
| `entities` | `entities()` | List all living entities with positions |
| `inspect` | `inspect(entityId: number)` | Print all components for an entity |

## Decisions

| Decision | Rationale |
|---------|-----------|
| Use browser DevTools console, not in-game panel | Zero UI complexity; console already has autocomplete, history, JS eval, object inspection. No panel to style, drag, or maintain. |
| Always available (no dev-mode gate) | Single-player game — no competitive integrity concern. Gating adds complexity for no benefit. |
| `window.cheat` namespace | Clean, discoverable, avoids polluting global scope. Typing `cheat.` in console triggers autocomplete. |
| Re-run systems after mutation | Ensures renderer picks up changes immediately without waiting for next player action. |
| Thin facade over engine internals | Cheat API calls engine/world methods — no duplication of game logic. |
| Guard on game state | Prevents confusing errors when calling cheats from menu/death screen. |

## Design

### Architecture

```
GameEngine
  └── exposes selected internals to CheatConsole
        └── CheatConsole (class in src/core/cheat-console.ts)
              └── mounted on window.cheat in engine constructor
```

### Implementation

- **New file: `src/core/cheat-console.ts`**
  - Class `CheatConsole` that receives a reference to `GameEngine` internals
    (world, map, playerId, log, and a `refresh` callback to re-run systems).
  - Each method validates state, performs the mutation, logs to `console.log`,
    and calls `refresh()`.

- **Modified file: `src/core/engine.ts`**
  - In constructor (or `startNewGame`), instantiate `CheatConsole` and assign
    it to `(window as any).cheat`.
  - Expose a minimal internal accessor (e.g., a getter object) so
    `CheatConsole` can read `world`, `map`, `playerId`, `state`, etc.
    without making all fields public.

### Type safety

- Declare `window.cheat` in a `src/types/global.d.ts` augmentation so
  TypeScript doesn't complain about the global assignment.

## Tasks

- [ ] Create `src/core/cheat-console.ts` with the `CheatConsole` class
- [ ] Add `window.cheat` type declaration in `src/types/global.d.ts`
- [ ] Wire up `CheatConsole` in `GameEngine` (expose internals + mount on window)
- [ ] Implement all v1 cheat commands
- [ ] Test cheats manually via DevTools console
- [ ] Update `docs/features.md` with cheat console entry
