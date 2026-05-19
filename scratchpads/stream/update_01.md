# update_01 — `stream` workstream kickoff

## Goal

Build a new full-feature module, **`stream`**, that lets an artist
manage their music catalog (upload tracks + artwork, curate them into
albums, expose them on the tenant site). The first work packet ships
**blocks + dedicated routes + mocked UI** with no real streaming or
dashboard manager — that proves the module surface area end-to-end and
unblocks polish iterations independently of upload/streaming
infrastructure. Subsequent packets layer on the streaming backend, the
upload/curation dashboard, and per-tenant settings.

`stream` is meaningfully larger than `shows` — it adds an asset
pipeline for audio (not just images), nested resources (tracks belong
to albums), and a heavy client-side runtime (audio engine + queue +
sortable lists). It earns its own top-level workstream rather than
slotting into `mvp-surfaces/`.

## Entry state

- Branch off `main` at the latest merged tip (currently `bf7448f` —
  dashboard-theme-updates). Worktree clean.
- `mvp-surfaces/` is at `update_09` (preview route shipped). The
  `shows-module/` sub-workstream wrapped at `update_13` with the three
  stacked PRs #66/#68/#69 now merged. The full-feature module pattern
  is therefore concrete and copyable.
- `MODULE_REGISTRY` currently has `hero | links | shows`; `routers.ts`
  has `shows` only. `pnpm modules:sync` + `modules:codegen` + the three
  CI drift checks (mount-paths, vercel-json, module-routes) are in place.
- Tailwind v4, shadcn `new-york`, lucide icons. `@dnd-kit/*` already
  pinned (used by `links` editor + page builder).
- audio-ui.xyz exposes a custom shadcn registry at
  `https://audio-ui.xyz/r/{name}.json`. Notes from this session:
  [`audio-ui-notes.md`](./audio-ui-notes.md). The stack assumes
  `@phosphor-icons/react`, `zustand`, `@base-ui/react` — none of which
  are in the repo yet; `@dnd-kit/*` is already there.

## Naming

Module slug: **`stream`**.
Mount path: **`/music`** (artists usually expect "music" in their site
nav, not "stream"; the slug describes the *capability* of the module
in our catalog, the mount path describes what visitors see). Reserved
mount-path collision check will run via `pnpm modules:sync`.

## Slice plan

Each slice is one or more `update_NN.md` files in this folder. Slice A
is the immediate next session; slices beyond are sketches that will
firm up as we go.

