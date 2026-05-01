# MenuButton Component Extraction

## Goal

Replace ad-hoc `<button class="menu-btn ...">` usage across screen
components with a single `<MenuButton>` component backed by a CSS
module. Removes the last shared design-system primitive from
`src/style.css`.

## Motivation

- `.menu-btn` and its `--dim/--danger/--small/--disabled` variants are
  used as a shared design primitive across 8 screen components (~19
  call sites). They cannot be cleanly migrated to CSS Modules without a
  component wrapper because the class lives outside any single
  consumer.
- Wrapping in a Preact component centralizes variant logic, gives
  type-safe variant props, and lets the underlying CSS be scoped.

## Scope

### In scope

- New component `src/ui/components/MenuButton.tsx`.
- New module CSS `src/ui/components/MenuButton.module.css`.
- Mechanical rewrite of all `<button class="menu-btn ...">` instances
  in screen components to `<MenuButton ...>`.
- Removal of `.menu-btn*` rules from `src/style.css`.

### Out of scope

- Behavioral changes to any button (onClick logic, keyboard handling,
  focus management).
- Other shared primitives (`.overlay`, `.menu-title`, `.screen-error`,
  `.panel-layer`) — they remain global. Can be follow-up plans if
  desired.
- Visual styling changes — pixel-perfect parity required.

## Component contract

```tsx
type MenuButtonVariant = 'default' | 'dim' | 'danger';

type MenuButtonProps = {
  variant?: MenuButtonVariant;        // default = 'default'
  small?: boolean;                    // composes --small
  disabled?: boolean;                 // standard disabled + visual --disabled
  onClick?: (event: MouseEvent) => void;
  type?: 'button' | 'submit';         // default = 'button'
  class?: string;                     // escape hatch for layout-side overrides
  children: ComponentChildren;
};
```

Notes:

- `variant` is mutually exclusive (`default | dim | danger`); current
  usage never combines them.
- `small` is a modifier (composes with any variant), matches existing
  `menu-btn--small menu-btn--danger`.
- `disabled` controls both the native `disabled` attribute and the
  `--disabled` visual class so non-interactive buttons get the same
  treatment as actually-disabled ones (current `menu-btn--disabled`
  class with no `disabled` attribute appears in
  `MainMenu.tsx`/`SaveScreen.tsx` for "looks disabled but click goes
  somewhere" — keep that behavior by exposing both controls; consumers
  using `class={\`menu-btn ${cond ? '' : 'menu-btn--disabled'}\`}`
  migrate to `disabled={!cond}` if they want both, or to a separate
  prop if they need visual-only).

### Visual-only disabled

Two existing call sites use `--disabled` for visual styling without
the native `disabled` attribute (so the button still fires onClick):

- `MainMenu.tsx#L41`: continue button when no preview save exists
- `SaveScreen.tsx#L58`: slot button when slot can't be manually saved

**Resolution (decided during implementation):** both sites already had
either an `onClick` guard or the `disabled` attribute alongside the
visual-only class. Migrating both to a real `disabled={...}` prop
gives the same visual treatment via `:disabled` and adds proper native
disabled semantics (no accidental click). The originally proposed
`visuallyDisabled` escape hatch turned out to have zero call sites
and was removed as dead code before merge.

## Call site mapping

| File | Current | After |
|---|---|---|
| `MainMenu.tsx#L41` | `class={\`menu-btn ${preview ? '' : 'menu-btn--disabled'}\`}` | `<MenuButton disabled={!preview}>` |
| `MainMenu.tsx#L75` | `class="menu-btn"` | `<MenuButton>` |
| `MainMenu.tsx#L79,88` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `MainMenu.tsx#L93` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `PauseMenu.tsx#L18` | `class="menu-btn"` | `<MenuButton>` |
| `PauseMenu.tsx#L22,27,32` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `PauseMenu.tsx#L37` | `class="menu-btn menu-btn--danger"` | `<MenuButton variant="danger">` |
| `LoadScreen.tsx#L123` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `LoadScreen.tsx#L127` | `class="menu-btn menu-btn--small menu-btn--danger"` | `<MenuButton variant="danger" small>` |
| `Settings.tsx#L61,66` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `SaveScreen.tsx#L58` | `class={\`menu-btn ${slot.canManualSave ? '' : 'menu-btn--disabled'}\`}` | `<MenuButton disabled={!slot.canManualSave}>` |
| `SaveScreen.tsx#L68` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `DeathScreen.tsx#L31` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `DeathScreen.tsx#L35` | `class="menu-btn"` | `<MenuButton>` |
| `CharacterCreation.tsx#L367` | `class="menu-btn menu-btn--dim"` | `<MenuButton variant="dim">` |
| `CharacterCreation.tsx#L370` | `class="menu-btn" disabled={!canStart}` | `<MenuButton disabled={!canStart}>` |

## Risk

- **Low.** Pure visual + structural refactor. No behavioral logic
  changes. CSS rules copy 1:1 from `style.css` into module form.
- Risk surface: the dual-mode disabled (visual-only vs native) — must
  preserve both modes exactly.

## Validation

- `npx tsc --noEmit` clean
- `npx eslint src/ui/components/MenuButton.tsx src/ui/screens/*.tsx` clean
- All tests pass (no existing tests reference `.menu-btn` class)
- Manual smoke test: open MainMenu → CharacterCreation → start game →
  PauseMenu → SaveScreen / LoadScreen / Settings / DeathScreen. Verify
  hover, focus, disabled, and danger variants render identically.

## Tasks

- [x] Create `src/ui/components/MenuButton.module.css` from `.menu-btn*`
      rules in `src/style.css`
- [x] Create `src/ui/components/MenuButton.tsx` with the contract above
- [x] Migrate `MainMenu.tsx` (5 sites)
- [x] Migrate `PauseMenu.tsx` (5 sites)
- [x] Migrate `LoadScreen.tsx` (2 sites)
- [x] Migrate `Settings.tsx` (2 sites)
- [x] Migrate `SaveScreen.tsx` (2 sites)
- [x] Migrate `DeathScreen.tsx` (2 sites)
- [x] Migrate `CharacterCreation.tsx` (2 sites)
- [x] Remove `.menu-btn*` rules from `src/style.css`
- [x] Validate (typecheck, eslint, tests)
- [x] Peer review via subagent
- [x] Commit + move plan to `docs/plans/done/`
