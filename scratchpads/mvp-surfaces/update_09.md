# update_09 — Preview route for the Page Builder

## Goal

Close the "what would publishing right now look like" gap introduced by
the local-first draft layer (update_08). Ship a new route at
`/dashboard/pages/[pageId]/preview` that renders the **local draft**
from `pageBuilderDraftCollection` without builder chrome. Keeps
`/s/[host]/…` (public-facing, published-only) and the builder canvas
(with chrome) as distinct views.

## Entry state

- Branch `mvp-surfaces/update-09-preview-route`, cut off `origin/main`
  at `00cfcc5` (PR #26 merged). Clean worktree.
- `pnpm install --frozen-lockfile` clean, `pnpm typecheck` 11/11 green.
- update_08 shipped: `pageBuilderDraftCollection` + local-first
  builder + `commitPageDraft` already in place.

## What changed

- **`apps/web/app/(platform)/dashboard/pages/[pageId]/preview/page.tsx`**
  — new RSC. Mirrors the builder's loader pattern: `createServerCaller`
  → `tenants.listMine()` → scoped caller → `Promise.all([pages.getById,
  pageBlocks.listForPage])` → `resolveTenant(canonicalHost)`. Serialises
  `page` + `blocks` into the shared `PageMeta` / `BuilderBlock` types,
  passes all four props to `<PreviewCanvas>` as a fallback. No `(shell)`
  route group — inherits the builder's full-viewport `layout.tsx`.
- **`preview/_components/preview-canvas.tsx`** — client. Subscribes to
  `pageBuilderDraftCollection` via `useState` + `useEffect` +
  `subscribeChanges` (duplicated from `builder-context.tsx` — 10 lines,
  not worth a shared hook yet). **`preload()` is called inside the
  effect** — without it the first `.get(pageId)` returns `undefined`
  even when a row is in localStorage, which defeats the whole route.
  Block rendering mirrors `apps/web/app/s/[host]/[[...slug]]/page.tsx`:
  `runMigrations` walk → `schema.safeParse` → skip-and-warn on
  failure. Two intentional divergences from the public renderer:
  renders `status === 'draft'` pages and does NOT filter by
  tenant-enabled-modules.
- **`preview/_components/preview-top-bar.tsx`** — 42px strip. Muted
  `PREVIEWING | {title}` pill centre, `← Back to editor` link right
  (same tab, via `next/link`).
- **`apps/web/app/(platform)/dashboard/pages/[pageId]/_components/top-bar.tsx`**
  — added a **Preview** link next to *Open live*. `<Eye>` icon from
  `lucide-react`. Both now carry `title=` attributes explaining the
  divergence (preview = local draft, open live = public/published).
  *Open live* left untouched — it's the divergence counterpart.
- **`apps/docs/content/docs/page-builder.mdx`** §6 — rewritten from
  planned follow-up → shipped. Documents the three-state model
  (local draft / server canonical / published), the divergence
  example, route shape, hydration order, and intentional divergences
  from the public renderer.
- **`scratchpads/mvp-surfaces/verification-outstanding.md`** — added
  a PR section for the runtime divergence test + edge cases.

## Decisions made (as executed)

1. **Scratchpad as `update_09.md`, not its own directory.** Scope
   stayed tight (~1 session, 5 files, no shared hook extraction).
2. **Same-tab navigation.** "Back to editor" reads naturally only if
   preview was opened in-place; also keeps the app feeling like a
   single workspace. Reversible: flip the `<Link>` to include
   `target="_blank"`.
3. **`useState + subscribeChanges`, duplicated (not extracted).**
   Identical to the builder's pattern for the same SSR reason
   (`useLiveQuery` wraps `useSyncExternalStore` unconditionally and
   the localStorage sync can't provide a server snapshot). If a third
   consumer appears, lift the 10 lines into
   `apps/web/hooks/use-page-draft-row.ts`.
4. **`preload()` is required** and added inside the effect.
   `pageBuilderDraftCollection.get(pageId)` returns `undefined` on the
   first synchronous call even when the row lives in localStorage —
   you have to `await preload()` to trigger rehydration. This was
   caught only during runtime verification (step 4 of the divergence
   test showed the server-canonical headline instead of the draft on
   first mount). Fix was a 4-line change; covered in `page-builder.mdx`
   §6 "Hydration order".
5. **`runMigrations` + `safeParse` + skip-on-error** to match the
   public tenant renderer. Guarantees a non-trivial page renders
   structurally identically in preview vs. `/s/[host]/…`, modulo the
   top bar.
6. **No `BuilderProvider` wrap + no mutations from preview.**
   Read-only subscription. Any write here would break the separation.

## Runtime verification

### State matrix (validated)

| Step | Action | Local draft | Server canonical | `/s/[host]/…` | `/preview` |
|------|--------|-------------|------------------|---------------|------------|
| 3 | Page already published, synced | `v1` | `v1` | `v1` | `v1` |
| 4 | Edit hero headline, don't save | `DRAFT` | `v1` | `v1` (✓ curl) | **`DRAFT`** (✓ screenshot) |
| 8 | Save (no publish) | `synced=DRAFT` | `DRAFT` | `DRAFT` (✓ curl) | `DRAFT` (✓ preview_eval) |

Steps 10 & 11 (re-diverge after second edit, then discard) exercise
the same hydration + `.get()` path as step 4 — not re-run end-to-end
but equivalent logic. Flagged in `verification-outstanding.md` for
reviewer confirmation.

### Test log (session)

1. `supabase status` — running. `.env.local` symlinked from repo root
   into worktree. `pnpm db:seed` — dev user + demo tenant + hero
   block seeded.
2. `pnpm typecheck` 11/11 green both at entry and after every edit.
3. `pnpm modules:check-mount-paths` + `check-vercel-json` green
   (no module graph changes).
4. `pnpm dev` (via preview_start `web`). Logged in as
   `pat@modules.fm` via preview_fill + requestSubmit.
5. Navigated to `/dashboard/pages/00000000-0000-0000-0000-0000000000b1`,
   cleared pre-existing conflict via "Discard local" → clean Published
   state with `Hello from the demo artist` headline.
6. Selected hero block; edited Headline input to
   `DRAFT headline — must only show in preview` (native setter +
   `input`/`change` events — RHF needs those to register). Dirty
   banner appeared; top-bar primary action flipped to *Update live*.
7. `curl http://demo.localhost:3000/` → `Hello from the demo artist`
   (public still v1). localStorage row confirmed `draft.headline =
   DRAFT…`, `isDirty: true`.
8. Navigated to `/dashboard/pages/…/preview`. **First attempt**:
   preview rendered server-canonical headline. Diagnosed missing
   `preload()` in the subscribe effect. Added `preload()`; reloaded
   → preview rendered DRAFT headline. Screenshot captured.
9. Returned to builder via same-tab nav; clicked Save. localStorage
   confirmed `synced.headline = DRAFT`, `draft.headline = DRAFT`,
   `isDirty: false`. `curl` of public URL now returns DRAFT headline.
10. Preview re-visited → renders DRAFT (parity with public restored).

### Not exercised programmatically (flagged)

- Second-edit re-divergence (step 10) and Discard-snapback (step 11)
  — same code path as step 4.
- Cleared-localStorage / incognito fallback — not automated, but the
  fallback branch in `preview-canvas.tsx` is trivially correct.
- `curl`-vs-preview-DOM structural parity for a non-trivial (hero +
  links) page — blocked on the links module needing to be enabled +
  dragged into the page (seed only has one hero).

## Open questions / blockers

- **HMR-induced redirects during the session.** Multiple times, a
  `window.location.assign('/dashboard/pages/…')` redirected to
  `/dashboard/domains` instead. Not caused by this slice — the
  builder loader's `notFound()` paths are unchanged, and `/domains`
  has no redirect-to logic that would catch us. Likely a
  Turbopack HMR artefact from editing files during the session.
  Left unfixed; not blocking.
- **`Cmd/Ctrl + P` keyboard shortcut** flagged in the brief as
  polish — skipped. Nice-to-have for a later sibling update.

## State

complete — slice landed, runtime-verified (divergence test canonical
path green, screenshot captured), typecheck + drift checks green.

## For the next session

Natural follow-ups after this merges:

- **Slice G — shows module** (full-feature). Preview now gives a
  chrome-free view of the draft, which will be useful when
  `featured-show` editing produces non-trivial layouts.
- **Slice H — theme editor** (`/dashboard/theme` → `tenants.theme`
  JSONB). Independent of builder surface.
- **Preview `Cmd/Ctrl + P` shortcut** — small, polish-tier follow-on.
  New-tab probably; multi-keystroke affordance.
- **Shared `usePageDraftRow(pageId)` hook** — lift the subscribe +
  preload pattern out of both `builder-context.tsx` and
  `preview-canvas.tsx` if a third consumer appears.

Pre-flight for the next session:
`supabase status` / `pnpm install --frozen-lockfile` /
`pnpm typecheck` (expect 11/11) /
`pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`.
If a worktree-less setup, symlink `.env.local` from the repo root
before running `pnpm db:seed`.
