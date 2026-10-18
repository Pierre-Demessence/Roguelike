# Review 5: Design

Read-only design review of the idea, direction and long-term plans. Opinion, not defect-finding: each finding has a **priority** (`blocking` / `important` / `minor`) and an **effort** (`S` / `M` / `L`). Claims about code cite `file:line`; claims about other games are from memory unless a source is linked, and are marked *(memory)*.

## Summary

- **Health:** the infrastructure is far ahead of the game. Saves, UI panels, a five-layer map-generation pipeline, a power-budget economy, 22 base types × 24 materials and enchantments all exist. The player still has nothing to decide beyond "equip the bigger number": one consumable, one AI behaviour, no speed differences, classes with no abilities, hazards that do nothing, and no end to the run.
- **1. There is no game loop to judge yet** (no goal, no tactical toolkit, no build divergence). Every "is it fun?" question is unanswerable today, so "systems first, content second" has stopped paying off. Switch to fun-question vertical slices.
- **2. The engine is crowding out the game.** Since May 2026 the engine got ~222 commits against ~25 for the game, and its roadmap still holds 12 more "20 Games Challenge" rungs. Both draw on the same usage budget.
- **3. The identity is the living dungeon: a simulation on top of a roguelike.** Creatures perceive, follow personalities, keep dens and fight each other by faction. The player progresses by *learning* their behaviours and exploiting them (lure a patrol into a rival faction, slip out of sight, watch the fight, loot the winner). The data-model half exists (symmetric race × class creatures with real gear). The AI half does not: monsters perceive only the player, through the player's own field of view, and do nothing until they spot the player. That AI and perception work is now the critical path. Aim for Brogue-scale content, not DCSS.

---

## Findings

### F1. No run shape: the game has no goal, no end and no arc

- **Priority:** blocking · **Effort:** S–M
- **Where:** `src/content/floor-schedule.ts:10-11` (themes run floors 1–99). No victory or win state exists in `src/` (searched for `win`, `victory` and `maxDepth`: no hits).
- **What is wrong:** a run is an endless descent that ends only in death. Without an end point you can't measure "a 30-minute run", tune difficulty against a target, give a run a beginning, middle and end, or let the player "win". Every comparison game has a finite goal *(memory)*: DCSS has the Orb plus runes, Brogue the Amulet on depth 26, Cogmind reaching the surface.
- **Scenario:** you play floors 1–6, die to an unlucky roll and learn nothing about whether the game is fun, because there was no target to pace resources against. The same happens to every playtester.
- **Direction:** make the first milestone a fixed-length dungeon, for example 8 floors with a guarded goal item or boss on the last floor, a win screen and a run summary. Lengthen it later. This is the single cheapest change that makes every later fun test meaningful.
- **On "the end goal can come at the end":** agreed for the *real* goal, the one with fiction and a final design. The point here is a *placeholder* end used as a measuring stick ("reach the exit on floor 8"), which costs about a session and gets replaced freely. The living-dungeon pillar also suggests goal shapes that reward its core skill, to evaluate later. One example: the goal item sits in a powerful faction's den, and manipulating rival factions is the intended way to get it. No need to decide now.

### F2. "Systems first, content second" now delays the riskiest questions; switch to vertical slices

- **Priority:** blocking · **Effort:** S (a process change plus an `AGENTS.md` rewrite)
- **Where:** `AGENTS.md:16-25`; the brief's "build everything, then see what's fun".
- **What is wrong:** the rule was right for the foundation, and the foundation is done. The remaining idea-box systems (magic, skills, speed, status effects, factions, stealth) are no longer infrastructure. Each of them *is* a fun hypothesis. Building them all before playing has two costs under a usage limit:
  - A system cut after playtesting is budget already spent, and it has meanwhile shaped saves, UI and power pricing.
  - Fun comes from interactions between systems. You can only find the good interactions by playing, so playing late finds them late.
- **Evidence the order already costs:** the power budget was designed in depth before any balance target existed (`docs/gamedesign/power-budget.md`, 490 lines). Two design problems surfaced only once it ran, and both are still open: early-game over-gearing (`docs/plans/early-game-overgear.md`) and encounter locality (`docs/gamedesign/research/encounter-locality.md:10-41`). Neither is visible to a player who has no tactical choices yet.
- **Direction:** replace the rule with this: *each new system lands with the minimum content that makes it judgeable in a real run, then gets a written keep / rework / cut verdict from a playtest.* "Don't worry about balance" stays; "placeholder content is fine" stays, as long as there is enough of it to play. See F9 for the order.

### F3. The engine competes with the game for the same budget

