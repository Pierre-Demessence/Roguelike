# Test Room / Sandbox Mode

## Overview

Add a "Test Room" game mode accessible from the main menu: a single open room containing one of every item in a grid layout and two target dummies (one passive, one hostile). AI behavior decomposed into generic `canMove`/`canAttack` flags for reuse across future entity archetypes.

## Requirements

- WHEN the player clicks "Test Room" on the main menu, THE SYSTEM SHALL start a sandbox game in a single open room.
- THE SYSTEM SHALL spawn one of every registered item in a grid layout inside the test room.
- THE SYSTEM SHALL spawn two target dummies: one passive (can't move, can't attack) and one hostile (can't move, CAN attack).
- THE SYSTEM SHALL support generic AI behavior flags (`canMove`, `canAttack`) on the AI component, defaulting to `true` when undefined.
- WHEN an AI entity has `canMove: false`, THE SYSTEM SHALL skip all movement logic for that entity.
- WHEN an AI entity has `canAttack: false`, THE SYSTEM SHALL skip all attack logic for that entity.
- THE SYSTEM SHALL apply standard FOV and auto-save rules in the test room (no special handling).

## Subtasks

- [x] Write plan file
- [x] Add `canMove?` and `canAttack?` to `AI` interface + serialization (`src/components/ai.ts`)
- [x] Gate movement/attack in `processAI()` / `basicAI()` (`src/systems/ai.ts`)
- [x] Extend `EnemyInput` + `enemy()` builder for behavior flags (`src/content/builders.ts`)
- [x] Register Target Dummy and Combat Dummy templates (`src/content/enemies.ts`)
- [x] Create `generateTestRoom()` in new `src/map/test-room.ts`
- [x] Add `Game.startTestRoom()` + expose in `getActions()` (`src/game/game.ts`)
- [x] Add `onStartTestRoom` to `EngineActions` (`src/ui/UIContext.tsx`)
- [x] Add "Test Room" button to main menu (`src/ui/screens/MainMenu.tsx`)
- [x] Build + test verification
- [x] Peer review
- [x] Update docs (features.md, codebase.md, INDEX.md)

## Decisions

| Decision | Rationale |
|---|---|
| `canMove`/`canAttack` as optional booleans defaulting to true | Backward-compatible, minimal change, no new component needed |
| Flags live on AI component (not a separate component) | All behavior gating happens in the AI system; keeping flags co-located is simpler |
| Two dummies (passive + hostile) | Tests both offense and defense without leaving the room |
| Standard FOV/auto-save | No special-casing keeps implementation simple |
| Items in deterministic grid | Easy to find and compare items visually |
