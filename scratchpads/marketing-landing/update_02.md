# update_02 — Skiper26 theme toggle (View Transitions)

## Goal

Replace the shadcn `<Switch>` light/dark toggle with the Skiper UI
`skiper26` animated theme switcher
(<https://skiper-ui.com/v1/skiper26>) — a button that uses the View
Transitions API to play a clip-path animation across the whole
viewport when the theme flips. Install via the existing turborepo
shadcn setup but keep all changes inside `apps/web` so dashboard
and tenant aren't affected.

## What changed

### `npx shadcn add @skiper-ui/skiper26` — and an immediate revert

Ran from the repo root. The CLI resolved the `ui` alias from
`apps/web/components.json` to `@modules-fm/ui/components` and wrote
the component into
`packages/ui/src/components/ui/skiper-ui/skiper26.tsx` — which is
exactly the package the constraint says not to touch. It also
added `framer-motion` to `packages/ui/package.json`.

Reverted:

- `git checkout packages/ui/package.json pnpm-lock.yaml`
- `rm -rf packages/ui/src/components/ui`

Kept the registry entry the CLI added to
`apps/web/components.json` (one line: `"@skiper-ui":
"https://skiper-ui.com/registry/{name}.json"`) — config-only, no
leakage. Future Skiper components can use this registry, but the
`add` step has to write somewhere safe.

### `framer-motion` added to `apps/web` only

[apps/web/package.json](apps/web/package.json) — added
`"framer-motion": "^12.38.0"` next to `lucide-react`. `pnpm install`
linked the existing entry into apps/web's node_modules. Did NOT add
`next-themes` — the upstream component depends on it but the fork
swaps to my own theme context.

### `_components/skiper-toggle.tsx` — adapted fork

[apps/web/app/(platform)/(marketing)/_components/skiper-toggle.tsx](apps/web/app/(platform)/(marketing)/_components/skiper-toggle.tsx)

Source pulled from the registry JSON (`shadcn view
@skiper-ui/skiper26`), then trimmed and adapted:

- **Demo wrapper deleted.** The exported `<Skiper26 />` is a
  fixed-content marketing page from the Skiper site — not what we
  want. Kept only the `useThemeToggle` hook, `ThemeToggleButton`,
  `createAnimation`, and the animation type unions.
- **Options panel deleted.** The draggable variant/start/blur
  picker is dev tooling. Settings are passed as props now.
- **Theme source swapped.** `useTheme` from `next-themes` →
  `useMarketingTheme` from `marketing-shell`. The toggle calls my
  `setTheme('dark' | 'light')`, which writes to localStorage and
  updates context.
- **Selectors rewritten.** Every `.dark::view-transition-old/new`
  selector became `[data-mfm-theme='dark']::view-transition-...`.
  The `.dark` class is owned by the rest of the app; using it here
  would let a marketing toggle flip dashboard styling.
- **Cleaned up minor things.** Used `cubic-bezier(...)` literally
  instead of `var(--expo-out)` (the upstream relied on a token
  not declared in this codebase). Wrapped position lookups in
  `Record<string, ...>` maps with safe fallbacks instead of
  exhaustive switches. SVG paths use `currentColor` so the button
  picks up the foreground from CSS.

### `marketing-shell.tsx` — mirror `data-mfm-theme` to `<html>`

[apps/web/app/(platform)/(marketing)/_components/marketing-shell.tsx](apps/web/app/(platform)/(marketing)/_components/marketing-shell.tsx)

Added a `useEffect` that sets `data-mfm-theme` on
`document.documentElement` whenever the theme changes, and removes
it on unmount. Reason: View Transitions pseudo-elements
(`::view-transition-old(root)`, `::view-transition-new(root)`)
attach to the document root — the CSS selectors that drive the
animation only match if the attribute is on `<html>`, not on a
nested div.

The attribute still lives on the `.marketing-root` div too (where
my token-override rules read it). When a user navigates away from
marketing the cleanup fires and the html attribute disappears, so
nothing leaks.

### `marketing.css` — toggle button styling

[apps/web/app/(platform)/(marketing)/marketing.css](apps/web/app/(platform)/(marketing)/marketing.css)

New block under `/* THEME TOGGLE */`. Gives the button the
Bauhaus 2px black border, square corners, foreground fill, and a
red hover state. Inside SVG the half-disc uses `currentColor`
plus a class (`.mfm-theme-toggle-inner`) so it picks up `--mfm-foreground`
even when the theme flips.

### `page.tsx` — wired into nav

[apps/web/app/(platform)/(marketing)/page.tsx](apps/web/app/(platform)/(marketing)/page.tsx)

Replaced `<ThemeSwitch />` with
`<ThemeToggleButton variant="circle" start="top-right" />`. Picked
`circle` + `top-right` because the toggle sits in the nav's
top-right corner and the animation reveal point should match the
trigger location.

### Deleted

- [apps/web/app/(platform)/(marketing)/_components/theme-switch.tsx](apps/web/app/(platform)/(marketing)/_components/theme-switch.tsx)
  — the old shadcn `<Switch>`-based toggle.

## Decisions made

- **Adapted, not used as-is.** Upstream `useTheme` from
  `next-themes` mutates `<html class="dark">`. That's a global
  signal the rest of the app would respond to. Forking the
  component so it talks to my marketing context keeps the
  isolation contract intact.
- **Animation params hardcoded for now.** `circle` + `top-right`
  matches the toggle's nav position. The Options panel from the
  upstream demo is gone — we can revisit if marketing wants
  variants per page.
- **`framer-motion` lives only in `apps/web`.** Don't promote it
  to `packages/ui` — the dashboard primitives don't need it and
  the package should stay lean.
- **Kept the `@skiper-ui` registry entry.** Future Skiper
  components installed by the user will resolve the registry; we
  just have to remember to override the install destination
  (e.g. `--path apps/web/...`) so they don't end up in
  `packages/ui` again.

## Open questions / blockers

- **shadcn add wrote into the wrong package.** The current
  `apps/web/components.json` aliases `ui` → `@modules-fm/ui/components`,
  which is fine for shared primitives but wrong for marketing-only
  components. No automatic fix — for marketing-specific `shadcn add`,
  use `--path` to override or write the component manually as we
  did here.
- **First-paint flash still present.** Same caveat as
  `update_01.md` — theme reads localStorage in `useEffect`, so
  the first SSR frame is always light. Fix needs an inline
  `<script>` in the layout that sets `data-mfm-theme` on
  `<html>` before React hydrates.

## State

`complete` — toggle wired, animation runs, isolation re-verified.

## Verification

- `/` cold reload: `data-mfm-theme="dark"` on `<html>`,
  `marketing.css` chunk loaded.
- Click toggle → `htmlTheme` flips to `light`, `rootBg` becomes
  `rgb(240, 239, 234)` (paper), View Transition `<style>` is
  injected (`document.getElementById('mfm-theme-transition-styles')`
  truthy, content includes `view-transition`).
- Click again → flips back to `dark`, `rootBg` becomes `rgb(10, 10, 10)`.
- Sign in, navigate to `/dashboard` (client-side):
  `marketing-root` gone, `html.dataset.mfmTheme === null`,
  `mfm-theme-transition-styles` removed.
- Hard reload `/dashboard?_=...`: only `globals.css` ships;
  `marketing.css` chunk absent; no `--mfm-*` tokens anywhere.

## For the next session

The Skiper toggle lives in
`apps/web/app/(platform)/(marketing)/_components/skiper-toggle.tsx`
and depends on `framer-motion` (already in `apps/web/package.json`).
Theme state still flows through `useMarketingTheme()` —
`MarketingShell` mirrors the attribute to `<html>` for View
Transitions and removes it on unmount.

If we add other Skiper components, run `npx shadcn add
@skiper-ui/<name>` from `apps/web/` but **expect it to write into
`packages/ui`** because of the `ui` alias — then move the file
manually into `_components/` and adapt. The shadcn registry entry
in `apps/web/components.json` is already set up; the `add` step
just needs a destination override that doesn't exist in shadcn
yet (`--path` works for some component types but not all).