- **Priority:** important · **Effort:** S (a policy decision)
- **Where:** `git log` in both repos, run during this review. The game had 23 commits in May, 1 in June, 0 in July–September and 1 in October 2026. The engine had 9 in May, 64 in June and 147 in September. The engine's `docs/roadmap.md` lists 12 remaining "20 Games Challenge" rungs (Tic-Tac-Toe through Mario Kart). The engine also has ~30 examples and a documentation website. This game's own `docs/plans/done/` holds engine-example plans (asteroids, pong, snake, platformer, platformer-3d, rhythm, card battler, top-down shooter).
- **What is wrong:** commit count is a rough proxy (*inferred*: commit size and token cost vary). Still, the trend is unambiguous: the game stood still for four months while the engine grew. The game then needed a port (`33d3006 fix(ecs): port game to current @pierre/ecs API`) plus this five-review cycle just to resume. Engine churn imposes a re-entry tax on the game every time.
- **Where the engine is driven well:** modules the game actually needed (spatial index, grid pathfinding, FOV, turn cycling, camera, input) were promoted under the "≥2 consumers" rule (`docs/agent/README.md`, "Extending the engine"). That rule is healthy and should stay.
- **Where it crowds out:** the 20-games ladder is engine-driven ("push") work with no game need behind it. Each rung costs about as much as a game milestone slice. A finished, fun roguelike is also a stronger showcase for the engine than rung 25.
- **The clearest example is AI.** The engine has shipped `fsm`, `behavior-tree`, `goap` and `steering` modules through its examples (engine `docs/game-ai-landscape.md`, "Where this engine stands"; `src/modules/`). Meanwhile the game, whose identity is AI-driven (F4), still runs a two-case switch (`src/components/ai.ts:18`, `src/systems/ai.ts:53-59`). The living dungeon reverses the direction healthily. The game becomes the consumer that *pulls* these modules. Its needs are exactly the engine's listed gaps: hearing and sound stimuli, and unified perception with memory (engine `docs/game-ai-landscape.md`, §3 Perception, neither shipped). The engine's stealth-guard example is a second consumer, which satisfies the "≥2 consumers" rule.
- **Direction:**
  1. Make game work "pull-only" for the engine: engine changes happen when the game needs them, during game milestones.
  2. Pause the 20-games ladder until M1 (see F10) is done, or give it an explicit share, such as one session in five.
  3. During a milestone, have the game consume a tagged engine version rather than the live `file:` link. Engine refactors then can't break the game mid-milestone. The `file:` link is fine when you are deliberately working across both repos.

### F4. Identity: the living dungeon, a simulation the player learns to exploit

- **Priority:** blocking (it sets the critical path) · **Effort:** L overall, M to prove it in M1
- **The pillar (as stated by the user after the first draft):** things happen without the player. Creatures see and hear, live in dens, and follow personalities such as looter, coward, relentless or territorial. Factions fight each other. Emergent play is the main way to progress. Make yourself seen on purpose, draw a patrol into a rival faction's den, break line of sight, watch the fight, then loot what is left. The player *learns* each creature's behaviour across runs and exploits it later.
- **Why this is the right identity:** it turns the idea box's scattered AI, faction and stealth entries into one design. It also answers "why play this over DCSS?". DCSS fights are mostly you against monsters that all want you *(memory)*. Here the player is one actor in an ecosystem. The precedents for "learn and exploit behaviour" are strong: Brogue's monster abilities and allies, and Qud's factions *(memory)*. Immersive-sim stealth games (Thief, Hitman) are built on exactly the "learn the routine, then exploit it" loop. Combining that loop with a short-run, permadeath dungeon crawl is uncommon.
- **Knowledge as progression:** in a permadeath game, what survives a death is what *the player* learned. That fits the pillar perfectly, and it argues for light character progression (F8). One concrete hook: a bestiary that fills in only from what you have *witnessed* across runs. It records "flees below a third HP", "hears through doors" and "hates the undead" once you have seen each happen. Learning becomes visible without becoming a stat bonus.
- **What exists toward it:**
  - Player–enemy symmetry: race × class for every creature (`docs/gamedesign/race-class.md:5-12`).
  - Enemies spawned with real gear, which they drop on death (`docs/roadmap/IDEA-BOX.md:94`, marked done).
  - A behaviour catalogue and creature personality table already written (`docs/gamedesign/research/ai-behaviors.md:439-592`): idle, aggro, disengage, flee, loot and social behaviours, with goblin, orc, wolf and rat examples. It is the right design material for this pillar.
  - The seed of a "lose them" mechanic: a monster that loses sight walks to the player's last known position, then forgets them (`src/systems/ai.ts:46-51`, `:87-93`).
