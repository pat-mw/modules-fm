# update_13 — rebase onto main + dual-emit theme fix

## Goal

Two follow-ups to update_11/12 that came out of a real-browser pass:

1. **Rebase the stream branch onto `origin/main`** so we pick up the
   `dashboard-theme-updates/update-02..05` work (sidebar mode toggle,
   `tenant_settings` chrome opt-in, visitor-mode scoping, public dual-
   emit + `userToggleable` flag).
2. **Fix the cascade gap update_11 introduced.** That commit changed
   the tenant `<style>` to emit at `.dark` scope when the artist's
   `defaultMode === 'dark'` so the audio surfaces inside the
   `<div class="dark">` wrapper would beat `globals.css`'s own
   `.dark { … }` block. It worked for the music routes (which fill
   the viewport with a `position: fixed` `<StreamWindow>`), but
   broke every other tenant page (`/`, `/about`, custom builder
   pages): the body and any element OUTSIDE the wrapper had no
   tenant tokens at all, so they painted with the dashboard's
   `:root` light defaults — white background under a dark wrapper.

## What changed

### Rebase

- Branched off `e518d2a` (the previous fork point) onto `8d33573`
  (`Merge pull request #77 from pat-mw/dashboard-theme-updates/update-05-visitor-mode-public`).
- Two conflicts on `apps/web/app/s/[host]/layout.tsx` — both
  resolved in favour of `main` per the user's directive
  ("adopt main's changes above any of your own"). Slice E's
  `<StreamShell>` wrapper folds into main's `userToggleable`
  branching (`wrapped` instead of `children` in both arms).
- update_11's `.dark`-scope hack on layout.tsx is gone. Audio CSS /
  component fixes from update_11 (inline `color-mix`, `bg-card/85`
  on `.ms-chrome`, dropped `hsl(var(...))` patterns) survive
  unchanged — those are genuine bug fixes regardless of how the
  layout emits the tenant theme.
- `pnpm install` re-resolved the root lock; `framer-motion` is now
  present (added by `dashboard-theme-updates/update-05` for
  `<ToggleTheme>`).

### Dual-emit for non-toggleable dark

`apps/web/app/s/[host]/layout.tsx` now has three paths instead of
two for the css-emission:

| `userToggleable` | `defaultMode` | css emitted | wrapper |
|---|---|---|---|
| `true` | either | `:root{light}` + `.dark{dark}` | none (next-themes drives `<html>.dark`) |
| `false` | `dark` | `:root{dark}` + `.dark{dark}` | `<div class="dark">` |
| `false` | `light` | `:root{light}` | none |

The new branch is the middle row. Same dark vars are emitted at
both `:root` and `.dark`, so:

- Body and anything outside the wrapper resolves theme tokens via
  the `:root` rule (tenant's `:root` beats `globals.css`'s `:root`
  by source order at equal specificity — tenant `<style>` lands
  after the compiled CSS link in `<head>`).
- Anything inside the `<div class="dark">` wrapper resolves via the
  `.dark` rule (tenant's `.dark` beats `globals.css`'s `.dark`
  block by source order at equal specificity).

Verified empirically with a synthetic preview probe:
`var(--my-tenant-card)` resolves to the same tenant value both
inside a `.dark` wrapper and outside it when the test style emits
the var at both selectors.

The light branch is now a minimal call (no `mode` ternary, no
`fullVars` shape juggling) — just emit at `:root` with light vars.

## Decisions made

- **Surgical addition rather than refactor.** The temptation was to
  collapse all three paths into a single dual-emit and special-case
  the wrapper. Resisted that — main's logic is fresh, code-reviewed,
  and the user explicitly said adopt main over my own. The new
  branch sits next to main's existing `userToggleable` and `light`
  paths, doesn't touch them, and only fires when `isDark === true`
  AND `userToggleable === false`.
- **Identical dark vars at both selectors** rather than splitting
  authoritative vs override. CSS doesn't care about the duplication;
  source order plus equal specificity guarantees the tenant rule
  wins both inside and outside the wrapper. No need to introspect
  which keys conflict with `globals.css`'s `.dark{}` block.

## Verification

- `pnpm -w typecheck` 13/13 green.
- `curl -H "Host: demo.localhost"` smoke test:
  - `/` → 200
  - `/music` → 200
  - `/music/albums/midnight-static` → 200
  - `/music/tracks/demo-untitled-1` → 200
- Demo tenant currently runs in **light** mode (no `<div class="dark">`
  wrapper, pastel-pink palette in the tenant `<style>`). Hits the
  third row in the table above — emit at `:root` only. The
  dual-emit branch is untouched but fires correctly under the
  synthetic preview probe.
- Audio surfaces fix from update_11 is intact — `bg-card/85` on
  `.ms-chrome`, inline `color-mix(in oklab, var(--foreground) X%, transparent)`
  on the waveform bars. Both resolve at the use site under whichever
  scope wins for the active mode.

## Open questions / blockers

- Real-browser eyeball pass on a **dark-mode** tenant (with
  `userToggleable=false`) to confirm Play/Shuffle CTAs render the
  tenant's primary, the chrome bars use the tenant's card surface,
  and the body bg matches the tenant's `--background`. Demo is in
  light mode at the moment so the dual-emit branch isn't exercised
  by the live tenant. Owed by the next session if the user flips the
  demo back to dark.

## State

complete — branch rebased onto main, dual-emit lands the cascade fix
without regressing the rest of the site.

## For the next session

Read `update_07.md` (slice E.5 plan) + `update_11.md` + `update_12.md`
+ this file. Slice F is next: real Drizzle schema for
`m_stream_albums`, `m_stream_tracks`, `m_stream_track_assets`, with
a tenant-scoped oRPC procedure replacement for the slice-D mocks.
The UI layer is theme-clean; slice F is purely the data substrate.

If the demo tenant gets flipped back to dark mode before slice F
starts, do an eyeball pass on `/`, a custom builder page, and
`/music` to confirm the dual-emit cascade works as designed.
