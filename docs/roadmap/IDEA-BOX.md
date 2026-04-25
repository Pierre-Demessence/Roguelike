# Idea Box

Brainstormed feature ideas for the roguelike, organized by category.
Status: brainstorm — nothing here is committed to. Pick what sounds fun.

> **Legend:** Short-term (could do in a session or two) · Mid-term (multi-session feature) · Long-term (major system or architectural effort)

---

## Gameplay — Combat & Mechanics

| Idea | Description | Scale |
|------|-------------|-------|
| **Speed / action point system** | **Replace 1-action-per-turn with AP budget (e.g. 100 AP/turn). Actions cost variable AP; stats/gear modify pool. Enemies can be faster/slower. Projectiles are physical entities that move at a speed — fast players can dodge them.** | **Long** |
| Ranged combat | Bows and spells with attack range; accuracy falloff over distance | Mid |
| **Magic system** | **Full spell system: learned spells + one-use scroll spells. INT/WIL-based. Spell schools (Fire, Ice, Healing, etc.). Scrolls tie into unidentified-items system — unknown until first use. MP costs, cooldowns or casting time via speed system.** | **Mid** |
| Status effects | Poison, bleeding, confusion, burning — persist across turns, affect stats | Mid |
| Combat event chain hooks | Post-attack hook system: on-hit → apply status, on-crit → trigger bleed, on-kill → chain explosion. Prerequisite for status effects and enchantment procs | Short |
| Shield bash / knockback | Off-hand attacks that push enemies back a tile | Short |
| ✅ ~~Block & parry~~ | ~~DEX roll to negate damage entirely; tied to shield/weapon type~~ | ~~Short~~ |
| Combo system | Consecutive hits chain for +damage multiplier; resets on miss | Short |
| ✅ ~~Dual wielding~~ | ~~Two one-handed weapons for two attacks per turn with accuracy penalty. One-handed weapons and shields can occupy either hand; two shields make independent block attempts; compatible hand/ring slots support direct drag moves and swaps; two-handed weapons reserve both hands visually.~~ | ~~Short~~ |
| Multi-hit weapons | Daggers/flails attack twice with lower per-hit damage | Short |
| Critical hit threshold | Nat 20 always hits for 2× damage | Short |
| ✅ ~~**Expanded attributes**~~ | ~~**Offensive: STR/DEX/INT (existing). Defensive: CON (health/resilience), AGI (dodge/speed), WIL (magic resist/willpower). Optional: PER (spot traps, see hidden enemies, wider FOV) and LCK (hidden stat — improves crit odds, loot quality, generation luck; can be negative).**~~ | ~~**Mid**~~ |
| Area-of-effect attacks | Grenades, shout attacks, or spells hitting adjacent tiles | Mid |
| Stealth / sneak attack | Bonus damage from unseen position; detection based on noise | Mid |
| Berserk mode | Temporary +damage buff that also damages self — high risk/reward | Short |
| Teleport spell | Short-range blink for repositioning or escaping | Short |
| Immobilizing effects | Root / web effects that prevent movement for N turns | Short |
| ✅ ~~Rest & recovery~~ | ~~Spend a turn resting to heal slowly, but enemies may close in~~ | ~~Short~~ |
| ✅ ~~**HP / MP regeneration**~~ | ~~**Passive per-turn HP and MP regen for all entities. CON drives HP regen, INT drives MP regen. Per-race base regen rates. Fractional accumulation. Shown on character panel.**~~ | ~~**Short**~~ |
| **Dual progression: Character XP + Skill XP** | **Character XP from kills → character levels → attribute points or perk unlocks. Skill XP from usage (swing sword → sword XP, take hit → armor/dodge XP). Scale skill XP by impact magnitude (harder hit = more XP) to prevent conflict where fast kills starve skill growth.** | **Mid** |
| **Skill system** | **Skills: Sword, Axe, Melee Fighting, Dodging, Blocking, Spellcasting, Fire Magic, etc. Every action tied to 1+ skills. XP-on-use. Skill levels provide passive bonuses. Perks unlockable at thresholds or via character level.** | **Mid** |
| ✅ ~~**Race & Class system**~~ | ~~**Two separate, composable axes for all entities (players AND enemies). Race (mandatory): base stat mods, passive traits (darkvision, poison resist, horn slot restriction), physical properties (glyph/sprite). Class (optional): active abilities, skill bonuses, combat techniques. Classless entities (wolves, slimes) are race-only. Compatibility matrix same architecture as material compat — races define allowed class categories + optional per-class exclusions. `playable` flag: some races/classes enemy-only; some unlockable via achievements. Slot restrictions: physical traits (horns) remove equip slots — doesn't affect loot drops, only equip-time check. Player-enemy symmetry: same system for all entities; adding a Troll race for enemies makes it player-available if flagged. Enemies become race+class combos (Orc Warrior, Orc Shaman). Risk: many modifier layers — prefer additive bonuses over multiplicative. Depends on expanded attributes + power budget.**~~ | ~~**Long**~~ |
| Hunger clock | Food items manage hunger; starvation weakens stats | Mid |
| Armor degradation | Durability stat; gear weakens over many hits, needs repair | Mid |
| Fortitude saves | Resist status effects via CON-like attribute | Short |
| Inventory capacity | Maximum item count in inventory; excess requires drop/leave. Prevents infinite hoarding | Short |

