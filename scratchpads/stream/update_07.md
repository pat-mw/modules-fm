# update_07 — slice E.5: implement-design-reference

## Goal

Slice E ("ship blocks + pages mocked out") landed end-to-end and works
— blocks render, routes work, persistent mini-player plays audio,
dashboard manager is mocked. The user looked at it and said: **"it looks
shit."** A design reference now exists in
`scratchpads/stream/module_stream/`. This slice replaces the visual
layer of the stream module with that reference, while keeping the
slice-E logic (mock data, oRPC procedures, useAudioStore engine,
dashboard manager state machine).

## What's in the design reference folder

`scratchpads/stream/module_stream/`:

| File | What it is | Status |
|------|------------|--------|
| `module-stream-shadcn.html` + `stream-kit-shadcn.jsx` | Album-page + desktop+mobile player concepts. Wired against shadcn tokens. | Source of truth for album/track surfaces. |
| `module-single-shadcn.html` + `single-kit-shadcn.jsx` | Single-track view with optional **music video** integration (cover-state, video-inline, video-fullscreen modes). | Source of truth for `/music/tracks/[slug]`. Adds video as a new feature. |
| `module-stream-catalog.html` + `stream-kit.jsx` | Dashboard catalog page (sidebar + featured + recents grid + filter pills + view toggle + mini-player). | **Not yet ported to shadcn primitives.** Source of truth for `/dashboard/modules/stream` shell — the manager. Needs a tailwind-tokenisation pass before we lift it. |
| `shadcn-primitives.jsx` | Local shadcn-flavoured Button/Card/Badge/Input/Tabs/etc on standard shadcn tokens. | Reference for *which* primitives we need; the actual primitives we use come from `@modules-fm/ui` (radix new-york). |
| `shadcn-globals.css` | Standard shadcn dark/light token set. | We already have the equivalent in `apps/web/app/globals.css`. No-op for us. |
| `shadcn-tw-config.js` | Tailwind theme extension mapping `--*` vars → tailwind colours. | We already have this in our project Tailwind config. No-op. |
| `module-stream-extras.css` | App-specific tokens (`--ms-*`) + helper classes (`.ms-window`, `.ms-glow`, `.ms-chrome`, `.ms-mono-caps`) + `eq` keyframes. | **Net-new for us.** Lift into `packages/audio-ui/src/styles.css` (or a new shared file) so any module/app importing audio-ui gets them. |

## Findings — what changes

### 1. Audio-ui package boundary tightens

Slice B vendored audio-ui.xyz into `packages/audio-ui/` along with a
parallel set of base-luma-flavoured shadcn primitives (button.tsx,
card.tsx, badge.tsx, input.tsx, separator.tsx, tabs.tsx, dialog.tsx,
tooltip.tsx, dropdown-menu.tsx, scroll-area.tsx, etc — see
`packages/audio-ui/src/components/`). That was needed because the
upstream audio-ui-player.tsx uses base-ui idioms.

The design reference uses **standard radix-new-york primitives** —
the same family `packages/ui` already exposes. So this slice:

- **Keeps** in audio-ui: `components/audio/player.tsx` (and its
  base-ui imports), `lib/audio-store.ts`, `hooks/use-audio.ts`,
  `lib/html-audio.ts`, `components/ui/sortable-list.tsx`.
