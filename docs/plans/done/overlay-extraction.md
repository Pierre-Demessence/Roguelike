# Plan: Extract `<Overlay>` component

## Motivation

`src/style.css` defines a BEM trio (`.overlay`, `.overlay__content`, `.overlay__heading`) used by all 7 full-screen UIs. After the MenuButton extraction, this is the next-biggest pile of global, screen-shared chrome left in `style.css`. Encapsulating it:

- Removes ~50 lines of global BEM CSS.
- Replaces `class="overlay overlay--opaque"` string-typing with a typed prop.
- Co-locates the `--wide` content modifier and `--death` heading tone with their chrome.

## Scope

### In

- New `src/ui/components/Overlay.tsx` exporting `Overlay`, `OverlayContent`, `OverlayHeading`.
- New `src/ui/components/Overlay.module.css`.
- Migrate 7 screen components: `MainMenu`, `CharacterCreation`, `DeathScreen`, `PauseMenu`, `Settings`, `LoadScreen`, `SaveScreen`.
- Remove `.overlay*` rules from `src/style.css`.

### Out

- `.menu-title`, `.menu-preview`, `.screen-note`, `.screen-error`, `.panel-layer` (separate candidates).
- Keyboard/focus management changes — pure visual extraction.

## Component contract

Three named exports, no compound dot-namespace (flatter, same import pattern as MenuButton):

```tsx
type OverlayVariant = 'opaque' | 'translucent';
type OverlayHeadingTone = 'default' | 'death';

<Overlay variant="opaque">          // backdrop
  <OverlayContent wide>             // centered box; wide ≈ SaveScreen
    <OverlayHeading tone="death">   // title; death ≈ DeathScreen
      Heading
    </OverlayHeading>
    {body}
  </OverlayContent>
</Overlay>
```

Each component accepts `class?: string` for per-screen extension (CharacterCreation appends `styles.screen` to content).

`hidden` attribute support on `.overlay` is preserved (display:none rule on `Overlay.module.css :where(.backdrop[hidden])`).

## Call site mapping

| Screen | `<Overlay>` | `<OverlayContent>` | `<OverlayHeading>` |
|---|---|---|---|
| MainMenu | opaque | – | default ("ROGUELIKE" art is separate) |
| CharacterCreation | opaque | `class={styles.screen}` | default |
| DeathScreen | opaque | – | tone="death" |
| PauseMenu | translucent | – | default |
| Settings | translucent | – | default |
| LoadScreen | translucent | – | default |
| SaveScreen | translucent | wide | default |

## Tasks

- [x] Create `Overlay.tsx` (3 exports) + `Overlay.module.css` with `.backdrop`, `.opaque`, `.translucent`, `.content`, `.contentWide`, `.heading`, `.headingDeath`
- [x] Migrate MainMenu
- [x] Migrate CharacterCreation
- [x] Migrate DeathScreen
- [x] Migrate PauseMenu
- [x] Migrate Settings
- [x] Migrate LoadScreen
- [x] Migrate SaveScreen
- [x] Remove `.overlay*` rules from `src/style.css`
- [x] Validate: typecheck + eslint + tests
- [x] Peer review via subagent
- [x] Commit + move plan to `docs/plans/done/`

## Validation

- `npx tsc --noEmit`
- `npx eslint src/ui/components/Overlay.tsx`
- `npm test -- --run` (full suite, expect 1373/1373)
- Manual: load each screen, verify backdrop/content/heading styling unchanged.
