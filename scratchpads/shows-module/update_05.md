# update_05 — Commit 4: asset pipeline

## Goal

Replace the `notImplemented` stubs on the `assets.*` oRPC router with
the real Supabase Storage integration, plus reusable UI primitives
(`<AssetImage>`, `<AssetPicker>`) other modules will pick up. This is
the second-largest infrastructure piece in the PR; everything below
this commit gets to assume `assetId` → file works.

## What changed

- **`packages/db/drizzle/0002_tenant_assets_bucket.sql`** (new) —
  hand-authored SQL migration creating the `tenant-assets` bucket
  (public-read) plus three RLS policies on `storage.objects`:
  - `tenant_assets_read` (SELECT, public)
  - `tenant_assets_insert` (INSERT, authenticated, tenant-membership
    check on path's `[2]` segment)
  - `tenant_assets_delete` (DELETE, same membership check)
  Idempotent via `ON CONFLICT DO NOTHING` on the bucket row and
  `DROP POLICY IF EXISTS` ahead of each `CREATE POLICY`.
- **`packages/db/drizzle/meta/_journal.json`** — added `0002` entry.
- **`packages/db/drizzle/meta/0002_snapshot.json`** — copy of `0001`
  with a fresh `id` and `prevId` chained from `0001`'s id.
- **`packages/db/src/storage/url.ts`** (new) — client-safe URL
  synthesis: `getAssetPublicUrl(storageKey)` and the
  `TENANT_ASSETS_BUCKET` constant. Reads `clientEnv.NEXT_PUBLIC_SUPABASE_URL`
  only — no postgres pool, no admin client. Importable from a `'use
  client'` component without dragging server deps into the bundle.
- **`packages/db/src/storage/server.ts`** (new) — server-only:
  - `getStorageAdmin()` — singleton service-role Supabase client.
  - `loadAsset(tenantId, assetId)` — Drizzle helper for `<AssetImage>`.
- **`packages/db/package.json`** — exports map adds `./storage/url`
  and `./storage/server` subpaths.
- **`packages/orpc/src/routers/assets.ts`** — replaced the three stubs
  with real implementations:
  - `signUpload({ filename, mimeType, sizeBytes })` → validates mime
    whitelist + 10 MB cap, generates `assetId`, calls
    `storage.from(bucket).createSignedUploadUrl(...)`, returns
    `{ assetId, storageKey, uploadUrl, token }`.
  - `register({ assetId, storageKey, mimeType, sizeBytes, width?, height? })`
    → defence-in-depth on the storageKey path prefix, inserts the
    `assets` row.
  - `delete({ assetId })` → loads + tenant-scopes, removes from
    Storage (best-effort), deletes the row.
- **`packages/ui/package.json`** —
  - Added `@modules-fm/db` workspace dep (for `<AssetImage>`'s server-
    side `loadAsset` import).
  - Added `next` peer dep (`<AssetImage>` uses `next/image`).
  - Added `@types/node` dev dep — required because the transitive
    import chain through `@modules-fm/db/storage/url` →
    `@modules-fm/env/client` references `process.env`.
- **`packages/ui/src/components/blocks/asset-image.tsx`** (new) —
  RSC. `<AssetImage assetId tenantId alt width? height? className?
  priority? sizes?>` resolves the asset row server-side and renders
  `next/image` against the public bucket URL. Returns `null` when
  the asset is missing.
- **`packages/ui/src/components/blocks/asset-picker.tsx`** (new) —
  `'use client'`. Single-image picker. Two-tab `<Dialog>`: Upload
  (drag-and-drop or file input) and Browse (thumbnail grid of
  existing tenant assets, with per-row delete). Structurally typed
  `orpcClient` prop — modules pass `useModuleOrpc<CoreRouter>()` (or
  the appRouter narrowing). Probes image dimensions client-side via
  `<img>.naturalWidth` before calling `register`.
- **`apps/web/next.config.ts`** — added `images.remotePatterns` derived
  from `NEXT_PUBLIC_SUPABASE_URL` so `next/image` accepts the bucket
  URLs (works for both local Docker `127.0.0.1:54321` and hosted
  Supabase).

## Decisions made (as executed)

1. **Split storage helpers into `url.ts` (client-safe) + `server.ts`
   (server-only)**, exposed at distinct subpaths
   `@modules-fm/db/storage/url` and `@modules-fm/db/storage/server`.
   Without the split, importing `getAssetPublicUrl` into a `'use
   client'` component would pull `postgres-js` + the Drizzle client
   into the browser bundle. Subpath split is a clean boundary.
2. **`AssetImage` carries `@modules-fm/db` as a ui-package dep.**
   Considered: passing pre-resolved `storageKey` from the caller and
   keeping ui dep-free. Rejected — modules would each repeat the same
   3-line load + format pattern. The user's instruction was
   "primitives that can be reused later in other modules"; making the
   primitive self-contained is the value. The dep is workspace-only
   and AssetImage is server-side, so no client-bundle pollution.
3. **`AssetPicker` keeps ui dep-free of orpc by structurally typing
   the `orpcClient` prop.** Modules pass `useModuleOrpc<CoreRouter>()`
   as the prop value. Saves a `ui → orpc` edge while still giving
   AssetPicker fully-typed access to `assets.list / signUpload /
   register / delete`.
4. **Three-step upload (`signUpload` → PUT → `register`).** Standard
   Supabase pattern. Splitting `signUpload` and `register` means
   partial uploads (network drop after PUT acks) don't leave orphan
   rows — the row only lands once the client confirms upload.
5. **Defence-in-depth tenant scoping on `register`.** RLS already
   enforces this at the Storage layer (tenant-membership check on
   path segment). The server-side check on the storageKey prefix is
   redundant but cheap and protects against a future change to the
   RLS policy.
6. **Mime whitelist + 10 MB cap in `signUpload`.** Allows JPEG / PNG
   / WebP / GIF for v1. Tight enough to prevent obvious abuse
   (uploading binaries, oversized files) without being so tight that
   future modules need to re-spec.
7. **Bucket row created via raw SQL `INSERT INTO storage.buckets`,
   not the Storage REST API.** Keeps the migration in version
   control. The `storage.buckets` table is a regular Postgres table
   in the Supabase schema; insert is supported.
8. **`width` / `height` are nullable + optional on `register`.**
   AssetPicker probes dimensions client-side via
   `<img>.naturalWidth` before calling register — works for raster
   images, returns null for SVG / non-images. AssetImage falls back
   to 1200 × 630 when both stored dims are null.

## Verification (in-session, against local Supabase)

- `pnpm db:migrate` — `0002_tenant_assets_bucket` applied (NOTICEs on
  DROP POLICY IF EXISTS are expected on first run).
- Direct SQL via `docker exec supabase_db_modules-fm psql`:
  - `SELECT id, name, public FROM storage.buckets WHERE id = 'tenant-assets';`
    → 1 row, `public = t`.
  - `SELECT polname, polcmd FROM pg_policy WHERE polname LIKE 'tenant_assets%';`
    → 3 rows: `_read` (r), `_insert` (a), `_delete` (d).
- `pnpm typecheck` — 12/12 green.
- `pnpm dev` — booted; `/api/orpc/health/ping` → `{ok: true}`.
- **End-to-end upload flow** via browser-fetch in the page-builder:
  - `assets.list` → `[]` initially.
  - `assets.signUpload({ filename, mimeType: 'image/png', sizeBytes: 70 })`
    → 200; returned `{ assetId, storageKey, uploadUrl, token }`.
  - PUT a 1×1 PNG to `uploadUrl` → 200.
  - `assets.register(...)` → 200; row inserted.
  - `assets.list` → 1 row with the inserted asset.
  - Direct GET on the public URL → 200 (image served).
- **Delete path:**
  - `assets.delete({ assetId })` → 200; `{ ok: true }`.
  - `assets.list` → 0 rows.
  - Direct GET on the public URL → 400 (Storage returns 400 for
    missing objects).
- **Validation:**
  - `signUpload({ ... mimeType: 'application/x-msdownload' })` →
    400 BAD_REQUEST with the allowed-types message.
  - `signUpload({ ... sizeBytes: 50_000_000 })` → 400 BAD_REQUEST
    with the size message.

## Decisions explicitly NOT made

- AssetPicker `aria-controls` IDs and the radix hydration warnings
  in the dashboard layout. Pre-existing
  (`mvp-surfaces/update_08.md` Known limitations). Not caused by
  this commit.
- Multi-image upload, drag-and-drop reorder of asset grid, image
  cropping, alt-text editing. All v2.
- Image transformations (Supabase paid feature). v2.
- Server-side image validation (re-encoding, content sniffing).
  Mime is taken on trust; 10 MB cap limits damage. v2 if needed.

## Open questions / blockers

None.

## State

complete — full asset pipeline live end-to-end. Ready to commit and
proceed to commit 5 (shows schema + migration).

## For the next session

Commit 5 lands the shows manifest, the `m_shows_shows` Drizzle table,
the settings schema, and the schema barrel re-exports. After running
`pnpm db:generate && pnpm db:migrate` the table is live; the actual
business code (router, blocks, routes, dashboard) lands in commit 6.
