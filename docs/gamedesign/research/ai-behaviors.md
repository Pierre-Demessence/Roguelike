# AI Behavior System — Design Document

> Game design reference for enemy and NPC intelligence.
> Covers architecture options, behavior catalog, and integration with future systems.

---

## Current State

The AI system is simple and functional:

- **`basic`**: Tracks the player via line-of-sight, chases the last known position, attacks when adjacent. Governed by `canAttack` and `canMove` flags.
- **`confused`**: Does nothing (placeholder for status effects).
- All AI entities share the same pathfinding (greedy step-toward-target with diagonal/axis fallback).
- Combat uses the generic action executor — same code path as player actions.
- `allowedActions` capability set exists but isn't used by the decision layer yet.

---

## AI Pipeline Overview

An entity's AI runs through 6 components each tick. They form a **one-way data pipeline** — each component consumes the output of the previous one and produces input for the next. No component calls back into a previous one.

```
 PERCEIVE ──> REMEMBER ──> EVALUATE ──> DECIDE ──> PATHFIND ──> EXECUTE
 "What can    "What do     "Which       "What      "Which       "Do the
  I see?"      I know?"     target       should     step gets    action"
                            matters      I do?"     me closer?"
                            most?"
```

### 1. PERCEIVE — Sensory Input

Scans the entity's surroundings to build a list of what's visible right now.

- **Input**: Entity position, FOV/raycast, map tiles
- **Output**: List of `{ entityId, position, type }` for all visible entities, items, terrain
- **Current**: Hardcoded LOS check for one target (player). Uses map tile visibility.
- **Future**: Per-entity FOV or raycast checks. Sensory modes (sight, tremorsense, blindsight).

### 2. REMEMBER — Working Memory

Merges current perception with past knowledge. Updates last-known positions. Ages or forgets old entries.

- **Input**: Current perception results + stored memory from prior ticks
- **Output**: A "world model" — everything the entity knows, including things it can't currently see
- **Current**: `lastKnownPlayerPos` (one position for one target)
- **Future**: `knownEntities: Map<EntityId, { pos, lastSeen, faction, threat }>`. Forgetting curve based on intelligence stat.

### 3. EVALUATE — Target/Priority Assessment

