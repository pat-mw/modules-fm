# update_02 — User-facing design for the `stream` module

## Goal

Specify the complete user-facing functional design for `stream`,
deep enough that subsequent slices (B–E especially) can implement
without further design work. Two audiences:

- **Site visitors** — fans landing on a tenant's microsite.
- **Artists** — using the dashboard to put music on their site.
  (Detailed dashboard IA is sketched here; the full Manager UI is
  built in slice H.)

This is the immediate-output slice. No code lands in this update; it
ends with concrete enough specs that slice B can start.

## Scope of slice 1 (slices B–E in `update_01.md`)

> What the user explicitly asked for first: "ship the blocks & pages
> and mock out the UI — before adding the streaming capabilities &
> dashboard facing settings / manager functionality."

In scope for the first ship:
- Public blocks (5).
- Public routes under `/music` (3 page templates).
- Site-wide audio provider + persistent mini-player.
- Mocked oRPC procedures returning realistic in-memory data.
- A working playable demo on `demo.localhost:3000/music` using
  public-domain audio URLs.

Explicitly NOT in scope until slices F+:
- Real Drizzle tables, real audio uploads, presigned URLs.
- Dashboard Manager and Settings UIs.
- Per-tenant settings beyond reading defaults from the manifest.
- Play-count telemetry, waveforms, transcoding.

---

## 1. Site-visitor experience

### 1.1 The `/music` discography page

Visitor lands on `https://artist.modules.fm/music` (or the tenant's
custom domain `/music`). They see:

- **Hero strip (optional, per tenant)** — large cover of the
  artist's latest release, "Listen now" CTA. Skipped if the artist
  hasn't curated a featured release.
- **Latest release card** — most recent published album, big cover,
  release date, genre tag, "Play album" + "Open" buttons.
- **Discography grid** — every published album, newest first. 2-up
  on mobile, 3–4-up on desktop. Each card: cover, title, year, a
  hover "play" overlay that starts that album in the queue.
- **Single tracks (optional section)** — non-album tracks. Renders
  as an `AudioTrackList` in `variant="default"` mode. Hidden if the
  artist has none.
- **Sticky mini-player** at the bottom of every page (see §1.5).

