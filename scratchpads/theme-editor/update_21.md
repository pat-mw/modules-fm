# update_21 — body font + letter-spacing inheritance through `[data-theme-preview]`

## Goal

Two bugs surfaced during user testing of update_19/20:

1. **Body font does not apply to live-site-preview block content
   (e.g. hero subtitle).** Display headings worked because globals.css
   has a `h1, h2, ... { font-family: var(--font-display) }` rule
   that re-resolves the var at the heading element's own scope.
   Body text had no equivalent rule, so any `<p>` without an
   explicit font-family inherited from `<body>` — where the rule
   `body { font-family: var(--font-sans) }` had already resolved
   against the **dashboard's** `--font-sans`. The wrapper's
   override was never picked up because CSS inheritance walks the
   DOM ancestor chain, not the `var()` resolution chain.
2. **Letter-spacing slider in the Other tab does nothing.**
   `--tracking-normal` was being written to the theme by the
   editor, but no rule consumed it. globals.css's `@theme` block
   comment claimed it was wired through, but the actual block only
   contained shadow-scale templates — update_17 left this
   half-implemented. Tailwind's `tracking-tight` / `tracking-wide`
   utilities use fixed values, so the artist's slider had no
   visible effect on shadcn primitives.

Both ship in the same PR as update_19/20 because they're directly
adjacent to the typography wiring update_19 touched and were
discovered in the same verification session.

## What changed

- `packages/ui/src/styles/globals.css`:
  - **Body rule**: added `letter-spacing: var(--tracking-normal)`
    so the live tenant site's body text picks up the artist's
    slider value.
  - **New `[data-theme-preview]` base rule**: applies both
    `font-family: var(--font-sans)` and
    `letter-spacing: var(--tracking-normal)` at the wrapper.
    Re-resolves both vars in the wrapper's cascade scope, so
    descendant block content (hero subtitle, etc.) inherits the
    tenant's typography instead of the dashboard's.
  - Replaced the misleading "@theme block also wires `--spacing`
    and `--tracking-normal`" comment with an accurate explanation
    of where each lives and how it's consumed.

## Decisions made

- **Apply at the wrapper, not via Tailwind utility classes on the
  preview component.** Putting the rule in globals.css makes
  `[data-theme-preview]` a real contract — any future surface
  that adds the attribute gets the same behaviour without needing
  to remember to also add `font-sans` to its className.
- **No `letter-spacing` rule on `h1..h6`.** Tailwind's
  `tracking-tight` / `tracking-wide` utilities already set
  per-heading values (the headings in shadcn primitives use
  these). The artist's `--tracking-normal` is a body-text dial,
  matching how tweakcn / shadcn treat it. If the user wants a
  separate "headings tracking" knob later, that's its own slider.
- **Why the previous Components-tab preview worked but Live did
  not:** the Components panel renders `<p style={{ fontFamily:
  'var(--font-sans)' }}>` inline — explicit per-element rule
  re-resolves at that element's scope. The Live preview renders
  the actual block code, which doesn't carry inline font-family.

## Verification

In local prod (`pnpm --filter @modules-fm/web build` →
`next start`) at `/dashboard/theme`:

- Live site preview's hero `<p>` computed `font-family` now
  resolves to the saved Body font (was inheriting dashboard's
  font). Confirmed via `getComputedStyle(p).fontFamily` reading
  `Arsenal, ui-sans-serif, …` matching the wrapper's
  `--font-sans`.
- Live site preview's hero `<p>` computed `letter-spacing` now
  reflects `--tracking-normal` (verified `-0.020em` slider →
  `-0.32px` computed at 16px base).
- Hero `<h1>` continues to use `--font-display` (Dela Gothic One
  in the test tenant) — no regression.
- Keyboard preview on Mono picker: opening highlighted JetBrains
  Mono (saved value) with no inline override, arrow-down →
  IBM Plex Mono with inline override + scoped `<link>` injected.
  Tear-down on Escape.
- Visual screenshot confirms body text visibly switches to
  Arsenal in the Live site preview, matching the saved theme.

## State

complete — committed and pushed.

## For the next session

The merged stack should now look like:
- update_18 (PR #51)
- update_19 + update_20 + update_21 (PR #53)

Reviewers may want to re-test the Live-site preview against any
saved tenant theme, especially one with non-curated Google fonts
(which surface in customMode rows in the picker). update_22 (or
later) is the deferred font-name-in-its-own-font picker
enhancement; analysis lives in the prior session's plan.
