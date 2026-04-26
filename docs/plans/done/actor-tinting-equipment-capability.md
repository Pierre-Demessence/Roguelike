# Actor Tinting And Equipment Capability

## Objective

Fix sprite rule precedence for chromakeyed sprites, add race/class color tinting
for all-white actor tiles, and let races opt out of inventory/equipment.

## Requirements

- WHEN a sprite pack has a hand-authored exact sprite such as `helmet-iron`, the
  renderer shall use that exact sprite before fallback rules.
- WHEN a sprite pack has a generated chromakey variant such as `helmet-iron`
  and a matching `spriteRules` entry, the renderer shall use the matching rule
  before the generated base variant.
- WHEN an actor has a class, the renderer shall colorize its all-white sprite
  using the class color.
- WHEN an actor has no class, the renderer shall colorize its all-white sprite
  using the race color.
- WHEN a creature supplies an explicit foreground color, that explicit color
  shall override race/class display color.
- WHEN a race disables inventory or equipment, creature construction shall omit
  those components even if a caller requests them.

## Checklist

- [x] Update sprite source metadata and resolver precedence.
- [x] Restore and tint the helmet sprite rules in `public/sprite-pack.json`.
- [x] Add class colors and actor tint source loading.
- [x] Add race inventory/equipment capability flags.
- [x] Update tests for rendering and race/class builders.
- [x] Update rendering, race/class, and agent docs.
- [x] Run mandatory peer review and fix findings.
- [x] Run lint, build, and tests.

## Implementation Notes

- Recommended sprite lookup order: hand-authored exact composite, ordered rule,
  generated chromakey composite, base sprite, glyph.
- `Race.fgColor` already exists and should remain the race tint/display color.
- `GameClass` needs an `fgColor` field for class tint/display color.
- Animal races and the `construct` training/test race disable both inventory and
  equipment.

## Verification

- Run focused Vitest suites for sprite resolving, sprite URLs, builders, and
  races while iterating.
- Run `npm run lint:fix`, `npm run build`, and `npm test` before completion.
