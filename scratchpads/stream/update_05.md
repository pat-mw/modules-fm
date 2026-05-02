# update_05 — slice D: mock data behind public oRPC procedures

## Goal

Replace the slice C empty-/null-returning stubs with realistic
mock data so slice E's blocks have something to render against
without waiting for slice F's Drizzle layer. Keep procedure names
and return shapes stable so client-side code written from this
slice forward keeps compiling unchanged through F.

## What changed

- **`packages/modules/src/stream/server/mock-data.ts`** — new.
  3 albums (`midnight-static`, `paper-lanterns`, `first-light`),
  13 album tracks (5 / 4 / 4), 2 standalone tracks. Each album
  has a Picsum cover seed and (mostly) two external links
  (Spotify + Bandcamp). Audio URLs are SoundHelix public-domain
  demos — same source we used for the slice B smoke test, known
  to decode + serve with permissive CORS. Indexed lookup maps
  (`MOCK_ALBUM_BY_ID/SLUG`, `MOCK_TRACK_BY_ID/SLUG`) avoid O(n)
  scans on repeat calls. `tracksForAlbum(albumId)` helper sorts
  by `position` (nulls last). `MOCK_ALBUMS_BY_RELEASE` is the
  pre-sorted newest-first array.
- **`packages/modules/src/stream/server/orpc.ts`** — handler
  bodies wired against mock data:
  - `albums({ limit? })` → `MOCK_ALBUMS_BY_RELEASE.slice(0, limit)`.
  - `latest()` → `MOCK_ALBUMS_BY_RELEASE[0] ?? null`.
  - `album({ slug })` → `{ album, tracks } | null` via
    `MOCK_ALBUM_BY_SLUG` + `tracksForAlbum`.
  - `track({ slug })` → `{ track, album } | null` (album is null
    for standalone tracks).
  - `tracksByIds({ ids })` → `TrackRow[]`, order matches input,
    missing ids skipped.
- **`packages/modules/src/stream/routes/MusicIndex.tsx`** — now
  reads from `MOCK_ALBUMS_BY_RELEASE` directly and renders a
  plain bordered list of album titles + release dates + genre.
  Three rows visible on `demo.localhost/music`. **Pattern note**:
  the route imports the mock data directly rather than going
  through the oRPC procedures via a server caller, mirroring the
  `shows` pattern of having SSR routes consume queries directly
  while the procedure surface is reserved for client-side hooks.

## Decisions made

### 1. Direct mock-data import in `MusicIndex`, not server caller

First attempt routed through `createServerCaller(...).modules.stream.public.albums()`. Two issues:

(a) **Type:** `createServerCaller` is bound to `coreRouter`, not `appRouter`. There's a `createRouterServerCaller(appRouter, headers)` for the full surface, but importing `appRouter` from `@modules-fm/router` inside `packages/modules/src/stream/routes/MusicIndex.tsx` creates a dep cycle: `modules → router → modules`. Even if it compiles via TS path resolution, it's exactly the kind of "module reaches up into the app composition layer" coupling that the architecture deliberately avoids.

(b) **Pattern:** `shows`' `/shows` route doesn't use a server caller either — `ShowsIndex.tsx` imports `loadUpcomingShows` from `../server/queries` directly and calls it. The procedures are there for client-side hooks (and any hypothetical external API consumer); the SSR path is faster going straight to the source.

So the route imports `MOCK_ALBUMS_BY_RELEASE` directly. Slice F formalises this by adding a `queries.ts` that both the SSR route AND the oRPC procedures read from — same shape as shows.

Documented inline on the import.

### 2. Tenant scoping deliberately not implemented

Mock data is shared across every tenant. This is wrong for production but right for slice D — the alternative would be to invent a per-tenant mock-data partition (overkill given F replaces this). The procedure still passes through `publicTenantProcedure` so the host header is resolved + the cache key is per-tenant; the handler just ignores it.

When slice F lands, the WHERE clause (`tenant_id = ctx.tenant.id`) gets added at the Drizzle layer; procedure shape doesn't change.

### 3. SoundHelix audio URLs

Same source as the slice B smoke route. Public domain, permissive CORS, decodable across browsers. 13 tracks ≠ 13 unique audio files (we reuse SoundHelix-Song-1.mp3 through SoundHelix-Song-15.mp3 — only 15 distinct samples available). Acceptable for slice E's mocked UI; slice G's upload pipeline will obsolete this.

