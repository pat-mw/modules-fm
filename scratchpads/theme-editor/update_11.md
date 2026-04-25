# update_11 — local-first draft + Save / Publish for themes

## Goal

Replace the 500ms debounced auto-save model with the page-builder
local-first pattern: edits land in a TanStack DB collection backed
by localStorage; an explicit Save / Discard banner is the only path
to the server. Address two artist complaints in one rewrite:

- **"My theme changes don't seem to persist."** Auto-save fired
  500ms after blur, but if the user navigated away during the
  debounce window, the save dropped silently. With explicit Save,
  the artist always knows when the server state has changed.
- **"The iframe preview doesn't reflect my edits live."** Diagnosed
  to a re-binding race in `<SitePreviewPanel>`'s message listener
  (deps included `pushSnapshot`, which recreated on every css
  change → tear down + re-attach on every edit; ready handshakes
  from a freshly-navigated iframe could land in the gap). Fixed
  by stabilising `pushSnapshot` via refs.

## What changed

### 1. Live-preview bug fix (commit 1 in shape, included in this PR)

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/site-preview-panel.tsx`:
  `pushSnapshot` is now a stable `useCallback([])` that closes only
  over refs (`cssRef`, `modeRef`, `tenantOriginRef`). The message
  listener — previously rebinding on every css change — now binds
  once per `tenantOrigin` change (effectively for the lifetime of
  the component). The push effect still fires on every css/mode
  change because it depends on `[css, mode, bridgeReady,
  pushSnapshot]`, and although `pushSnapshot` no longer changes,
  `css` does.

  **Why this was the bug**: when an edit fired faster than React
  could re-bind the message listener, a ready handshake from a
  freshly-navigated iframe could arrive in the cleanup→rebind gap
  and be silently dropped. `bridgeReady` stayed `false`, the push
  effect kept short-circuiting, and the iframe became frozen on
  whichever theme was last successfully delivered. Toggling the
  Components tab forced a remount, fresh ready handshake, and the
  next push reached the iframe — explaining the "flip and back"
  workaround.

### 2. Local-first draft collection

- `apps/web/collections/theme-draft.ts` (new) — TanStack DB
  collection mirroring `pageBuilderDraftCollection`. One row per
  `tenantId`. Schema:
  ```ts
  { tenantId, draft: ThemeShape, synced: ThemeShape, isDirty: boolean }
  ```
  Storage key: `'modules-fm:theme-drafts'`. Wide map shape
  (`Record<string, string>`) since validation is enforced at the
  `tenants.updateTheme` oRPC boundary. Helpers:
  `canonicalThemeJson` (sorted-key JSON for stable equality) and
  `themesEqual`.
  
  The module's docstring spells out the **isolation rule**: only
  `<ThemeEditor>` and its direct children read this collection.
  Cross-origin localStorage isolation also helps — the dashboard's
  storage isn't visible to the tenant site's JS.

### 3. ThemeEditor rewrite

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/theme-editor.tsx`:
  - Drops `useState<theme>`, `lastSavedRef`, debounce/savedFlash
    refs, and the entire 500ms auto-save effect.
  - Subscribes to `themeDraftCollection` via `useState +
    subscribeChanges` (NOT `useLiveQuery`, which throws during
    SSR — same pattern the page builder uses).
  - On mount: preloads the collection, seeds a row from
    `initialTheme` if missing. If the existing row's `synced`
    differs from the server's `initialTheme`, takes-local v1:
    keeps the user's pending edits, updates `synced` to the
    server baseline, recomputes `isDirty`. (A
    ConflictPrompt-style UI is a future polish.)
  - All mutations (`setVar`, `resetVar`, `applyPreset`) flow
    through a single `mutateDraft(recipe)` helper that updates
    the collection row atomically and recomputes `isDirty`
    against `synced`.
  - New `save()` callback calls `commitTheme`, then on success
    syncs both `draft` and `synced` to the persisted theme,
    clears `isDirty`, flashes "Saved" briefly.
  - New `discard()` callback reverts `draft` to `synced` without
    a server round-trip.
  - Adds a `beforeunload` listener when `isDirty` so the artist
    is warned before losing edits.
  - New `tenantId` prop required; threaded through from
    `page.tsx`.

### 4. DirtyBanner with Save / Discard

