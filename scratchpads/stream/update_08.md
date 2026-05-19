# update_08 — slice E.5 step 1: audio-ui boundary cleanup + extras CSS lift

## Goal

Tighten the `@modules-fm/audio-ui` package boundary before
update_09 starts adding new audio-specific primitives, and lift the
`module-stream-extras.css` file out of the design-reference scratchpad
into the package itself.

End state for this update:

1. The audio-ui public API surface is **the barrel only** (`src/index.ts`).
   Deep-imports of the duplicate shadcn primitives
   (`@modules-fm/audio-ui/components/button`, `…/card`, …) are no
   longer reachable from outside the package — they remain on disk
   because `components/audio/player.tsx` still references them, but
   internal references go through relative paths and the package.json
   `exports` map exposes nothing under `./components/*`.
2. `packages/audio-ui/src/styles.css` exists, contains the contents of
   `scratchpads/stream/module_stream/module-stream-extras.css` (token
   defaults + `@keyframes eq` + `.ms-window` / `.ms-glow` / `.ms-chrome`
   / `.ms-mono-caps` / scoped scrollbars).
3. `package.json` exposes `./styles.css`. `apps/web/app/layout.tsx`
   imports it once after `globals.css`.
4. `pnpm typecheck` 14/14 green at finish.

## Scope cuts (NOT in this update)

- New audio-specific primitives (`Waveform`, `Equalizer`, …) — those
  land in `update_09.md`.
- Per-album `accent` field on `AlbumRow` + mock seed — `update_10.md`.
- Route + block re-skin — `update_10.md`.
- Dashboard catalog shell — `update_11.md`.
- The complete relocation of duplicate primitives into a dedicated
  `internal/` directory. That's an even cleaner end-state but multiplies
  the file-move churn; the boundary closes the same way via package.json.

## Plan

### 1. Rewire audio-ui self-imports to relative paths

`packages/audio-ui/src/**/*.{ts,tsx}` currently uses
`@modules-fm/audio-ui/components/...` self-imports relying on the
`./components/*` package.json glob. Convert each to a relative import
so the package.json glob can be removed safely.

Affected files (from `grep -rln "@modules-fm/audio-ui/" packages/audio-ui/src`):

