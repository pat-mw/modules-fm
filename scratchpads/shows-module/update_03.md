# update_03 — Commit 2: provider rename + dashboard-layout mount

## Goal

Per the user's redirect: replace `EditorOrpcProvider` (typed against
`CoreRouter`, mounted at the page-builder inspector) with a single
unified `ModuleOrpcProvider` (typed against any router via generic,
mounted once at the dashboard layout). One provider serves every
module-contributed surface — block Editors AND module Manager / Settings
panels.

## What changed

- **`packages/module-kit/src/orpc-context.tsx`** (new) — replaces the
  deleted `editor-context.tsx`. Exports `ModuleOrpcClient<TRouter>`,
  `ModuleOrpcProvider`, `useModuleOrpc<TRouter>()`, and
  `useModuleOrpcOrThrow<TRouter>()`. Generic over `TRouter extends
  AnyRouter` with a default of `AnyRouter` so the type compiles
  without consumers needing to import the full appRouter type into
  module-kit.
- **`packages/module-kit/src/editor-context.tsx`** — deleted.
- **`packages/module-kit/package.json`** — exports map: drop
  `./editor-context`, add `./orpc-context`.
- **`packages/module-kit/src/procedures.ts`** — added `CoreRouter` to
  the `export type {…}` list so consumers (link-tree Editor today,
  future block Editors) can pull the type through module-kit instead
  of reaching into orpc directly.
- **`packages/modules/src/links/blocks/link-tree/Editor.tsx`** — swap
  `useEditorOrpc` → `useModuleOrpc<CoreRouter>` (one-line cast at
  call site). Behaviour identical; `client.editor.pages.list.query()`
  reachable via the same generic narrowing.
- **`apps/web/app/(platform)/dashboard/_components/orpc-provider.tsx`**
  (new) — thin client-side wrapper that supplies the per-app oRPC
  client to `ModuleOrpcProvider`. Lives here because the dashboard
  layout is RSC and importing `ModuleOrpcProvider` directly would
  flip it client-side. Pulls the `client` singleton from
  `apps/web/app/orpc.ts` (same RPCLink, no second client instance).
- **`apps/web/app/(platform)/dashboard/layout.tsx`** — wraps children
  in `<DashboardOrpcProvider>`. Provider now in ancestor scope of
  both the page-builder inspector AND the
  `/dashboard/(shell)/modules/[moduleSlug]` Manager + Settings mount.
- **`apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx`**
  — removed the local `<EditorOrpcProvider>` wrap (provider now in
  ancestor scope). Editor mounts directly.

## Decisions made (as executed)

1. **Generic constraint `TRouter extends AnyRouter` with default
   `AnyRouter`.** First draft used `TRouter = unknown`, but
   `RouterClient<unknown>` failed oRPC's constraint and broke
   typecheck. `AnyRouter` keeps the API ergonomic — consumers can
   `useModuleOrpc()` (no generic) and get a usable client, or
   `useModuleOrpc<AppRouter>()` to narrow.
2. **Re-export `CoreRouter` through `module-kit/procedures`**, not
   leaving consumers to reach into `@modules-fm/orpc` directly. The
   kit is the contract surface for module authors; reaching past it
   defeats that abstraction. (`procedures.ts` already re-exports
   `BaseContext`, `ResolvedTenant`, etc. — adding `CoreRouter` to the
   list is the consistent pattern.)
3. **Thin `DashboardOrpcProvider` wrapper** instead of adding
   `'use client'` to the dashboard layout. The layout currently does
   server-side `requireSession()` + `tenants.listMine()` — flipping
   it client-side would require restructuring the auth gate. The
   wrapper sits in `_components/orpc-provider.tsx` and is the only
   client boundary needed.
4. **Drop the inspector's local provider wrap entirely.** With the
   provider in ancestor scope, wrapping the Editor a second time
   would shadow it for no benefit. Inspector imports got cleaner
   (no orpc / context imports needed there now).

## Verification (in-session)

- `pnpm typecheck` — 12/12 green.
- `pnpm modules:check-mount-paths` and `check-vercel-json` — green.
- `pnpm dev` boots clean; `/login`, `/dashboard`, `demo.localhost:3000`
  all 200.
- Sign-in via existing session → `/dashboard` overview renders.
- Page builder route `/dashboard/pages/[pageId]` mounts; canvas
  renders the seeded hero `<section>` (verified via `preview_eval`
  DOM query — 6 elements including 2 hero `<section>`s).
- No orpc-context-related console errors. The radix DropdownMenu
  `aria-controls` hydration warnings are pre-existing (documented
  in `mvp-surfaces/update_08.md` Known limitations) and unrelated
  to this rename.

## Decisions explicitly NOT made

- Whether to delete or alias `EditorOrpcProvider` for back-compat.
  No external consumers; only the inspector + link-tree Editor
  imported it, both updated. Clean delete preferred over alias.
- Full Editor-mount-with-modular-data smoke test. The link-tree
  Editor's `editor.pages.list.query()` path is structurally
  identical pre/post rename — typecheck and the page-builder shell
  loading is sufficient evidence. Full UI walk-through happens when
  shows' featured-show Editor lands in commit 6.

## Open questions / blockers

None.

## State

complete — ready to commit and proceed to commit 3 (Markdown
primitive + formatShowDate helper).

## For the next session

Commit 3 lands two reusable UI primitives in `packages/ui`:
- `components/markdown.tsx` — `<Markdown>{string}</Markdown>` over
  `react-markdown@9` + `remark-gfm` + `rehype-sanitize`. Used by
  `ShowPage.tsx` for description rendering. Future modules with
  rich-text content (bio, blog) reuse it.
- `lib/format.ts` — `formatShowDate(date, { timezone, locale })`
  via `Intl.DateTimeFormat`. Used by every shows-side renderer
  with the tenant's `moduleSettings.shows.timezone`.

Add the three deps to `packages/ui/package.json`. No consumers yet
in this commit.
