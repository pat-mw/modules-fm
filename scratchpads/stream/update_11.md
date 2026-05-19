# update_11 — slice E.5 step 5: theme inheritance for audio surfaces

## Goal

Tighten the audio UI's theme inheritance so every surface
(buttons, chrome bars, waveforms, mini-player, window frame) tracks
the tenant's chosen `--primary` / `--card` / `--foreground` etc., in
both light- and dark-mode tenants. Two distinct bugs were stacked:

1. The `Play` / `Shuffle` / icon buttons rendered white on a tenant
   whose primary was magenta-pink. `bg-primary` was correctly applied
   but resolved to the dashboard's default dark primary (near-white)
   instead of the tenant's pink.
2. The top chrome bar + bottom mini-player rendered as a pale-lavender
   strip on a dark-mode tenant — the tenant's dark `--card` token
   wasn't reaching `.ms-chrome`.

## Root causes

### 1. Tenant `<style>` emitted at `:root{...}` while the page tree was wrapped in `<div class="dark">`

`apps/web/app/s/[host]/layout.tsx` always emitted the tenant theme
override at `:root` regardless of mode. For dark tenants the
descendants live inside a `<div class="dark">` wrapper, and
`globals.css`'s own `.dark { --primary: oklch(0.922 0 0); … }` block
matches that wrapper. `.dark` is more specific than `:root`, so the
dashboard's default dark-mode tokens shadowed the tenant's overrides
on every descendant — pink primary became near-white, custom card
became dashboard default card.

### 2. `:root`-defined custom properties that referenced `var(--card)` / `var(--foreground)` baked the root value at declaration time

`packages/ui/src/styles/audio.css` defined tokens like

```css
:root { --ms-chrome-bg: color-mix(in oklab, var(--card) 70%, transparent); }
```

For unregistered custom properties whose value contains `var()`, the
referenced variables resolve at the declaring element. So
`--ms-chrome-bg` had `--card`'s `:root` value baked in, and that
*resolved* value inherited unchanged into `.dark`. The chrome stayed
"light card" even though `--card` was rebound to a dark colour inside
`.dark`. Verified empirically with a synthetic preview probe:

```js
// :root{--t-a:lime;--t-b:var(--t-a)} .t-dark{--t-a:red}
// Probe inside .t-dark using var(--t-b) → bg = "rgb(0, 255, 0)" (lime).
```

Same trap applied to `--ms-window-shadow`, `--ms-wave-played`, and
`--ms-wave-pending` — all of them referenced theme tokens through
`:root`-level indirection.

### 3. Stale `hsl(var(--token))` expressions

shadcn-new-york uses `oklch(...)` tokens, not HSL triples. Several
inline styles in the audio components still wrote
`hsl(var(--background))`, `hsl(var(--border))`, etc., producing
`hsl(oklch(...))` — invalid CSS, browsers drop the declaration.
Surfaces relying on those rules silently lost their fill or border.

## What changed

- `apps/web/app/s/[host]/layout.tsx` — pass `scope: '.dark'` to
  `serializeThemeToCss` when the tenant runs in dark mode (still
  `:root` for light mode). Tenant `<style>` lives in `<head>` after
  the compiled CSS link, so by source order it wins over
  `globals.css`'s own `.dark { … }` block at equal specificity.
- `packages/ui/src/styles/audio.css` — strip the `--ms-chrome-bg`,
  `--ms-window-shadow`, `--ms-window-shadow-mobile`, `--ms-wave-played`,
  and `--ms-wave-pending` indirection. `.ms-window` keeps its
  inset-highlight via inline `color-mix(in oklab, var(--foreground) X%, transparent)`
  on the rule itself (resolves at use site, no baking). `.ms-chrome`
  no longer sets a background — consumers apply `bg-card/85` directly.
  `.scroll-area` already used inline `color-mix(... var(--foreground) ...)`,
  left alone. Comment block on the `:root{}` token block explains the
  trap so a future drive-by edit doesn't reintroduce it.
- `packages/ui/src/components/audio/stream-chrome-bar.tsx`,
  `mini-player.tsx` — added `bg-card/85` to the chrome strip class.
