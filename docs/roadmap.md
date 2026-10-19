# Roadmap

The identity is a living dungeon: a simulation on top of a roguelike. Creatures perceive, follow personalities, keep dens and fight each other by faction. The player progresses by learning those behaviours and exploiting them: get seen on purpose, draw a patrol into a rival faction, break line of sight, watch the fight, loot the winner. The reference for scale is Brogue (compact content, depth from interactions), not DCSS.

Each system lands with the minimum content that makes it judgeable in a real run, then gets a written keep / rework / cut verdict from a playtest. Engine work is pull-only: the engine changes when a game milestone needs it.

## M0: Resume (correctness)

Every `[M0]` entry in [backlog.md](backlog.md), in three groups, each starting with a failing regression test:

1. Turn pipeline: a `runTestTurn` helper on the real `Scheduler` and `TickRunner` (replaces [plans/game-test-harness.md](plans/game-test-harness.md)), then the tick-end ordering, descent id collision, rejected-action turn cost, FOV-before-AI and generation-rollback fixes.
2. Combat and stat correctness: effective maxima for heals and level-up, ranged falloff and one accuracy function shared with the tooltip, throws use effective attributes, ranged damage uses DEX.
3. Persistence and UI correctness: dead-player autosave, surfaced async errors, Menu pause, modifier keys, stuck click flags, inspect panels on floor change, canvas and minimap sizing.

Done when: 100 simulated descents to floor 8 produce no entity merge or crash.

## M1: One complete, fun 30-minute run in a living dungeon

Slices in order, each with a kill or rework signal. Deterministic seeding (per-floor seeds from `worldSeed`, one run RNG stream) comes first: the simulation harness, playtest capture and bug reproduction need it.

| # | Fun question | Smallest slice that answers it | Kill / rework signal |
| --- | --- | --- | --- |
| 1 | Does a run feel like a run? | Placeholder end: fixed 8 floors, exit on the last floor, win and death screens with a run summary | You never reach floor 8, or reach it bored |
| 2 | Can you be seen on purpose, then lose your pursuers? | Monster sight from the monster's own position. Noise events with a hearing radius. Alert states (unaware, suspicious, hunting, searching, gave up) on inspect and as a map marker. Search-then-give-up from the last-known-position memory | Escaping is impossible or trivial, or players cannot tell why a monster noticed them |
| 3 | Does luring one faction into another work, and is it worth watching? | Two factions with a hostility matrix. Monsters perceive and target each other. Two rival dens within earshot. Sound messages for out-of-sight fights and aftermath left behind | The lure happens less than once per run, or is never better than fighting directly |
| 4 | Do personalities make behaviour learnable and exploitable? | Four profiles (coward-looter, relentless, territorial den guard, pack caller) as data on the engine's `fsm` module. Enemy pickup and equip for looters. A bestiary of witnessed behaviours | After five runs, your notes cannot predict what a species does |
| 5 | Do you have the tools to steer the simulation? | About five consumables that change perception (noisemaker, smoke, bait, blink, healing), energy speed, wired lava, knockback | Tools go unused, or one tool solves every situation |

Each slice gets its own plan, written when the slice starts. Perception also covers the AI items tagged `[pull: monster perception]` in the backlog.

Playtest protocol: after each slice, play 3 to 5 runs and write three lines per run (what was fun, what was boring, the moment you remember) in `docs/playtests/<slice>.md`. The verdict (keep, rework, cut) goes at the top of that file.

Done when: 10 recorded runs, at least one won, a median run of 20 to 40 minutes, and at least half the notes describe an emergent moment caused on purpose (a lure, an escape, a watched faction fight). If not, the notes say why and the slices are reworked before anything else is added.

## M2: Identity proven

- Class abilities: one signature active per class, aligned with the pillar where possible.
- The progression model is decided from the M1 notes and built. Items-only or a light version of it is favoured, because player knowledge is the main progression.
- Magic v1: one school, for the caster class only.
- Status effects with icons; fear and charm feed into AI.
- Keybinding system and help panel ([plans/keybinding-system.md](plans/keybinding-system.md)).
- A first real end goal designed around the pillar.
- A decision on gold: shops (a merchant every few floors) or removal.

Done when: someone other than the author plays a build and their feedback names the ecosystem unprompted, and three different builds have won.

## M3: Content-complete early-access build

15 to 20 floors, 3 to 4 biomes, about 40 monsters, about 6 races by 6 classes, uniques and 2 to 3 bosses, onboarding, a headless balance harness, saves frozen (`SAVE_VERSION` bump).

Done when: a public itch.io build reaches 50 external runs without a crash or save loss, and a full win takes 1.5 to 3 hours.

## M4: Steam release

Desktop wrapper (Electron or Tauri), Steam page, achievements, audio and VFX polish (screen shake, damage numbers, transitions), accessibility (remapping, font size, high contrast, colour-independent cues everywhere), a Next Fest demo.

Done when: the demo feedback is addressed and the game ships.
