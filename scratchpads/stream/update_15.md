# Slice E.5 step 8 — fix dashboard preview empty-state for stream blocks

## The bug

In the page-builder canvas and the `/dashboard/pages/[pageId]/preview`
route, every stream block rendered an empty state. `shows`-module
blocks loaded fine after a brief flash. The published tenant
microsite (`/s/[host]/…`) rendered everything correctly.

## Root cause

Two procedure factories resolve tenancy from different headers:

| Factory | Source of `tenant` | Where it works |
|---|---|---|
| `moduleProcedure('shows')` | `x-tenant-id` request header | dashboard ✅ + tenant microsite ✅ |
| `publicTenantProcedure` | `Host` header → `parseHost` | tenant microsite only ✅ |

`publicTenantProcedure` (`packages/orpc/src/procedures.ts:227-259`)
hard-throws `notFound('Not a tenant host')` whenever the `Host`
isn't a tenant. The dashboard's `Host` is the platform host, so
*every* `publicTenantProcedure` call from the dashboard rejected
before reaching the handler.

Cross-module asymmetry:

- `useFeaturedShowData` calls `modules.shows.getWithCover` — a
  `moduleProcedure('shows')` route. Picks up `x-tenant-id` from
  `<DashboardOrpcProvider>`, works.
- `useFeaturedAlbumData` (and the other four stream `useData` hooks
  + the two stream Editors) called `modules.stream.public.*`, all
  `publicTenantProcedure`. None of them worked in the dashboard.

The stream module's `server/loaders.ts` doesn't go through oRPC at
all — RSC loader → mock helpers directly. That's why the published
tenant microsite still rendered correctly.

## Fix — two-tier read model in `streamRouter`

Mirrors the shows pattern. Five reads now exist on **both**:

- `streamRouter.{albums,latest,album,track,tracksByIds}` —
  `moduleProcedure('stream')`. Dashboard-callable.
- `streamRouter.public.{albums,latest,album,track,tracksByIds}` —
  `publicTenantProcedure`. Visitor-microsite-callable.

Handler bodies are extracted into private helpers (`listAlbums`,
`latestAlbum`, `albumBySlug`, `trackBySlug`, `resolveTracksByIds`)
so both tiers share one source of truth. Slice F's Drizzle
migration swaps both tiers in lockstep.

## Files touched

- `packages/modules/src/stream/server/orpc.ts` — added top-level
  `moduleProcedure('stream')` reads + extracted shared handler
  helpers; kept `public.*` mirrors intact (still needed for any
  future tenant-microsite client call).
- `packages/modules/src/stream/server/types.ts` — JSDoc tweak
  reflecting both tiers return the same shape.
- `packages/modules/src/stream/blocks/{featured-album,
  discography-grid,track-list,mini-player,latest-release}/useData.ts`
  — switched RPC paths from `stream.public.*` → `stream.*` and
  trimmed `RouterClient` typings to the module-authenticated tier.
- `packages/modules/src/stream/blocks/{featured-album,mini-player}/
  Editor.tsx` — same switch for the in-builder album dropdown
  fetch.
- `apps/docs/content/docs/modules.mdx` — added a "Choosing a
  procedure tier from a block `useData` hook" section under the
  `shows` example. New rule:
  > Block `useData` hooks and Editors always call the
  > `moduleProcedure(slug)` tier; mirror to `public.*` only when
  > a tenant-microsite client also needs the read.

## Verification

- `pnpm -w typecheck` — 13/13 green.
- Manual: page-builder canvas + preview route now hydrate stream
  blocks with mock data identical to the published microsite. The
  tenant microsite path is unaffected (loaders bypass oRPC; no
  RPC client hits `public.*` today, but the mirror is there for
  future use).

## Carry-forwards

- Slice F (Drizzle migration) needs to update **both** the
  module-authenticated and `public.*` handler bodies. With shared
  helpers it's a single change set per read.
- Same fix should be considered for any future module that grows
  block `useData` hooks: the docs section in `modules.mdx` is the
  canonical reference now.
