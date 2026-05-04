# update_14 — slice E.5 step 7: mobile now-playing sheet

## Goal

Add a full-screen, mobile-only "now playing" track view that lives on
every tenant page where a player bar is rendered. Trigger from:

1. Tapping the bottom mini-player bar (existing `<LiveMiniPlayer>`)
2. Pressing Play anywhere that dispatches `useAudioStore.setQueueAndPlay`
   (TrackRow / AlbumCard / SingleHeader / blocks)

Closing: chevron-down handle in the sheet header + native vaul
drag-to-dismiss + Escape. Closed state still shows the bottom mini
bar — the sheet is the *expanded* form of the same playback surface,
not a replacement.

Desktop (≥md) keeps the existing bottom-bar player. The sheet is a
no-op mount above that breakpoint; `useIsMobile()` gates render.

## Why this slice and not slice F

Slice F (real Drizzle reads) is paused per the user — UI still needs
polish. update_07's "Mobile view priority" question explicitly
deferred a pixel-perfect mobile pass: now we land it. The reference
mobile mockup in `module-stream-shadcn.html` (artboard `width={340}`)
+ `MobilePlayer` in `stream-kit-shadcn.jsx:326` is the canonical visual.

## Plan

### 1. Audio store — add open state

`packages/ui/src/audio/store.ts`:

- New state: `nowPlayingOpen: boolean` (default `false`).
- New action: `setNowPlayingOpen(open: boolean)`.
- Edit `setQueueAndPlay`: also set `nowPlayingOpen: true` when a queue
  starts playing. Desktop ignores it (the sheet doesn't mount on
  ≥md), mobile auto-expands on first play.
- **Don't** add `nowPlayingOpen` to `partialize` — open/closed UI
  state shouldn't survive a refresh.

### 2. New primitive — `NowPlayingSheet`

`packages/ui/src/components/audio/now-playing-sheet.tsx` (new):

- `"use client"`. Built on the shadcn `<Drawer>` primitives
  (`packages/ui/src/components/drawer.tsx`) which wrap vaul. Vaul gives
  drag-to-dismiss + spring close + focus trap for free.
- Gate: `useIsMobile()` (returns `false` until mounted, so SSR is
  consistent → no hydration mismatch). When not mobile → return `null`.
  Skip the heavy DOM on desktop entirely.
- Auto-subscribes to `useAudioStore` for: `nowPlayingOpen`,
  `setNowPlayingOpen`, `currentTrack`, `isPlaying`, `togglePlay`,
  `next`, `previous`, `seek`, `currentTime`, `duration`, `queue`,
  `currentQueueIndex`, `repeatMode`, `changeRepeatMode`, `shuffleEnabled`,
  `shuffle`, `unshuffle`.
- Optional prop: `accentByTrackId?: (trackId: string) => string | undefined`,
  same shape `<LiveMiniPlayer>` already accepts. Used for the waveform
  playhead glow. The stream module supplies it from `MOCK_TRACKS`
  via the wrapper described in §5.
- Layout (composed top→bottom):
  - `<DrawerContent>` styled `h-[100dvh] max-h-[100dvh] rounded-none`
    so the sheet is **full-screen** (vaul's default tops out at
    80vh — we override). `bg-background` for the surface.
  - Header row — chevron-down `<Button variant="ghost" size="icon">`
    that calls `setNowPlayingOpen(false)`, plus a small eyebrow
    showing the album name (uppercase, tracking-wider, muted).
    Centered. `<DrawerTitle>` rendered `sr-only` for a11y.
  - Hero `<Artwork>` — full width minus 5 of px-5, square. Uses the
    track's artwork URL + per-track accent.
  - Title + artist — title bigger (`text-xl font-semibold leading-tight`),
    artist `text-sm text-muted-foreground`.
  - `<Waveform>` — full width, `barCount={90}`, `height={56}`, accent
    from the lookup. `onSeek` wired to `seek(fraction * duration)`.
  - Time row — `currentTime` left, `-remaining` right, both
    `text-xs tabular-nums text-muted-foreground`.
  - Transport row — prev / **play (large primary)** / next, with
    repeat + shuffle toggles flanking. All `<Button>` from
    `@modules-fm/ui/components/button`. Play button is
    `bg-primary text-primary-foreground` size-16 rounded-full.
  - `safe-area-inset-bottom` padding.
