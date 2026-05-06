# Roguelike

A traditional roguelike game built with TypeScript and HTML Canvas.

Turn-based, grid-based, procedurally generated dungeon crawler with permadeath.

## Quick Start

```bash
npm install
npm run dev
```

## Controls

| Key | Action |
|-----|--------|
| Arrow keys / vi keys (hjkl) / Numpad | Move |
| y, u, b, n / Numpad diagonals | Diagonal movement |
| `.` / Numpad 5 | Wait |
| `g` or `,` | Pick up item |
| `1`-`9` | Use inventory item |
| `>` (Shift+.) | Descend stairs |
| `F5` | Toggle ASCII/Tiles renderer |
| `F6` | Open save screen |

## Save / Load

- Auto-save writes to slot 0 when you descend and during play at regular intervals.
- Manual saves use slots 1-4 from the pause menu or the `F6` save shortcut.
- The main menu includes `Continue` for the most recent save and `Load Game` for direct slot selection.

## Documentation

See [docs/INDEX.md](docs/INDEX.md) for full documentation.

## ECS engine

The ECS engine has been extracted into its own repo:
[`Entity-Cornponent-System-Engine`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine).
Roguelike consumes it as a local `file:` dependency, so clone both repos
as siblings:

```text
parent/
├─ Roguelike/                          # this repo
└─ Entity-Cornponent-System-Engine/    # the engine
```

`npm install` then symlinks the engine into `node_modules/@pierre/ecs`.
Edits inside the engine repo are picked up live (no rebuild/reinstall).
