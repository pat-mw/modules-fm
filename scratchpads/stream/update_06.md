# update_06 — slice E: blocks, routes, mini-player, dashboard manager

## Goal

Headline ask: "ship the blocks & pages and mock out the UI." Plus the
follow-up to "mock the manager UI for this slice." End state: a tenant
with `stream` enabled has a fully functional mocked music section
(public discography, album pages, track pages, sticky mini-player)
AND a working dashboard manager (albums tab + tracks tab + settings)
sitting on top of the same mock data — all without real audio uploads
or Drizzle persistence.

## What changed

### 0. P3 fix (sliced in as a prereq)

- **`packages/orpc/src/procedures.ts`** — `publicTenantProcedure` now
  routes the raw Host header through `parseHost` before
  `resolveTenant`. Without this, every client-side block calling
  `stream.public.*` over HTTP from `demo.localhost` would 404.
  Verified post-fix: `POST /api/orpc/modules/stream/public/album`
  with `Host: demo.localhost` returns the 3 mock albums.
  ([pinned-issues.md](./pinned-issues.md) P3 closed.)

### 1. Audio shell + persistent mini-player

- **`packages/modules/src/stream/client/StreamShell.tsx`** — `'use client'`
  shell wrapping `<AudioProvider tracks={[]}>` + the persistent
  mini-player. Mounts once, covers every page on the tenant site.
- **`packages/modules/src/stream/client/PersistentMiniPlayer.tsx`** —
  sticky bottom card. Renders `null` until `queue.length > 0`, then
  composes a compact `<AudioPlayer>` (no `tracks` prop → composes
  against the parent provider). iOS-safe-area-inset bottom padding.
  Fixed-position with `inset-x-3 bottom-3`, max-w-3xl, backdrop
  blur, `ring-1 ring-foreground/10`.
- **`packages/modules/src/stream/client/track-mapper.ts`** —
  `trackRowToTrack` / `trackRowsToTracks` map our `TrackRow` → audio-
  ui `Track`. Takes album + artist context separately so the same
  row can be played on different surfaces with the right metadata
  visible in the mini-player.
- **`packages/modules/src/stream/client/index.ts`** — barrel.
- **Wire-up:** `apps/web/app/s/[host]/layout.tsx` conditionally wraps
  `children` in `<StreamShell>` when `tenant.enabledModules.includes('stream')`.
  Cheap when disabled — RSC tree-shake.
- **Exports map:** `@modules-fm/modules/stream/client` added to
  `packages/modules/package.json`.
- **Deps:** `packages/modules/package.json` adds
  `@modules-fm/audio-ui: workspace:*`.

### 2. Five public blocks

All under `packages/modules/src/stream/blocks/<slug>/`. Each ships
`schema.ts`, `Render.tsx`, `Editor.tsx`, `useData.ts`, `index.ts`.
Render is RSC; client islands (`PlayCta.tsx`, `Play.tsx`,
`Client.tsx`, `MusicIndexLatestPlay.tsx`) carry the play-button
dispatches.

| Slug | Default config | Notable |
|------|----------------|---------|
| **`latest-release`** | `{ heading: 'Latest release', cta: 'both' }` | Auto-resolves to most recent album; `cta` selects open/play/both. |
| **`featured-album`** | `{ albumId: '', layout: 'card', showTracklist: false }` | Pointer block. `layout: 'hero'` → full-bleed cover w/ gradient overlay; `'card'` → side-by-side w/ optional tracklist. |
| **`discography-grid`** | `{ heading: 'Discography', albumIds: 'all', columns: 3, sort: 'newest' }` | Responsive 2/3/4-col grid. `albumIds: 'all'` literal so new releases auto-appear. |
| **`track-list`** | `{ heading: 'Tracks', trackIds: [], media: 'cover' }` | `<AudioTrackList mode="static">` from audio-ui; click a row → `setQueueAndPlay(audioTracks, index)`. |
| **`mini-player`** | `{ source: { kind: 'album', albumId: '' }, variant: 'default', size: 'default', autoPlay: false }` | Inline player block. Discriminated `source` (album | tracks). `autoPlay` triggers `setQueueAndPlay` on mount. |

Manifest `capabilities.blocks` updated to include all 5. `modules:sync`
prints `stream@v1 (5 blocks)`.

### 3. Server loaders

- **`packages/modules/src/stream/server/loaders.ts`** — keyed by
  block slug. Each loader resolves from the same `mock-data.ts`
  helpers the procedures + SSR routes already use.
- **`packages/modules/src/server-loaders.ts`** — registers
  `stream: streamBlockLoaders` alongside `shows`.

### 4. Two new routes + skeletons

- **`AlbumDetail.tsx` + `AlbumDetailClient.tsx` + `AlbumDetailSkeleton.tsx`** — album cover + title + meta + external-links chip set + a client-side "Play album" button + `<AudioTrackList>` w/ index media variant.
- **`TrackDetail.tsx` + `TrackDetailClient.tsx` + `TrackDetailSkeleton.tsx`** — single-track focus page; on mount, calls `setQueue([track])` so the persistent mini-player picks it up if the visitor presses play in the inline player.
- **Manifest `routes.pages`** now lists three pages — `''`, `albums/[albumSlug]`, `tracks/[trackSlug]` — each with a `loading:` skeleton. Codegen wrote 13 shim files (was 9).