- **What blocks it today (code):**
  - **Monsters perceive only the player, through the player's own field of view.** A monster "sees" the player when both tiles are lit in the *player's* vision (`src/systems/ai.ts:39-44`). Monsters have no sight of their own, cannot perceive each other, and hear nothing.
  - **Nothing happens off-screen.** A monster that has never seen the player returns immediately (`src/systems/ai.ts:50-51`): no wandering, patrols, dens or fights. The dungeon is frozen until the player arrives.
  - **There is one target.** The AI takes `playerId` as its only possible target (`src/systems/ai.ts:20-27`), and there are no factions, so monster-versus-monster fights cannot happen.
  - The turn loop is already a fit: all systems advance on each player action (`docs/agent/README.md:98`). Waiting in a hiding spot lets the world play out.
- **Design risks to manage from the first slice:**
  - **An invisible simulation is wasted.** Emergent events that happen out of sight never reach the player (a known problem for simulation games). Every slice needs *legibility channels*: sound messages ("you hear steel clashing to the north-east"), noise markers on the map, readable alert states on inspect (unaware / suspicious / hunting / searching / fleeing), and aftermath left behind as evidence (corpses, dropped gear, blood).
  - **Learnable means consistent.** Players can only learn behaviour that is predictable per species and signalled before it happens. Prefer authored state machines per personality, built on the engine's `fsm` module, over planners such as GOAP or utility scoring for ordinary monsters. Planners produce surprising plans that are hard to learn. Keep randomness in *which* creatures appear, not in *how* a species behaves.
  - **The simulation can empty or flood a floor.** Factions may wipe each other out before the player arrives, or a den may converge on the player all at once. Dens and leashes (territorial behaviour, `ai-behaviors.md:457`, `:475`), plus a simulation radius or a "settle on arrival" rule, keep floors playable. The power budget can make rival groups roughly equal, and fights whose outcome is uncertain are the most worth watching (F7).
  - **Perception has to be symmetric enough to exploit.** If monsters see farther than the player, or through things the player can't, the lure-and-hide loop feels like cheating. Give the player the information needed to play it: monster vision shown on hover, noise radius shown when acting.