## Gameplay — Items & Equipment

| Idea | Description | Scale |
|------|-------------|-------|
| ✅ ~~**Material × Base Type system**~~ | ~~**Decompose items into orthogonal axes: base type (sword, axe, helm, boots) × material (wood, iron, steel, silver, leather, bone…). Stats computed from material × type tables. Two-tier compat: materials define allowed categories (weapon, armor, shield) with optional per-type exclusions. Material drives glyph color; base type drives glyph character. Material properties: weight mod, damage/AC mod, special bonuses (silver → bonus vs undead). Materials are depth-gated (wood early, mithril late). Depends on power budget for balance.**~~ | ~~**Long**~~ |
| ✅ ~~**Two-tier enchantment**~~ | ~~**Replaces simple "Enchantments" idea. (1) Enhancement (+N): flat stat upgrades (+damage, +AC, +accuracy); represents refinement/quality; depth-gated independently. (2) Named enchantment (Flaming, Vampiric, Frost): special effect properties. Both axes are independent — "Flaming Iron Sword +3" is valid. Combined with material system gives 4-axis item identity: `{Enchant?} {Material} {Type} {+N?}`. Cursed items may have negative +N or harmful named enchants.**~~ | ~~**Mid**~~ |
| **Unique / legendary items** | **Hand-authored named items that bypass the material × type formula. Fixed stats, potentially unique abilities (e.g. "Moonblade" — a specific longsword with special powers). Serve as memorable loot punctuation (~5% of drops). Tie into holy relics and artifact armor sets. Whether uniques can be further enchanted or enhanced (+N) is TBD — design space is open.** | **Mid** |
| Cursed items | Bonus stats but inflict DoT or stat drain until uncursed | Short |
| **Unidentified potions & scrolls** | **Classic roguelike identity randomization. "Purple potion", "Red potion" — color-to-effect mapping randomized per run. Drinking/reading reveals identity for the rest of the run. Scrolls have random names ("A scroll named Akzab") until used. Adds mystery and risk.** | **Mid** |
| **Equipment identification** | **Enchanted items start unidentified. INT-gated: high INT identifies on pickup (inspect); low INT requires equipping to learn effects — or never learns if INT too low. Cursed items have negative enchantments that can't be unequipped. You know it's cursed (stuck), but without enough INT you don't know what the curse does. Design still open — capture the space.** | **Mid** |
| Artifact armor sets | 3–5 piece sets that grant synergy bonus when all equipped | Mid |
| ✅ ~~Amulets & rings~~ | ~~New equipment slots with passive bonuses~~ | ~~Short~~ |
| Loot tables by enemy | Harder enemies drop better gear; rarity tiers (common → unique) | Mid |
| Money & shops | Gold currency ✅; NPC merchant every N floors | Mid |
| Treasure chests | Locked containers with randomized loot | Short |
| Mana potions | MP restoration consumables dropped by mage enemies | Short |
| Satchel of holding | Temporary inventory expansion item | Short |
| Holy relics | Quest items that upgrade into powerful weapons | Long |

## Gameplay — Enemies & AI