- Theme: zero hardcoded colours. Buttons inherit shadcn variants;
  text uses `text-foreground` / `text-muted-foreground`; surface uses
  `bg-background`. Per the ground rules in `update_11.md` — no
  `hsl(var(--token))`, no baked `var(--card)` values inside `:root`
  custom properties.

### 3. Mini-player bar — open sheet on tap (mobile)

`packages/ui/src/components/audio/mini-player.tsx`:

- `<LiveMiniPlayer>` reads `setNowPlayingOpen` from the store and
  `useIsMobile()`. On mobile, the bar root gets an `onClick` that
  fires `setNowPlayingOpen(true)`.
- Inner buttons (prev / play / next / repeat) need `onClick` handlers
  that call `e.stopPropagation()` so tapping the play button doesn't
  also expand the sheet. Implement at the button-handler layer so
  the existing controlled `<MiniPlayer>` API (used in dashboard
  preview state) is unaffected — only the `<LiveMiniPlayer>` wrapper
  attaches the row-level click.
- Add a subtle `cursor-pointer` + `select-none` on the row on mobile
  so it reads as tappable.

### 4. Mount in StreamShell

`packages/modules/src/stream/client/StreamShell.tsx`:

- Mount `<PersistentNowPlayingSheet />` next to `<PersistentMiniPlayer>`.
  Sheet visibility is internally gated on `useIsMobile()` so it
  doesn't render anything above 768px.

### 5. Shared accent map

Today the trackId → accent map is built inside `PersistentMiniPlayer.tsx`
via a module-scope IIFE over `MOCK_TRACKS`. We need the same map on
the new sheet. Lift it to:

`packages/modules/src/stream/client/track-accent.ts` (new) — exports
`trackIdToAccent(trackId): string | undefined`. Both `PersistentMiniPlayer`
and the new `PersistentNowPlayingSheet` import from it. Side-effect:
removes the dead `accentByTrackId` `useMemo` in `PersistentMiniPlayer`
which was building a map but resolving via the IIFE anyway.

Slice F's note about server-driven accents (PersistentMiniPlayer.tsx
:18-22) carries forward here — once Drizzle reads land, this becomes
a server-driven lookup.

`packages/modules/src/stream/client/PersistentNowPlayingSheet.tsx` (new) —
mirrors `PersistentMiniPlayer.tsx`: pulls accent map from the shared
module + mounts `<NowPlayingSheet>`. Mounted on every tenant page when
`stream` is enabled (StreamShell), so it works on `/`, `/about`,
custom builder pages AND the `/music/*` routes.

### 6. Barrel exports

`packages/ui/src/audio/index.ts` — export `NowPlayingSheet` next to
`MiniPlayer` / `LiveMiniPlayer`.

## Out of scope

- Queue panel (the "stack" button in the reference). Non-functional
  here; would need a queue-management UI which isn't requested. Keep
  the slot empty for now — adding a button that does nothing is
  worse than no button.
- Comment / share / user-avatar bottom row from the reference. None
  of those features exist in the system; the reference shows them
  as visual filler. Skip cleanly.
- "Lossless" badge — same reasoning.
- The `StreamWindow`'s embedded mini-player on music routes already
  works on mobile; nothing to change there. The sheet sits above it.

## Carry-forward ground rules honoured

- shadcn-only primitives — Drawer, Button, plus the existing audio
  primitives (Artwork, Waveform). No raw radix, no hand-rolled
  modal.
- All theme tokens via Tailwind utilities (`bg-background`,
  `bg-primary`, `text-foreground`, `text-muted-foreground`,
  `border-border`). No `bg-white`, no rgba surfaces.
- `useIsMobile` gates mount, NOT just visibility — desktop pays no
  hydration cost.
- The single source of truth for playback is `useAudioStore`. The
  sheet auto-subscribes; controlled props are NOT exposed (this
  primitive only makes sense composed against the live store —
  unlike `<MiniPlayer>` which has dashboard preview use cases).

## Verification

- `pnpm -w typecheck` 13/13 green at finish.
- Manual smoke: load `demo.localhost:3000/music` on a viewport ≤768px
  (DevTools mobile emulator), tap a track row → mini-player appears
  AND sheet auto-expands. Tap chevron → sheet collapses, mini-bar
  remains. Tap bar → sheet expands again. Drag the sheet down →
  collapses. Inside the sheet: tap play/pause → reflects in store
  (mini-bar Play icon also flips when sheet is closed).
- `curl -H "Host: demo.localhost"` smoke checks on `/`, `/music`,
  `/music/albums/midnight-static`, `/music/tracks/demo-untitled-1`.
