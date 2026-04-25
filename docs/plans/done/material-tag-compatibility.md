# Material Tag Compatibility Plan

## Context

The current material compatibility check requires both broad material category
membership and explicit material ids on each base type. This makes every new
material require manual updates across base types. The selected design is the
tag-based Option C from
[Material Compatibility Taxonomy](../gamedesign/research/material-compatibility-taxonomy.md).

## Requirements

- WHEN a material declares compatible fabrication tags, THE SYSTEM SHALL expose
  it to all base types that accept at least one of those tags.
- WHEN a base type blocks a specific material id, THE SYSTEM SHALL reject that
  pair even if their tags match.
- WHEN a base type explicitly allows a specific material id, THE SYSTEM SHALL
  allow that pair unless it is also blocked.
- WHEN item generation, encyclopedia views, or builders need compatibility,
  THE SYSTEM SHALL use the shared `isMaterialCompatible()` helper.
- WHEN future systems need class, skill, or UI filtering, THE SYSTEM SHALL be
  able to query effective item tags derived from base type plus material.

## Implementation Checklist

- [x] Add canonical item tag constants and types.
- [x] Extend material/base-type interfaces and helpers.
- [x] Migrate all base-type and material content to tags.
- [x] Remove the old material id matrix from base types.
- [x] Update tests for tag compatibility and effective item tags.
- [x] Update design and research docs to reflect implemented behavior.
- [x] Run lint, build, and focused tests.
- [x] Complete peer review loop.
