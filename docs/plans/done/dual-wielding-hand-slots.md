# Dual Wielding Hand Slots

## Objective

Implement symmetrical hand-slot equipment so one-handed weapons and shields can be equipped in either hand, dual one-handed weapons make two attacks with accuracy penalties, dual shields make independent block attempts, two-handed weapons clearly reserve both hand slots in the UI, and compatible paired slots support direct drag moves/swaps.

## Requirements

- WHEN an entity equips a one-handed weapon, THE SYSTEM SHALL allow either hand slot.
- WHEN an entity equips a shield, THE SYSTEM SHALL allow either hand slot.
- WHEN an entity has one one-handed weapon in each hand and performs a melee attack, THE SYSTEM SHALL perform one attack per weapon with dual-wield accuracy penalties.
- WHEN an entity has only an off-hand weapon equipped, THE SYSTEM SHALL attack once with that weapon instead of unarmed.
- WHEN an entity has shields in both hands, THE SYSTEM SHALL resolve block attempts independently without stacking shield stats into one shield.
- WHEN an entity equips a two-handed weapon, THE SYSTEM SHALL reserve both hand slots mechanically and visually.
- IF a user opens inventory actions for a hand item, THEN THE SYSTEM SHALL offer explicit Right Hand and Left Hand equip actions.
- WHEN a user drags a compatible equipped item from one hand slot to the other, THE SYSTEM SHALL move it directly without routing through inventory.
- WHEN a user drags compatible equipped hand items onto each other, THE SYSTEM SHALL swap them directly.
- WHEN a user drags a compatible equipped ring between ring slots, THE SYSTEM SHALL move or swap it directly.

## Implementation Checklist

- [x] Add centralized hand-slot compatibility helpers.
- [x] Update equip execution and two-handed conflict handling.
- [x] Update combat weapon and shield derivation.
- [x] Update inventory and equipment UI interactions.
- [x] Add two-handed ghost-slot display.
- [x] Add or update focused tests.
- [x] Update roadmap and technical docs.
- [x] Run lint, build, focused tests, and full tests.
- [x] Add paired-slot compatibility for rings.
- [x] Add equipped slot-to-slot move/swap action.
- [x] Wire equipment-to-equipment dragging.
- [x] Add move/swap tests.
- [x] Update docs for paired-slot drag moves.
- [x] Complete peer-review loop.

## Notes

`Equippable.slot` remains the preferred/default slot for save compatibility and generation filters. Valid hand and ring slots are derived at runtime for one-handed weapons, shields, and rings.
