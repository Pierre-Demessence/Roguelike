# Sprite Tag Fallback Rules Plan

## Context

The sprite pack currently supports exact material pair sprites such as
`helmet-iron`, then falls back to the base sprite key such as `helmet`. This is
too coarse for groups like all metal helmets or all leather armor, but requiring
one sprite per base/material pair is too expensive for content authoring.

The selected design adds ordered, structured sprite rules to the sprite pack.
Rules match a base sprite key plus required final item tags, using the same
sprite descriptor shape as normal `sprites` entries.

## Requirements

- WHEN a material item has an exact `base-material` sprite, THE SYSTEM SHALL use
  that sprite before any tag rule.
- WHEN an ordered sprite rule has a matching base key and all required tags are
  present on the renderable, THE SYSTEM SHALL use the first matching rule.
- WHEN no exact pair or rule sprite matches, THE SYSTEM SHALL fall back to the
  base sprite key, then the glyph sprite, then procedural drawing.
- WHEN sprite rules are authored in `sprite-pack.json`, THE SYSTEM SHALL use the
  same string, image, atlas index, and atlas region descriptor shapes accepted by
  the `sprites` map.
- WHEN material items are built, THE SYSTEM SHALL expose effective item tags to
  sprite lookup without using material compatibility tags directly.
- WHEN old saves or non-material entities omit sprite tags, THE SYSTEM SHALL
  keep rendering through the existing exact, base, and glyph fallback paths.

## Implementation Checklist

- [x] Create implementation plan.
- [x] Add sprite rule config and loaded-source types.
- [x] Add shared sprite key resolver.
- [x] Load ordered rule sprites with existing descriptor behavior.
- [x] Add renderable sprite tags and populate material item tags.
- [x] Thread sprite tags through UI icon and tooltip paths.
- [x] Update sprite pack schema and documentation.
- [x] Add focused tests for resolver, builder tags, and UI lookup.
- [x] Run lint, build, focused tests, and full tests.
- [x] Complete peer review loop.