- `packages/ui/src/components/audio/waveform.tsx` — bars now style
  themselves with inline `color-mix(in oklab, var(--foreground) 72%, transparent)`
  / `… 18%, transparent`, replacing the `var(--ms-wave-*)` indirection.
- `packages/ui/src/components/audio/stream-window.tsx`,
  `track-row.tsx`, `album-card.tsx`, `video-frame.tsx` — replaced
  `hsl(var(--token))` (and the `hsl(var(--token) / 0.7)` form) with
  `var(--token)` for opaque colours and Tailwind utility classes for
  translucent ones. The track-row's "muted index" colour now uses
  `text-muted-foreground/70` Tailwind, conditionally swapped for an
  inline accent colour when the row is the active track.
- `packages/ui/src/components/audio/equalizer.tsx` — default `accent`
  changed from `"#fff"` to `"var(--foreground)"` so the EQ doesn't
  vanish on a light tenant when no accent is supplied.

## Decisions made

- **`bg-card/85` on the chrome strip** instead of restoring
  `--ms-chrome-bg` with two scope rules. One Tailwind utility resolves
  at use site, can't drift from the rest of the design system, and
  carries the same `/N` opacity language we already use elsewhere.
  Two-scope `:root` + `.dark` declarations of the same token would
  also work but doubles the surface area for drift.
- **Keep `--ms-window-radius`, `--ms-chrome-blur`, `--ms-artwork-shadow`,
  `--ms-artwork-radius`** at `:root`. Their values are static (no
  `var()` references), so the baking trap doesn't apply. Documenting
  the difference in the audio.css comment block.
- **Inline `color-mix(in oklab, var(--foreground) X%, transparent)`
  rather than extracting a helper.** The expressions are short, the
  call sites are few, and centralising them via a custom property
  would re-introduce the bug we just removed.

## Verification

- `pnpm -w typecheck` 13/13 green.
- `curl -H "Host: demo.localhost" http://localhost:3000/music` → tenant
  `<style>` block now opens with `.dark{...}` (was `:root{...}`).
- Compiled CSS chunk shows `.ms-window { … box-shadow: … color-mix(in oklab, var(--foreground) 4%, transparent); }`
  — no indirection through a `:root` token.
- StreamChromeBar serialises with `class="… ms-chrome bg-card/85 border-b"`.
- Synthetic probe in the preview's dashboard scope confirmed:
  - Custom-property indirection through `:root` DOES bake the
    referenced var (the `--t-a` lime test).
  - `bg-card/85` inside a `.dark` wrapper with a tenant-style
    `.dark{--card: oklch(0.24 0.07 313)}` rule resolves to
    `oklab(0.24 0.0477 -0.0512 / 0.85)` — i.e. the tenant's dark
    purple at 85%, not the dashboard default.
- A live cross-host visual check (`demo.localhost:3000/music` in a
  real browser) wasn't possible — the preview MCP is locked to
  `localhost` and Chrome MCP wasn't connected. The cascade math is
  sound; eyeball check belongs to the next session.

## Open questions / blockers

None. Block-author re-skin (slice E.5 follow-up — re-skin the 5
stream blocks to compose the new primitives) is still pending and
should land as `update_12`.

## State

complete — theme inheritance fixed for all audio surfaces (buttons,
chrome, waveforms, mini-player, window frame). Both light- and
dark-mode tenants render with their own tokens.

## For the next session (update_12 — block re-skin)

Read `update_07.md` (slice E.5 plan) + this file. Five stream blocks
in `packages/modules/src/stream/blocks/` (`featured-album`,
`latest-release`, `discography-grid`, `track-list`, `mini-player`)
still render the slice-E "good enough" markup. Re-skin them to
compose the new audio-ui primitives the routes already use
(`<AlbumCard>`, `<AlbumHeader>`, `<TrackRow>`, etc.). They shouldn't
need to think about theme inheritance — the primitives now do the
right thing. Don't forget the live mini-player block subscribes to
`useAudioStore` and hides itself when there's no current track.
Also worth a real-browser eyeball pass on
`demo.localhost:3000/music` (and the album/track detail routes) to
confirm the buttons + chrome render as expected on the tenant's
pink-magenta theme — the cascade is verified mathematically but a
literal screenshot is still owed.