- `apps/web/app/(platform)/dashboard/(shell)/theme/_components/dirty-banner.tsx`:
  Replaced the inline pill with the page-builder shape — a
  `fixed inset-x-0 bottom-4 z-40` floating banner, hidden when
  draft matches synced AND no save state is in flight, with
  "You have unsaved local changes" copy plus Save and Discard
  buttons. Surfaces a "Saved" pill briefly post-save and an
  error-with-retry view if the action fails.

### 5. Server action rename

- `apps/web/app/(platform)/dashboard/(shell)/theme/_actions.ts`:
  `updateTheme` → `commitTheme`. Same wrapper around the existing
  `tenants.updateTheme` oRPC procedure (which already returns the
  persisted theme). The action now returns the synced theme to
  the caller so the local draft can sync in one round-trip; the
  oRPC procedure itself is unchanged.

### 6. Docs

- `apps/docs/content/docs/theme.mdx` Section 4 — replaced the
  "auto-save on blur, debounced 500ms" paragraph with a "Save
  model — local-first draft + explicit Save / Discard"
  subsection that documents the collection, the dirty banner,
  the `beforeunload` guard, and the isolation rule.

## Decisions made

1. **Stabilise `pushSnapshot` via refs, not via splitting the
   listener from a separate publisher.** The plan considered
   splitting the ready-listener (depending only on tenantOrigin)
   from the snapshot publisher (depending on `[css, mode]`).
   Stabilising via refs achieves the same end-state with a
   smaller diff. The push effect still depends on
   `[css, mode, ...]` so it fires on every edit; the listener
   binds once per tenantOrigin (effectively forever).

2. **Take-local conflict resolution v1.** The page builder
   surfaces a ConflictPrompt when the server has moved past
   the local synced snapshot — the user picks "Use server" or
   "Keep local". Theme conflicts are uncommon (the row is small,
   single-tenant, and edits are small), so v1 silently keeps the
   user's draft and bumps `synced` to the new server baseline.
   Documented in the editor + collection comments. A future
   slice can add the ConflictPrompt mirror.

3. **Wide schema in the collection** (`Record<string, string>`
   for var maps). Narrowing to `Partial<Record<AcceptedVarName,
   string>>` would force a `@modules-fm/tenant` dep on the
   collection, which is fine, but the wide shape is sufficient
   for storage and matches the `db` package's `TenantTheme`
   typing convention. The Zod gate at `tenants.updateTheme`
   still runs on every Save.

4. **`beforeunload` returns empty string `e.returnValue = ''`**.
   Modern browsers ignore custom messages; what matters is that
   `e.returnValue` is set so the native confirm shows up. Same
   shape the page builder uses.

5. **DirtyBanner mounts unconditionally** but only renders when
   `isDirty || saved-flash || error`. Keeps the component tree
   stable — no mount/unmount on every save.

## Open questions / blockers

None for v1. Two follow-ups documented in the scratchpad:

- ConflictPrompt mirror (page-builder-style) for theme drafts.
- The `beforeunload` warning fires for ALL navigations including
  in-app routing. The page builder accepts this; theme follows.
  A future slice could intercept Next router events to skip the
  warning for in-app navigation if the dirty draft is durable
  enough.

## State

complete — branch ready for PR open.

## For the next session

The theme-editor follow-up workstream is complete. Four PRs
opened atop the merged stack:

| Update | PR | Lands |
|---|---|---|
| 08 | #39 | tweakcn extras accepted on paste |
| 10 | #41 | preset paste in a Dialog |
| 09 | #42 | sticky dashboard shell |
| 11 | (this) | local-first draft + Save/Publish |

Order to merge: #39 → #41 → #42 → (this). Each rebases onto
its parent automatically when the parent merges; only force-
rebase when squash-merge rewrites parent history.

Natural follow-ups (not in this workstream):

- **`update_12`** — wire shadow tokens into `globals.css`
  `@theme inline` so shadcn primitives consume them. Drift
  test snapshot in update_08 will guide which entries to
  remove from the storage-only list.
- **ConflictPrompt for themes** — mirror the page-builder
  conflict UI when server-synced state has moved past the
  local cache.
- **OKLCH colour picker** — polish over the v1 text input.
- **Build-time Google Fonts optimisation** — once the curated
  list stabilises.
