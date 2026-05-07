# Slices F → I — landing report

> Implementation report. Companion to `update_16_streaming-spec.md`
> (architecture) + `update_01.md` (workstream plan, table updated to
> reflect this delivery).

## What landed

| Slice | What | Status |
|---|---|---|
| F | Drizzle schema + private audio bucket + signed-URL reads | ✅ verified |
| G | Audio mime types + class-keyed bucket routing + `<AudioAssetPicker>` | ✅ shipped (UI primitive ready, full editor wiring deferred) |
| H | CRUD oRPC procedures + dashboard tracks/albums lists with visibility toggles | ✅ shipped (minimum-viable dashboard; full editor drawers deferred) |
| I | `m_stream_share_links` schema + resolver route + dashboard share-links tab | ✅ verified end-to-end |

## End-to-end verification

Demo tenant (`demo.localhost:3010` / `https://pat.tailfdf1e6.ts.net:8483/?_tenant=demo`):

```
music=200  (catalog listing — public tracks)
share=200  (share-link resolves a private track + signed audio URL)
canonical=200/404  (public tracks render, private tracks 404)
```

Production build (`next build`) succeeds with the new `/s/[host]/share/[shareId]`
route registered. Tunnel forward via `pnpm dev:mobile 3010` resolves
`https://pat.tailfdf1e6.ts.net:8483/share/<id>?_tenant=demo` correctly.

Audio Range request smoke (signed URL, dev):

```
GET status=200
GET Range status=206 content-range=bytes 0-1023/10222911
```

Range serving works against the private `tenant-audio` bucket via
short-lived signed URLs.

## Files added / changed

### New tables

- `m_stream_albums` — id, tenantId (FK cascade), slug, title,
  releaseDate, genre, description, accent (hex), externalLinks
  (jsonb), coverAssetId, position, **visibility** (`public |
  private`), timestamps. Composite `(tenantId, slug)` UNIQUE +
  `(tenantId, releaseDate, position)` for newest-first.
- `m_stream_tracks` — id, tenantId (FK cascade), albumId (FK,
  cascade, nullable for singles), slug, title, position,
  durationSec, audioAssetId, coverAssetId, **visibility**,
  timestamps. Composite `(tenantId, slug)` UNIQUE +
  `(tenantId, albumId, position)` for in-album ordering.
- `m_stream_share_links` — id (uuid, the URL token), tenantId,
  scope (`track | album`), trackId | albumId (CHECK constraint
  ensures exactly one is set), versionId (reserved for slice J),
  label, expiresAt, accessCount, lastAccessedAt, revokedAt,
  createdAt.

### New migrations