### 4. Release dates as `string`, not `Date`

`AlbumRow.releaseDate` is `string` (ISO `YYYY-MM-DD`). Avoids `Date`-vs-string serialisation churn at the oRPC boundary. Slice F's column is `date` (Postgres) which Drizzle hands back as `string` by default — so this lines up.

## Verification

- `pnpm typecheck` → 14/14 green.
- `GET demo.localhost/music` (curl with Host header):
  - 200 OK.
  - 3 album rows rendered, newest-first: Midnight Static (2025-09-12) → Paper Lanterns (2024-04-22) → First Light (2022-11-04).
  - Each row carries `data-album-slug="..."` so slice E's tests can target rows directly.
- **Independent confirmation:** `/dashboard/pages` "Module routes" panel now shows **Stream** alongside Shows with mount path `/music` + link to `/dashboard/modules/stream`. The manifest-driven UI shipped in `shows-module/update_13` picks up the new module without further code.

### Not exercised this slice

- **`stream.public.*` over HTTP** — the `publicTenantProcedure` middleware splits the Host header and feeds the raw value (`demo.localhost`) into `resolveTenant`, which expects the canonical shape (`demo.modules.fm`) per its docstring. The platform-level RSC path normalises via `parseHost` first — that's why `/music` works. The oRPC HTTP path doesn't, so `POST /api/orpc/modules/stream/public/albums` with `Host: demo.localhost` returns `Tenant not found for host`. **Not a stream-module bug** — every public procedure has the same wrinkle. Pinned in `pinned-issues.md` as P3 because slice E will hit it the moment a client block calls a public procedure via tanstack-query.

## Open questions / blockers

- See P3 above. Likely fix: have `publicTenantProcedure` route through `parseHost` before calling `resolveTenant`. Out-of-scope for slice D; will be addressed when slice E surfaces the symptom in a real client block.
- Slice E will need to decide whether to keep `MusicIndex` consuming `MOCK_ALBUMS_BY_RELEASE` directly or refactor through `queries.ts` immediately. Recommendation: do the small refactor as part of slice E so the SSR + tanstack-query paths share one source from then on.

## State

complete — mock data wired into procedures + into the SSR
`MusicIndex` route. Visible on `demo.localhost/music`.

## For the next session

Pick up at **slice E — public blocks + remaining routes + sticky
mini-player**. Read `update_01.md` (slice plan) + `update_02.md`
(UX design — every block's config schema lives in §2) + `update_03.md`
(audio-ui workspace) + `update_05.md` (this) + `pinned-issues.md`
(P1 theme parity — must verify visually once a player surface
lands; P2 duplication — pending decision; P3 publicTenantProcedure
host normalisation — fix when symptom appears).

Slice E deliverable, in rough order:

1. **Fix P3** — patch `publicTenantProcedure` to normalise host via `parseHost` so client blocks can call `stream.public.*` over HTTP.
2. **Five blocks** under `packages/modules/src/stream/blocks/` per `update_02.md` §2: `featured-album`, `latest-release`, `discography-grid`, `track-list`, `mini-player`. Each: `schema.ts`, `Render.tsx`, `Editor.tsx`, `useData.ts` for client-side data, `index.ts` barrel.
3. **Routes** `/music/albums/[albumSlug]` (`AlbumDetail`) and `/music/tracks/[trackSlug]` (`TrackDetail`). Update manifest `routes.pages` → re-run `pnpm modules:sync`.
4. **Site-wide mini-player** — `<AudioProvider>` + sticky `<PersistentMiniPlayer>` mounted in `apps/web/app/s/[host]/layout.tsx`, gated on `tenant.enabledModules.includes('stream')`.
5. **Replace `MusicIndex`'s placeholder list** with the real discography UI (latest-release card + discography grid + standalone tracks). Optionally extract a `queries.ts` first.
6. **Verify P1 (theme parity)** by enabling a tenant theme override that changes `--primary` and confirming the audio-ui surface picks it up. If it doesn't → audit + fix audio-ui CSS variable references.
7. Visual smoke on `demo.localhost/music` — click play on the discography grid, expect track to load + mini-player to surface.

Pre-flight: `supabase status` → running. `ln -sf /Users/patmw/dev/modules-fm/.env.local .env.local` if missing. `pnpm install --frozen-lockfile`. `pnpm typecheck` → 14/14 at entry. Stream enabled on demo (it is, per slice C's INSERT).