Looks at known entities and scores them. Decides what the most important target is (or if there's none).

- **Input**: Known entities from memory + faction hostility matrix + entity's own state (HP, inventory needs)
- **Output**: Prioritized target (or null) + situational flags ("outnumbered", "loot nearby", "low HP")
- **Current**: Doesn't exist as a separate step — the player is always the target.
- **Future**: Score function: `threat(entity) = hostility × proximity × power`. Consider: "is an item on the ground more valuable than continuing to fight?"

### 4. DECIDE — Behavior Selection

Given the situation (target, flags, self-state), picks an action to perform.

- **Input**: Target from EVALUATE + situational flags + behavior configuration
- **Output**: Intended action: `move-toward`, `attack`, `pickup`, `flee`, `wander`, etc.
- **Current**: `basicAI()` — if adjacent attack, else chase, else idle.
- **Future**: **This is where the 4 architecture options (A–D) live.** Strategy map, behavior composition, or behavior tree — all implement this one component.

### 5. PATHFIND — Navigation

Given "move toward X" or "move away from Y", computes the next step.

- **Input**: Current position + target position + map (walls, doors, hazards)
- **Output**: `{ dx, dy }` — one-tile step for this turn
- **Current**: Greedy step-toward with fallback axes.
- **Future**: A\*, Dijkstra maps, flow fields. Flee = invert direction.

### 6. EXECUTE — Action Dispatch

Takes the decided action and makes it happen in the game world.

- **Input**: A `WorldAction` (move, pickup, equip, attack via bump, etc.)
- **Output**: `ActionResult` (ok, blocked, missing-component, invalid)
- **Current**: `executeWorldAction()` — already entity-agnostic and complete.
- **Future**: Add new action types (ranged attack, cast spell, use ability).

### Component Relationships

All connections are **one-way signals** — no callbacks:

| From → To | Coupling | Notes |
|---|---|---|
| PERCEIVE → REMEMBER | Signal | Perception produces a snapshot; memory merges it |
| REMEMBER → EVALUATE | Signal | Evaluate reads memory, doesn't modify it |
| EVALUATE → DECIDE | Signal | Decide receives target + flags, doesn't know how they were scored |
| DECIDE → PATHFIND | Signal | Decide says "go toward X"; pathfinding computes the step |
| PATHFIND → EXECUTE | Signal | Pathfind produces `{dx,dy}`; executor runs the action |
| DECIDE → EXECUTE | Direct | Non-movement actions (pickup, drink potion) skip pathfinding |

### Independence of Components

- **PERCEIVE** is independent of behavior architecture (Options A–D don't affect it)
- **PATHFIND** is independent of behavior architecture (A\* works the same whether decisions come from strategy map or behavior tree)
- **EXECUTE** is already done and independent of everything upstream
- **REMEMBER** expands its schema when more target types are needed, but its mechanism is the same
- **EVALUATE** is loosely coupled to DECIDE — just passes data (target + flags)
- **DECIDE** is the **only** component affected by the Options A–D choice

This means: per-entity FOV perception, Dijkstra pathfinding, and faction-aware target selection can all be developed independently and in any order.

---

## Architecture Options

### Option A: Extended Enum (current pattern)

Add more cases to the `switch (ai.type)` block.

```
switch (ai.type) {
  case 'basic':      basicAI(...);      break;
  case 'wander':     wanderAI(...);     break;
  case 'territorial': territorialAI(...); break;
  ...
}
```

| Pros | Cons |
|------|------|
| Zero refactoring needed | Gets unwieldy at 8+ types |
| Easy to understand | No composition — behaviors are monolithic |
| Minimal abstraction | Shared logic (aggro, flee) gets duplicated |

### Option B: Strategy Map

Each AI type is a standalone function registered in a lookup map. The system dispatches by name.

```
const AI_STRATEGIES: Record<string, AIStrategy> = {
  basic:       basicStrategy,
  wander:      wanderStrategy,
  territorial: territorialStrategy,
};

function processAI(ctx, ...) {
  const strategy = AI_STRATEGIES[ai.type];
  strategy(ctx, ai, ...);
}
```

| Pros | Cons |
|------|------|
| Clean dispatch, easy to add new types | Still monolithic per-type — shared sub-behaviors require manual extraction |
| Types are self-contained files | No formal composition |
| Test each strategy independently | Swapping strategy at runtime requires type change |

#### Runtime Strategy Swapping

A strategy swap happens by mutating the `ai.type` field on the entity's AI component. Since `ai.type` is just a string key into the lookup map, changing it changes which function runs next tick.

**When does swapping happen?**

- **Status effects**: A "Confuse" spell sets `ai.type = 'confused'` (and stores `ai.previousType = 'basic'` to restore later). When the effect expires, `ai.type` is restored.
- **Phase transitions**: A boss at 50% HP switches from `'boss-phase1'` to `'boss-phase2'`. The phase-check can live inside the strategy itself (self-transitions) or in a wrapper function.
- **Aggro/calm transitions**: A `'wander'` creature spots the player and swaps to `'basic'`. When the player escapes, it swaps back. This needs state: `ai.previousType` or `ai.defaultType` to know what to return to.
- **Flee trigger**: Any strategy can check HP and swap to `'flee'`. Flee itself swaps back when safe.

```
// Example: flee trigger as a shared helper
function maybeFlee(ai: AI, ctx: ActionContext): boolean {
  if (!ai.fleeThreshold) return false;
  const fighter = ctx.world.fighters.get(ctx.entityId);
  if (fighter && fighter.hp / fighter.maxHp < ai.fleeThreshold) {
    ai.previousType = ai.type;
    ai.type = 'flee';
    return true;
  }
  return false;
}

// Inside basicStrategy:
function basicStrategy(ctx, ai, playerId, ...) {
  if (maybeFlee(ai, ctx)) return;  // exits if now fleeing
  // ... normal chase/attack logic
}
```

**What state needs preserving across swaps?** The AI component carries persistent state: `lastKnownPlayerPos`, `spawnPos`, `turnsWithoutSight`, etc. This state survives across type swaps since it's on the component, not the function. Each strategy reads whatever subset it needs and ignores the rest.

**Key limitation**: Strategy functions are independent — they don't know about each other. A `territorial` strategy has to duplicate some `basic` logic plus add leash checks. Helper functions mitigate this (extract `chase()`, `attackIfAdjacent()`, `wander()` as shared utilities), but the composition is manual and lives in imperative code, not data.

### Option C: Behavior Composition (Layered)

Instead of a single `type`, the AI component carries a set of behavioral layers that compose:

```
AI {
  idle: 'wander' | 'patrol' | 'stand' | 'sleep';
  aggro: 'los' | 'proximity' | 'provoked' | 'always';
  engage: 'melee-chase' | 'ranged-kite' | 'support-buff' | 'summon';
  disengage: 'chase-forever' | 'leash' | 'lose-interest';
  flee?: { hpPercent: number; behavior: 'run' | 'teleport' | 'beg' };
  loot?: 'opportunistic' | 'greedy' | 'never';
}
```

Each layer is a small function. `processAI` runs them in a priority chain:
1. Check flee condition → if triggered, run flee behavior
2. Check aggro condition → if aggroed, run engage behavior
3. Check disengage condition → if target lost, run disengage or fall back to idle
4. Otherwise, run idle behavior

| Pros | Cons |
|------|------|
| Huge combinatorial variety from few primitives | More complex to implement and debug |
| Easy to create unique enemies by mixing layers | Interactions between layers can surprise |
| Natural place for flee, loot, and other cross-cutting concerns | Needs careful state management (who is aggroed, since when, etc.) |
| Data-driven — can define in content files | Larger AI component serialization |

#### Detailed Cons

**Interactions between layers can surprise:**
Layers are designed independently but run together. Unexpected combinations arise:
- An entity with `engage: 'ranged-kite'` and `flee: { behavior: 'run' }` might oscillate — kite moves it away from the player, then flee triggers, then flee pushes it even further, then it loses aggro, then it walks back via idle-wander, then it re-aggros and kites again. The entity ends up ping-ponging. Fix: add a "cooldown" or "hysteresis" between state transitions.
- An entity with `loot: 'greedy'` and `engage: 'melee-chase'` might interrupt a fight to pick up a potion at its feet, then resume attacking. Is that a bug or a feature? Depends on whether you consider it "smart" or "distractible." Fix: layer priority must be clearly defined — engage always beats loot, or loot only during idle.
- An entity with `idle: 'patrol'` and `disengage: 'leash'` that gets aggroed at the edge of its leash radius. It chases for one tick, leaves leash range, disengages, walks back, re-aggros, chases, disengages — infinite loop. Fix: add a minimum engagement duration or a re-aggro cooldown.

**Needs careful state management:**
The AI component grows with per-layer state:
- `aggro` layer needs: `aggroTarget`, `aggroedSince` (turn number), `aggroSource` (what triggered it — LOS, damage, faction)
- `disengage` layer needs: `turnsSinceLastSeen`, `leashRadius`, `spawnPos`
- `flee` layer needs: `isFleeing`, `fleeStartTurn`, `fleeDirection`
- `patrol` layer needs: `waypoints`, `currentWaypointIndex`, `patrolDirection`
- `engage` layer might need: `preferredRange`, `lastAttackTurn`

This state must be serialized for save/load. Each layer contributes fields to the AI component, making it larger and harder to validate. A typo in one layer's state field can subtly break another layer.

**Larger AI component serialization:**
All layer configuration + runtime state goes into the AI component. A `basic` enemy today has ~5 fields. A composed enemy might have 15-20. Save file sizes grow, and the deserialization/validation code becomes proportionally more complex. Each new layer type adds new optional fields — the AI component schema becomes a union of all possible layer schemas.

**Debugging "why did it do that?":**
When an entity behaves strangely, you need to trace through the priority chain: which condition fired? Which layer executed? What state did it read? With Option B, you read one function. With Option C, you read the priority chain runner + the specific layer functions + their state interactions. Adding logging/debug output to each layer helps but bloats the output.

### Option D: Behavior Tree (Full)

A behavior tree (BT) is a tree data structure where each node represents a decision or action. The tree is traversed **from root to leaf** every tick, and the traversal rules determine which action actually executes. This is the standard AI architecture in commercial games (Halo, Unreal Engine, etc.).

#### Core Node Types

There are three categories of nodes, and every BT is built from combinations of them:

**1. Leaf Nodes** — The things that actually DO something or CHECK something:
- **Action**: Performs a game action and returns Success or Failure. Examples: `MoveToward(target)`, `MeleeAttack`, `PickupItem`, `Wander`.
- **Condition**: Checks a game state predicate and returns Success or Failure without doing anything. Examples: `CanSeePlayer?`, `HpBelow(30%)?`, `HasTarget?`, `IsAdjacentTo(target)?`.

**2. Composite Nodes** — Control flow nodes that have multiple children and decide which children to run:
- **Selector** (OR logic, also called "Fallback"): Tries each child left-to-right. Returns Success as soon as ANY child succeeds. Returns Failure only if ALL children fail. Think of it as "try plan A, if that fails try plan B, if that fails try plan C."
- **Sequence** (AND logic): Runs each child left-to-right. Returns Failure as soon as ANY child fails. Returns Success only if ALL children succeed. Think of it as "do step 1, then step 2, then step 3 — but abort if any step fails."

**3. Decorator Nodes** — Wrappers around a single child that modify its result:
- **Inverter**: Flips Success↔Failure (logical NOT).
- **Repeater**: Runs child N times or until failure.
- **Succeeder**: Always returns Success (forces a sequence to continue even if the child fails).
- **UntilFail**: Keeps running child until it returns Failure.

#### How Traversal Works (Step by Step)

Every game tick, the tree is traversed from the root. Here's a concrete example:

```
Selector (root)                           ← "Pick the first plan that works"
  ├── Sequence [Flee]                     ← "Plan A: Flee if low HP"
  │   ├── Condition: HpBelow(30%)         ← Check: am I low HP?
  │   └── Action: MoveAwayFrom(player)    ← If yes: run away
  │
  ├── Sequence [Attack]                   ← "Plan B: Attack if adjacent"
  │   ├── Condition: CanSeePlayer         ← Check: can I see the player?
  │   ├── Condition: IsAdjacentTo(player) ← Check: am I next to them?
  │   └── Action: MeleeAttack(player)     ← If yes to both: hit them
  │
  ├── Sequence [Chase]                    ← "Plan C: Chase if I know where they are"
  │   ├── Condition: HasLastKnownPos      ← Check: do I have a target position?
  │   └── Action: MoveToward(lastKnown)   ← If yes: walk toward it
  │
  └── Action: Wander                      ← "Plan D: Nothing else to do, wander"
```

**Tick 1** — Enemy is at full HP, can see the player, and is 5 tiles away:
1. Root Selector tries first child → Sequence [Flee]
2. [Flee] runs `HpBelow(30%)` → **Failure** (HP is full)
3. [Flee] fails → Selector moves to next child → Sequence [Attack]
4. [Attack] runs `CanSeePlayer` → **Success**
5. [Attack] runs `IsAdjacentTo(player)` → **Failure** (5 tiles away)
6. [Attack] fails → Selector moves to next child → Sequence [Chase]
7. [Chase] runs `HasLastKnownPos` → **Success** (just saw the player)
8. [Chase] runs `MoveToward(lastKnown)` → **Success** (moves one tile closer)
9. Selector got a Success → done for this tick

**Tick 2** — Enemy moved adjacent to the player, still full HP:
1. Selector tries [Flee] → `HpBelow(30%)` → Failure → skip
2. Selector tries [Attack] → `CanSeePlayer` → Success → `IsAdjacentTo(player)` → **Success** → `MeleeAttack(player)` → **Success**
3. Done. Attack executed.

**Tick 3** — Player hit back hard, enemy is now at 20% HP:
1. Selector tries [Flee] → `HpBelow(30%)` → **Success** → `MoveAwayFrom(player)` → **Success**
2. Done. Flee executed. Even though the attack sequence would also succeed, `flee` has higher priority (it's first in the Selector), so it runs instead.

#### The "Running" State (Multi-Turn Actions)

In roguelikes each tick is one action, so this is less relevant. But in real-time games, BT nodes can also return **Running** (meaning "I'm not done yet, keep executing me next tick"). A `MoveToward` action might return Running for several ticks while the entity walks a path. Roguelikes are simpler: every node returns Success or Failure in one tick since each tick is exactly one action.

#### A More Complex Example (Boss with Phases)

```
Selector
  ├── Sequence [Phase 3: Berserk — below 25% HP]
  │   ├── Condition: HpBelow(25%)
  │   └── Selector
  │       ├── Sequence [Attack if adjacent]
  │       │   ├── Condition: IsAdjacentTo(anyEnemy)
  │       │   └── Action: MeleeAttack(nearest)
  │       └── Action: ChargeToward(nearest)         ← rushes even at allies
  │
  ├── Sequence [Phase 2: Kite — below 50% HP]
  │   ├── Condition: HpBelow(50%)
  │   └── Selector
  │       ├── Sequence [Too close — retreat]
  │       │   ├── Condition: DistanceTo(player) < 3
  │       │   └── Action: MoveAwayFrom(player)
  │       ├── Sequence [In range — ranged attack]
  │       │   ├── Condition: HasLineOfSight(player)
  │       │   └── Action: RangedAttack(player)
  │       └── Action: MoveToward(player)
  │
  ├── Sequence [Phase 1: Standard — above 50% HP]
  │   ├── Condition: CanSeePlayer
  │   └── Selector
  │       ├── Sequence [Summon if no minions]
  │       │   ├── Condition: MinionCount < 2
  │       │   └── Action: SummonMinion
  │       ├── Sequence [Attack if adjacent]
  │       │   ├── Condition: IsAdjacentTo(player)
  │       │   └── Action: MeleeAttack(player)
  │       └── Action: MoveToward(player)
  │
  └── Action: IdleStand
```

Phase transitions happen automatically because the HP conditions are checked every tick. No explicit state machine or type-swapping needed — the tree structure IS the decision logic.

#### How It Would Look in Code

```typescript
type BTResult = 'success' | 'failure';

interface BTNode {
  tick(ctx: ActionContext, ai: AI): BTResult;
}

class Selector implements BTNode {
  constructor(private children: BTNode[]) {}
  tick(ctx, ai) {
    for (const child of this.children) {
      if (child.tick(ctx, ai) === 'success') return 'success';
    }
    return 'failure';
  }
}

class Sequence implements BTNode {
  constructor(private children: BTNode[]) {}
  tick(ctx, ai) {
    for (const child of this.children) {
      if (child.tick(ctx, ai) === 'failure') return 'failure';
    }
    return 'success';
  }
}

class Condition implements BTNode {
  constructor(private predicate: (ctx: ActionContext, ai: AI) => boolean) {}
  tick(ctx, ai) {
    return this.predicate(ctx, ai) ? 'success' : 'failure';
  }
}

class ActionNode implements BTNode {
  constructor(private action: (ctx: ActionContext, ai: AI) => BTResult) {}
  tick(ctx, ai) { return this.action(ctx, ai); }
}

// Building the basic enemy tree:
const basicEnemyTree = new Selector([
  new Sequence([                                       // Flee
    new Condition((ctx) => hpPercent(ctx) < 0.3),
    new ActionNode((ctx) => moveAwayFromPlayer(ctx)),
  ]),
  new Sequence([                                       // Attack
    new Condition((ctx, ai) => !!ai.lastKnownPlayerPos),
    new Condition((ctx) => isAdjacentToPlayer(ctx)),
    new ActionNode((ctx) => meleeAttack(ctx)),
  ]),
  new Sequence([                                       // Chase
    new Condition((ctx, ai) => !!ai.lastKnownPlayerPos),
    new ActionNode((ctx, ai) => moveToward(ctx, ai.lastKnownPlayerPos!)),
  ]),
  new ActionNode((ctx) => wander(ctx)),                // Wander
]);
```

#### Why This Might Be Overkill

For a roguelike where most enemies have 2-4 decision points (am I hurt? can I see you? am I next to you?), the tree structure adds ceremony without much benefit:
- The tree builder code is verbose compared to a simple `if/else` chain
- Serializing/deserializing trees for save/load is significantly harder than flat data
- Visual BT editors (the main reason AAA studios use them) aren't available in our stack
- The tree traversal happens every tick for every entity — functionally identical to running the same `if/else` chain, just with more allocations

However, for complex bosses with 3+ phases and conditional sub-behaviors, BTs provide clean, readable, maintainable structure that flat code struggles with.

| Pros | Cons |
|------|------|
| Industry standard for game AI | Heaviest implementation — node types, tree builder, serialization |
| Visual authoring potential | Verbose for simple enemies (2-4 decisions become 10+ nodes) |
| Maximum flexibility and reuse | Hard to serialize/deserialize tree structures for save/load |
| Handles complex multi-phase bosses | Debugging requires tree traversal tracing |
| Natural priority system (tree order = priority) | No visual editor in our tech stack |
| Each node is independently testable | Overkill if most enemies use <5 decision points |

### Recommendation

**Start with Option B (Strategy Map)** for immediate needs. This is a minimal refactor from current code. Extract shared sub-behaviors (aggro detection, flee check, chase, wander) as helper functions that strategies can compose.

When the behavior catalog grows to 8+ types and combinations become important, **evolve toward Option C (Behavior Composition)**. The helper functions from Option B become the layers in Option C.

Skip Option D unless boss encounters need multi-phase scripted AI with interruptible sequences.

---

## Behavior Catalog

### Core Behaviors (Movement/Combat)

| Behavior | Description | Data Needed | Example Enemies |
|----------|-------------|-------------|-----------------|
| **`idle-stand`** | Stands still. Does nothing until aggroed. | — | Guards, sleeping enemies, statues |
| **`idle-wander`** | Random walk — picks a random adjacent passable tile each turn. | — | Animals, slimes, wandering skeletons |
| **`idle-patrol`** | Walks between waypoints or within a room boundary. Returns to patrol after losing aggro. | Waypoints or room bounds | Guards, sentries |
| **`idle-sleep`** | Like stand, but has reduced aggro range. Wakes on adjacent noise or damage. | Wake radius, noise threshold | Sleeping dragon, hibernating bear |
| **`chase-basic`** | Current behavior. Greedy step-toward-target. | — | Most melee enemies |
| **`chase-astar`** | Pathfinding via A*. Smarter routing around obstacles. | Pathfinder reference | Smart enemies, bosses |
| **`chase-pack`** | Like basic, but coordinates position with same-faction allies. Attempts flanking. | Faction membership | Wolves, goblin squads |
| **`ranged-kite`** | Maintains optimal range from target. Attacks at distance, retreats if too close. | Preferred range (e.g. 3-5 tiles) | Archers, spellcasters |
| **`ranged-snipe`** | Finds a static position with LOS and fires. Doesn't move unless LOS broken. | — | Turrets, crossbow skeletons |
| **`support-buff`** | Stay behind allies, buff them with spells/abilities. | Buff ability reference | Shamans, priests |
| **`support-heal`** | Stay near damaged allies, heal them. | Heal ability reference | Clerics, medics |
| **`summon`** | Summons minions while staying at range. Retreats if minions are depleted. | Summon template, max count | Necromancers, hive queens |
| **`territorial`** | Chases within a leash radius of spawn point. Returns home if target escapes. | Spawn position, leash radius | Room guardians, mini-bosses |
| **`ambush`** | Invisible/hidden until target enters range. First attack gets surprise bonus. | Reveal radius, stealth flag | Mimics, lurking assassins |
| **`berserk`** | Attacks the nearest entity — friend or foe. No self-preservation. | — | Confused/enraged enemies |

### Reactive Behaviors (Cross-Cutting Concerns)

These modify or override the primary behavior under certain conditions.

| Behavior | Trigger | Effect | Notes |
|----------|---------|--------|-------|
| **`flee-run`** | HP below threshold | Reverses chase direction — moves away from threat. | Threshold per-creature (e.g. 0.2 = flee at 20% HP). |
| **`flee-teleport`** | HP below threshold | Teleports to a random visible floor tile. | Requires teleport capability. |
| **`flee-beg`** | HP below threshold | Stops attacking, displays dialogue/emote. | For intelligent humanoids — could tie into faction/reputation. |
| **`aggro-los`** | Player enters line-of-sight | Switch from idle to engage. | Current default. |
| **`aggro-proximity`** | Player within N tiles (regardless of walls) | Switch from idle to engage. | For creatures with tremorsense, blindsight. |
| **`aggro-damage`** | Entity takes damage | Switch from idle to engage. | For passive creatures that retaliate. |
| **`aggro-faction`** | Ally attacked nearby | Switch from idle to engage. | Pack mentality — one aggros, all nearby aggro. |
| **`disengage-chase-forever`** | Never disengages once aggroed. | — | Relentless pursuers. |
| **`disengage-leash`** | Target moves beyond leash radius. | Return to spawn/patrol. | Territorial enemies. |
| **`disengage-lose-interest`** | Target unseen for N turns. | Forget target, return to idle. | Most normal enemies. Turn count = "attention span." |

### Resource Behaviors (Item/Loot)

| Behavior | Description | Prerequisites |
|----------|-------------|---------------|
| **`loot-never`** | Ignores items on the ground. | — |
| **`loot-opportunistic`** | Picks up items if standing on them and not in combat. | Inventory component |
| **`loot-greedy`** | Actively seeks nearby items, even mid-combat. | Inventory component |
| **`loot-hoarder`** | Collects items and brings them to a stash location. | Inventory + stash concept |
| **`equip-smart`** | Evaluates picked-up items against current gear, equips upgrades. | Inventory + Equipment components |
| **`equip-always`** | Equips whatever it picks up, no evaluation. | Inventory + Equipment components |
| **`use-potions`** | Drinks healing potions when HP is low. | Inventory + item awareness |

### Social/Group Behaviors

| Behavior | Description | Prerequisites |
|----------|-------------|---------------|
| **`call-for-help`** | When aggroed, alerts nearby same-faction entities. | Faction system |
| **`formation`** | Maintains relative position to a leader entity. | Group/leader reference |
| **`bodyguard`** | Positions itself between a protected entity and threats. | Protected entity reference |
| **`vendor`** | Displays a shop interface when interacted with. Does not fight. | Shop/trade system |
| **`questgiver`** | Displays dialogue when interacted with. | Dialogue system |
| **`follower`** | Follows the player; attacks player's enemies. | Ally faction + follow AI |

---

## Integration with Future Systems

### Speed / Action Point System

If actions cost variable AP, the AI decision layer needs to evaluate action cost:
- "Should I move twice and attack, or move once and drink a potion?"
- Behaviors become sequences of actions within an AP budget.
- Strategy functions return an **action queue** rather than executing one action.

### Faction System

Factions determine who is hostile, neutral, or allied. The aggro and disengage behaviors read from the hostility matrix:
- `aggro-faction`: triggers on nearby ally being attacked
- `chase-pack`: only flanks with same-faction allies
- `flee-beg`: only makes sense for intelligent, same-language factions
- Hostile factions fight each other even without the player around

Faction state: `{ factionId, hostilityOverrides?, personalReputation? }`

### Magic / Ranged Combat

Ranged/magic abilities unlock new engagement behaviors:
- `ranged-kite`, `ranged-snipe` need a ranged attack action in the executor
- `support-buff`/`support-heal` need buff/heal actions
- `summon` needs a spawn action (create entity at runtime)
- All of these should go through the action executor as new `WorldAction` types

### Status Effects

Status effects interact with AI at the decision level:
- **Confused**: Random movement (existing `confused` type)
- **Feared**: Forces flee behavior regardless of HP
- **Charmed**: Switches faction allegiance temporarily
- **Blinded**: Disables LOS-based aggro, reduces effective range
- **Rooted**: Disables movement but not attack
- **Silenced**: Disables spellcasting behaviors
- **Sleeping**: Forces idle-sleep until woken

These are best modeled as **behavior modifiers** that override or constrain the primary behavior.

### Boss Encounters

Bosses may need multi-phase AI:
- Phase 1 (100-50% HP): melee-chase + summon minions
- Phase 2 (50-25% HP): ranged-kite + area attacks
- Phase 3 (<25% HP): berserk + enrage buff

This is where behavior composition (Option C) or behavior trees (Option D) shine. A strategy map (Option B) can handle it with a phase-aware wrapper strategy.

### Stealth System

Stealth adds a detection layer before aggro:
- Enemies have a perception stat (PER or equivalent)
- Player's stealth vs. enemy perception determines detection
- `ambush` behavior: entity is hidden, gets first-strike bonus
- `patrol` behavior: sweeps rooms, higher chance of detecting stealth

### Dialogue / Interaction

Non-hostile NPCs need a fundamentally different AI:
- No combat behaviors
- Interaction-on-approach or interaction-on-use
- Dialogue trees, shop interfaces, quest state
- May still need movement (wander, patrol, follow)
- Could share the idle/movement layer with combat AI but skip aggro/engage/disengage

---

## Creature Personality Examples

Composing from the behavior catalog to show what specific creatures would look like:

| Creature | Idle | Aggro | Engage | Disengage | Flee | Loot | Notes |
|----------|------|-------|--------|-----------|------|------|-------|
| **Goblin** | wander | los | melee-chase | lose-interest(5) | run(0.2) | greedy | Cowardly, short attention span |
| **Orc Warrior** | patrol | los | melee-chase | chase-forever | — | never | Relentless melee |
| **Orc Shaman** | stand | faction | support-buff | leash(8) | teleport(0.3) | never | Stays back, buffs allies |
| **Skeleton** | stand | los | melee-chase | lose-interest(3) | — | never | Mindless, stops chasing fast |
| **Wolf** | wander | proximity(6) | chase-pack | leash(10) | run(0.15) | never | Pack hunter |
| **Giant Spider** | ambush | proximity(3) | melee-chase | leash(6) | — | never | Waits in web, pounces |
| **Dragon** | sleep | damage | berserk | chase-forever | — | never | Don't wake the dragon |
| **Mimic** | ambush | proximity(1) | melee-chase | leash(4) | — | never | Disguised as chest |
| **Goblin Thief** | wander | los | loot+flee | — | run(0.5) | greedy | Steals items and runs |
| **Necromancer** | stand | los | summon | leash(6) | teleport(0.25) | never | Summons undead, retreats |
| **Shopkeeper** | stand | damage | berserk | chase-forever | — | never | Friendly until attacked |
| **Guard** | patrol | los(hostile-only) | territorial | leash(5) | — | never | Only attacks hostile faction |
| **Rat** | wander | — | — | — | run(0.99) | opportunistic | Harmless, flees from everything |
| **Troll** | wander | los | melee-chase | lose-interest(8) | — | equip-always | Regenerates, equips found gear |

---

## Data-Driven AI Definition (Future)

Once the system matures, AI profiles could be defined declaratively in content files:

```typescript
const goblinAI: AIProfile = {
  idle: 'wander',
  aggro: { type: 'los' },
  engage: 'melee-chase',
  disengage: { type: 'lose-interest', turns: 5 },
  flee: { hpPercent: 0.2, behavior: 'run' },
  loot: 'greedy',
};
```

This would live alongside the creature template in the content system, making it easy for designers to create new enemies by mix-and-matching behavioral traits.

---

## Pathfinding Improvements

The current greedy step-toward-target has known limitations (gets stuck on U-shaped walls). Future pathfinding tiers:

| Tier | Algorithm | Use Case | Cost |
|------|-----------|----------|------|
| **Greedy (current)** | Step toward target, try fallback axes | Simple enemies, low-priority | O(1) per move |
| **A\*** | Full pathfinding to target | Smart enemies, bosses | O(n log n) per query |
| **Dijkstra map** | Precomputed distance field from player | Multiple enemies sharing a target | O(n) shared, O(1) per query |
| **Flow field** | Direction vectors per tile toward target | Large groups (20+ entities) | O(n) shared, O(1) per query |

Dijkstra maps are the sweet spot for roguelikes: compute once per player move, all enemies read from it.

---

## Performance at Scale

Analysis of AI pipeline costs at large scale (500×500 map, 200 entities) to verify the architecture doesn't paint us into a performance corner.

### Per-Component Cost

| Component | Naive Cost (200 entities, 250K tiles) | With Optimization | Notes |
|---|---|---|---|
| **PERCEIVE** | O(r²) per entity = 80K raycast checks | Near-free for idle entities via dirty flags | Bottleneck if naive. Solvable. |
| **REMEMBER** | O(visible_count) per entity — trivial | Trivial | Usually <5 visible entities per tick. |
| **EVALUATE** | O(known_count) per entity — trivial | Trivial | Usually <10 known entities. |
| **DECIDE** | One if/else chain or tree traversal — trivial | Trivial | Even 50-node BT ≈ microseconds. |
| **PATHFIND** | A\* per-entity: 200 × 10ms = 2 seconds (!) | Dijkstra map: 5-50ms total, O(1) per entity | Critical — algorithm choice makes or breaks this. |
| **EXECUTE** | O(1) per entity — trivial | Trivial | Already done. |

### Key Optimization: Dirty Flags

The most impactful optimization: **skip the entire pipeline if nothing changed around an entity.**

Turn-based games are discrete. Between turns, typically only the player and a few nearby entities move. An entity's environment is "dirty" when:
- An entity moved within its perception range
- The entity itself took damage
- An item appeared or disappeared nearby
- A door opened or closed within sight

For a 500×500 map where the player just moved:
- ~10-20 enemies see the player → recompute their pipeline
- ~180 are off-screen, environment unchanged → **completely skipped**
- Active cost ≈ same as a 60×80 map with 10 enemies

If PERCEIVE says "nothing changed," all downstream components are skipped automatically. The one-way pipeline structure makes this natural.

### Hierarchical Activity Zones

For very large maps, partition entities by distance to the player:

| Zone | Definition | Processing |
|---|---|---|
| **Active** | Within player FOV or 1 room away | Full pipeline every tick |
| **Nearby** | Within ~30 tiles | Full pipeline every 3-5 ticks (delayed reaction — realistic) |
| **Far** | Rest of map | Skip pipeline. Optionally simulate abstractly ("wolf wandered 2 tiles"). |

Even with 200 entities, only ~20-30 run the full pipeline per tick.

### Pathfinding at Scale

Algorithm choice determines whether 200 entities can pathfind simultaneously:

| Approach | 200 entities on 500×500 | Use Case |
|---|---|---|
| **Greedy step** (current) | 200 × O(1) = instant | Dumb enemies, fallback |
| **A\* per entity** | 200 × O(n log n) ≈ 2s | **Never at this scale** |
| **Dijkstra map per target type** | 3-5 maps × O(250K) ≈ 15-50ms. All 200 entities read O(1). | Default for groups sharing a target |
| **Dijkstra + selective A\*** | Shared Dijkstra for common targets + A\* only for unique-target entities (~5). | Optimal hybrid |

Dijkstra maps scale independently of entity count: whether 10 or 200 entities need to reach the player, the cost is one O(n) flood fill. Multiple sources are free — seed the queue with all source positions.

For entities with unique individual targets (e.g., "goblin A chases goblin B"), A\* is used per-entity but only for the few entities with unique targets.

### Perception at Scale

Per-entity FOV is expensive if computed naively every tick. Options:

1. **Raycast on demand**: Don't compute full FOV. Use Bresenham raycast for "can A see B?" checks. Cost: O(sight_radius ≈ 15) per check. Only check against entities in the spatial index within range.

2. **Room-level sharing**: If 5 enemies occupy the same room, they share visibility. Cache at room granularity.

3. **Event-driven perception**: Entities register for spatial-index events ("entity entered/exited my perception range"). React to changes instead of polling every tick. The spatial index already supports callbacks.

### Total Budget Estimate

For a 500×500 map with 200 entities, player takes one action:

| Step | Cost |
|---|---|
| Dirty-flag check (200 entities) | < 1ms |
| PERCEIVE (20 active) | < 1ms (raycasts) |
| REMEMBER + EVALUATE + DECIDE (20 active) | < 1ms |
| PATHFIND (5 Dijkstra maps or shared + A\*) | 15-50ms |
| EXECUTE (20 actions) | < 1ms |
| **Total** | **~20-55ms** |

Well under 100ms, imperceptible for a turn-based game where the player takes seconds between actions.

---

## Open Questions

- **How loud should enemy AI actions be in the message log?** Every pickup/equip/flee message could flood the log. Use `importance: 'minor'` for most, or suppress if off-screen?
- **Should enemies fight each other off-screen?** Simulating off-screen AI-vs-AI combat is expensive and potentially surprising. Options: simulate simply, freeze off-screen, or resolve instantly.
- **How do we teach the player about AI behaviors?** Tooltips on hover? "The goblin looks frightened" messages? Monster manual?
- **Should AI difficulty scale with depth?** Floor 1 goblins use greedy movement; floor 10 goblins use A*? Or is that too invisible to the player?