| Idea | Description | Scale |
|------|-------------|-------|
| Skeleton warrior | Undead with high AC, low HP; drops bone weapons | Short |
| Goblin archer | Ranged attacker, low HP, high DEX | Short |
| Dragon hatchling | Mini-boss with fire breath AOE; guards treasure | Mid |
| Wraith | Phases through walls; only hittable with magic weapons | Mid |
| Giant spider | Poisons on hit; spins movement-slowing webs | Short |
| Stone golem | High AC, slow, immune to bleed; drops heavy armor | Short |
| Necromancer | Summons undead minions; boss-tier on deep levels | Mid |
| Spellcaster enemy | INT-based, casts fireballs and buffs allies | Mid |
| ✅ ~~Regenerating enemies~~ | ~~Trolls passively heal each turn; requires fast kills or fire~~ (covered by HP/MP regen system — Troll race has high baseHpRegen) | ~~Short~~ |
| Behavior tree AI | Composable behavior trees replacing switch-based AI | Mid |
| ✅ ~~A* pathfinding~~ | ~~Smart enemy movement; tactical positioning~~ | ~~Mid~~ |
| Boss encounters | Unique enemies on set levels with special AI and guaranteed drops | Mid |
| **Unique / named enemies** | **Hand-authored enemies that bypass the race × class formula — analogous to unique items. Fixed stats, unique abilities, guaranteed drops, custom AI. Serve as memorable encounters (floor bosses, quest targets, lore characters). Complement the procedural race+class system with authored punctuation.** | **Mid** |
| Pet / summon system | Spells or items to spawn temporary combat allies | Mid |
| Ally NPCs | Recruit fallen enemies or NPCs as followers | Mid |
| **Enemy item pickup** | **Enemies can spend a turn picking up items from the floor, same action economy as the player. AI decides when picking up is worthwhile vs. continuing to fight or chase.** | **Short** |
| **Enemy inventory & equipping** | **Enemies maintain a live inventory and can spend a turn equipping a picked-up item (same rules as player). AI evaluates whether a found item is an upgrade. Complements the spawn-time "Enemy equipment system" with runtime gear management.** | **Short** |
| **Faction system** | **Entities belong to factions (e.g. undead, goblinoid, beast, demon, player). Factions have a hostility matrix defining relationships (hostile, neutral, allied). Not all enemies ally against the player — rival factions fight each other. Neutral creatures (animals, golems) only attack if provoked. Player faction interactions TBD (reputation, disguises, ally NPCs). Enables emergent multi-sided combat encounters.** | **Mid** |
| **Group / pack spawning** | **Author group templates ("pack of wolves", "goblin raid", "wolf pack + alpha") with a roster, relative level/power ratios between members, and optional group-discount. Engine picks individual and group templates from the same pool against the enemy budget. Sibling system to the power-budget generator — see `docs/gamedesign/power-budget.md` §5.4.** | **Mid** |
| **Class equipment restrictions** | **Each class declares an optional allow-list or forbid-list of base-type categories / slots (e.g. mages forbid heavy armor, warriors forbid cloth hats, rogues favor light). Fed into `equipEnemy`'s `allowedSlots` and `item-gen` category filtering so a spawned Mage never rolls a plate helm and a Warrior never rolls a wizard hat. Applies to both enemy spawn and player starting equipment — keeps race×class combos visually and mechanically coherent.** | **Short** |

## Content & Worldbuilding

| Idea | Description | Scale |
|------|-------------|-------|
| **Multi-floor navigation** | **Go back to upper floors via ascending stairs. Multiple staircase pairs per level (bigger maps). Trapdoors/hatches: open (visible fall), hidden (trap), locked (key). One-way-down falls — return only by finding ascending stairs elsewhere.** | **Long** |
| ✅ ~~**Power budget system**~~ | ~~**Every entity, item, trap, and enchantment has a calculable "power value" derived from its stats. Foundation metric that all generation systems use to balance content.**~~ | ~~**Mid**~~ |
| ✅ ~~**Depth-based difficulty scaling**~~ | ~~**Each floor has a difficulty score (base + depth modifier). Drives spawn budgets and gates content. More traps, stronger enemies, and better loot as depth increases.**~~ | ~~**Mid**~~ |
| ✅ ~~**Smart item generation**~~ | ~~**When generating loot, pick base item + enchantments that fit the floor's difficulty budget. Strong base + no enchants OR weak base + powerful enchants — keeps loot varied but balanced.**~~ | ~~**Mid**~~ |
| ✅ ~~**Difficulty-gated content**~~ | ~~**Certain enemies, traps, and items only appear above a difficulty threshold. No fire traps on floor 1; no legendary swords on floor 2.**~~ | ~~**Short**~~ |
| ✅ ~~**Enemy equipment system**~~ | ~~**Enemies are base templates (race+class) that get procedurally equipped with items/enchantments scaled to floor difficulty. Naked goblins on floor 1, fully enchanted goblins on floor 10. Drop all equipment on death — equipped-enemy loot is emergent (kill the Iron Helm Orc → get an Iron Helm). Traditional loot tables still used for chests, quest rewards, shops, and non-equipped bonus drops. _Trigger for unifying `enemy()` + `player()` builders into a shared `creature()` builder (see architecture-roadmap.md 2.2)._**~~ | ~~**Mid**~~ |
| Dungeon themes / biomes | Cavern, Crypt, Goblin Warren, Fungal Grove, Lava Pit, Library, Prison | Mid |
| Special rooms | Shrines, trap gauntlets, armoury caches, ritual chambers | Mid |
| Environmental hazards | Acid pools, fire traps, spike traps, gas vents, crumbling floors | Mid |
| Destructible terrain | Walls weaken after hits for puzzle-combat moments | Mid |
| Room spawn tracking | Flag rooms as `spawned` to prevent enemy/item re-population on revisit. Prerequisite for multi-floor | Short |
| Darkness mechanic | Unlit rooms reduce FOV; torches provide visibility | Short |
| Tavern hub | Safe room between levels with NPC barkeeper, trading, quest-givers | Mid |
| Merchant NPC | Roaming trader in random rooms; buys/sells gear | Mid |
| Wise hermit / quest-giver | NPC offering side missions (slay 5 orcs, fetch artifact) | Mid |
| Lore system | Inscriptions, books, prophecy messages hinting at upcoming threats | Short |
| Monster codex / bestiary | Unlock entries for each enemy with stats and lore | Short |
| Death echoes | Ghosts of dead adventurers appear, warn of danger | Short |
| Procedural gen variety | Cellular Automata, Drunkard's Walk, BSP alongside room-corridor | Mid |