- **Removes** from audio-ui (or marks them internal-only to the player):
  `button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `separator.tsx`,
  `dialog.tsx`, `dropdown-menu.tsx`, `tooltip.tsx`, `scroll-area.tsx`,
  `command.tsx`, `empty.tsx`, `input-group.tsx`, `item.tsx`,
  `spinner.tsx`, `textarea.tsx`, `toggle.tsx`, `avatar.tsx`. These
  are still imported BY `player.tsx` so they can't be deleted — but
  nothing outside `components/audio/` should import them. The audio-ui
  barrel (`src/index.ts`) stops re-exporting them. Anyone needing a
  Button uses `@modules-fm/ui/components/button`.
- **Adds** to audio-ui (audio-specific primitives, lifted from the
  reference's `stream-kit-shadcn.jsx` + `single-kit-shadcn.jsx`):

  | Component | Composes against | Notes |
  |-----------|------------------|-------|
  | `<Waveform />` | `useAudioStore` (or controlled `progress` + `onSeek`) | Bar viz with played/pending split + accent-coloured playhead. Replaces `<AudioPlayerSeekBar>` in mini-player. |
  | `<Equalizer />` | none — pure decorative | 3-bar animated indicator for "now playing" track. Keys off the new `eq` keyframe in audio-ui's CSS. |
  | `<Artwork />` + `<ArtworkPlaceholder />` | none | Cover-image surface with optional fallback gradient + per-album accent. |
  | `<MiniPlayer />` | `useAudioStore` | Compact strip with artwork + meta + Rev/Play/Ffd + `<Waveform>`. **Replaces** current `PersistentMiniPlayer.tsx`. |
  | `<TrackRow />` | none — controlled via `active` + `onClick` | Dense grid row (idx | title | comment chip | comment+version counts | duration | more). Idx swaps to `<Equalizer>` when active. |
  | `<AlbumHeader />` | none — controlled `playing`/`onTogglePlay` | Hero block: cover + meta eyebrow + title + artist + Play/Shuffle/Plus/Download/More buttons + optional description. |
  | `<AlbumCard variant="tile|row|feature" />` | none | The catalog atom. `feature` variant has the blurred-cover hero treatment. |
  | `<VideoFrame />` | controlled `playing`/`onTogglePlay` | 16:9 video surface with chrome (REC dot, label, director, duration, expand button). For singles. |
  | `<SingleHeader />` | composes `Artwork` or `VideoFrame` | Single-page hero. Cover-mode shows artwork + meta; video-mode swaps cover for `VideoFrame` and pulls meta below. |

  All of these read from standard shadcn tokens (`--primary`,
  `--card`, `--foreground`, `--muted-foreground`, `--accent`,
  `--border`, `--secondary`) — same names our `globals.css` already
  declares — so they pick up tenant theme overrides for free
  (P1-theme-parity is naturally extended).

  Per-track/album **`accent`** is data, not a theme token — the
  artist picks it per album when curating. Stored on `AlbumRow`
  alongside cover URL. It's used for waveform playhead glow,
  EQ-indicator colour, status pills — all the "this album's mood"
  surfaces.

- **Defers** to a later slice (NOT this one):
  - `<VersionRow />` and `<CreditsList />` — these belong to a future
    "track versioning" feature that isn't in our schema yet.
  - The full music-video pipeline (video upload, asset model,
    transcoding). The `<VideoFrame>` component lifts cleanly, but
    plumbing it requires schema changes (slice F-G territory). For
    this slice we ship `<VideoFrame>` as a composable primitive so
    the single-page Render can conditionally render it from a
    `track.videoUrl` field that just reads `null` until plumbed.

### 2. New CSS surface in audio-ui

Lift `module-stream-extras.css` into
`packages/audio-ui/src/styles.css` (new file, exported from
`package.json` so apps import it once). Contents:

- `--ms-window-radius`, `--ms-window-shadow`, `--ms-window-radius-mobile`, `--ms-window-shadow-mobile`
- `--ms-chrome-bg`, `--ms-chrome-blur`
- `--ms-artwork-shadow`, `--ms-artwork-radius`
- `--ms-wave-played`, `--ms-wave-pending`
- `@keyframes eq` (so `<Equalizer>`'s `animate-[eq_…]` utility resolves)
- `.ms-window`, `.ms-window--mobile`, `.ms-glow`, `.ms-chrome`, `.ms-mono-caps`

Mounted via `apps/web/app/layout.tsx` (or just the tenant layout)
with `import '@modules-fm/audio-ui/styles.css'`. Same pattern
`@modules-fm/ui` uses for its globals.

### 3. Stream module routes get rebuilt against the new primitives

| Route | Replaces | New shape |
|-------|----------|-----------|
| `/music` (`MusicIndex.tsx`) | flat latest-release card + bare grid + bordered singles list | Reuses `<AlbumCard variant="feature">` for latest, `<AlbumCard variant="tile">` grid for discography, `<TrackRow>` rows for singles. |
| `/music/albums/[slug]` (`AlbumDetail.tsx`) | side-by-side cover/text + Play button below header | `<AlbumHeader>` hero (cover + meta + Play/Shuffle controls inline) + flat list of `<TrackRow>`s. Optional "More by {artist}" rail of `<AlbumCard variant="tile">`. |
| `/music/tracks/[slug]` (`TrackDetail.tsx`) | bare H1 + control bar | `<SingleHeader>` (cover-mode) + waveform + audio controls. Music-video mode wired but inert (`videoUrl` is null). |
| Persistent mini-player | `PersistentMiniPlayer.tsx` (sticky AudioPlayer) | New `<MiniPlayer>` from audio-ui, hooked to `useAudioStore`, sticky-bottom. Includes `<Waveform>`. |

The blocks (`latest-release`, `featured-album`, `discography-grid`,
`track-list`, `mini-player`) re-skin the same way — they're already
thin wrappers over either an `<img>` + Link or `<AudioTrackList>`,
so they swap their Render to compose the new primitives instead.

### 4. Dashboard manager pulls from `module-stream-catalog.html`

`scratchpads/stream/module_stream/stream-kit.jsx` (the non-shadcn
version) still has the catalog code. The user noted this file
**hasn't been ported to shadcn yet**. Approach:

- Lift the **structure** (sidebar + top bar + featured card + recents
  grid + filter pills + view toggle + mini-player) into the dashboard
  Manager.
- Use the existing `Tabs` / `Sidebar` / `Button` / `Input` / `Select`
  primitives from `@modules-fm/ui` instead of the local jsx ones.
- The `<AlbumCard>` variants come from audio-ui (added in step 1).
- Keep slice E's existing `AlbumsTab` / `TracksTab` / `AlbumEditor` /
  `StreamSettingsPanel` state machine intact — just change what they
  render against.

This is the bigger lift in the slice; the public-route work is
mechanical, the manager redesign is editorial.

### 5. Audio-ui interactions tighten

The reference shows several interaction patterns we should make sure
the new primitives express, not just emit:

- **Equalizer-on-active**: `<TrackRow active={…} playing={…}>` shows
  the EQ in the index column when both flags are true. Selectors:
  `useAudioStore((s) => s.currentTrack?.id === track.id && s.isPlaying)`.
- **Click-anywhere-to-seek on Waveform**: the bar grid is a single
  click target; we read clientX → fraction → `useAudioStore.seek(fraction × duration)`.
- **Play button in `<AlbumCard>` is hover-revealed**: on `tile`
  variant, the FAB is `opacity-0 group-hover:opacity-100`. Behaviour
  spec: clicking it dispatches `setQueueAndPlay(albumTracks, 0)`
  WITHOUT navigating to the album page (`e.stopPropagation()`).
  Clicking the cover/title navigates.
- **Mini-player and AlbumHeader share `playing` state**: both read
  the same store. Toggling pause in the mini-player reflects in the
  `<AlbumHeader>` Play/Pause button on the album page. Already true
  with `useAudioStore` — just make sure the new components read the
  store directly instead of taking `playing` as a prop.

### 6. Music-video plumbing scope

Out of scope for this slice (defer to slice F-G):

- Schema changes for `videoUrl`, `videoPoster`, `videoDirector`, `videoLength`
- Video asset upload pipeline (it's its own thing)
- Transcoding / streaming format selection

In scope for this slice:

- Build `<VideoFrame>` as a primitive in audio-ui, exporting it.
- Build `<SingleHeader>` to take `mode: 'cover' | 'video-inline' | 'video-fullscreen'` and switch its hero accordingly.
- The single-page Render (`TrackDetail.tsx`) consumes `track.videoUrl` and `track.videoPoster` — both currently `null` in the mock data. So the design's `mode="cover"` is the only state you'll see end-to-end after this slice. The other two are reachable via Storybook-style isolation testing once `videoUrl` is populated.

This means the *components* are ready for slice G's video pipeline
without that pipeline being a blocker for shipping the new visuals.

## What this slice does NOT change

- **Mock data** — same albums, same tracks, same accents, same
  cover URLs (slice D's `MOCK_*` maps stand). Optional: add a stub
  `videoUrl` to one track on `Some Nightmare` so we can manually
  preview the video-mode `<SingleHeader>` once a real video URL exists.
- **oRPC procedures** — same shape; `streamRouter.public.*` still
  returns mock data; nothing on the server side touches this slice.
- **Engine** — `useAudioStore` is the source of truth. The new
  components compose against it; we don't replace the engine.
- **Dashboard `Settings` panel** — already minimal and on shadcn
  primitives; one styling pass to align labels/spacing with the
  catalog page is enough. No structural change.
- **P3 fix in `packages/orpc/src/procedures.ts`** — keeps as-is.

## Slice plan amendment (added to update_01.md)

Inserting **Slice E.5: implement-design-reference** between E and F:

| # | Slice | What it lands |
|---|-------|---------------|
| **E.5** | **Implement design reference** | Replace audio-ui-internal shadcn primitives with `@modules-fm/ui` imports. Add audio-specific primitives (`Waveform`, `Equalizer`, `Artwork`, `MiniPlayer`, `TrackRow`, `AlbumHeader`, `AlbumCard`, `VideoFrame`, `SingleHeader`) to audio-ui. Lift `--ms-*` tokens + helper classes into `audio-ui/src/styles.css`. Rebuild `MusicIndex` / `AlbumDetail` / `TrackDetail` and the persistent mini-player against the new primitives. Rebuild dashboard Manager catalog shell (sidebar + featured + recents + filter pills) per `module-stream-catalog.html`. **No schema changes, no engine rewrite, no music-video plumbing — just the visual layer + interaction polish.** |

Slice F (Drizzle reads) is unaffected — it operates on the same
`MOCK_*` reads we'll be plumbing through the new components.

## Verification approach

The whole point of this slice is visual fidelity, so verification is
visual + interaction:

- `pnpm typecheck` 14/14 green at finish.
- `pnpm modules:check-{mount-paths,vercel-json,module-routes}` green.
- `pnpm dev` running, `demo.localhost:3000/music` loads with the new
  design. Manual click-through: latest-release Play → mini-player
  appears with new design → click a track in album-detail → mini
  updates → seek-by-clicking-waveform works → navigate to
  `/music/albums/midnight-static` → AlbumHeader Play button reflects
  store state.
- `/dashboard/modules/stream` loads with the new catalog shell.
- `apps/ui-smoke/app/audio-ui-smoke/` smoke route still passes
  (engine unchanged).
- A side-by-side screenshot comparison of `/music` route
  before/after. (User-facing quality gate; if it doesn't look like
  the reference HTML, the slice isn't done.)

## Open questions for slice E.5

1. **Per-album accent** — needs to land on `AlbumRow`. Add a column
   `accent: string` (hex) to the type and seed the 3 mock albums
   with the reference's accent values. Slice F's Drizzle migration
   adds the column for real.
2. **`useTransport` (mock) vs `useAudioStore` (real)** — the
   reference's `useTransport` is a self-contained mock that simulates
   progress over time. Our components must read from `useAudioStore`
   instead. Drop `useTransport` entirely; build the new primitives
   to either accept controlled props (`progress`, `onSeek`,
   `playing`, `onTogglePlay`) OR auto-subscribe to `useAudioStore`
   when those props are absent. The auto-subscribe path is what the
   live mini-player uses; the controlled path is what the dashboard
   uses (it shows previews without dispatching to the live engine).
3. **Catalog page sidebar** — the reference has a dense workspace
   sidebar (Home / Library / Drafts / Favorites / collaborators).
   Most of those don't exist in our system. For this slice the
   sidebar shows only the items our system has data for: Home,
   Library (count = album count), and skip the rest. Future slices
   can populate Drafts when we add visibility states (slice F+).
4. **Mobile view priority** — reference includes mobile mockups
   (`width={340}` artboards). Our blocks/routes use responsive
   tailwind already. Slice E.5 should keep mobile working but
   doesn't need to ship a separate mobile-pixel-perfect pass —
   confirm via `preview_resize 375` and fix obvious breakages.

## State

planning — no code in this update. The slice itself is the next
session.

## For the next session

This slice is large enough that the next session should split it
into sub-updates:

- `update_08.md` — audio-ui boundary cleanup (remove duplicate
  primitives, point player.tsx imports at the local copies that stay,
  tighten barrel) + lift `module-stream-extras.css` into
  `audio-ui/src/styles.css`. Typecheck green.
- `update_09.md` — build the new audio-specific primitives in
  `audio-ui/src/components/audio/`: `waveform.tsx`, `equalizer.tsx`,
  `artwork.tsx`, `mini-player.tsx`, `track-row.tsx`, `album-header.tsx`,
  `album-card.tsx`, `video-frame.tsx`, `single-header.tsx`. Each
  one should accept either controlled props OR auto-subscribe to
  `useAudioStore`. Export from barrel.
- `update_10.md` — rebuild `/music`, `/music/albums/[slug]`,
  `/music/tracks/[slug]` routes. Replace `PersistentMiniPlayer.tsx`
  with new `<MiniPlayer>`. Re-skin all 5 blocks. Add `accent` to
  `AlbumRow` + mock seed.
- `update_11.md` — rebuild dashboard `StreamManager` catalog shell
  per `module-stream-catalog.html` (sidebar + featured + recents
  grid + filter pills + view toggle).
- `update_12.md` — final pass: side-by-side screenshots vs the
  reference HTML, fix obvious gaps, run all drift checks + typecheck,
  scratchpad cleanup.

Pre-flight: `supabase status`, `pnpm install --frozen-lockfile`,
`pnpm typecheck` at entry should be 14/14 green. Stream is enabled
on demo tenant. Branch `stream/slice-e-mocked-ui` (the branch this
update was committed on) is the base for slice E.5 work — branch
off it with `git checkout -b stream/slice-e5-design-reference
stream/slice-e-mocked-ui`.

Read order before resuming: `update_01.md` (slice plan, now amended
with E.5), `update_06.md` (slice E close-out), this file, then the
3 design HTML files + `stream-kit-shadcn.jsx` + `single-kit-shadcn.jsx`
+ `module-stream-extras.css`. Skip `module-stream-catalog.html` until
`update_11.md`.