### 5. Real `MusicIndex` discography page

Three sections — Latest release card, Discography grid, Singles list
(standalone tracks). Reads from mock-data directly (not via the
oRPC server caller — same pattern as `shows`' `loadUpcomingShows`,
keeps the SSR path off the appRouter package boundary).

`MusicIndexLatestPlay.tsx` is the client island carrying the Play
button.

### 6. Mocked dashboard Manager

Mounted at `/dashboard/modules/stream` via the existing platform
page's `mod.dashboard?.Manager` slot.

- **`StreamManager`** — top-level shell. Two tabs (Albums + Tracks)
  via `@modules-fm/ui`'s `<Tabs>` primitive. **Settings is rendered
  by the parent page**, not inside Manager (matches `shows`'
  convention — `/dashboard/modules/[slug]` reads
  `mod.dashboard?.Settings` separately). Top of the Manager carries
  an amber "Mocked manager — edits don't persist" callout.
- **`AlbumsTab`** — list of albums (cover thumb + title +
  release date + track count). Edit (pencil) opens the
  `AlbumEditor` drawer. Delete (trash) confirms then removes the
  album + reassigns its tracks to standalone (mocked).
- **`AlbumEditor`** — `DialogDrawer` (responsive: dialog desktop,
  drawer mobile). All album-level fields editable (title, slug,
  release date, genre, cover URL, description). Inline sortable
  track list via `@dnd-kit/sortable` — drag-handle, position
  numbers, title + duration inputs, trash-icon-per-row, "+ Add
  track" button. Save dispatches `onSave(album, tracks)` to the
  parent.
- **`TracksTab`** — flat list of every track. Title input + album
  association `<Select>` (with "Standalone (no album)" option) +
  delete. New-track creation deferred to `AlbumEditor` (where it
  slots into a known album); standalone-track upload lands in slice G.
- **`StreamSettingsPanel`** — three fields (defaultVisibility
  enum, allowDownloads checkbox, footerCredit input). Save fires
  a `toast.info('Settings saved (mocked)')`.

All edits fire a single `toast.info('Saved (mocked)')` so the
artist sees feedback on each action. Local React state — no
persistence beyond the page lifetime.

### 7. Module entry

`packages/modules/src/stream/index.ts` wires all 5 blocks + the
Manager + Settings into `defineModule`.

## Decisions made

### 1. Persistent mini-player is a stream-module concern, not a platform primitive

Mounted from `apps/web/app/s/[host]/layout.tsx` via a per-tenant
gated `<StreamShell>`. When `stream` is disabled, none of the
audio code loads (RSC import path is dead-coded). When enabled,
the provider lives above the page boundary so playback persists
across in-site navigation. The audio-ui store also persists to
localStorage under `audio:ui:store`, so a refresh resumes.

### 2. Settings tab lives on the parent dashboard page, not inside Manager

Matches the `shows` convention — the `/dashboard/modules/[slug]`
page reads `mod.dashboard?.Manager` and `mod.dashboard?.Settings`
separately and renders them in stacked sections. Putting Settings
inside Manager would require special-casing the page. Keeping the
tab list as Albums + Tracks (only) keeps the Manager focused on
catalog work.

### 3. `MusicIndex` reads mock-data directly, mirroring `shows`

Carried over from update_05. Slice F will refactor both behind a
shared `queries.ts` once Drizzle reads land.

### 4. Track-list block defers the multi-pick UI to slice H

The block schema (`trackIds: string[]`) is final but the Editor
just shows a "use the dashboard manager" hint for now. Adding a
sortable multi-track picker to a Block Editor pulls in the same
`<SortableList>` + search dialog the dashboard Manager will need —
better to build it once in slice H, then re-use for the Editor.

### 5. AudioPlayer `size="lg"` doesn't exist

The audio-ui-notes.md mention of "sm | default | lg" was wrong;
the actual exported type is `"sm" | "default"`. The mini-player
block schema and TrackDetailClient were trimmed accordingly. Worth
noting if we ever take a fresh audio-ui pull and want to expose
larger players — would need a CVA extension here.

### 6. Discriminated-union narrowing in `useData`

The mini-player block's `useData` hits a TS narrowing edge: when
`config.source.kind === 'album'` is checked at the outer scope but
`config.source.albumId` is read inside an inner arrow callback,
TS can't preserve the narrow. Fix: capture `const source = config.source;`
locally before the discriminator branch, then read `source.albumId`.
Standard pattern; documented inline.

## Verification

### Drift checks + typecheck

- `pnpm modules:sync` → `stream@v1 (5 blocks)`, 13 codegen files written.
- `pnpm modules:check-mount-paths` → ✓
- `pnpm modules:check-vercel-json` → ✓
- `pnpm modules:check-module-routes` → ✓
- `pnpm typecheck` → 14/14 green.

### Tenant routes (curl with `Host: demo.localhost`)