| File | Self-imports to rewrite |
|------|------------------------|
| `components/audio/player.tsx` | many — Button/Badge/Avatar/Command/Dialog/DropdownMenu/Empty/Input/InputGroup/Item/ScrollArea/Separator/Spinner/Toggle/Tooltip + audio/{fader,transport} + hooks/use-audio + lib/* |
| `components/audio/fader.tsx` | uses cn from lib |
| `components/audio/transport.tsx` | uses cn + Slider/Tooltip(?) — verify |
| `components/ui/sortable-list.tsx` | uses cn |
| `components/{button,badge,avatar,command,dialog,dropdown-menu,empty,input,input-group,item,scroll-area,separator,spinner,textarea,toggle,tooltip}.tsx` | self-imports of cn + composed primitives |
| `hooks/use-audio.ts` | uses use-audio-provider + lib/* |
| `hooks/use-audio-provider.ts` | uses lib/* |
| `lib/audio-store.ts` | uses lib/html-audio (already same dir but check) |

Mechanical: replace `@modules-fm/audio-ui/components/<x>` →
`./<x>` (or `../<x>` from `audio/` and `ui/` subdirs); replace
`@modules-fm/audio-ui/lib/<x>` → relative; replace
`@modules-fm/audio-ui/hooks/<x>` → relative.

### 2. Tighten package.json exports

After step 1, the only paths that need to remain reachable from
outside the package are:

```json
"exports": {
  ".": "./src/index.ts",
  "./styles.css": "./src/styles.css",
  "./components.json": "./components.json"
}
```

Drop `./components/*`, `./hooks/*`, `./lib/*`. External callers use
the barrel (already verified — every `import` from
`@modules-fm/audio-ui` in `apps/` and `packages/modules/` uses the
bare module specifier; no deep-import call sites exist).

`./components.json` stays because `npx shadcn add @audio/...` reads
it to resolve registry items.

### 3. Lift `module-stream-extras.css`

New file `packages/audio-ui/src/styles.css`. Contents are the verbatim
file from `scratchpads/stream/module_stream/module-stream-extras.css`,
with:

- One-line header comment changed to point at this package, not the
  scratchpad
- The `:root { --ms-*: ... }` block kept as-is — these are *fallback*
  values; if a tenant overrides them later (slice F+), tenant theme
  cascading wins.

Class surface that ships:

- `@keyframes eq` — used by `<Equalizer>` (update_09)
- `--ms-window-radius`, `--ms-window-shadow`, `--ms-window-radius-mobile`,
  `--ms-window-shadow-mobile`, `--ms-chrome-bg`, `--ms-chrome-blur`,
  `--ms-artwork-shadow`, `--ms-artwork-radius`, `--ms-wave-played`,
  `--ms-wave-pending`
- `.ms-window`, `.ms-window--mobile`, `.ms-glow`, `.ms-chrome`,
  `.ms-mono-caps`
- `.scroll-area` (opt-in scrollbar styling), `.dc-artboard
  ::-webkit-scrollbar` (scoped under `.dc-artboard` only)

### 4. Wire the import

Add `import '@modules-fm/audio-ui/styles.css';` to
`apps/web/app/layout.tsx`, immediately after the existing
`import './globals.css';`. This loads the CSS once globally — same
pattern `@modules-fm/ui` uses if/when it ships shared globals.

ui-smoke (`apps/ui-smoke`) doesn't need this CSS for its current
smoke route (engine-only). Leave its layout unchanged.

## Leak audit — why this CSS is safe to mount globally

The user's verification ask: *"audio-ui css doesn't leak into other
shadcn components outside of the stream modules routes."* Each
selector classified:

| Selector | Risk | Mitigation |
|----------|------|------------|
| `:root { --ms-*: ... }` | None — CSS custom props only matter when referenced. No shadcn primitive references `--ms-*`. | Ship as-is. |
| `@keyframes eq` | None — keyframes are inert until `animation:` invokes them. | Ship as-is. |
| `.ms-window`, `.ms-window--mobile`, `.ms-glow`, `.ms-chrome`, `.ms-mono-caps` | None — `ms-*` namespace; verified no other code in `apps/` or `packages/` uses these names. | Ship as-is. |
| `.dc-artboard ::-webkit-scrollbar { display: none; }` | Scoped under `.dc-artboard`; verified nothing in the active codebase uses that class. | Ship as-is. |
| `.scroll-area { ... }` + `.scroll-area::-webkit-scrollbar` | Generic-looking name. **Verified nothing else in `apps/` or `packages/` uses `class="scroll-area"`.** shadcn's `<ScrollArea>` from `@modules-fm/ui` is a radix wrapper that uses `data-slot` attributes and radix-generated class names, not `.scroll-area`. | Ship as-is, but flag in this update for future audit. |

If any future component in another module accidentally uses
`class="scroll-area"`, it will pick up these scrollbar styles. The
classname is generic enough to be a soft footgun. Mitigation if it
becomes a problem: rename to `.ms-scroll-area`. Tracking: not worth
renaming preemptively, but a comment in `styles.css` calls out the
naming.

## Verification

- `pnpm typecheck` 14/14 green (this is the headline gate).
- `pnpm modules:check-mount-paths`, `…check-vercel-json`,
  `…check-module-routes` — all green (CSS lift shouldn't touch them
  but verify).
- `grep -r "@modules-fm/audio-ui/components" apps packages --include="*.ts" --include="*.tsx"`
  returns zero results (i.e. no remaining deep-imports outside the
  package itself).
- `pnpm dev` running, visit `demo.localhost:3000/music`. Pages render
  identically to slice E (no visual change yet — the CSS adds tokens
  + classes nothing currently uses; `globals.css` cascade unaffected).
- DevTools → Computed styles on a sample dashboard primitive (e.g.
  `<Card>` on `/dashboard`) — confirm no `--ms-*` or `.ms-*` is
  applied. Confirms global mount doesn't leak.

## What changed

### 1. audio-ui self-imports → relative paths

23 files inside `packages/audio-ui/src/**` rewritten to use relative
imports (`./`, `../`, `../../`) in place of self-package
`@modules-fm/audio-ui/...` paths. This makes the package self-contained
and lets the package.json `exports` map close down without breaking
internal references.

Affected files: `components/audio/{player,fader,transport}.tsx`,
`components/{button,badge,avatar,command,dialog,dropdown-menu,empty,
input,input-group,item,scroll-area,separator,spinner,textarea,toggle,
tooltip}.tsx`, `components/ui/sortable-list.tsx`,
`hooks/{use-audio,use-audio-provider}.ts`, `lib/audio-store.ts`.

### 2. `packages/audio-ui/package.json` exports tightened

```diff
 "exports": {
   ".": "./src/index.ts",
-  "./components/*": "./src/components/*.tsx",
-  "./hooks/*": "./src/hooks/*.ts",
-  "./lib/*": "./src/lib/*.ts",
+  "./styles.css": "./src/styles.css",
   "./components.json": "./components.json"
 }
```

After this change, the only externally-callable paths are:

- `@modules-fm/audio-ui` → barrel (audio-specific exports only)
- `@modules-fm/audio-ui/styles.css` → new CSS file
- `@modules-fm/audio-ui/components.json` → kept for `npx shadcn add @audio/...`

A grep across `apps/` and `packages/modules/` confirmed no external
deep-imports of audio-ui exist; the public surface is now strictly
the barrel.

### 3. New `packages/audio-ui/src/styles.css`

Lifted verbatim from `scratchpads/stream/module_stream/module-stream-extras.css`
with the header comment retargeted at the package and a note about the
generic `.scroll-area` classname being a soft-footgun (rename to
`.ms-scroll-area` if it ever collides).

Contents: `@keyframes eq`, `--ms-*` token defaults, `.ms-window`,
`.ms-window--mobile`, `.ms-glow`, `.ms-chrome`, `.ms-mono-caps`,
`.scroll-area`, `.dc-artboard ::-webkit-scrollbar`.

### 4. Layout import + apps/web direct-dep entry

- `apps/web/app/layout.tsx` adds `import '@modules-fm/audio-ui/styles.css';`
  immediately after `globals.css`.
- `apps/web/package.json` gets `"@modules-fm/audio-ui": "workspace:*"`
  in `dependencies`. Without this, Next dev couldn't resolve the new
  deep import (the package was previously only reachable transitively
  via `@modules-fm/modules`). pnpm install relinked.

## Verification

- `pnpm typecheck` 14/14 green.
- `pnpm modules:check-{mount-paths,vercel-json,module-routes}` all green.
- `grep -rn '@modules-fm/audio-ui/components\|/hooks\|/lib' apps packages
  --include='*.ts*'` returns zero — no external deep-imports remain.
- `grep -rn '@modules-fm/audio-ui/' packages/audio-ui/src` returns zero
  — internal self-imports also cleaned up.
- `pnpm dev` running, `curl -H "Host: demo.localhost"
  http://localhost:3000/music` returns 200 + `<h1>Music</h1>` + the 3
  mock albums via `data-album-slug` attributes. Slice E baseline
  intact.
- CSS leak audit: visited `/dashboard/modules` (a non-stream surface),
  enumerated every element, found ZERO with a `ms-*` className. Sample
  Button has `border-radius: 8px` (shadcn default), not `18px`
  (`--ms-window-radius`). The `--ms-*` tokens are loaded at `:root`
  but inert because no shadcn primitive references them. Confirmed
  `--ms-window-radius=18px`, `--ms-chrome-bg=rgba(0,0,0,0.3)`,
  `--ms-wave-played=rgba(255,255,255,0.72)` resolve at the document
  root.

## Decisions made

### A. Tighten the exports map AND rewire self-imports in one step

The user's brief said "barrel stops re-exporting". The barrel already
didn't expose duplicates. What was actually needed for a hard boundary
was to drop the package.json `./components/*` glob — but that's only
safe if files inside the package don't rely on `@modules-fm/audio-ui/...`
self-references. Doing both in update_08 means update_09 can build
new primitives against a clean import convention from day one.

### B. CSS lifted globally, not module-scoped

The brief offered "(or just the tenant layout)" — choosing root layout
(`apps/web/app/layout.tsx`) is simpler and the CSS is verified
non-leaking via the audit above. If a future scoping concern arises
(e.g. `.scroll-area` collision), the import can move down to the
tenant layout without API changes.

### C. apps/web gets a direct dep on audio-ui

Even though it imports nothing TypeScript from audio-ui directly, the
new `styles.css` import requires the package be resolvable at the
app's module-resolution scope. Without the direct dep, Next dev errored
with `Module not found: Can't resolve '@modules-fm/audio-ui/styles.css'`.

## State

complete — boundary cleanup + CSS lift landed; typecheck 14/14 green;
slice E baseline still renders end-to-end; CSS leak audit passes.
Next sub-update is **update_09: audio-specific primitives**.

## For the next session (update_09)

- Build new primitives in `packages/audio-ui/src/components/audio/`:
  `waveform.tsx`, `equalizer.tsx`, `artwork.tsx`, `mini-player.tsx`,
  `track-row.tsx`, `album-header.tsx`, `album-card.tsx`,
  `video-frame.tsx`, `single-header.tsx`.
- Each must accept controlled props OR auto-subscribe to `useAudioStore`
  from `../../lib/audio-store`.
- Imports use relative paths (consistent with update_08 convention).
- Use `@modules-fm/ui/components/...` for any generic primitive
  (`Button`, `Card`, `Tabs`, …); the duplicates inside audio-ui remain
  internal-to-`player.tsx` only.
- Add the new components to `src/index.ts` barrel.