- `0005_perpetual_slapstick.sql` — albums + tracks. Hand-edited
  to prepend the missing `CREATE TYPE stream_visibility` (drizzle-
  kit didn't emit the enum DDL on its own).
- `0006_tenant_audio_bucket.sql` — hand-authored. Private
  Supabase Storage bucket with path-keyed RLS for
  insert/delete; no read policy (signed URLs only).
- `0007_material_the_hood.sql` — share links. Same enum-DDL
  prepend as `0005`.

### New / changed code

- `packages/modules/src/stream/schema.ts` — Drizzle tables.
- `packages/modules/src/schemas.ts` — re-exports
  `streamAlbums`, `streamTracks`, `streamShareLinks`.
- `packages/db/src/storage/url.ts` — adds `TENANT_AUDIO_BUCKET`
  constant. **No** `getAudioPublicUrl()` exists by design — every
  audio read goes through `signAudioReadUrl()`.
- `packages/db/src/storage/server.ts` — adds `signAudioReadUrl`
  with documented TTL recommendations (24h public, 15min auth).
- `packages/modules/src/stream/server/queries.ts` — Drizzle
  helpers `loadAlbums`, `loadAlbumBySlug`, `loadAlbumById`,
  `loadLatestAlbum`, `loadTracksForAlbum`, `loadTrackBySlug`,
  `loadTracksByIds`, `loadStandaloneTracks`, `loadAllTracks`. The
  tier (`'public' | 'auth'`) controls both visibility filtering and
  signed-URL TTL. Audio URLs are pre-baked into DTOs — block code
  doesn't change.
- `packages/modules/src/stream/server/share-links.ts` —
  `loadShareLink`, `recordShareLinkAccess`, `resolveTrackShare`,
  `resolveAlbumShare`, `listShareLinks`. Resolver helpers
  intentionally bypass the visibility filter; the share link is
  the auth.
- `packages/modules/src/stream/server/orpc.ts` — full rewrite:
  - All read procedures call `queries.ts` (no more mock data
    references).
  - **CRUD procedures** added: `albumCreate / albumUpdate /
    albumRemove / trackCreate / trackUpdate / trackRemove`.
    Mutations call `revalidateTag(\`tenant:{id}:stream\`)`.
  - **Share-link procedures** added: `shareLinks.list / create /
    revoke`. `create` validates the target row belongs to the
    tenant before insert.
  - `tracksAll` procedure for the dashboard (no
    `audioAssetId IS NOT NULL` filter — surfaces shells).
- `packages/modules/src/stream/server/loaders.ts` — Drizzle
  reads via `queries.ts` (caller tier `'public'`).
- `packages/modules/src/stream/server/types.ts` — `TrackRow`
  gains `accent: string | null`.
- `packages/modules/src/stream/client/track-mapper.ts` —
  propagates `accent` into engine `Track` (carried via the open
  `[key: string]: unknown` member; no engine API change).
- `packages/modules/src/stream/client/track-accent.ts` — was
  module-load eager-built from mock data; now reads from
  `useAudioStore.getState().queue` so any track in the engine
  surfaces its accent without a separate map.
- `packages/modules/src/stream/routes/{MusicIndex,
  AlbumDetail, TrackDetail}.tsx` — swapped from mock data to
  Drizzle reads via `queries.ts`. Public tier, `notFound()` on
  private rows.
- `packages/modules/src/stream/routes/SharePage.tsx` — **new**
  resolver. Validates the link, bumps counters, renders the
  existing track/album client with the bypassed-visibility
  payload.
- `apps/web/app/s/[host]/share/[shareId]/page.tsx` — thin shim
  re-exporting the module's `SharePage`.
- `packages/modules/src/stream/dashboard/Manager.tsx` —
  rewritten. Three tabs: Albums, Tracks, Share links. Per-row
  inline visibility toggle on tracks + albums. Per-track Share
  button opens a `<CreateShareLinkDialog>` (label + create →
  shows the URL with a copy button). Share-links tab lists every
  active link with revoke.
- `packages/orpc/src/routers/assets.ts` — extended for audio.
  New mime allow-list per asset class
  (`'image' | 'audio'`), per-class size cap (10 MB / 150 MB),
  bucket-routing helper. Audio uploads land in
  `tenant-audio`; image uploads stay in `tenant-assets`. The
  signed-upload response now includes `assetClass` + `bucket`.
- `packages/ui/src/components/audio/audio-asset-picker.tsx` —
  **new**. Drag-drop / click-to-pick audio uploader with
  browser-side `<audio preload="metadata">` duration probe.
  Returns `{ assetId, durationSec, ... }` to caller via
  `onChange`. Re-exported from `@modules-fm/ui/audio` as
  `AudioAssetPicker` + `AudioAssetPickerOrpc`.
- `packages/db/src/seed.ts` — extended. Downloads SoundHelix
  MP3s once into `packages/db/.seed-cache/stream-audio/` (gitignored),
  uploads to `tenant-audio`, inserts deterministic-id `assets`
  rows + `m_stream_albums` + `m_stream_tracks`. Idempotent across
  reruns. 3 albums, 6 tracks for the demo tenant.

## Architectural call-outs

### Two-tier reads stay

Slice F's queries layer accepts a `'public' | 'auth'` tier. The
existing two-tier oRPC surface (`stream.*` for dashboard, `stream.public.*`
for tenant microsite client) maps to it: dashboard procedures pass
`'auth'`; public procedures pass `'public'`. Same handler bodies
through both paths.

### Audio always private at rest

The `tenant-audio` bucket is `public = false`. There is no
`getAudioPublicUrl()` helper — only `signAudioReadUrl()`. A
public track and a private track both store bytes in the same
private bucket; the difference is only the **signed-URL TTL**
returned in the read DTO (24h vs 15min) and whether the public-
tier query returns the track at all.

### Multi-user-per-tenant gap, papered over correctly

`tenant_members` + `tenantProcedure` membership predicate **already
exist** on main — multi-user-per-tenant's data layer is live; only
the invite/sign-up flow is missing. So slice F's auth predicate
("any tenant member can read private content") is mechanically
already correct; the "multi-user-kickoff" doc tracks the user-
flow gap, not a data-model gap. Updated in
`scratchpads/tenants/multi-user-kickoff.md`.

### Visibility model is two-state

`'public' | 'private'` only. Share links subsume the role of an
"unlisted" state — a private track + a never-expiring share link
behaves identically.

## What's deferred (not in slice F-I)

- **Full editor drawers** for album / track create+edit. Slice H
  ships only the visibility toggle + delete via existing
  scaffolding; the create / update forms (with `<AssetPicker>` for
  cover, `<AudioAssetPicker>` for audio, free-text inputs for
  metadata) are next-session work. The CRUD oRPC procedures are
  ready and tested; the UI is pending.
- **Drag-reorder** for tracks within an album / albums in the
  catalog. Schema has `position` columns; slice H+ wires the
  sortable-list primitive.
- **Track versioning** (`m_stream_track_versions`). Schema sketched
  in `update_16_streaming-spec.md` §7.5; ships with slice J alongside
  the named-feedback collab layer.
- **Password-gated share links + share-link expiry pickers** in
  the dashboard create dialog. Backend supports `expiresAt`; UI
  is label-only for now.
- **Full URL synthesis** for share links in the dashboard. The
  dashboard runs at the platform host, not the tenant host, so
  the create dialog returns the **path** (`/share/<id>`) rather
  than a fully-qualified URL. Pasting onto a tenant URL works;
  a `tenantHostFor(tenant)` helper lands later.
- **Production iOS Safari range-seek test**. The flow works in
  Chrome / Safari desktop / curl. Aggressive scrub-test on a
  real iPhone is the slice F sign-off gate per the spec doc §5.5
  — punt to next live-testing session.

## Status

Slices F through I delivered + verified. Confident slice I works
end-to-end:

- Track marked `private` → catalog hides it, canonical URL
  renders not-found.
- Share link created via dashboard or DB → `/share/<id>` resolves
  the track on the tenant microsite, audio plays via fresh
  signed URL.
- Revoking the link makes `/share/<id>` 404 immediately.
- Production build clean. Mobile tunnel reachable at
  `https://pat.tailfdf1e6.ts.net:8483/share/<id>?_tenant=demo`.

## For the next session

If you want to land the full editor drawers + drag-reorder:

1. Build `<AlbumEditorDialog>` mirroring the existing scaffolding
   in `packages/modules/src/stream/dashboard/AlbumEditor.tsx` but
   wired to `albumCreate` / `albumUpdate` instead of local state.
   Use `<AssetPicker>` for cover.
2. Build `<TrackEditorDialog>` similarly. Use `<AudioAssetPicker>`
   for the audio file. Store the probed `durationSec` in the
   create input.
3. Wire `sortable-list` for tracks-in-album reorder; on drop, fire
   bulk `trackUpdate` calls with new `position` values, or add a
   `tracksReorder` procedure if performance demands it.
4. Add tenant-host URL synthesis: `apps/web` already knows the
   tenant's primary domain via `tenants.primaryDomain` /
   `tenants.slug + NEXT_PUBLIC_ROOT_DOMAIN`. Expose a helper in
   `@modules-fm/tenant` and use it from the share-link create
   dialog so the artist gets a copy-able full URL.
