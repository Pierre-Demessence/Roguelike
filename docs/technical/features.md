# Features

| Feature | Status | Description |
|---------|--------|-------------|
| Procedural dungeon generation | ✅ | Random rooms + corridor tunneling |
| Turn-based movement | ✅ | Cardinal movement via arrow keys |
| Field of view | ✅ | Recursive shadowcasting, fog of war |
| Melee combat | ✅ | D&D-style dice combat: 1d20 hit roll vs EV, weapon dice + STR mod - AC |
| Ranged combat | ✅ | Fire equipped ranged weapons (e.g. hand crossbow) at visible enemies via the shared targeting mode (`f` keybind, or click an in-range visible enemy with a ranged weapon equipped). Distance-based accuracy falloff (`accuracyFalloffPerTile`), weapon-specific `range`, strict friendly fire (Bresenham trajectory hits the first fighter on the line), DEX-driven accuracy (mirrors throw), STR-driven damage (mirrors melee). Reuses `resolveAttack` and the throw `ItemThrown` event. V1: infinite ammo. |
| Monster AI | ✅ | Chase behavior when visible to player; generic canMove/canAttack behavior flags for diverse entity archetypes |
| Monster types | ✅ | Procedural race×class enemies: Human, Dwarf, Elf, Orc, Troll races combined with Warrior, Rogue, Mage classes; Troll is classless, Construct race for test dummies |
| Race/Class system | ✅ | Race/class compatibility matrix; race-based HP/MP/stat derivation; class-over-race actor colors for tintable sprites; race-level inventory/equipment capability flags for non-gear bodies; procedural enemy generation from all valid race×class combinations |
| Permadeath | ✅ | Permadeath mode (default): auto-save only, character and saves deleted on death. Adventure mode: auto + manual saves, no deletion on death |
| Items (health potions) | ✅ | Pickup, inventory, use |
| Equipment system | ✅ | 10 slots (MainHand, OffHand, Body, Head, Feet, Hands, Cloak, Ring1, Ring2, Amulet), symmetrical hand slots for one-handed weapons/shields, paired ring slots, direct paired-slot drag moves/swaps, dual wield with accuracy penalties, independent dual-shield blocks, two-handed weapons, equip requirements (STR/DEX/INT/AGI), inventory swapping |
| Material × Base Type system | ✅ | 22 base types × 24 materials; tag-based material compatibility (`materialTags` × `compatibleBaseTags`) with explicit allow/block overrides; procedural item generation; stats computed from base type + material modifiers; shields are block-only |
| Attributes | ✅ | 8 stats (STR/DEX/INT/CON/AGI/WIL/PER/LCK) with modifier = stat - 10 |
| Character XP & leveling | ✅ | All fighters gain XP from kills, level up with threshold scaling, and gain per-level stats via explicit `statGrowth` or weighted `baseStats` fallback with disparity + excluded stats |
| HP & MP bars | ✅ | Visual HP + MP display in HUD |
| Descending stairs | ✅ | Generate new level, persist player stats |
| Message log | ✅ | Colored, stacking repeated messages |
| HP bar | ✅ | Visual health display |
| ASCII / Tiles renderer toggle | ✅ | F5 toggles between ASCII and canvas pixel art tiles; external sprite packs support exact sprites, ordered tag fallback rules, weighted terrain variants, terrain material colors, and chromakey tinting from material/terrain/race/class colors |
| ECS component stores | ✅ | World class with Map<EntityId, Component> stores, replacing composite Entity objects |
| System registration | ✅ | Formal System interface with turn-based loop: PlayerAction → AI → FOV → Render |
| Event bus | ✅ | Queue-and-flush EventBus decouples systems; combat emits typed events instead of writing directly to MessageLog |
| Main menu | ✅ | HTML overlay on launch with New Game and Settings buttons |
| Pause menu | ✅ | ESC during gameplay; Resume, Settings, Quit to Menu |
| Save / load system | ✅ | JSON localStorage saves with versioned blobs, per-character slots (1 auto + 1 manual), save modes (permadeath/adventure), continue/load/delete flows |
| Settings screen | ✅ | Context-aware: per-save settings (renderer toggle, reset layout) shown in-game only; global preferences placeholder on main menu |
| Death screen | ✅ | "You Died" overlay with depth reached and enemies killed stats |
| UI Manager | ✅ | Signal-based screen stack navigation via Preact + @preact/signals; push/pop/replace with computed topScreen |
| Preact UI layer | ✅ | Declarative UI overlays via Preact (3KB); engine state bridged through @preact/signals |
| Floating panel system | ✅ | Draggable, resizable, collapsible floating panels with background opacity, edge snapping, z-ordering, per-save persistence, keyboard shortcuts (i/c/l) |
| Character panel | ✅ | Floating panel with paper-doll equipment grid + stats (HP, MP, Depth as text, STR/DEX/INT, AC/EV) |
| Inventory panel | ✅ | Floating panel with flex-wrap backpack items, HTML5 drag-and-drop (equip/unequip/reorder/drop), cross-panel DnD to Character panel |
| HUD strip | ✅ | Always-visible compact HP/MP/Depth bar at bottom of viewport |
| Message log panel | ✅ | Enhanced floating log panel: 7 message categories (combat/loot/discovery/system/dialogue/status/environment), toggleable filter pills, text search, compact/detailed view modes, turn-based grouping with separators, expandable dice-roll detail on combat messages, importance styling (minor/normal/important/critical with pulse animation), scroll-to-bottom "New messages" button, clipboard export, per-save filter & view preferences |
| Path aliases | ✅ | `@/` → `src/` for clean imports via tsconfig + vite |
| Tile hover highlight | ✅ | Semi-transparent overlay on the tile under the mouse cursor; bright on visible tiles, dim on explored-only |
| Mouse click-to-move | ✅ | Click any tile to move one step toward it (or attack an adjacent enemy); same-tile click waits |
| Panel launcher | ✅ | Non-closable floating toolbar with icon buttons to toggle Character, Inventory, Log panels and open the Main Menu; active-state highlighting for open panels |
| Testing utilities | ✅ | Vitest test runner + helpers: EntityBuilder (fluent entity assembly), createTestMap, createMockRenderer, createTestContext; collocated tests (*.test.ts next to source) |
| Auto-pathing | ✅ | Click distant tile → A\* pathfinding walks the full route over multiple turns; auto-stops on enemy detection, damage, obstacle, or any input |
| Test room / sandbox | ✅ | Main menu "Test Room" mode: single open room, all items in a grid, passive + hostile target dummies for combat testing |
| Tooltips | ✅ | Map tile hover tooltips (entity names, levels, item categories; hidden for plain Floor/Wall); inventory/equipment tooltips (full item stats, requirements, effects); empty slot name tooltips; viewport-aware positioning (top-right of cursor with flip) |
| Character creation screen | ✅ | Name input (blank default + randomize), race/class selection with stat deltas from configurable baseline, sprite preview, save mode toggle; greyed-out incompatible classes; 3-column layout |
| Right-click context menu | ✅ | Context-sensitive actions on canvas tiles (Attack, Examine, Pick up, Descend, Move to/Move here, Wait) and inventory/equipment items (Use, Equip, Unequip, Drop); dismissed on Escape, outside click, or keyboard input |
| HP / MP regeneration | ✅ | Passive per-turn regen for all entities; CON drives HP regen, INT drives MP regen; per-race base regen rates (Troll: fast, Construct: none); fractional accumulation; shown on character panel |
| Gold currency | ✅ | Scalar gold on Fighter component; floor gold entities (GoldDrop) with '$' glyph; enemies drop gold on death; auto-pickup on walk-over; GoldPickedUp events; HUD display; save/load support with backward-compatible deserialization |
| Class starting equipment | ✅ | Each class defines a `startingEquipment` loadout (base type + material pairs); Warrior: iron long sword, buckler, armor, helmet; Rogue: iron dagger, leather boots, gloves; Mage: wood club, cloth robe, hat; auto-equipped on new game via `equipStartingItems` helper |
| Encyclopedia panel | ✅ | Read-only knowledge browser: tabbed view (Races, Classes, Items, Materials, Consumables); master-detail layout with stat cards; combination picker for race×class and base type×material previews; sprite rendering (tiles mode); cross-tab navigation via clickable compatibility chips; keybind `e`, launcher button |
| Targeting system | ✅ | Generic targeting mode for abilities/items: enter/cancel/confirm flow with configurable range (min/max), LOS checks, AoE shape preview (single, radius, cone, line, cross, square), trajectory rendering via Bresenham line, range overlay, per-tile validation, tooltip override; keyboard (Escape to cancel) + mouse (click confirm, right-click cancel, hover preview) input; blocks all non-targeting input while active |
| Throw items | ✅ | Throw any inventory item at a target tile via targeting mode: STR-based range (`BASE_THROW_RANGE + strMod`), DEX-based accuracy (scales with distance), STR shortfall at max range; uses weapon dice if available, else default 1d2 + strMod; combat resolution on impact (dodge check, damage, potion effects applied to target); log ordering guaranteed ("Threw X" before combat/effect messages); tooltip shows accuracy %, damage dice, range info; 14 integration tests |
| DevTools panel | ✅ (DEV-only) | Floating cheat/debug panel mounted only in `import.meta.env.DEV`. Sections: Player (Heal, God Mode toggle, Hurt, Set Stat), World (Reveal Map, Floor Jump, Kill All), Inspection (Disable FOV, Show All Entities — render-only), Spawn (Enemy/Item/Potion/Give via context-menu pickers + targeting), Debug (Teleport, Kill, Inspect via targeting). Panel state never persisted to saves. |
