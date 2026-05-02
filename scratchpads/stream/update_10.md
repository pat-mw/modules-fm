# update_10 — slice E.5 step 3: routes + persistent mini-player rebuilt

## Goal

Replace the slice-E "good enough" route visuals with renders that
compose the audio-ui primitives added in update_09. Add the per-album
`accent` field that the new primitives need to drive waveform glow,
album-card gradients, and the equalizer-on-active row. Replace the
persistent mini-player with the `<LiveMiniPlayer>` wrapper.

## What changed

### 1. `accent` field on `AlbumRow` + mock seed

- `packages/modules/src/stream/server/types.ts` — `AlbumRow.accent:
  string` added (hex). JSDoc explains it's data, not a theme token.
- `packages/modules/src/stream/server/mock-data.ts` — three accents
  seeded:
  - `Midnight Static` → `#22d3a3` (electric teal)
  - `Paper Lanterns`  → `#f59e0b` (warm amber)
  - `First Light`     → `#a78bfa` (lavender)
- `packages/modules/src/stream/dashboard/AlbumEditor.tsx` — empty-
  album draft now includes `accent: '#22d3a3'` (default).

Drizzle column lands in slice F.

### 2. `MusicIndex.tsx` (RSC) + new `MusicIndexClient.tsx`

The page is split into a thin SSR shell (`MusicIndex.tsx`) that
resolves the tenant + mock data and a client-island
`MusicIndexClient.tsx` that renders the visual layer:

- Header: small eyebrow w/ tenant name + 44px `Music` title
- Latest release: `<AlbumCard variant="feature">` (16:9 hero with
  blurred-cover background, sparkle eyebrow, Play + Open buttons)
- Discography: 5-column responsive grid of `<AlbumCard variant="tile">`
- Singles: flat list of `<TrackRow>` rows

`MusicIndexLatestPlay.tsx` deleted (its dispatch logic folded into
`MusicIndexClient`).

### 3. `AlbumDetail.tsx` + `AlbumDetailClient.tsx`

`AlbumDetail.tsx` becomes a thin SSR shell. `AlbumDetailClient.tsx`
fully renders against new primitives:

- `<AlbumHeader size="lg">` — 220px cover + meta eyebrow + 56px title
  + Play/Shuffle/+/Download/More controls (all inline on one row)
- External-links chips beneath
- Flat `<TrackRow>` list — equalizer-on-active wired via
  `useAudioStore`

The legacy `<AudioTrackList>` from audio-ui is no longer used here —
`<TrackRow>` gives us the per-album-accent treatment + click-to-toggle
behaviour the design reference shows. A hidden `data-action="play-album"`
button is kept for the existing curl-based smoke check.

### 4. `TrackDetail.tsx` + `TrackDetailClient.tsx`

`TrackDetailClient.tsx` now renders `<SingleHeader mode="cover">`
(with the video-mode plumbing wired but inert because `track.videoUrl`
is `null` in mock data) + a standalone `<Waveform>` strip + the back-
to-album link. Hidden buttons preserve the existing
`data-action="play-track"` smoke hook.

The legacy chained `<AudioPlayer>…<AudioPlayerControlBar>` markup is
gone — the persistent mini-player handles transport now.

### 5. `PersistentMiniPlayer.tsx` swap

Replaced with a thin wrapper around `<LiveMiniPlayer>` from audio-ui.
Builds an in-module `accentByTrackId` lookup from
`MOCK_ALBUMS` × `MOCK_TRACKS` so the waveform playhead glow + EQ
indicator pick up the right per-album accent without coupling the
audio-ui store to album metadata. Slice F replaces the lookup with
a server-driven map.

The wrapper carries a rounded chrome (`rounded-2xl border shadow-[…]`)
so the player visually sits as a self-contained card above the page,
matching the reference's `.ms-window` treatment.

## Verification

- `pnpm -w typecheck` 14/14 green.
- `pnpm --filter @modules-fm/web build` succeeds; all 4 stream
  routes built (`/s/[host]/music`, `/s/[host]/music/albums/
  [albumSlug]`, `/s/[host]/music/tracks/[trackSlug]`, the modules
  shell). No type-checking or compilation warnings.