- **Gear ecosystem, now one facet of the pillar:** *every creature is a loot chest that fights back with its contents.* An orc picks up the axe you left behind and uses it on you. The winner of a faction fight wears the loser's armour. Your last character's gear shows up on the ogre who killed them (NetHack's "bones" files are the precedent *(memory)*). This needs enemy pickup and equip (`IDEA-BOX.md:79-80`, both Short) and a "looter" personality.
- **Comparison:**
  - **Caves of Qud** has factions, reputation and gear-symmetric creatures *(memory)*, but as a sprawling open-world simulation RPG with long runs. Its simulation mostly serves worldbuilding, not moment-to-moment manipulation.
  - **DCSS** has monsters that use items and some stealth *(memory)*, but monsters are almost uniformly hostile to the player.
  - **Brogue** has allies, captives and monster interactions *(memory)*. It is the closest in spirit and the best reference for doing this with compact content.
  - A tight 1–3 hour dungeon crawl whose core skill is *manipulating the ecosystem* is differentiated.
- **Secondary differentiator, already built:** approachability. Mouse-first play, click-to-move with auto-pathing, a context menu, tooltips and floating panels (`docs/technical/features.md:41-48`). DCSS is keyboard-heavy; Brogue also supports the mouse *(memory)*. Treat it as a selling point, not the identity.
- **Done well elsewhere (not identity):**

  | Idea | Done better by |
  | --- | --- |
  | Material × type × enchantment item grammar | ARPGs and DCSS randarts |
  | Unidentified potions and scrolls | Every classic roguelike |
  | Hunger clock | DCSS removed it as tedium ([itch.io thread](https://itch.io/post/7905192/view-in-topic), weak source) |
  | Skill XP on use | Elona-likes, which are prone to grind |
  | Armour durability | Cogmind, where attrition is the core identity ([interview](https://gamedeveloper.com/design/-play-87-interview-with-josh-ge-creator-of-cogmind)) |

  Keep them only where they serve the pillar.
- **Ideas that conflict with each other:**
  - **INT-gated equipment identification** (`IDEA-BOX.md:50`) vs **readable enemy loadouts.** If gear is unidentified, "inspect the orc and see his Flaming Axe" stops working. Pick one; the pillar wants gear to be readable.
  - **Skill XP on use** (`:33-34`) + **multi-floor return** (`:89`) + **no hunger**. Together they make grinding optimal: go back upstairs and swing at weak monsters. DCSS avoids this with no respawns and XP from kills only *(memory)*; Brogue and Cogmind avoid it by having no XP at all ([Brogue](https://en.wikipedia.org/wiki/Brogue_(video_game)), [Cogmind](https://gamedeveloper.com/design/-play-87-interview-with-josh-ge-creator-of-cogmind)). Decide the progression model before building any of the three.
  - **Three progression axes at once:** character XP, skill XP and gear (with four item axes). Plus eight attributes, race and class. That is a lot of small numeric levers. Brogue gets depth from a small item set where enchant scrolls are the main decision ([Brogue](https://en.wikipedia.org/wiki/Brogue_(video_game))).
  - **Undo/redo** (`:166`) vs **permadeath** (`docs/technical/features.md:13`). Only acceptable as a dev tool.
  - **Meta-progression** (prestige, NG+, incremental unlocks, `:193-197`) vs the traditional, self-contained design that the DCSS target implies, and vs seeded or daily fairness.
  - **Enemies picking up floor loot** vs the **power-budget per-entity cap** (`docs/gamedesign/power-budget.md:394-418`). An enemy that equips a found sword exceeds its budget. Accept this as emergent difficulty and design for it, rather than letting the budget forbid it.

### F5. Decisions are numerically thin: items and classes vary in size, not in kind

- **Priority:** important · **Effort:** M
- **Where:**
  - Enchantments are mostly +1 to one attribute (`src/content/enchantments.ts:7-14`). Since modifier = stat − 10 (`docs/gamedesign/combat/attributes.md`, "Stat Scale"), "of Constitution" is a +1 nudge.
  - The only active item effect is `heal` (`src/components/item-effect.ts:5`), and there is one consumable (`src/content/items.ts:6`).
  - Classes are "identity-only (no stat bonuses or abilities)" (`docs/gamedesign/race-class.md:11`). Four of the seven active classes have empty starting equipment (`src/content/classes.ts:36-52`).
  - AI has two kinds, `basic` and `confused` (`src/components/ai.ts:18`).
- **What is wrong:** the content axes multiply quantity (thousands of item combinations), but almost none of them change *how you play*. Choosing a Mage over a Warrior today means a different starting weapon. Loot is a comparison of numbers.
- **Scenario:** a player compares "Gold Ring of Constitution" with "Iron Ring of Luck", picks either, notices no difference, and stops reading loot by floor 3.
- **Direction:** stop adding numeric axes. The next item and class work should add *behaviour*:
  - On-hit procs, through the "combat event chain hooks" idea (`IDEA-BOX.md:18`, Short).
  - Active-use items: blink, smoke, bombs.
  - One signature active ability per class.
  - One or two "rule-changing" rings or amulets, such as regeneration, stealth or reflect.
  Ten items that change play beat a thousand that change a number.

### F6. No tactical toolkit: speed, hazards and monster behaviour are the missing levers

- **Priority:** important · **Effort:** M
- **Where:**
  - Every actor gets exactly one action per turn (`docs/agent/README.md:98`; no `speed`, `energy` or action-point code anywhere in `src/`, from a search).
  - Lava declares `onEnter` and `onTurn` fire damage (`src/content/tiles.ts:58-59`), but nothing reads those fields outside the type declaration (`src/types/tile-registry.ts:21-22`; *inferred* from a search that found no consumer). Hazards are visual only.
  - AI is chase-only (`src/components/ai.ts:18`).
- **What is wrong:** in traditional roguelikes, tactics come from a few levers *(memory)*:
  - Speed differences: fast monsters you can't outrun force a decision to fight or use an escape.
  - Escape and control consumables.
  - Terrain: chokepoints, hazards and knocking enemies into lava.
  - Monster roles: ranged attackers, pack hunters, fleeing healers.
  The game has none of them, so every fight reduces to bump-attacking until something dies.
- **Direction:**
  - **Speed:** split the idea-box "Speed / action point system" (`IDEA-BOX.md:14`, Long). Build an energy-based speed for actors early. That is cheap, and the speed of a creature is pure data. Park "projectiles as physical entities you can dodge": it touches every system and its fun is unproven.
  - **Hazards:** wire tile `onEnter` and `onTurn`, then add knockback (shield bash, `:19`).
  - **AI:** personality profiles built from the AI research catalogue (`docs/gamedesign/research/ai-behaviors.md:439-592`), on top of the perception work in F4.
  - **Consumables as tools for manipulating the simulation:** with the living-dungeon pillar, the best consumables change what creatures perceive or want. Examples: a noisemaker or thrown rock that draws attention, smoke that breaks line of sight, bait that lures a looter or a beast, invisibility or a short blink to disappear after being seen. These serve both tactics and the core loop, so they come before generic damage items.

### F7. The power budget is good tooling but the wrong primary generator for fun

- **Priority:** important · **Effort:** M
- **Where:**
  - `docs/gamedesign/power-budget.md:5-21` sets out the "one unit for everything" design.
  - `docs/plans/early-game-overgear.md:12-23` records the owner's constraint "no per-content depth gates". The symptom there is a floor-1 goblin in mithril and gold with three enchantments.
  - `docs/gamedesign/research/encounter-locality.md:212-233` recommends encounter-first generation.
- **What is wrong:** the budget makes floors *fair on average*, which is necessary but not enough. Both open problems show that a budget alone produces shapes that feel wrong:
  - **Locality:** budget is spread over scattered, trivial 1v1 fights.
  - **Over-gearing:** budget is spent on rare materials early.
  The "no depth gates" constraint means every fix has to come from the budget's shape, which is the hardest place to fix it. DCSS and Brogue hand-place content in depth bands *(memory)* precisely because pacing is an authored experience.
- **Opinion (push back if you disagree):** keep the power budget as the *validator and dev overlay*, which it is excellent at. For M1, generate floors from authored *encounter templates* with depth bands: "goblin patrol 2–3, floors 1–3", "orc + shaman, floors 3–6". Let `P` check and adjust them. Authored bands are cheap data that Claude can generate in bulk (F11). This also folds group spawning in for free.
- **With the living dungeon, the template becomes a den:** a group, a home location, a faction and personalities, such as "goblin warren: 3 looters + 1 coward shaman, a stash of loot". Placing rival dens within earshot of each other is what *creates* lure opportunities. The budget's best job then is keeping rival dens roughly equal, so faction fights have uncertain outcomes worth watching.

### F8. The progression model is undecided, and three idea-box systems depend on it

- **Priority:** important · **Effort:** S to decide, M–L to build
- **Where:** `IDEA-BOX.md:33-34` (dual XP, skills), `docs/gamedesign/race-class.md` ("Class = Starting Point", which assumes skill proficiencies), and `docs/technical/features.md:18` (character XP and levelling, built).
- **What is wrong:** the class design assumes a skill system, the skill idea assumes XP on use, and on-use XP assumes some anti-grind mechanism. Nothing decides between the three proven models:
  - XP from kills only (DCSS-like, with player-allocated skills).
  - Items only (Brogue and Cogmind: no XP).
  - On-use skills (Elona-like).
  Building skills before deciding risks the most expensive cut in the idea box.
- **Direction:** decide after the M1 playtests, using what they show. A note in favour of items-only, or a light version of it, for three reasons:
  - The living-dungeon pillar already makes *player knowledge* the main progression (F4). A heavy character-stat curve would compete with it: once you are strong enough to fight everything head-on, manipulating factions stops mattering.
  - It reinforces the gear ecosystem. Gear *is* progression, so stealing the orc's armour is a level-up.
  - It is the cheapest model to build and balance.

### F9. Proposed order: test the riskiest fun questions first, each with a kill criterion

- **Priority:** important · **Effort:** this is the M1 plan outline
- Each step is a vertical slice with just enough content to judge, followed by a playtest verdict. The pillar (F4) is the riskiest bet, so its core loop (seen → lure → hide → watch → loot) is tested as early as possible. The order is set by dependency: perception before factions, factions before personalities.

| # | Fun question | Smallest slice that answers it | Effort | Kill / rework signal |
| --- | --- | --- | --- | --- |
| 1 | Does a run feel like a run? | Placeholder end: fixed 8 floors, exit on the last floor, win and death screens with a run summary (F1) | S | You never reach floor 8, or reach it bored |
| 2 | Can you be seen on purpose, then lose your pursuers? | Monster sight from the monster's own position. Noise events with a hearing radius (combat, doors, running). Alert states (unaware / suspicious / hunting / searching / gave up), shown on inspect and as a map marker. Search-then-give-up built from the existing last-known-position memory (F4) | M | Escaping is either impossible or trivial; or players can't tell why a monster noticed them |
| 3 | Does luring one faction into another work, and is it worth watching? | Two factions with a hostility matrix. Monsters perceive and target each other. Two rival dens placed within earshot. Sound messages for fights out of sight ("you hear fighting to the east") and aftermath left behind | M | The lure play happens less than once per run, or is never better than fighting directly |
| 4 | Do personalities make behaviour learnable and exploitable? | 4 profiles from the AI catalogue (coward-looter, relentless, territorial den guard, pack caller) as data on top of the engine's `fsm` module. Enemy pickup and equip for looters. A bestiary that records behaviours you have witnessed | M | After 5 runs, your notes can't predict what a species will do |
| 5 | Do you have the tools to steer the simulation? | ~5 consumables that manipulate perception (noisemaker, smoke, bait, blink, healing), energy speed (fast bat, slow ogre), wired lava, knockback (F6) | M | Tools go unused, or one tool solves every situation |
| 6 | Do builds diverge? | One signature active per class, aligned with the pillar where possible (Rogue: stealth and sneak attack; Warrior: shout that draws attention and shield bash; Mage: firebolt or a noise or illusion spell) | M | Runs with different classes play the same |
| 7 | Which progression model? | Decide from notes 1–6 (F8) | S | — |

- **Playtest protocol (cheap, essential):** Claude cannot judge fun. After each slice, play 3–5 runs and write three lines per run: what was fun, what was boring, the moment you remember. Store the notes in the repo (see F11) so the next session reads them instead of re-deriving.

### F10. Milestones to a Steam release (input for `docs/roadmap.md`)

- **Priority:** important · **Effort:** —
- **M0 — Resume:** the review findings are consolidated and the known game-breaking bugs are fixed: the player-id merge on descent and the dev teleport index, both in `docs/backlog.md`. *Done when:* 100 simulated descents to floor 8 produce no entity merge or crash, and no floor-1 creature carries tier-3 or higher material or an enchantment.
- **M1 — One complete, fun 30-minute run in a living dungeon:** F9 steps 1–5. Two or three factions, ~12 monster types across 4 personalities, rival dens, perception tools, the gear ecosystem. *Done when:* you have played 10 recorded runs, won at least one, the median run takes 20–40 minutes, and at least half the run notes describe an emergent moment you caused on purpose (a lure, an escape, a faction fight you watched). If not, the notes say why, and the slices get reworked before anything else is added.
- **M2 — Identity proven:** class abilities (F9 step 6), the progression model decided and built (F8), magic v1 (one school, for the caster class only), status effects with icons (fear and charm feed straight into AI), keybinding and help panel (existing `docs/plans/keybinding-system.md`), deterministic seeds, and a first real end goal designed around the pillar (F1). *Done when:* someone other than you plays a build (friends or a private itch.io page) and their feedback names the ecosystem unprompted, and three different builds have won.
- **M3 — Content-complete early-access build:** 15–20 floors, 3–4 biomes, ~40 monsters, ~6 races × 6 classes, uniques and 2–3 bosses, onboarding, a balance harness (F11), saves frozen (`SAVE_VERSION` bump per `AGENTS.md`). *Done when:* a public itch.io build reaches 50 external runs without a crash or save loss, and a full win takes 1.5–3 hours.
- **M4 — Steam release:** desktop wrapper (Electron or Tauri), Steam page, achievements, audio and VFX polish (screen shake, damage numbers, transitions), accessibility (remapping, font size, high contrast; colour-independent cues everywhere), a Next Fest demo. *Done when:* the demo's feedback is addressed and the game ships.
- **On the DCSS target:** DCSS is two decades of work by a large volunteer team, with a correspondingly huge content set *(memory)*. **Brogue is the realistic reference:** one designer, compact content, depth from interactions, and a Steam release exists *(memory)*. "On par with DCSS" should mean *as satisfying per run*, not *as much content*.

### F11. Scope versus budget: what stretches the usage limit most

- **Priority:** important · **Effort:** M (tooling)
- **Ranked by leverage:**
  1. **Stop designing ahead of play.** The design and research docs alone are ~5,000 lines. Examples: `map-generation-architecture.md` is 1,060 lines and `ai-behaviors.md` 719. 140+ done plans sit under `docs/plans/done/`. Every agent session that reads them pays for them. Write a 20-line hypothesis, build the slice, write the verdict. (The doc layout itself is review 1's lane; the cost is budget-relevant.)
  2. **A headless simulation harness.** A bot that plays N seeded runs and writes a short report: floor reached, cause of death, turns per floor, gear power per floor, damage taken by source. This turns balance work from your playtime into Claude reading a 30-line summary. Building blocks exist: the backlog's "105 simulated descents" and `docs/plans/game-test-harness.md`.
  3. **Data-driven content in bulk.** Content is already typed data with builders and validation (`src/content/builders.ts`, the registry and its tests). Monsters, items, encounter templates and vault prefabs can be generated by Claude in large batches on a cheaper model, validated by tests and the `P` overlay. Content is the cheapest token-per-value work there is, once the systems it plugs into exist.
  4. **Playtest capture.** A dev hotkey that appends `{seed, floor, turn, note, player snapshot}` to a file or the clipboard, plus a DCSS-style "morgue" summary at death or win. Your play sessions then become reproducible inputs for the next Claude session, at no cost to your memory or to context.
  5. **Seeds first.** Deterministic seeding (`IDEA-BOX.md:164`) is a prerequisite for 2, 4 and 6, and for reproducing bugs. Emergent bugs are the hardest to reproduce without a seed.
  6. **A spectator mode for the simulation.** A dev toggle that makes the player invisible and inaudible to monsters, combined with the existing "Disable FOV" and "Show All Entities" devtools (`docs/technical/features.md:55`), plus a fast-forward. A headless variant runs a floor for N turns without the player and reports faction fights, deaths, items picked up and creatures that never moved. This lets Claude check that the dungeon actually *lives* from a short summary, without your playtime.
- **Most expensive ideas to avoid until proven:** physical dodgeable projectiles, a skill system, multi-floor persistence (going back up), general-purpose planners (GOAP, utility AI) for ordinary monsters, mods and plugins, i18n.

### F12. Gold has no sink

- **Priority:** minor · **Effort:** S to decide
- **Where:** gold drops, auto-pickup and HUD (`docs/technical/features.md:50`). A search of `src/` found no shop, price or spend code (*inferred* from the search).
- **What is wrong:** a currency with nothing to buy is a number that goes up. Players learn to ignore it, which teaches them to ignore pickups in general.
- **Direction:** either a merchant every few floors in M2 (IDEA-BOX "Money & shops", `:54`), or remove gold until shops exist. Gold could also be the pillar's currency: bribing a faction, or paying an enemy to drop its weapon.

---

## Idea box triage

The buckets are **Core** (the identity, F4), **Try early** (M1 or M2 slices, F9), **Later** (M3 or M4 content and polish) and **Drop / park** (conflicts, low value or post-launch). Items already marked done in `docs/roadmap/IDEA-BOX.md` are omitted.

### Core to the identity

| Idea | Why |
| --- | --- |
| Monster perception: sight, hearing, alert states and memory (from `ai-behaviors.md`, not in the idea box) | The foundation of the pillar; nothing else in this table works without it (F4, F9 step 2) |
| Personality profiles: looter, coward, territorial, pack, relentless (from `ai-behaviors.md:571-592`) | Makes behaviour learnable and exploitable (F9 step 4) |
| Faction system | The lure-into-rivals loop needs it; M1, not M2 (F9 step 3) |
| Group / pack spawning, as dens | Dens give factions a home, a leash and a stash, and fix encounter locality (F7) |
| Stealth / sneak attack | Being unseen and *choosing* when to be seen is the core skill; built on perception |
| Monster codex / bestiary | Fills in from behaviours you have witnessed: knowledge as visible progression (F4) |
| Enemy item pickup | The looter personality and the gear ecosystem; Short |
| Enemy inventory and equipping | Makes "monsters wear your loot" and "the winner wears the loser's armour" real |
| Death echoes | Your dead character's gear worn by the monster that killed you; cheap and on-pillar |

### Try early (M1 and M2 slices)

| Idea | Why |
| --- | --- |
| Boss encounters | A guarded goal is one placeholder end for M1 (F1); the real goal is designed in M2 |
| Speed / action points (energy speed only) | Fast and slow monsters are the main tactical lever (F6); park the physical-projectile half |
| Status effects | Needed for tactics and item behaviour. Fear, charm, blind and sleep act directly on AI and perception, so they are worth more here than damage-over-time effects |
| Darkness mechanic | Light changes who sees whom, which makes it a stealth and lure lever; M2, after perception |
| Combat event chain hooks | Cheap infrastructure that unlocks behaviour-changing items and enchantment procs (F5) |
| Shield bash / knockback | Cheap positional tactics, especially with wired hazards |
| Teleport / blink | The classic escape consumable, and the "disappear from sight" tool in the lure loop |
| Magic system (thin) | One school for the caster class in M2; the full scroll and school version comes later |
| Environmental hazards | Lava already exists in data but does nothing (F6); luring a chaser across it is a pillar move |
| Special rooms / vaults | Where memorable floors come from; prefab stamp stub exists |
| Goblin archer, giant spider, stone golem, spellcaster | A minimal role roster: ranged, control, slow tank, caster |
| Unidentified potions and scrolls | A proven consumable-decision mechanic; M2, once there are ~8 consumable kinds |
| Item comparison on hover | A loot-reading game needs it; Short |
| Experience bar | Short; only if character XP survives F8 |
| Keybind reference panel | Plan exists; M2 |
| Deterministic seeding | Enables the simulation harness, playtest capture and bug repro (F11) |
| High score tracking | A run summary and morgue file give runs a scoreboard; Short |
| Mana potions | Only with magic v1 |

### Later (M3 and M4)

| Idea | Why |
| --- | --- |
| Unique / legendary items | Authored punctuation; content-phase work |
| Unique / named enemies | Same |
| Cursed items | After identification and status effects exist |
| Multi-hit weapons | Weapon variety, content phase |
| Area-of-effect attacks | Comes naturally with magic and bombs |
| Berserk mode, immobilising effects | Abilities and statuses once the systems exist |
| Fortitude saves | Folds into CON and WIL resist when status effects land |
| Skill system | Only if F8 chooses it |
| Inventory capacity | The weight system already limits hoarding; revisit if hoarding appears |
| Loot tables by enemy | Mostly covered by gear drops plus budget; add for specific monsters only |
| Treasure chests | Cheap content once loot reads well |
| Money and shops, merchant NPC | M2 decision (F12) |
| Necromancer, dragon hatchling, wraith | Need summons, breath AoE and wall-phasing respectively; content phase |
| Pet / summon system | The necromancer class needs it; turn-cycling groundwork exists |
| Class equipment restrictions | Small coherence fix once classes have identities |
| Dungeon themes / biomes | Two exist; more in M3 |
| Procedural generation variety | The pipeline supports it; content phase |
| Destructible terrain | Nice, not identity |
| Lore system | Polish; an encyclopedia already exists |
| Multi-floor navigation (going back up) | Persistence cost plus grind risk (F4); revisit only after the progression decision |
| Room spawn tracking | Only needed with multi-floor |
| Tutorial / onboarding | M3, once the rules stop changing |
| Floating damage numbers, screen shake, smooth transitions, particles | M4 polish |
| Status effect icons | With status effects |
| Fullscreen toggle, responsive layout | M4 with the desktop wrapper |
| Graphic pack selector | Sprite packs exist; later |
| Colourblind modes, high contrast, font size, input remapping | M3–M4; colour-independent cues apply from day one regardless |
| Achievements | M4, Steam integration |
| Dungeon seeds (player-facing), screenshot and share, player profiles | Cheap once seeds and run summaries exist |
| Daily challenge, run replay | Post-launch, on top of seeds |
| Difficulty modifiers | Post-M3 |
| Event replay, system profiler, entity inspector GUI | Build when a concrete need appears |

### Drop or park

| Idea | Why |
| --- | --- |
| Critical hit threshold (nat 20) | Combat uses a percentage hit chance, not a d20 (`docs/gamedesign/combat/README.md`, step 2) |
| Combo system | Rewards mindless attacking; conflicts with positional tactics |
| Hunger clock | Tedium (DCSS removed it); only revisit if grinding appears |
| Armour degradation | A chore without a decision unless attrition is the identity, as in Cogmind |
| Equipment identification (INT-gated) | Conflicts with readable enemy loadouts (F4) |
| Artifact armour sets | An ARPG mechanic; random permadeath loot rarely completes a set |
| Satchel of holding | Depends on a capacity system that isn't needed |
| Holy relics | Quest chains; park until post-launch |
| Ally NPCs, wise hermit / quest-giver, tavern hub | Break the descent flow; park |
| Log bookmarks / pins | Low value |
| Visual theme selector | Low value |
| Translation / i18n | Post-launch |
| Screen reader labels, voice narration | Park and drop respectively; a poor fit for a grid game at this scale |
| Undo / redo | Conflicts with permadeath; dev-only at most |
| Data-driven config (JSON/YAML) | Typed TS content is already data; JSON adds nothing until mods |
| Plugin / hook architecture, mod manager | Post-launch |
| WASM for hot paths, PWA / offline mode | No profiling need; Steam is the target |
| New Game+, prestige system, incremental progression, cosmetic unlockables | Meta-progression conflicts with the self-contained traditional design; revisit after launch |
| Speedrun timer | Post-launch community feature |
| Practice / sandbox mode | The test room covers it |
| Behaviour tree AI | No need to build one: the engine already ships `fsm` and `behavior-tree` modules (F3). Use FSM profiles for ordinary monsters and keep behaviour trees for multi-phase bosses, as the AI research suggests (`docs/gamedesign/research/ai-behaviors.md:435`) |

---

## Out of scope

- `IDEA-BOX.md` still shows "Right-click context menu" (`:134`) and "Cheat console" (`:178`) as open, but `docs/technical/features.md:48,55` and `docs/plans/done/cheat-console.md` say they are done. Review 1.
- `docs/agent/README.md` key paths still list `src/ecs/*` files that no longer exist in this repo. Review 1.
- Commented-out races and classes in `src/content/races.ts` and `src/content/classes.ts`. Hygiene, review 1 or 2.
- Tile `onEnter` / `onTurn` declared but apparently never consumed (`src/types/tile-registry.ts:21-22`): possibly also a bug. Review 3.
- Whether the over-gearing analysis in `docs/plans/early-game-overgear.md` matches current code. Review 3.
- `src/game/game.ts` at 1,261 lines. Review 2.