| Path | Status | Verified content |
|---|---|---|
| `GET /music` | 200 | Latest-release card, discography grid (3 albums w/ data-album-slug), Singles section |
| `GET /music/albums/midnight-static` | 200 | h1 "Midnight Static", `data-page="album-detail"`, `data-action="play-album"` |
| `GET /music/tracks/pulse` | 200 | RSC renders + client island mounts |

### oRPC HTTP procedures (POST with `Host: demo.localhost` and `{"json":{...}}` body)

| Procedure | Result |
|---|---|
| `modules/stream/public/albums` | 3 albums in JSON, newest-first |
| `modules/stream/public/album` slug=midnight-static | album + 5 tracks |
| `modules/stream/public/tracksByIds` ids=[trk_001, trk_006] | 2 tracks in input order |

### Dashboard Manager (`/dashboard/modules/stream`, logged in)

Verified via `preview_eval` + `preview_screenshot`:
- Header "Stream v1 music" with capability pills.
- Mocked-manager amber callout.
- Tabs: Albums + Tracks.
- 3 album rows with thumbnails, titles, release dates + track counts ("5 tracks", "4 tracks", "4 tracks").
- "+ New album" button.
- Settings panel below: "Default visibility on upload", "Allow visitors to download original audio files", "Footer credit", Save button.

### Audio engine (already proven in slice B)

Slice B's `apps/ui-smoke` route confirmed the engine, store, and
localStorage persistence wire cleanly. No reason to re-verify here.

### P1 (theme parity) — preliminarily ✅

The audit (see `pinned-issues.md` P1) showed audio-ui's primitives
reference only the standard shadcn token names (`--primary`,
`--background`, `--card`, `--muted`, `--accent`, `--secondary`,
`--border`, `--input`, `--ring`, `--foreground`, `--popover`,
`--destructive`). No bespoke `--audio-*` or `--player-*` vars.
Same names our `globals.css` already declares. The mini-player +
AlbumDetailClient + TrackDetailClient surfaces inherit tenant
theme overrides for free.

A definitive in-browser verification (set a tenant `--primary`
override → visit `/music` → confirm Play buttons recolour) is
pending — pinned in `pinned-issues.md` to revisit alongside the
theme editor's stream-aware preview.

## Open questions / blockers

- **`MOCK_TRACK_BY_ID` on the client** — block `useData` hooks call `albums()` then `album({ slug })` to fetch a single album by id. Two round-trips. Slice F's Drizzle layer will add a direct `albumById` procedure; until then this is an acceptable mock-era inefficiency.
- **`<AudioTrackList>` text colours** — using audio-ui defaults; not tested under a high-contrast tenant theme. Theme editor's preview iframe (theme-editor workstream) will surface this naturally.
- **No tests** — slice E ships UI behaviour; the slice plan doesn't require integration tests (the shows module's slice C didn't either). When the upload pipeline lands (slice G), a smoke test exercising the upload → SSR → player playback path becomes worthwhile.

## State

complete — five blocks + three routes + sticky mini-player + mocked
dashboard manager all working end-to-end on `demo.localhost`. Module
catalog row updated, drift checks green, typecheck green.

## For the next session

Two natural next slices, in order of value:

1. **Slice F — real schema + Drizzle reads.** Three Drizzle tables (`m_stream_albums`, `m_stream_tracks`, `m_stream_track_assets`), migrations land via `pnpm db:migrate`. Replace mock-data reads in: `routes/MusicIndex.tsx`, `routes/AlbumDetail.tsx`, `routes/TrackDetail.tsx`, `server/loaders.ts`, every `streamRouter.public.*` handler. Extract a shared `server/queries.ts` so SSR + procedures pull from one source. Add `WHERE tenant_id = ctx.tenant.id` everywhere. Tenant scoping becomes real.

2. **Slice G — audio asset upload pipeline.** New `AudioAssetPicker` (extends existing `AssetPicker` to accept `audio/*` mime types), server-side metadata extraction (duration probe), storage bucket scoping. Then dashboard `AlbumEditor` swaps "Cover image URL input" for the cover picker and adds an audio picker per track row. **This is what makes the whole module real for an artist** — until G, the mocked manager is a dress rehearsal.

Pre-flight for either: `supabase status` running, `.env.local` symlinked, `pnpm install --frozen-lockfile`, `pnpm typecheck` 14/14 at entry. Stream is enabled on demo (per slice C; verified in slice E's manager test).

Read order before resuming: `update_01.md` (slice plan), `update_02.md` (UX design), `pinned-issues.md` (P1 still preliminarily-✅; P2 duplication still open; P3 closed in this slice), this update. Skip earlier updates unless debugging something specific.

A note worth carrying forward: **package exports for inferred types**. Both stream's `AlbumRow`/`TrackRow` (slice C) and stream's `streamRouter`/`StreamShell` (slice E) needed dedicated entries in `@modules-fm/modules/package.json`'s exports map. The pattern is now: every type or value reachable through `appRouter`'s inferred shape OR through a tenant-layout client wrapper needs its own exports entry. New module-types that touch the appRouter inference graph: add an export. New module client wrappers used in apps/web: add an export.