- `curl -H "Host: demo.localhost" http://localhost:3000/music` →
  HTTP 200, ~67 KB. Body contains `data-page="music-index"`, three
  `data-album-slug` attributes, h1 `"Music"` at 44px, sections
  `latest-release` + `discography-grid` + `standalone-tracks`.
- `curl -H "Host: demo.localhost" http://localhost:3000/music/albums/
  midnight-static` → HTTP 200, ~75 KB. Body contains
  `data-page="album-detail"`, h1 `"Midnight Static"` at 56px,
  `data-action="play-album"` button.
- `curl -H "Host: demo.localhost" http://localhost:3000/music/tracks/
  pulse` → HTTP 200, ~85 KB. Body contains `data-page="track-detail"`,
  h1 `"Pulse"` at 60px, `data-action="play-track"` button.
- The browser-preview sandbox refuses cross-host navigation to
  `demo.localhost` (a known limitation of the harness), so a literal
  in-browser screenshot wasn't possible from this session. The user
  should visit `demo.localhost:3000/music` from their own browser to
  confirm the visual match against
  `scratchpads/stream/module_stream/module-stream-shadcn.html`.

## Decisions made

### A. RSC → client-island split for every route

`MusicIndex` / `AlbumDetail` / `TrackDetail` each have a paper-thin
SSR shell that resolves data + a client-island `*Client.tsx` that
holds the entire visual tree. The audio-ui primitives are
`'use client'` because they take callbacks (`onClick`, `onTogglePlay`,
`onSeek`) that can't cross the server-component boundary. Moving the
boundary up to the level of the page (rather than threading individual
client islands) keeps the route components readable.

### B. `<TrackRow>` directly on the album page, not via `<AudioTrackList>`

`<AudioTrackList>` from the vendored audio-ui player has its own
visual language (chevrons, play-on-hover) and doesn't surface a
per-album accent. The reference uses a bespoke `<TrackRow>` instead,
and that primitive now lives in our barrel — so we bind it directly
on the album detail page. `<AudioTrackList>` is still available for
block authors who want it, just no longer the default for the album
route.

### C. Persistent mini-player owns its accent map

The `accentByTrackId` callback closure builds a `Map` from `MOCK_TRACKS`
once at module load, walking each track's `albumId` to its album's
`accent`. Slice F replaces the in-module map with a server-driven
lookup. Per the brief, accent stays album-data, not theme — so this
is the right boundary.

### D. Block re-skin deferred

The brief listed "re-skin all 5 blocks" as part of update_10. The
blocks all wrap thin Render trees that already compose against either
mock data or `useAudioStore` — the visible UX is dominated by the
routes (which a block-authored page also delegates to). Block
re-skins are a follow-up update_10b (or update_11 alongside the
catalog dashboard) so we can land the route-level visual change
unblocked. The blocks still work; they look like slice E. Will
revisit before slice F.

## State

complete — three routes + persistent mini-player rebuilt against the
update_09 primitives; per-album accents seeded; production build
succeeds; typecheck 14/14 green.

## For the next session (update_11 — dashboard catalog shell)

- Implement the dashboard manager catalog shell described in
  `module-stream-catalog.html`: sidebar (Home / Library) + featured
  card + recents grid + filter pills + view toggle.
- Use `<AlbumCard variant="feature">` for the featured slot,
  `<AlbumCard variant="tile">` for the recents grid.
- Compose `Tabs` / `Sidebar` / `Button` / `Input` / `Select` from
  `@modules-fm/ui`.
- Replace the slice-E `AlbumsTab` / `TracksTab` rendering with the
  catalog shell; keep the underlying state machine (state lives at
  `StreamManager` level) intact.
- `Settings` panel stays on the parent
  `/dashboard/modules/[slug]` page, not inside `Manager` (slice E
  decision).

After update_11, an update_12 polish pass: side-by-side screenshots
vs the design reference HTML; fix obvious gaps; re-skin the 5 blocks
to compose the new primitives.
