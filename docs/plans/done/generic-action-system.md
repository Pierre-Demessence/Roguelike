# Generic Action System

> Refactor the action dispatch so that **world actions** (move, pickup, equip, use item, etc.)
> are entity-agnostic functions that any entity can invoke, while **UI/meta actions**
> (examine, reorder inventory, toggle renderer) stay player-only.

## Motivation

Currently all action handlers live inside `playerActionSystem` and are hardcoded to
`ctx.activeEntityId` with non-null assertions. This makes it impossible for enemies
to reuse the same logic. The goal is to enable any entity — player or NPC — to
perform any world action, gated by component presence rather than identity.

## Key Design Decisions

### Action classification

| Category | Actions | Handled by |
|----------|---------|------------|
| **World** | `move`, `wait`, `pickup`, `dropItem`, `equip`, `unequip`, `useItem`, `descend` | Generic executor |
| **UI/meta** | `examine`, `reorderInventory`, `toggleRenderer` | Player-only system |

`descend` is classified as a world action because enemies could eventually
change depth too. A capability flag will gate it initially.

### Component-gated execution

Each world action declares required components. The executor returns a result
enum (`ok`, `missing-component`, `invalid`, etc.) so callers know what happened.

| Action | Required components |
|--------|-------------------|
| `move` | Position |
| `wait` | *(none)* |
| `pickup` | Position, Inventory |
| `dropItem` | Inventory, Position |
| `equip` / `equipToSlot` | Inventory, Equipment |
| `unequip` | Equipment, Inventory |
| `useItem` | Inventory |
| `descend` | Position |

The executor checks for component presence and returns early if missing.
No `!` assertions — guards only.

### AI responsibility

Entities (aside from the player) should never attempt actions they cannot perform.
The AI layer is responsible for choosing only valid actions based on the entity's
components. The executor guards are a safety net, not the primary gating mechanism.

### Capability flags

Some world actions may be architecturally possible but not yet supported for
enemies (e.g., `descend` requires generating the new floor). A simple
`ActionCapability` set on the AI component (or a dedicated component) will toggle
which actions an AI is allowed to consider, independent of component presence.

```
AI.allowedActions?: Set<WorldActionType>  // undefined = move + attack only (backward compat)
```

This lets us progressively enable actions as the code matures.

### Log messages

Current handlers use hardcoded "You ..." messages. The executor will accept an
`actorName` parameter and use it for log messages: `"${actorName} picks up ${itemName}"`.
The player system passes "You", AI passes the entity's renderable name.

## File plan

| File | Change |
|------|--------|
| `src/types/actions.ts` | Split into `WorldAction` and `UIAction` union types |
| `src/systems/action-executor.ts` | **New.** Generic functions: `executeWorldAction(world, entityId, action, log)` and per-action handlers parameterized by entity ID |
| `src/systems/player-action.ts` | Slim down to: consume `pendingAction`, if world action → delegate to executor, if UI action → handle locally |
| `src/systems/ai.ts` | After deciding an action, call the same executor |
| `src/components/ai.ts` | Add optional `allowedActions` set |
| `src/content/builders.ts` | Add opt-in `inventory` and `equipment` flags to `creature()` |
| Tests | New test file for executor; update existing player-action tests |

## Subtasks

- [x] 1. Split `ActionType` into `WorldAction | UIAction` in `actions.ts`
- [x] 2. Create `src/systems/action-executor.ts` — extract and generalize all world-action handlers from `player-action.ts`
  - Each handler takes `(world, entityId, action, log)` instead of `TurnContext`
  - Component-presence guards replace `!` assertions
  - Log messages parameterized by actor name
- [x] 3. Refactor `playerActionSystem` to delegate world actions to the executor
- [x] 4. Add `allowedActions` to AI component
- [x] 5. Update `aiSystem` to accept `log` param (wired through for future use)
- [x] 6. Add `inventory`/`equipment` opt-in to `creature()` builder
- [x] 7. Write tests for the action executor (component-gating, pickup, equip, drop)
- [x] 8. Update existing player-action tests if signatures changed
- [x] 9. Update docs: `docs/technical/systems.md`, architecture notes
- [ ] 10. Move this plan to `docs/plans/done/`

## Out of scope (for now)

- AI decision logic for *when* to pickup/equip (that's the IDEA-BOX "Enemy item pickup" / "Enemy inventory & equipping" feature — this plan only builds the infrastructure).
- Faction system.
- Enemy descend behavior (floor generation on demand).
- Inventory capacity limits.

## Risks

- **Log message tone**: "You equip X" vs "Goblin equips X" — need to ensure
  the UI log doesn't surface every enemy action with equal prominence.
  Mitigated by the existing `importance` field on log messages.
- **Save/load**: Enemies with inventory/equipment will increase save size.
  Acceptable; the serialization already handles arbitrary component data.
- **2H weapon logic**: The two-handed swap logic in equip handlers is
  non-trivial. Must be preserved exactly during extraction.