| # | Slice | What it lands | Unblocks |
|---|-------|---------------|----------|
| **A** | **Module shell + UX design doc** | `update_02.md` written: complete user-facing functional design — site-visitor flows, block surface, route IA, dashboard manager IA, mocked-data shape, spec for the audio-ui integration approach. **Code-light**: just enough to validate decisions (e.g. a `pnpm-workspace.yaml` entry for `packages/audio-ui` if we go that route). No module folder yet. | Slices B-onwards (everything below depends on the design being agreed). |
| **B** | **`packages/audio-ui` workspace** | New workspace that wraps the audio-ui registry components in a clean barrel. Decision (per design doc) determines whether this is a fresh package or a `packages/ui/src/audio` subdir. Adds `zustand`, `@base-ui/react`, `@phosphor-icons/react` deps. Documents the install path (`shadcn add @audio/...`) so the next person can re-pull updates upstream. | Stream-module blocks importing `<AudioPlayer>` etc. |
| **C** | **`packages/modules/src/stream/` skeleton + manifest + registry** | Empty manifest with `capabilities.{blocks, routes, server, schema, settings}` declared, `index.ts` defineModule shell, `MODULE_REGISTRY` registration, `routers.ts` registration (router stub returning empty arrays — keeps oRPC tree compiling), `pnpm modules:sync` + drift checks green. Mount path `/music`. | Slices D + E having a real module to land code into. |
| **D** | **Mocked DB seed + read-only oRPC stubs** | Fixed in-memory mock data for albums + tracks (3 albums × 5 tracks each, with a real public-domain MP3 URL or two so the player actually plays). oRPC procedures `stream.public.{albums, album, track, latest}` return the mocks. Schema file empty / commented out — we add the real Drizzle tables in slice F. | Slice E's blocks/routes rendering against realistic data. |
| **E** | **Public blocks + routes (the main mocked-UI deliverable)** | Blocks: `featured-album`, `latest-release`, `discography-grid`, `track-list`, `mini-player`. Routes under `/music`: index (discography), `/music/albums/[albumSlug]`, `/music/tracks/[trackSlug]`. Site-wide `<AudioProvider>` mounted in tenant layout when `stream` is enabled, so playback persists across in-site nav. End-to-end: enable stream on `demo` tenant → drag a `featured-album` block onto `/home` → click play → audio plays. Mocked dashboard Manager (Albums/Tracks tabs + AlbumEditor drawer + Settings panel) layered on top of the same mock data. **Closes the original ask: blocks + pages + manager mocked out, before streaming.** | Polish iterations on UI / theme / responsiveness independent of backend work. |
| **E.5** | **Implement design reference** | A design reference for the audio-ui visual + interaction language now lives at `scratchpads/stream/module_stream/` (album/track/single/catalog HTML mockups + matching `stream-kit-shadcn.jsx` / `single-kit-shadcn.jsx` / `module-stream-extras.css`). This slice replaces audio-ui-internal shadcn primitives with `@modules-fm/ui` imports, adds **audio-specific** primitives to audio-ui (`Waveform`, `Equalizer`, `Artwork`, `MiniPlayer`, `TrackRow`, `AlbumHeader`, `AlbumCard`, `VideoFrame`, `SingleHeader`), lifts `--ms-*` tokens + helper classes into `audio-ui/src/styles.css`, and rebuilds the public routes + persistent mini-player + dashboard catalog shell against the new primitives. **No schema changes, no engine rewrite — just the visual layer.** Sub-updates `update_08`–`update_12` per `update_07.md`. Music-video plumbing (Schema/upload) is deferred — `<VideoFrame>` ships as a primitive but `track.videoUrl` stays null until slice F-G. | Slice F's Drizzle reads landing on top of polished UI instead of needing a redesign in parallel. |
| **F** | **Real schema (`m_stream_albums`, `m_stream_tracks`, `m_stream_track_assets`)** | Drizzle tables. `m_stream_tracks` joins `assets` for the audio file and the cover art. `m_stream_albums.accent` column added (per slice E.5 — albums need accents for waveform/EQ surfaces). Migrations land via `pnpm db:migrate`. Real oRPC procedures replace the slice-D mocks. Tenant scoping at every query. RLS policies. | Real data flowing into the UI from slice E + E.5. |
| **G** | **Audio asset upload pipeline** | New `AudioAssetPicker` (in `packages/ui` or `packages/audio-ui`) reusing the existing `AssetPicker` plumbing for upload UX. Server-side: validate audio mime types, extract duration via probing (likely `music-metadata` or read header bytes). Storage bucket scoping. | Artists ingesting their own audio without seeded data. |
| **H** | **Dashboard Manager + Settings** | `/dashboard/modules/stream`: Albums tab (CRUD, drag-reorder via audio-ui's `sortable-list` primitive in controlled mode), Tracks tab (CRUD, asset picker), Settings (default visibility, "Allow downloads", whether to auto-publish on upload, etc.). Mirrors the `shows` Manager pattern. | Artists actually using the module without us hand-seeding rows. |
| **I** | **Streaming polish** | Per-track pre-signed URLs (so the storage bucket can stay private), range-request support, basic play-count telemetry (single counter per track per day — no fingerprinting), thumbnail/waveform generation. | Production-readiness; until then audio rows expose direct storage URLs which is fine for dev / public-domain testing. |

Dependencies: A→B→C→D→E is the immediate chain (the user's ask).
**E.5 (design reference) inserts between E and F** — it touches the
same files E ships but doesn't change schema/engine, so F still
operates on the same mock-data + procedures interface and lands on
top of polished UI rather than racing E for the same surfaces.
G→H→I are post-mocked-UI polish; they unblock real artist workflows
but the blocks + routes already work without them.

## Ground rules carried forward from prior workstreams

Non-obvious decisions/gotchas to honour:

- **Tenant isolation is non-negotiable.** Every server-side data access scoped via oRPC `tenantProcedure | moduleProcedure | publicTenantProcedure`. Module-owned tables always include `tenant_id` with cascade delete. RLS as a second line of defence.
- **Stack PRs.** Each slice lands as its own PR off the previous slice's branch; rebase after each parent merge to drop duplicate commits (per `feedback_stacked_prs_after_merge.md`).
- **Match runtimes when verifying.** Smoke tests run under Next.js App Router via `pnpm dev`, not Vite. Audio playback verification needs a real browser preview, not curl-only.
- **Workspace packages must be in `apps/web/next.config.ts`'s `transpilePackages`.** Adding `@modules-fm/audio-ui` (if slice B goes that direction) requires the entry. Same for stream module schema imports if they bring in new package deps.
- **`modules.fm`-style cache tags.** New module tags follow `tenant:{id}:stream`, `tenant:{id}:stream:album:{id}`. Mutations in the oRPC router call `revalidateTag` per architecture.mdx Appendix A.
- **Slug + mount-path reservation runs at write-time.** `/music` joins the `RESERVED_MOUNT_PATHS` set — page builder will reject a tenant-created page with slug `music` from the moment slice C lands.
- **No phantom features.** Slice E ships mocked but real-feeling UI; the Render components don't have `// TODO: streaming` placeholders. They render whatever `useData` returns and `useData` returns mock data until slice F.
- **Block-package boundary.** Module-level Drizzle schema lives in `packages/modules/src/stream/schema.ts` and is re-exported through `packages/db/src/schema/index.ts`. Module-level oRPC router lives in `packages/modules/src/stream/server/orpc.ts` and is registered in `packages/modules/src/routers.ts`. `apps/web` only ever imports from the registry / routers barrel.

## Open questions

- **`@modules-fm/audio-ui` workspace vs `packages/ui/src/audio`** — design doc decides. Leaning new workspace (audio-ui's deps don't belong on the `packages/ui` peer surface).
- **Phosphor icons** — accept as a second icon family (audio-ui surface only) or rewrite to lucide on copy? Leaning accept; rewriting on copy makes upstream re-pulls painful.
- **Where the global `<AudioProvider>` mounts.** If we want a sticky mini-player visible on every tenant page, it goes in `apps/web/app/s/[host]/layout.tsx` (or a new `(modules)/layout.tsx`) gated on `tenant.enabledModules.includes('stream')`. If not, each block self-provisions. Sticky mini-player is the more compelling UX → site-wide mount is the leaning answer. Slice E nails this down.
- **Audio metadata extraction location.** Browser-side (faster, no server churn) vs server-side (authoritative). Probably both — browser-side for instant UX feedback, server-side as source-of-truth on commit. Slice G owns it.
- **Track visibility model.** Booleans (`isPublic`, `isUnlisted`) vs an enum (`draft | unlisted | public`)? Shows uses `published_at`-as-presence; we likely need richer states for music. Slice F decides.

## State

complete — workstream stood up, audio-ui research file checked in.
Next concrete work is **slice A** — the user-facing UX design — landing
as `update_02.md` in this folder.

## For the next session

Read [`stream/update_01.md`](./update_01.md) (this file) and
[`audio-ui-notes.md`](./audio-ui-notes.md) before starting. The
immediate task is **slice A: design `update_02.md`** — write the
complete user-facing functional design for the `stream` module. Cover:

1. The site visitor's experience: what they see on `/music`, on an album page, on a track page; how the mini-player behaves; where playback persists.
2. The block surface area: each block's purpose, config schema, where an artist would put it on a builder page, the data it pulls.
3. The dashboard manager IA (high-level — slice H builds it): the artist's mental model for albums vs. tracks, upload flows, ordering.
4. The audio-ui integration approach: workspace structure decision, icon library decision, provider mount point.
5. Mock data shape for slice D — concrete enough that slice D can implement directly.

Pre-flight: `supabase status` (run `supabase start` if not up),
`pnpm typecheck` (expect 13/13 green at this entry state),
`pnpm modules:check-mount-paths && pnpm modules:check-vercel-json &&
pnpm modules:check-module-routes` should all be green.

Don't write code in slice A. The deliverable is the design doc.
Code starts in slice B.