## UI / UX

| Idea | Description | Scale |
|------|-------------|-------|
| ✅ ~~Main menu screen~~ | ~~New Game, Continue, Settings, Quit~~ | ~~Short~~ |
| ✅ ~~Pause menu~~ | ~~ESC → resume, settings, controls reference, quit~~ | ~~Short~~ |
| ✅ ~~Drag-and-drop inventory~~ | ~~Visual grid with clickable slots and item comparison~~ | ~~Mid~~ |
| ✅ ~~Item tooltips~~ | ~~Hover to see stats in inventory/equipment panels~~ | ~~Short~~ |
| Item comparison on hover | Compare hovered item stats with currently equipped gear | Short |
| ✅ ~~Equipment slot display~~ | ~~HUD showing what's in each slot with icons~~ | ~~Short~~ |
| Floating damage numbers | Numbers float above entities on hit/heal | Short |
| ✅ ~~Minimap~~ | ~~Corner overlay showing explored areas and current position~~ | ~~Mid~~ |
| ✅ ~~Death screen summary~~ | ~~Final stats: kills, depth, items, time survived~~ | ~~Short~~ |
| Keybind reference panel | In-game controls cheat sheet (press ?) | Short |
| Tutorial / onboarding | Interactive walkthrough of movement, combat, inventory | Mid |
| ✅ ~~Enemy info tooltip~~ | ~~Click/examine visible enemies to see HP, type, resistances~~ | ~~Short~~ |
| ✅ ~~Targeting UI~~ | ~~Visual cursor for selecting ranged attack targets~~ | ~~Mid~~ |
| Status effect icons | Small HUD icons for active buffs/debuffs with timers | Short |
| ✅ ~~Combat log panel~~ | ~~Scrollable dedicated combat history panel~~ (merged into enhanced log panel) | ~~Short~~ |
| Log bookmarks / pins | Bookmark key log messages; toggle "pinned only" view to see highlights | Short |
| Experience bar | XP progress toward next level | Short |
| ✅ ~~**Mouse click-to-move**~~ | ~~**Click a tile on the canvas to move one step toward it**~~ | ~~**Short**~~ |
| ✅ ~~**Multi-turn auto-pathing**~~ | ~~**Click a distant tile → character walks the full path over multiple turns, auto-stopping on enemy detection or obstacle**~~ | ~~**Mid**~~ |
| ✅ ~~**Tile hover highlight**~~ | ~~**Highlight the tile under the mouse cursor on the canvas**~~ | ~~**Short**~~ |
| ✅ ~~**Tile info on hover**~~ | ~~**Show tile/entity info (terrain, enemy stats, items) in a tooltip or side panel when hovering**~~ | ~~**Short**~~ |
| **Right-click context menu** | **Context actions on tiles/entities: examine, attack, pick up, interact** | **Short** |
| Screen shake / camera effects | Brief visual kick on crits and spell casts | Short |
| Smooth transitions | Fade/slide between screens, inventory open/close, level change | Short |
| Responsive layout | HUD adapts to different screen sizes | Mid |
| ❌ ~~Mobile touch controls~~ | ~~On-screen D-pad and hotbar taps for mobile browsers~~ | ~~Mid~~ |
| ✅ ~~Settings menu~~ | ~~Graphics, audio, gameplay speed, accessibility options~~ (renderer toggle only for now) | ~~Mid~~ |
| Fullscreen toggle | Seamless windowed ↔ fullscreen switch | Short |
| Visual theme selector | Dark, light, retro, high-contrast UI themes | Short |
| Graphic pack selector | Choose between different sprite/tile packs; hot-swap at runtime | Short |
| Translation / i18n | Multi-language support for UI text, messages, and item names | Mid |

