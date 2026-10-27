# Roguelike

A turn-based, grid-based, procedurally generated dungeon crawler for the browser, built with TypeScript, Preact and HTML Canvas. Pre-1.0 prototype.

## Quick start

```bash
npm install
npm run dev
```

The ECS engine is a sibling repository (see [Engine](#engine)); clone it first.

## Features

- Procedurally generated floors from themes (stone dungeon, volcanic caverns), populated against a per-floor power budget.
- Race and class for the player and for every monster, so enemies are built from the same rules.
- Items are a base type, a material, an enchantment and an enhancement level; weight and dual wielding are modelled.
- Melee, thrown and ranged combat with accuracy, evasion, block, armor and critical hits.
- Enemies wear and drop real gear.
- Click-to-move with multi-turn auto-pathing, auto-explore that picks up gold and what fits in your carry capacity, and a right-click context menu.
- Floating panels: character, inventory, message log, minimap, encyclopedia, entity inspection.
- ASCII and tile renderers, with swappable sprite packs.
- Character levelling, HP and MP regeneration, gold.
- Two save modes, permadeath and adventure, stored in IndexedDB.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys | Move or attack |
| `.` | Wait |
| `g` or `,` | Pick up |
| `>` | Descend stairs |
| `f` | Ranged attack targeting |
| `o` | Auto-explore: walk to the nearest unexplored area until everything reachable is seen, picking up gold and items that keep you unburdened; stops for enemies, damage or any key |
| `c` `e` `i` `l` `m` | Toggle the character, encyclopedia, inventory, message log and minimap panels |
| `Esc` | Pause menu; cancels targeting |
| `F5` | Toggle ASCII and tile renderer |
| `F6` | Open the save screen |
| `F7` | Reload `sprite-pack.json` |
| `b` (dev builds) | Power-budget overlay |
| Left click | Walk to a tile (auto-path) |
| Right click | Context menu for the tile or entity |

## Saves

Each character has an auto-save slot and one manual slot. Permadeath mode saves automatically only and deletes the character on death; adventure mode adds manual saves. The main menu offers `Continue` for the most recent save and `Load Game` for a direct slot choice.

## Engine

The game consumes the ECS engine [`Entity-Cornponent-System-Engine`](https://github.com/Pierre-Demessence/Entity-Cornponent-System-Engine) as a local `file:` dependency, so clone both repositories as siblings:

```text
parent/
├─ Roguelike/                          # this repo
└─ Entity-Cornponent-System-Engine/    # the engine
```

`npm install` symlinks the engine into `node_modules/@pierre/ecs`. Edits inside the engine repo are picked up live, with no rebuild or reinstall. CI builds against a pinned engine commit (see [AGENTS.md](AGENTS.md)).

## Documentation

[AGENTS.md](AGENTS.md) holds the commands, layout and invariants and a map of `docs/`. Direction is in [docs/roadmap.md](docs/roadmap.md).

## Credits

| Asset | Author | Licence | Source | Where used |
| --- | --- | --- | --- | --- |
| 1-Bit Pack | Kenney | CC0 1.0 | <https://kenney.nl/assets/1-bit-pack> | `public/sprites/tileset-kenney.png`, the `kenney` atlas: every sprite in `public/sprite-pack.json` |
| Dungeon Crawl 32x32 tiles ("Project Utumno" full set) | Chris Hamons (maintainer) and many tile artists | CC0 1.0 | <https://opengameart.org/content/dungeon-crawl-32x32-tiles> | `public/sprites/tileset-project-utumno-full.png`, the `utumno` atlas; no sprite references it yet |
| RLTiles | RLTiles contributors | Public domain | <https://rltiles.sourceforge.net/> | Origin of the Dungeon Crawl tile lineage behind the `utumno` atlas |
| game-icons.net icons | Various authors | CC BY 3.0 (credit the author per icon) | <https://game-icons.net/> | Not used; add the author credit before shipping any icon |

Part of (or all) the graphic tiles used in this program is the public domain roguelike tileset "RLTiles".
