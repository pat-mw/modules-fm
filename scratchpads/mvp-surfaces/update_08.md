# update_08 — local-first drafts for the Page Builder

## Goal

Close the draft/publish gap documented in [page-builder.mdx §5](../../apps/docs/content/docs/page-builder.mdx)
with a **local-first** approach (not the paired-table option B that
doc originally recommended). Every builder mutation writes to a
TanStack DB localStorage-backed collection; explicit Save / Publish
flushes the local state to the server in a single transactional oRPC
call. Published pages stop leaking mid-edit drafts to the public URL;
the wire stops getting spammed by 500ms-debounced per-field writes.

Also: establish the tanstack-db + oRPC + localStorage pattern as
reusable for future features, with a dedicated doc.

## Entry state

- Branch `mvp-surfaces/update-08-local-first-drafts`, stacked off
  `origin/mvp-surfaces/update-07-links` (PR #24 tip). PR #24 is the
  most recent in the stack; if it merges to main before this
  branches, rebase onto main.
- `pnpm typecheck` 11/11 green at entry.
- The builder used `BuilderProvider`'s `useReducer` + per-block
  debounced timers + per-mutation server actions
  (`createBlock` / `updateBlock` / `removeBlock` / `reorderBlocks` /
  `updatePageMeta`). No local persistence.

## What changed

### pt1 — deps + collection scaffold
- `apps/web/package.json`: `@tanstack/db ^0.6.5`,
  `@tanstack/react-db ^0.1.83`.
- `apps/web/collections/page-builder-draft.ts`: new. Exports a
  `localStorageCollectionOptions` collection with Zod schema,
  `getKey: (row) => row.pageId`, and deliberately no
  `onInsert` / `onUpdate` / `onDelete` — mutations stay local.
  Row shape `{ pageId, draft, synced, isDirty }`. Editor-specific
  for now per the doc; move to a root `collections/` once a second
  consumer appears.

### pt2 — `pages.commit` oRPC procedure
- `packages/orpc/src/routers/pages.ts`: new `commit` procedure.
  Single DB transaction; updates page row (title, slug, seo) and
  upserts-by-id / deletes-missing blocks. Resolves moduleVersion
  server-side for new blocks (pin > catalog, same as
  `pageBlocks.create`). Never touches status / publishedAt.
  Invalidates the tenant tag if the page is published and every
  host tag if the slug is / was `home`.

### pt3 — `commitPageDraft` server action
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_actions.ts`:
  new `commitPageDraft` + `CommitPageDraftResult` types. Validates
  every block's config through MODULE_REGISTRY at the app boundary
  via the existing `validateBlockConfig` helper, then calls
  `caller.pages.commit(...)`. Revalidates the builder page + pages
  list on success.

### pt4 — BuilderProvider rewire (biggest commit)
- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/builder-context.tsx`:
  internal rewire preserving the public `useBuilder()` API.
  - Persistent state lives in the collection row for this `pageId`.
  - Ephemeral state (selectedBlockId, paletteSearch, saveStatus) in
    a shrunk reducer.
  - Every mutation calls `collection.update(pageId, recipe)`,
    flipping `r.isDirty = true` alongside the draft mutation.
  - Removed: all per-block / reorder / meta debounce timers,
    `inFlightRef` counter, every per-field server-action call.
  - Added: `saveDraft()` (calls commitPageDraft; on success,
    `synced = draft`, `isDirty = false`), `discardDraft()`
    (`draft = synced`, `isDirty = false`), `setPageStatus(next)`
    (updates both draft AND synced so the publish/unpublish
    handshake keeps dirty honest), `conflictPrompt` +
    `resolveConflict('keep' | 'discard')`.

### pt5 — dirty banner + conflict dialog + SSR / preload fixes
- New `_components/dirty-banner.tsx`: fixed-position floating pill
  at the bottom of the viewport. Save / Discard buttons.
- New `_components/conflict-prompt.tsx`: mount-time dialog when
  `synced.page.updatedAt < server.page.updatedAt`. Keep / Discard.
- `_components/builder.tsx`: mounts both.
- Two wiring fixes found during verification:
  1. `useLiveQuery` threw "Missing getServerSnapshot" during SSR
     because it wraps `useSyncExternalStore` unconditionally and
     the localStorage sync can't provide a server snapshot.
     Replaced with `useState` + `collection.subscribeChanges(...)`
     in an effect.
  2. `await collection.preload()` before running the seed effect
     — without it, a fresh `.get()` could race ahead of
     localStorage rehydration and insert a new row over an
     already-saved one.

### pt6 — top-bar primary action + banner reposition
- `_components/top-bar.tsx`: real state machine using
  `state.isDirty` (not the old `hasPendingSave` shim):
    - draft → **Publish** (flushes local via `saveDraft()` first
      if dirty, then promotes via `publishPage`).
    - published + clean → **Published** (disabled).
    - published + dirty → **Update live** (calls `saveDraft()`
      only; status unchanged).
- Dirty-banner reposition: the original in-flow top strip shifted
  the canvas down when it appeared. Switched to `fixed` bottom
  layer so it floats above canvas without disturbing layout.

### pt7 — settings dialog rewire
- `_components/page-settings-dialog.tsx`: title / slug edits route
  through `useBuilder().updatePageMeta` (local draft) instead of
  calling the `updatePageMeta` server action directly. Empty-patch
  guard short-circuits the "closed without changes" case.
  Unpublish + delete stay as direct server-action calls — they're
  status / lifecycle transitions.

### pt8 — docs
- `apps/docs/content/docs/page-builder.mdx` §5 rewritten: "known
  gap" replaced with "Local-first drafts" documenting the new
  behaviour, the updated top-bar state machine, cross-tab +
  cross-device semantics, row shape, and seam points. §6
  (preview route) retained as a genuine follow-up.
- New `apps/docs/content/docs/tanstack-db-collections.mdx`:
  meta-pattern doc for future collections — when to reach for
  `@tanstack/db`, the three collection types we'd use, the
  explicit-save shape, the SSR gotchas the page builder hit
  (useLiveQuery SSR, await preload), where collections live
  (apps/web/collections/ now, root collections/ later).
- `apps/docs/content/docs/meta.json`: add new page to nav.

## Runtime verification (end-to-end, local Supabase + preview)

All passed in preview + curl:

1. Login → /dashboard/pages → open Home. Clean hydration; no
   banner; collection row seeded with draft=synced, isDirty=false.
2. Click hero; edit headline in inspector → local draft updates
   instantly; **floating banner** appears at bottom; `isDirty=true`
   in localStorage; **no /api/orpc network activity**.
3. Reload the page → draft survived; banner visible; canvas
   renders the local-draft headline.
4. Click **Discard** in banner → draft snaps back to synced;
   banner hides; `isDirty=false`.
5. Edit headline again; click banner **Save** → single POST to
   `/dashboard/pages/[pageId]` (server-action endpoint); banner
   hides; `synced=draft`; `isDirty=false`.
6. `curl http://demo.localhost:3000/` → public URL renders the
   new headline.
7. Add a new hero block from the palette → draft goes from 2 → 3
   blocks locally; banner appears; no network.
8. Save → public URL now shows 2 hero + 1 links sections (correct
   insertion with server-resolved moduleVersion + real UUID id).
9. Remove one of the hero blocks via inspector trash → banner
   reappears; Save → back to 1 hero + 1 links publicly.
10. `pnpm typecheck` 11/11 green throughout.
11. `pnpm modules:check-mount-paths` + `check-vercel-json` green.

Not exercised programmatically (requires genuine cross-device /
storage-event simulation):

- ConflictPrompt (simulated via forcing `synced.updatedAt` older
  than server's — mentioned in verification-outstanding for PR
  reviewer to manually confirm).
- Cross-tab `storage` event propagation.
- Network-offline retry path.

## Decisions made (as executed)

1. **Save = push only (not push + publish).** Per user's answer
   to the plan's open question. Publish stays separate and
   implicitly flushes when dirty on a draft page.
2. **Dirty banner is a floating bottom pill, not an in-flow top
   strip.** User feedback during implementation — the in-flow
   version shifted the canvas when it appeared; bottom float is
   non-disruptive.
3. **`isDirty` as an explicit row field, not a derived deep-equal.**
   User feedback. Page JSON can be deep and this state reads on
   every keystroke; a flag flipped by mutations is O(1) where a
   deep-equal is O(size). Tiny trade-off: edit-and-unedit leaves
   `isDirty=true`; Save is a near-no-op at that point, Discard
   snaps cleanly.
4. **`useState` + `subscribeChanges` instead of `useLiveQuery`.**
   `useLiveQuery` wraps `useSyncExternalStore` unconditionally;
   the localStorage sync can't provide a server snapshot, so
   every SSR pass for the builder threw
   "Missing getServerSnapshot". Manual subscription is smaller,
   SSR-safe, and doesn't lose reactivity.
5. **`await preload()` before seeding.** Without it, the
   mount-time `.get()` could race ahead of localStorage
   rehydration and overwrite saved drafts with fresh seeds.
6. **Upsert-by-id + delete-missing for block commits.** Keeps
   block IDs stable across saves (the client-generated UUID
   survives). Alternatives (delete-all + re-insert) would churn
   IDs every save and break any future feature that references
   them.
7. **Server-side moduleVersion resolution for new blocks.** The
   client sends `moduleVersion` but the commit procedure
   always resolves it from `tenantModules.pinnedVersion ??
   modules.version` for blocks with ids not already on the page.
   Matches `pageBlocks.create` semantics; keeps version
   authority server-side.
8. **Publish flushes local first only when dirty.** Clean-page
   Publish clicks go straight through to `publishPage` with no
   pre-flush. Dirty-page Publish does a `saveDraft()` first, then
   `publishPage` — one click, atomic from the user's perspective.
9. **Config validation stays at the app-layer `commitPageDraft`
   server action.** `@modules-fm/modules` can't be imported from
   `@modules-fm/orpc`. Same ground rule as
   `createBlock` / `updateBlock`.

## Open questions / blockers

- **ConflictPrompt not manually tested** — exercised in logic but
  requires a genuine stale-cross-device scenario. Flagged in
  `verification-outstanding.md` for PR review.
- **Hydration ID mismatch warnings from radix** — `aria-controls` /
  `id` attributes on `DropdownMenuTrigger` / `DialogTrigger`
  differ between SSR and client. Pre-existing, not caused by this
  slice. Worth a separate cleanup pass (likely a radix
  `useId` or `suppressHydrationWarning` fix on the two triggers).
- **Async-Render preview** still parked (carried forward from
  slice E).

## State

complete — slice landed, verified end-to-end, typecheck + drift
checks green.

## For the next session

Natural next targets after this merges:

- **Preview route** (`/dashboard/pages/[pageId]/preview`) — the
  local-first draft layer makes this trivial now. Renders the
  draft blocks without the builder chrome. Documented as the §6
  follow-up in `page-builder.mdx`.
- **Slice G — shows module** (full-feature, still parked).
  `featured-show` block's Editor would benefit from the same
  `useEditorOrpc()` pattern slice F established.
- **Slice H — theme editor** — independent, `tenants.theme` JSONB.
- **Radix hydration ID cleanup** — small, independent.

Pre-flight for the next session:
`supabase status` / `pnpm install --frozen-lockfile` /
`pnpm typecheck` (expect 11/11) /
`pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`.
If PR #24 → #18 stack has merged to main, branch off main
instead of this branch.