- Eyeball pass at desktop width to confirm the sheet doesn't render
  (no DOM, no overlay).
- Light mode + dark mode (flip demo's `defaultMode` once if needed
  per the brief; flip back when done).

## Open questions / decisions for next session

- **"Stack" / queue button** — when a real queue UI lands, the
  reference shows a stack icon top-right of the title row. Slot is
  reserved in the layout but currently empty.
- **Animation for sheet open on play-dispatch** — vaul's default is
  fine for a tap-to-open. When `setQueueAndPlay` opens it
  programmatically the same animation plays. If that feels jarring
  (sheet popping up the moment you tap a `TrackRow`), we can throttle
  the open via a setTimeout or only open when `currentTrack === null`
  pre-dispatch (i.e. first play of a session). Defer until eyeball
  pass.
- **Back gesture on Android** — vaul handles browser-history pop via
  Esc handler; native back gesture in PWAs would need explicit
  history-state push + popstate listener. Out of scope until PWA
  story exists.

## What changed

- `packages/ui/src/audio/store.ts`: added `nowPlayingOpen: boolean`
  state + `setNowPlayingOpen(open)` action. `setQueueAndPlay` now
  flips `nowPlayingOpen: true` after dispatching to load-and-play, so
  any TrackRow / AlbumCard / SingleHeader that fires the queue
  auto-expands the sheet on mobile. Excluded from `partialize` (open
  state is session-only).
- `packages/ui/src/components/audio/now-playing-sheet.tsx` (new):
  mobile-only full-screen `<NowPlayingSheet>` built on the shadcn
  `<Drawer>` primitives (vaul). Auto-subscribes to `useAudioStore`
  for everything; takes only `accentByTrackId` as a prop. Returns
  `null` on desktop (`useIsMobile()`) and when no current track.
  Composition: chevron-down close in the header, hero `<Artwork>`,
  title + artist, full-width `<Waveform>` with click-to-seek, time
  row, and a transport row (shuffle / prev / play / next / repeat)
  using shadcn `<Button>` variants. `h-[100dvh]` overrides vaul's
  default 80vh cap. Theme-clean: `bg-background`,
  `text-muted-foreground`, `bg-primary`, no hardcoded surfaces.
- `packages/ui/src/components/audio/mini-player.tsx`: added an
  `onBarClick` prop on `<MiniPlayer>` (controlled wrapper); the bar
  root attaches the click + keyboard handler with `role="button"` /
  `tabIndex={0}` when set. Inner controls (prev/play/next/repeat +
  the waveform area) call `e.stopPropagation()` so a control click
  doesn't bubble up and re-open the sheet. `<LiveMiniPlayer>` reads
  `useIsMobile()` and passes `onBarClick={() => setNowPlayingOpen(true)}`
  on mobile, `undefined` on desktop.
- `packages/ui/src/audio/index.ts`: re-exports `NowPlayingSheet`.
- `packages/modules/src/stream/client/track-accent.ts` (new): lifted
  the trackId → accent map IIFE out of `PersistentMiniPlayer.tsx`
  into a shared module so both the mini-player and the new sheet
  resolve waveform glow from the same source. Exports
  `trackIdToAccent(trackId)`. Slice F replaces with a server-driven
  map.
- `packages/modules/src/stream/client/PersistentMiniPlayer.tsx`:
  refactored to import `trackIdToAccent` from the shared module.
  Removed the dead `accentByTrackId` `useMemo` block (was building a
  map but resolving via the IIFE anyway).
- `packages/modules/src/stream/client/PersistentNowPlayingSheet.tsx`
  (new): mounts `<NowPlayingSheet>` with the same `accentByTrackId`
  callback. Tiny wrapper, mirrors `PersistentMiniPlayer.tsx`.
- `packages/modules/src/stream/client/StreamShell.tsx`: mounts
  `<PersistentNowPlayingSheet />` next to `<PersistentMiniPlayer>`.
- `packages/modules/src/stream/client/index.ts`: re-exports
  `PersistentNowPlayingSheet`.

## Decisions made

- **Open in `setQueueAndPlay`, not at the dispatch sites.** Every
  TrackRow / AlbumCard / SingleHeader that triggers playback already
  funnels into the same store action. Flipping `nowPlayingOpen` there
  means we don't have to chase down 10+ call sites and bake an
  `isMobile` check into each one. Desktop ignores the flag because
  `<NowPlayingSheet>` is gated on `useIsMobile()` at mount.