## Accessibility

| Idea | Description | Scale |
|------|-------------|-------|
| Colorblind modes | Deuteranopia, Protanopia, Tritanopia palettes | Short |
| High-contrast mode | Bold text, simplified tiles for visual impairment | Short |
| Font size adjustment | Configurable text size for HUD and log | Short |
| Input remapping | Customizable keybindings with conflict detection | Mid |
| Screen reader labels | Accessible descriptions for UI elements | Mid |
| Voice narration | Optional TTS for message log | Long |

## Technical / Architecture

| Idea | Description | Scale |
|------|-------------|-------|
| ✅ ~~Save / load system~~ | ~~JSON serialization of World state to localStorage; version tags~~ | ~~Mid~~ |
| ✅ ~~Save slot manager~~ | ~~Multiple named saves with metadata (level, playtime, date)~~ | ~~Mid~~ |
| ✅ ~~Spatial index~~ | ~~Spatial hash grid for O(1) position queries instead of O(n) iteration~~ | ~~Mid~~ |
| ✅ ~~Entity query DSL~~ | ~~Type-safe `world.query().with([Position, Fighter]).build()` API~~ | ~~Mid~~ |
| Deterministic seeding | Hash-based RNG seeding for reproducible dungeon gen and combat | Short |
| Event replay system | Log all events for deterministic session replay and debugging | Mid |
| Undo / redo stack | Record player actions; rewind-one-turn feature | Mid |
| ✅ ~~Testing utilities~~ | ~~WorldBuilder, EntityBuilder, mock renderers for unit tests~~ | ~~Mid~~ |
| System debug profiler | Instrument system `run()` times; FPS/entity/memory overlay | Short |
| Entity inspector GUI | Dev overlay showing all entities and component values live | Mid |
| ✅ ~~Hot reload for content~~ | ~~Watch `/content/` and reload templates without restart~~ | ~~Short~~ |
| Data-driven config | Move constants to JSON/YAML; difficulty flags swap configs | Short |
| ✅ ~~Component validation~~ | ~~Enforce consistency (Fighter requires Position, etc.)~~ | ~~Short~~ |
| Particle system | Canvas-based visual effects (blood spray, item glow, spell VFX) | Mid |
| Plugin / hook architecture | Lifecycle hooks (onCreate, onDestroy) for modding support | Long |
| Mod manager | Manifest-based mod spec; auto-load from `/mods/` | Long |
| WASM for hot paths | Compile FOV/pathfinding/gen to WebAssembly if profiling warrants | Long |
| PWA / offline mode | Service worker caching for offline play | Short |
| Cheat console | Dev command interpreter for spawning, teleporting, testing | Short |

## Meta-Game & Social

| Idea | Description | Scale |
|------|-------------|-------|
| High score tracking | Local leaderboard: best depth, kills, playtime | Short |
| Achievement system | Unlock badges for milestones (reach floor 10, no-heal run, etc.) | Mid |
| Dungeon seeds | Enter seed to generate identical dungeon; share with friends | Short |
| Daily challenge | Fixed-seed run per day for global comparison | Mid |
| Run replay | Record inputs + seed for deterministic replay | Mid |
| Speedrun timer | Built-in stopwatch with splits | Short |
| Screenshot & share | One-click capture of death screen with stats and seed | Short |
| Cosmetic unlockables | ASCII skins, weapon sprites, UI themes earned through achievements | Mid |
| Difficulty modifiers | Toggle optional rules for higher score multipliers | Short |
| New Game+ | Stronger enemies, higher multipliers on second playthrough | Mid |
| Prestige system | Reset progress for permanent multipliers or cosmetics | Mid |
| Practice / sandbox mode | Unlimited lives, adjustable difficulty for learning | Short |
| Player profiles | Local profile with lifetime stats and favorites | Short |
| Incremental progression | Permanent unlocks outside runs earned through cumulative stats | Mid |

---

_Last updated: brainstorm session. Add your own ideas below or tag existing ones._