Empty state (artist has no music yet): a centered message ("No
releases yet") with a small note. No fallback content.

### 1.2 Album detail — `/music/albums/[albumSlug]`

- Two-column layout on desktop, stacked on mobile.
  - **Left:** large cover, title (hero typography), artist (linked
    back to `/`), year, genre tag, Spotify/Apple/Bandcamp external
    links if the artist provided them.
  - **Right:** track list as `AudioTrackList` in store mode with
    `media="index"`, no remove action. Clicking a track row plays
    that track and queues the rest of the album behind it.
- Below the fold: optional credits section (markdown
  description), and a "More from this artist" rail (other
  albums, max 4).

Routing detail: this is a **client island** — the AudioPlayer needs
the engine. Pattern: RSC route loader fetches album + track data via
oRPC `stream.public.album({ slug })`; `'use client'` child
(`<AlbumDetail />`) receives the serialised album as props and
mounts the player tree. Same shape as the `featured-show` Editor in
`shows-module/`.

### 1.3 Track detail — `/music/tracks/[trackSlug]`

Lightweight focus page. Hero with cover + title + artist + duration +
release date. Single big `AudioPlayer` in `variant="default"`,
`size="lg"` with controls + seek bar. Below: "From the album: …"
backlink card + the album's other tracks as a small list.

### 1.4 Music as builder blocks

Artists can also drop music blocks onto any builder page (e.g. their
home page, an "About" page). Five blocks (§2 has detail):
`featured-album`, `latest-release`, `discography-grid`,
`track-list`, `mini-player`. These are **independent of the
`/music` route tree** — the artist might never enable `/music`
and just embed a `featured-album` on their home page. Module
manifest declares routes regardless; the artist toggles routes off
only by disabling the module (which removes the blocks too — same
trade-off as `shows`).

### 1.5 The persistent mini-player

When `stream` is enabled for the tenant, every public page on the
tenant site renders a sticky bottom-of-viewport mini-player bar.

Behaviour:
- Hidden until the visitor first hits play (no track loaded → no
  bar). Shown the moment the queue becomes non-empty.
- 56px tall on desktop, 64px tall on mobile (taller for thumb-zone
  reach). Rounded card pinned 12px from the bottom.
- Content: cover thumbnail + title/artist (truncated) on the left,
  prev/play/next + scrubber on the right. Tapping the bar opens an
  expanded sheet (the full `AudioPlayer` in `variant="default"
  size="lg"`) — uses our existing `DialogDrawer` (drawerDesktop)
  primitive so it behaves consistently with other tenant chrome.
- Closing the sheet returns to mini-player. Closing the
  mini-player itself ("X") clears the queue + persists empty.
- Persists across in-site navigation because the `<AudioProvider>`
  lives in the tenant layout, above the page-tree boundary.
- Persists across page **refresh** via the audio-ui store's
  built-in localStorage (`audio:ui:store`). What gets restored:
  queue, current index, current time, volume, mute, repeat,
  shuffle, insert mode (audio-ui's default persistence shape).

### 1.6 Mobile considerations

- Album hero collapses cover above title; track list full-width.
- Mini-player respects iOS safe-area-inset-bottom.
- `AudioPlayerSeekBar` uses `freezeValuesWhileDragging` (audio-ui
  default) so the visible position doesn't jitter under finger.
- Discography grid: 2-up at <640px, gap-2; 3-up to 1024px; 4-up
  beyond.

### 1.7 Theming

The audio-ui components are styled with shadcn CSS variables
(`--primary`, `--muted`, etc.). They inherit the tenant theme
exactly the same way `shows` does — no per-block theme controls in
the first ship. Custom variables exposed by audio-ui
(`--audio-player-*`) get tenant-scoped via the existing tenant
theme injection in `s/[host]/layout.tsx`.

---

## 2. Block surface

Five blocks, all under `packages/modules/src/stream/blocks/`. Each
follows the established pattern: `schema.ts` (Zod config + default),
`Render.tsx` (RSC shell), `Editor.tsx` (`'use client'` config UI),
plus a `useData.ts` for the client data hook where needed (mirrors
the upcoming-shows pattern).

For each block: name, what it does, config shape, Render approach.

### 2.1 `featured-album`

The big one — "this is my latest release, listen now."

- **Config:** `{ albumId: string; layout: 'hero' | 'card'; showTracklist: boolean }`.
- **Editor:** album picker (dropdown of artist's published albums; mocked dropdown in slice E reading from `stream.public.albums({ includeUnpublished: false })`); layout radio; tracklist toggle.
- **Render (`hero` layout):** full-bleed cover background with overlaid title + a single big play button. Click → `setQueueAndPlay(albumTracks, 0)` + opens the mini-player.
- **Render (`card` layout):** card with cover left, metadata + play CTA right; optional collapsed `<AudioTrackList>` underneath.

### 2.2 `latest-release`

Auto-resolves to the artist's most recent published album. No config
besides display tweaks. Use this when the artist wants "always show
my newest" without re-editing the page on every release.

- **Config:** `{ heading?: string; cta: 'open' | 'play' | 'both' }`.
- **Editor:** heading input + CTA radio.
- **Render:** server-side fetches `stream.public.latest()`. If null (no releases yet), renders nothing (skip-and-warn pattern).

### 2.3 `discography-grid`

Grid of all the artist's albums (or a configurable subset).

- **Config:** `{ heading?: string; albumIds: string[] | 'all'; columns: 2 | 3 | 4; sort: 'newest' | 'oldest' | 'manual' }`.
- **Editor:** heading; multi-select for `albumIds` (or `'all'`); columns slider; sort radio. `manual` keeps the order of `albumIds` literally.
- **Render:** a CSS grid of cover-cards. Click on a card → routes to `/music/albums/[albumSlug]`. The play overlay icon → `setQueueAndPlay`.

### 2.4 `track-list`

Configurable list of tracks (cherry-pick: best of, current single, a
playlist). Distinct from the album-detail track list which is
album-scoped.

- **Config:** `{ heading?: string; trackIds: string[]; mode: 'static' | 'sortable'; media: 'cover' | 'index' }`.
- **Editor:** heading input; multi-track picker (drag to reorder); mode + media radios. (Sortable mode here is for the artist's curation in the editor — the rendered visitor view is always static; visitors don't reorder.)
- **Render:** `<AudioTrackList tracks={resolved} mode="static" media={media} actions="play-pause" />`. `tracks` is the resolved Track[] from `stream.public.tracksByIds({ ids })`.

### 2.5 `mini-player`

Builder block that hard-pins a player into the page itself, separate
from the global sticky mini-player. Useful on a landing page where
the artist wants a "press play" moment without scrolling.

- **Config:** `{ source: { kind: 'album'; albumId: string } | { kind: 'tracks'; trackIds: string[] }; variant: 'default' | 'ghost'; size: 'sm' | 'default' | 'lg'; autoPlay: boolean }`.
- **Editor:** discriminated picker (album or track list); the three audio-ui knobs (variant, size, autoplay).
- **Render:** an inline `<AudioPlayer tracks={resolved}>` with full control bar. Self-provisions an audio-ui provider unless the global one is already mounted (in which case, shares state — see §3.2 on how the dual provider model resolves).

---

## 3. Audio-ui integration approach

### 3.1 Vendoring decision

**Create `packages/audio-ui`** as a new workspace.

Reasons:
- Audio-ui pulls in zustand + base-ui + phosphor — none of which
  belong on the `packages/ui` peer surface (the "shadcn primitives"
  surface). Keeping them isolated keeps the cost of touching
  `packages/ui` low.
- Easier upstream re-pulls: future versions of audio-ui get applied
  via `cd packages/audio-ui && npx shadcn@latest add @audio/player`,
  with diffing scoped to a single workspace.
- Cleaner downstream import shape: `@modules-fm/audio-ui`
  (analogous to `@modules-fm/ui` and `@modules-fm/module-kit`).

`packages/audio-ui` will house:
- `src/components/audio/*.tsx` (the audio-ui sources)
- `src/components/ui/*` (audio-ui's added shadcn primitives —
  sortable-list, fader, transport, etc. — kept *here*, not lifted
  back into `packages/ui`, because those primitives lean on
  base-ui and phosphor)
- `src/lib/{audio-store, html-audio}.ts`
- `src/hooks/{use-audio, use-audio-provider}.ts`
- `index.ts` barrel re-exporting everything the stream module
  consumes
- Its own `components.json` configured with the `@audio` registry

`apps/web/next.config.ts`'s `transpilePackages` adds
`@modules-fm/audio-ui`. Per the `bootstrap`/`mvp-surfaces` ground
rule.

### 3.2 Provider mount strategy

**Site-wide mount** in `apps/web/app/s/[host]/layout.tsx`, gated:

```tsx
{tenant.enabledModules.includes('stream') && (
  <AudioProvider tracks={[]}>
    {children}
    <PersistentMiniPlayer />
  </AudioProvider>
)}
```

Why site-wide:
- Persistent mini-player works across in-site navigation.
- Multiple blocks on one page share state — clicking play on a
  `track-list` block correctly takes over the same engine the
  `featured-album` block already uses.
- localStorage restore-on-load works once, not per-block.

When `stream` is disabled, no provider mounts and no audio code
loads. Blocks gracefully no-op (the registry skip-and-warn already
handles "module disabled" — no extra work in stream).

The `mini-player` block (§2.5) detects whether a provider is
already mounted (via the `useAudioStore`'s presence). If yes →
shares state. If no (e.g. an artist embedded the block but disabled
the module — shouldn't happen in normal flow, but defensive) →
self-provisions via the `tracks` prop on `<AudioPlayer>`. Cheap
fallback.

### 3.3 Icon library

**Accept phosphor as a second icon family** for audio-ui surfaces
only. The audio-ui sources import from `@phosphor-icons/react`
liberally; rewriting on copy makes upstream re-pulls painful.

Convention: `packages/audio-ui` uses phosphor; `packages/modules/
src/stream/blocks/*/Editor.tsx` (which is *our* code, not vendored)
uses lucide for consistency with the rest of the dashboard. Where a
block needs a play icon next to other artist-facing UI (e.g. in the
Editor preview), pick lucide's equivalent.

Add `@phosphor-icons/react` to `packages/audio-ui/package.json`
only.

### 3.4 The audio-ui `Track` shape vs our DB

audio-ui's `Track` (id, url, title, artist, artwork, images,
duration, album, genre, live, ...). Our DB rows hold a superset
(tenantId, slug, mime, sizeBytes, publishedAt, etc.).

Each block's `useData.ts` hook resolves DB rows → audio-ui
`Track`s at render time. Mapping is mechanical:

```ts
function rowToTrack(row: StreamTrackRow): Track {
  return {
    id: row.id,
    url: assetUrl(row.audioStorageKey),  // existing helper
    title: row.title,
    artist: row.artistName ?? tenant.name,
    artwork: row.coverStorageKey ? assetUrl(row.coverStorageKey) : undefined,
    duration: row.durationSec ?? undefined,
    album: row.albumTitle,
    // tenant-scoped slug for our routing, not audio-ui's id space
    trackSlug: row.slug,
  };
}
```

The arbitrary-key allowance on `Track` (`[key: string]: unknown`) is
where we put `trackSlug` for our route helpers without polluting
audio-ui's contract.

---

## 4. Routes, mount path, and reservations

- **Module mount path:** `/music` (declared in `manifest.capabilities.routes.mountPath`).
- **Pages declared on the manifest:**
  - `pattern: ''` → `MusicIndex` (discography page).
  - `pattern: 'albums/[albumSlug]'` → `AlbumDetail`.
  - `pattern: 'tracks/[trackSlug]'` → `TrackDetail`.
- Each page declares `loading` (skeleton) and `error` per the codegen API used by `shows`. Audio loading states already exist in audio-ui (`isLoading`, `isBuffering`); page-level skeletons cover RSC fetch only.
- `/music` joins `RESERVED_MOUNT_PATHS`. The pages-list reserved-slug check (mvp-surfaces/update_03's pattern) automatically includes it once the manifest is in `MODULE_REGISTRY`.

### Layout

`apps/web/app/s/[host]/(modules)/music/layout.tsx` is auto-generated
by `pnpm modules:codegen` and carries the `enabledModules`
guard. The `<AudioProvider>` mount lives one level higher, in
`apps/web/app/s/[host]/layout.tsx`, so playback persists across
moving from `/music` into the artist-built page tree.

---

## 5. Mock data shape (slice D)

A single TS file: `packages/modules/src/stream/server/mock-data.ts`.
Three albums, each with 4–5 tracks, plus 2 standalone tracks.

```ts
export const MOCK_ALBUMS = [
  {
    id: 'alb_001',
    slug: 'midnight-static',
    title: 'Midnight Static',
    releaseDate: '2025-09-12',
    genre: 'electronic',
    coverUrl: 'https://images.unsplash.com/...',  // placeholder
    description: 'Recorded over three weeks in Berlin.',
    externalLinks: {
      spotify: 'https://open.spotify.com/album/...',
      bandcamp: 'https://artist.bandcamp.com/album/midnight-static',
    },
  },
  // ...
] as const;

export const MOCK_TRACKS = [
  {
    id: 'trk_001',
    slug: 'pulse',
    albumId: 'alb_001',
    title: 'Pulse',
    durationSec: 218,
    audioUrl: 'https://cdn.example.com/public-domain/pulse.mp3',
    position: 1,
  },
  // ...
];
```

Public-domain audio source: free archive.org tracks (Kevin MacLeod
or similar CC0). One real, audible track per album so the player is
visibly working in the demo.

oRPC procedures (slice D, all `publicTenantProcedure`):

- `stream.public.albums({ limit?, includeUnpublished? })` →
  `Album[]`.
- `stream.public.album({ slug })` → `{ album, tracks } | null`.
- `stream.public.track({ slug })` → `{ track, album } | null`.
- `stream.public.latest()` → `Album | null`.
- `stream.public.tracksByIds({ ids })` → `Track[]` (used by
  `track-list` and `mini-player` blocks).

In slice D the procedures resolve from `MOCK_ALBUMS` /
`MOCK_TRACKS`, ignoring the tenant context (returning the same
mocks for every host). In slice F they switch to Drizzle reads
scoped on `ctx.tenant.id` — same procedure signatures, same return
shapes, callers don't change.

---

## 6. Dashboard manager — high-level (slice H detail)

Sketched here so slices C/D/E know what shape to leave room for.
**Not built in slice 1.**

`/dashboard/modules/stream`:

- **Tab: Albums.** Table view (cover thumb + title + tracks count + status + updated-at). Row actions: edit, publish/unpublish, delete. Edit drawer: title, slug, release date, genre, description, cover, external links, sortable track list (audio-ui's `<SortableList>` in *controlled* mode — write to a draft, save commits via oRPC). Add-track in the drawer fans out to the upload flow.
- **Tab: Tracks.** Similar table for standalone tracks (not associated with an album). Same upload flow.
- **Tab: Settings.** Per-tenant defaults: visibility on upload (`public | unlisted | draft`), allow-downloads boolean, default genre, footer-credit line.

Upload flow: extends our `<AssetPicker>` with an audio variant. Drag-drop a `.mp3 / .wav / .flac / .m4a` → server validates mime + reads metadata (slice G) → row inserted into `m_stream_tracks` joined to `assets` for both audio + cover.

---

## 7. Decisions explicitly made in this design

1. **Mount path is `/music`**, not `/stream`. Visitor-facing copy is "music"; "stream" is the platform's catalog name only.
2. **`packages/audio-ui` is a new workspace** (not a folder under `packages/ui`).
3. **Phosphor accepted alongside lucide** but scoped to audio-ui surfaces.
4. **Site-wide AudioProvider** mounted in tenant layout, gated on enabled-module check.
5. **5 blocks** (featured-album, latest-release, discography-grid, track-list, mini-player) — chosen to mirror the patterns the `shows` module proved (pointer-block, list-block) plus one composition block (mini-player).
6. **Persistent mini-player as a tenant-layout component**, not a builder block (so visitors get it consistently).
7. **Mock data lives in TS, not JSON**, so types stay live during slice D.
8. **No play telemetry / waveform / transcoding in slice 1** — deferred to slice I.

## 8. Decisions explicitly NOT made (revisit when blocked)

- Track visibility model — `published | unlisted | draft` enum vs. a pair of booleans. Slice F decides.
- How `featured-album.layout: 'hero'` interacts with the tenant theme's `defaultMode: 'dark' | 'light'` — text-on-image contrast may need an overlay scrim. Slice E will surface this when we render the first one.
- Whether the global mini-player respects a per-tenant "show on this page only" toggle. For now: always-on when the module is enabled.
- Whether `latest-release` falls back to the most recent track when no album exists. Defer until slice F has real data.
- Whether the `track-list` block supports drag-reorder for visitors (probably no — it's a static listing) or only in the editor. Current decision: editor only. Locked unless a user request comes in.
- External-link icons in the album header — phosphor has them; lucide is missing some (Bandcamp). May need a small custom SVG set in `packages/audio-ui`.

## State

complete — design ready for slice B (`packages/audio-ui` workspace).

## For the next session

Before coding, re-read the §3 vendoring plan and §4 routes section.
Pre-flight: confirm `pnpm install` clean and `pnpm typecheck`
13/13 green.

Slice B's deliverable: a `packages/audio-ui` workspace whose barrel
exports `AudioPlayer`, `AudioProvider`, `AudioPlayerControlBar`,
`AudioPlayerControlGroup`, `AudioPlayerPlay`, `AudioPlayerSkipBack`,
`AudioPlayerSkipForward`, `AudioPlayerSeekBar`,
`AudioPlayerTimeDisplay`, `AudioPlayerVolume`, `AudioTrack`,
`AudioTrackList`, `AudioQueue`, `AudioQueueShuffle`,
`AudioQueueRepeatMode`, `AudioPlaybackSpeed`, `useAudioStore`,
`type Track`, plus the `SortableList` / `SortableItem` /
`SortableDragHandle` primitives from audio-ui's registry. Verify by
mounting one `<AudioPlayer tracks={[mockTrack]}>` in `apps/ui-smoke`
and confirming it plays.