- **Auto-subscribe only — no controlled props for playback state.**
  Unlike `<MiniPlayer>` (which has dashboard preview use cases), the
  sheet is only meaningful as a live surface. Pulling a
  drag-to-dismiss modal into a non-store context would invite drift
  between the sheet and the engine.
- **Reuse shadcn `<Drawer>` (vaul) directly, not `<DialogDrawer>`.**
  The brief mentions `<DialogDrawer>` as the responsive primitive,
  but for a mobile-only mount with full-screen behaviour we want
  `Drawer` straight (no desktop-dialog branch to override).
  `useIsMobile()` gates render at the sheet level so desktop pays
  zero cost.
- **`h-[100dvh]` for the drawer pane.** Vaul defaults to a content-
  driven height capped at `max-h-[80vh]`. The reference shows a
  full-screen now-playing surface, so the override is necessary.
  `100dvh` (dynamic viewport height) accounts for iOS Safari's URL
  bar so the sheet pins to the actual visible bottom edge.
- **Drop reference filler.** The MobilePlayer reference includes a
  fake status bar (9:41), Lossless badge, Comment chip, and User /
  Share buttons — none of those features exist. Shipping them as
  inert UI would be misleading. Sheet stays focused: artwork, meta,
  waveform, transport.
- **Lift accent map to shared module instead of duplicating.** Both
  the mini-player and the sheet need the same trackId → accent
  lookup. One source, two consumers, slice-F-friendly (single
  surface to swap when Drizzle reads land).

## Verification

- `pnpm -w typecheck` 13/13 green.
- `pnpm modules:check-mount-paths` ✓
- `pnpm modules:check-vercel-json` ✓
- `pnpm modules:check-module-routes` ✓
- Live route smoke (`curl -H "Host: demo.localhost"`): not run here —
  the worktree's port 3000 collided with the user's existing dev
  server, and the running server isn't on this branch so a curl
  against it wouldn't validate this change. Owed by the eyeball pass
  (see Open questions).

## Open questions / blockers

- **Real-browser eyeball pass on mobile + desktop, light + dark mode.**
  - Mobile (≤768px viewport): tap a TrackRow → mini-bar appears AND
    sheet auto-expands. Tap chevron / drag-down → collapses, mini-bar
    persists. Tap bar → re-expands. Inner play/pause toggles correctly
    without bubbling to expand.
  - Desktop (≥md): no sheet renders, no overlay, mini-bar tap is inert
    (`onBarClick` is undefined).
  - Light + dark mode: theme tokens resolve at use site. Demo currently
    runs light + non-toggleable; flip `tenant_settings.defaultMode`
    to `dark` once to confirm the dual-emit cascade from update_13
    drives the sheet's `bg-background` / primary button correctly,
    then flip back.
- **Open-on-dispatch UX feel.** Vaul's default open animation plays
  every time `setQueueAndPlay` fires. If a visitor mid-listen taps a
  different track in the album list, the sheet pops up over the
  page they were just on. If that's jarring, consider scoping the
  auto-open to first-play-of-session (e.g. only flip when
  `currentTrack === null` pre-dispatch). Defer until eyeball pass.
- **Stack / queue button** — header has a reserved 40px slot top-right.
  Empty until a real queue UI lands.

## State

complete — sheet primitive + tenant-shell mount + mini-player wiring
+ shared accent map all landed. Typecheck + drift checks green.

## For the next session

Two paths:

1. **Eyeball pass on this slice** before moving on — load
   `demo.localhost:3000/music` in DevTools mobile emulation
   (375×812 e.g.), tap a track row, walk through expand / collapse /
   transport interactions in both light and dark modes. Owed verification
   from update_13's dark-mode confirmation can be folded in.
2. **Slice F (real Drizzle reads).** UI is now mobile-clean. Read
   `update_07.md` (slice E.5 plan) + `update_11.md` +`update_12.md` +
   `update_13.md` + this file. Nothing in the schema or oRPC layer
   changed during step 7 — slice F operates on the same MOCK data
   the UI is wired against.

Branch: `module/streams-2`, off `module/streams-1` (PR #80) at
`fe3d17c`. Consider opening as a stacked PR onto `module/streams` if
you want this reviewable independently of the active PR.

Pre-flight: bounce Supabase if needed
(`docker ps --filter name=supabase_db_modules-fm`); confirm
`.env.local` symlink in worktree resolves to
`~/dev/modules-fm/.env.local` (this session had to recreate it once);
`pnpm -w typecheck` 13/13 green.
