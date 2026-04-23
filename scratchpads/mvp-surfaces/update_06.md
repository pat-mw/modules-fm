# update_06 — Slice E: artist page builder

## Goal

Land the authoring side of the `/dashboard/pages` flow called for by
`update_01.md` row E: list page + full-viewport three-pane builder
(palette / live-preview canvas / selection-driven inspector) + every
block / page mutation funneled through `pageBlocks.*` + `pages.*` oRPC
procedures. Mockups 1 and 2 from the user were the reference.

Also land the seam points that the draft/publish follow-up slice will
change in-place, so that feature is purely additive rather than a UI
rewrite.

## Entry state

- Branch: `mvp-surfaces/update-06-page-builder`, stacked off
  `origin/mvp-surfaces/update-05-admin-pages` (slice D tip). PRs
  #18 / #19 / #20 all still open when this slice branched; PR #21
  targets `--base mvp-surfaces/update-05-admin-pages`.
- `pages` router had `list`, `get({slug})`, `statuses` real + five
  `notImplemented` stubs. **Missing** `getById` (builder opens by
  UUID, not slug).
- `pageBlocks` router had only `listForPage` real + three stubs
  combined into a single `upsert`.
- `packages/ui/src/components/` missing `dropdown-menu` — added
  via hand-rolled shadcn wrapper over `radix-ui` meta
  (per bootstrap update_17 ground rule: shadcn CLI trips on our
  Tailwind v4 setup).
- No `@dnd-kit/*` in `apps/web/package.json`.
- `dashboard/layout.tsx` owned the sidebar chrome for all
  `/dashboard/*` routes — no way for a single route to opt out.

## What changed

### Commit pt1 — deps + dropdown-menu UI primitive

- `apps/web/package.json` adds `@dnd-kit/core`, `@dnd-kit/sortable`,
  `@dnd-kit/utilities`.
- `packages/ui/src/components/dropdown-menu.tsx` (new) — full shadcn
  wrapper over `radix-ui` meta (Dropdown, Content, Item,
  CheckboxItem, RadioItem, Label, Separator, Shortcut, Sub, subtree
  variants). No new workspace packages; no `transpilePackages` edit.

### Commit pt2 — dashboard shell `(shell)` route group + module-count badge

- **Moved** every sidebar-chrome dashboard route into a
  `dashboard/(shell)/` route group:
  - `page.tsx` (overview), `domains/`, `modules/`, `pages/page.tsx`
    (list shell), `settings/`, `theme/`.
- **`dashboard/layout.tsx`** becomes a minimal auth gate
  (`requireSession()` → passes children through). Every
  `/dashboard/*` still inherits auth, but routes outside `(shell)`
  (the builder at `pages/[pageId]/*`) skip the sidebar chrome.
- **`dashboard/(shell)/layout.tsx`** hosts the old sidebar + tenant
  fetch + whoami + `tenantModules.list()` for the module-count
  badge.
- **`sidebar-nav.tsx`** accepts a `moduleCount` and renders a small
  pill next to "Modules".
- Two `../_components/empty-state` imports in child routes rewritten
  to `../../_components/empty-state` (route-group jump).

### Commit pt3 — `pages` + `pageBlocks` routers

- **`pages`** gains `getById({pageId})`; implements `create`,
  `update`, `publish`, `unpublish`, `delete`. Slug validated against
  `RESERVED_SUBDOMAINS` shape at `create` + on slug-change in
  `update` (mount-path validation is a TODO at the app boundary
  per orpc→modules dep graph). Slug-change busts every active host
  tag (matching `home` publish/unpublish logic). Draft → publish
  invalidates `tenant:<id>`; publish/unpublish/delete for a `home`
  slug additionally busts each host tag.
- **`pageBlocks`** drops `upsert`, ships discrete `create` +
  `update` + real `reorder` (two-phase transaction, exact-set
  check) + real `remove`. Server resolves `moduleVersion` from
  `tenantModules.pinnedVersion ?? modules.version` — never trusts
  a client-passed version. Validates `(moduleSlug, blockSlug)` via
  `modules.blockSchemas` JSONB. Every mutation invalidates
  `tenant:<id>` only when the parent page is `published`.
- `listTenantHosts` inlined here — now duplicated across three
  routers (tenantModules, admin, pages). The flagged refactor
  (from update_05) stays deferred; this is the third caller but
  still inside the same orpc package, so the lift is an internal
  file move when it happens.

### Commit pt4 — `/dashboard/pages` list + CreatePageDialog

- Whole-row-click table per mockup 1: columns Title, Slug, Status,
  Last edited. No per-row edit/trash — delete lives inside the
  builder's page-settings dialog.
- New `CreatePageDialog` (client, shadcn Dialog): title + slug with
  auto-kebab-case suggestion on title blur, Submit →
  `createPage` → `redirect('/dashboard/pages/<newId>')`. Errors
  surface inline via a structured `Result` union.
- Shared helpers in `_components/`: `relative-time.ts` + a
  `PageStatusPill` reused by the builder canvas header.

### Commit pt5 — make `@modules-fm/module-kit` barrel client-safe

- Removed `export * from './procedures'` from the module-kit root
  barrel. The procedures re-export was poisoning every client
  bundle that walked `MODULE_REGISTRY` (next/headers + revalidateTag
  are server-only). Procedures remain on the dedicated
  `./procedures` subpath — already the canonical import path per
  the spec.

### Commit pt6 — builder at `/dashboard/pages/[pageId]`

- `pages/[pageId]/layout.tsx` — minimal full-viewport container,
  `h-screen flex flex-col`. Sits outside `(shell)` so no sidebar.
- `pages/[pageId]/page.tsx` — server loader: `pages.getById`,
  `pageBlocks.listForPage`, `pages.list()` (picker), `tenantModules.list()`,
  `resolveTenant(canonicalHost)`. Builds a serialisable palette
  tree from `MODULE_REGISTRY` ∩ enabled modules; React components
  and Zod schemas never cross the RSC boundary — the client
  resolves them from the registry directly.
- **Context + reducer** (`builder-context.tsx`): `useReducer` +
  React Context (no Zustand). Per-block `useRef<Map<blockId, Timeout>>`
  debounce for `updateBlock`; single trailing-edge timers for
  `reorderBlocks` and page-meta; 500ms each. `inFlightRef` counter
  collapses overlapping saves into one "Saved X ago".
- **Top bar** (`top-bar.tsx`): back link / page-picker dropdown /
  save-status / Open-live / four-state primary action (Publish /
  Published / Update live / transient) / settings gear. The
  action machine already anticipates draft/publish semantics —
  copy survives the follow-up schema change per plan §11.
- **Palette** (`palette.tsx`): grouped by module with search
  (module-name + block-name substring match). Disabled modules
  surface their blocks (click-disabled) with an inline `Enable`
  action via the existing `enableModule` server action.
- **Canvas** (`canvas.tsx`, `block-card.tsx`): `DndContext` +
  `SortableContext` + vertical sorting strategy. `PointerSensor`
  with 8px activation distance so single clicks select without
  triggering drag. Each `<BlockCard>` renders the block's `Render`
  component live for preview. Clicking empty canvas clears
  selection; clicking a card selects it; selected cards gain a
  green ring + floating toolbar attached to the top-left edge
  with drag grip, module-slug pill (e.g. `HERO`), duplicate,
  delete, and an overflow `DropdownMenu` (Move up / Move down,
  disabled at edges).
- **Inspector** (`inspector.tsx`): selection-driven. Empty-state
  hint when nothing's selected; selected state renders the
  block's own `Editor` with `{config, onChange}` controlled by
  the builder's debounced `updateBlockConfig`.
- **Page settings dialog** (`page-settings-dialog.tsx`): gear-icon
  trigger; title + slug + Unpublish (when published) + Delete
  (with `window.confirm`). Reserved-slug errors surface inline.
- **Save status indicator** (`save-status-indicator.tsx`): ticks
  every 1s in `saved` phase so "Saved X ago" stays current
  without re-dispatching reducer state. Copy deliberately avoids
  "live" / "published" — survives the draft/publish transition.
- `pages/[pageId]/_actions.ts` — `createBlock`, `updateBlock`,
  `removeBlock`, `reorderBlocks`, `updatePageMeta`, `publishPage`,
  `unpublishPage`, `deletePageFromBuilder`. Config parsed via
  `MODULE_REGISTRY[slug].blocks[b].schema` at the app boundary
  before every oRPC write (the orpc layer can't import modules).

### Commit pt7 — selected-block toolbar position + drag-squash

Surfaced in first local preview: the HERO pill sat `-top-4` above the
block, but its bottom edge crossed the green selection ring. Dragging
a block visibly squashed it in both dimensions.

- Toolbar: `-top-4` → `bottom-full mb-1` so it anchors entirely above
  the ring with a 4px gap.
- Drag-squash: `CSS.Transform.toString` emits `translate3d + scaleX +
  scaleY`, and the scales account for the reorder target's dimensions
  — hero blocks have much larger heights than e.g. a future link
  stack, so the scale visibly collapses the dragged card. Switched
  to `CSS.Translate.toString` which emits translate-only. Added a
  comment documenting the gotcha for anyone else using @dnd-kit.

### Commit pt8 — palette `BLOCKS | PAGE` tabs + sortable page outline

User call: "For large pages with many blocks, this is a simpler way
to select a block and to reorder blocks." Added a second tab to the
palette:

- `palette.tsx` refactored into a shell that holds a `'blocks' |
  'page'` tab state (local `useState`; no reducer action — the tab
  toggle doesn't cross component boundaries). Tab bar height
  `h-[42px]` so the palette's header strip lines up with the canvas
  and inspector strips.
- `page-outline.tsx` (new) — compact vertical list of the current
  page's blocks. Each row: drag grip · block icon · `BlockDef.name`
  · a one-line preview derived from the block config. Preview
  heuristic: priority list of common title-like keys (headline →
  title → heading → name → subtitle → caption → label) with a
  fallback to any string longer than 8 chars. Postgres JSONB
  canonicalises keys alphabetically, so a naive
  `Object.values(config)[0]` would pick up `align: 'center'` as the
  "preview" — the priority list avoids that.
- Outline has its own `<DndContext>` + `<SortableContext>` — sibling
  to the canvas's, not nested. @dnd-kit expects independent contexts
  for independent sortable lists.
- Shared reducer state via `useBuilder()` → selecting / reordering
  in the outline shows up in the canvas immediately.

### Commit pt9 — compact canvas header strip aligned with side panels

User call: "not easily distinguished from the rest of the canvas.
can you please give it a bottom border, and make it more compact so
that it sits in line with the left and right sidebars top / header
section." Before: the `{host} / {title}` + status block was inside
the scrollable content wrapper with a big `text-3xl` h1 — read like
a block, not chrome.

- Moved the header out of the scroll container into a `shrink-0`
  strip directly under `<main>`, fixed `h-[42px]` and a bottom
  border using the site theme's border token. All three panel
  headers (palette tabs, canvas host/title, inspector block-info)
  now sit on the same horizontal line.
- Title rendered as `text-sm font-medium` alongside the uppercase
  eyebrow host — same line, not stacked.
- Click-to-deselect handler moved to the scroll container (was on
  `<main>`) so clicks on the header no longer deselect.

### Commit pt10 — duplicate inserts at source+1 with atomic shift

Duplicating a block set `position: src.position + 1` on the create
call, which caused the new row to collide with the next existing
block at the same position — Postgres ordered ties arbitrarily, and
client state drifted from the server's.

- `pageBlocks.create` handler now wraps the insert in a transaction.
  When an explicit `position` is provided, every existing block at
  or above that position is bumped by `+1` before the insert, so the
  `(pageId, position)` ordering stays dense.
- New reducer action `INSERT_AFTER` mirrors the shift locally so the
  client stays consistent without a separate reorder round-trip.
- `duplicateBlock` dispatches `INSERT_AFTER` (was `APPEND_BLOCK`),
  which lands the new row immediately after the source and selects
  it.

## Draft flow verification (end-to-end, local preview)

Confirmed the artist-side draft semantics match the user's
expectation: **no autopublish on any edit or page operation;
status transitions only happen on an explicit Publish / Unpublish
click.**

- Created a brand-new page "Draft flow test" via the dialog →
  status pill = `DRAFT`, primary button = `Publish`, list shows
  `DRAFT`.
- Added a hero block to the draft → status stayed `DRAFT`, primary
  button stayed `Publish`. `curl demo.localhost:3000/draft-flow-test`
  returned **404** (draft pages 404 publicly).
- Clicked Publish → status flipped to `PUBLISHED`, primary button
  to `Published`. `curl` returned 200.
- Opened the previously-published Home page → pill `PUBLISHED`,
  button `Published`.
- Edited the hero headline on the published page → status stayed
  `PUBLISHED`, button stayed `Published` (no auto-revert to
  draft). `curl` reflected the new headline immediately.
- Verified the code path: only `pages.publish` (called from the
  explicit `publishPage` server action, wired solely to the
  top-bar "Publish" button) writes `status: 'published'`.
  `pageBlocks.*` handlers never touch `pages.status`. Nothing
  else in the codebase flips the status.

**Known behavior carried into follow-up slice (plan §11):** edits
to an already-published page's blocks persist live immediately (no
draft buffer separate from canonical). This is acknowledged and is
the scope of the draft/publish follow-up slice.

## Follow-up ticket in this PR — `/dashboard/pages/[pageId]/preview`

User ask: a preview mode showing what the full page will look like
once published, regardless of whether the latest edits have been
published yet. Target shape:

- **Route:** `/dashboard/pages/[pageId]/preview` (a sibling route
  alongside the builder, outside the `(shell)` route group so it
  inherits the full-viewport layout container).
- **Access gate:** same `requireSession()` the builder has; no
  tenant membership re-check needed beyond the existing
  `tenantProcedure`-scoped load.
- **Content source:** identical to the tenant-public renderer
  (`apps/web/app/s/[host]/[[...slug]]/page.tsx`) — loads the page
  by id (not slug) via `pages.getById` plus `pageBlocks.listForPage`,
  runs each block through `MODULE_REGISTRY[slug].blocks[bSlug].Render`,
  applies the same migration + schema-parse guard. Bypasses the
  `page.status !== 'published'` guard (this is the whole point: we
  want the *latest* state, including drafts).
- **Layout:** full-viewport, no sidebars, no palette, no inspector
  — pure render. Top bar follows the same 42px strip pattern but
  with three differences:
  - Centre label: `Previewing: {page.title}` with a neutral pill
    instead of status.
  - Right: a "Back to editor" button that `router.push`s to
    `/dashboard/pages/[pageId]`.
  - Left: no back button (the editor link serves as the exit).
- **Ergonomics:** surface a "Preview" link in the editor top bar
  (left side, next to the page picker or in an overflow) that
  opens this route in a new tab. The current top-bar `Open live`
  button continues to point at the public URL (live state only).
- **Draft/publish interaction:** once the follow-up lands, preview
  will be the primary way to see pending drafts before promoting
  them. Today it's a useful diff-before-commit view for the
  "edits go live immediately on published pages" caveat — a
  conscientious artist can validate the layout in preview before
  the edit auto-propagates to the live site.

**Not shipping in slice E.** Filed as the first follow-up so the
draft/publish slice (plan §11) can land the schema change and the
preview route together, since both are UX-tied to "show me the
latest state before I commit it to the public URL."

## Runtime verification (done in-worktree via
`/Users/patmw/dev/modules-fm/.claude/worktrees/serene-feistel-611ca6`
+ local Supabase)

1. `supabase start` (Docker booted via `open -a Docker`).
2. `pnpm db:seed` produced dev user + demo tenant + seeded hero.
3. `preview_start web` on port 3000.
4. Login via `/login` → redirect to `/dashboard` works.
5. `/dashboard/pages` renders the table with Home row, sidebar
   `Modules` shows `1` badge.
6. Whole-row click → builder opens on Home.
7. Canvas renders the seeded hero live ("Hello from the demo
   artist"). Click block → green ring + toolbar (drag grip, HERO
   pill, duplicate, delete, overflow). Inspector populates with
   Hero's headline / subtitle / alignment editor.
8. Changed headline to "Tour announcement." — debounce fired ~500ms
   later, `curl demo.localhost:3000/` returned the new `<h1>`.
9. Palette click "Hero" → second block appended at bottom
   (default config "Welcome"). Duplicate the first → third block
   "Tour announcement." appears. Delete the duplicate → back to
   two blocks. Delete the "Welcome" → back to one.
10. "New page" dialog → title "About the record" auto-kebabs to
    slug `about-the-record`. Submit → redirected to builder for
    new page (status DRAFT, primary button "Publish"). Click
    Publish → flips to "Published" (disabled check variant).
    `curl /about-the-record` → 200.
11. Open picker → lists both pages with slugs and status pills.
12. Gear → Page settings dialog → tried slug `admin` → inline
    error "Slug "admin" is reserved for the platform". Reverted
    slug → Delete → redirected to `/dashboard/pages`, test page
    gone, `curl /about-the-record` → 404.
13. Restored seeded headline `"Hello from the demo artist"` —
    `curl demo.localhost:3000/` reflects it.

Screenshot captured mid-session of the builder with the hero block
selected, matching mockup 2 pixel-placement.

## Decisions made (as executed)

1. **`pageBlocks.create` + `update` split** — replaced the previous
   `upsert` stub. Honest verbs; `moduleVersion` resolved server-side.
2. **Config validation at the app boundary**, not oRPC. The
   `@modules-fm/modules` → `@modules-fm/orpc` dep direction forbids
   schema imports from orpc. Every server action in
   `pages/[pageId]/_actions.ts` parses via
   `MODULE_REGISTRY[...].schema.parse` before the oRPC write.
   Matches the existing `tenantModules.updateSettings` punt.
3. **Dashboard shell split via `(shell)` route group** rather than
   conditional-sidebar or URL sniffing. Cleanest Next App Router
   idiom; URLs unchanged.
4. **`useReducer` + Context**, not Zustand — no cross-route state,
   no undo/redo, debounces isolate well via `useRef`.
5. **Per-block debounce timers** (`useRef<Map<blockId, Timeout>>`).
   Single-timer across blocks collapsed parallel edits (caught by
   the Plan agent stress-test).
6. **Single trailing-edge timer for reorder** — coalesce, don't
   queue. Only the latest orderedIds matters.
7. **Top-bar four-state primary action** already anticipates
   draft/publish. MVP: "Update live" triggers only while a save
   is mid-flight. Follow-up: flips to derive from
   `blocks !== publishedBlocks`.
8. **Canvas = live preview** via each block's `Render`. Sync-only
   today. When a module ships an async server-component Render,
   add a `ClientRender` slot to `BlockDef` — documented in plan §5.
9. **Selected-block toolbar top-left, attached above**, not
   top-right. Matches the user's close-up screenshot.
10. **Overflow (...) menu ships with Move up / Move down** — built
    on the same DropdownMenu primitive added for the page picker,
    no extra dep.
11. **Inspector is block-scoped, never page-scoped**. Page meta
    lives in the gear → Page settings dialog per plan §8.
12. **Module-kit barrel is client-safe.** Dropped `./procedures`
    re-export from the barrel. Procedures live on the dedicated
    `./procedures` subpath which remains unchanged.
13. **Cache invalidation: `invalidateTenantById` + targeted host
    tags** — never `bustTenantCaches`. Keeps the deferred helper
    refactor deferred; pages becomes the third caller of the
    `listTenantHosts` pattern but stays inside orpc.
14. **`deletePageFromBuilder` redirects** to the list after
    deletion; `createPage` redirects into the new page. Both
    use the oRPC Result-error pattern so dialog state survives
    validation failures.
15. **`nanoid` deferred to slice F** — builder uses server-
    assigned UUIDs for drag keys.

## Open questions / blockers

- **Draft/publish schema migration** remains the canonical
  follow-up. Plan §11 sketches three options; slice E ships the
  seam points so the migration is additive. Tentative
  recommendation when the follow-up lands: paired
  `page_block_drafts` table (option B), which preserves the
  normalised shape that `moduleVersion`, `position`, and future
  block-attached features rely on.
- **`bustTenantCaches` / `listTenantHosts` lift** still deferred.
  Three callers now (tenantModules, admin, pages). Any fourth
  caller — or the draft/publish slice, which will need to
  invalidate the published-blocks cache atomically — should
  promote them into `packages/orpc/src/cache.ts` or
  `@modules-fm/tenant/invalidate.ts`.
- **Async-Render blocks can't preview in the builder.** Slice G
  (`shows`) may ship blocks that fetch data in `Render`; those
  need a `ClientRender` slot or lose preview in the canvas.

## State

complete — slice E landed, all six commits pushed to the branch,
end-to-end runtime verified against local Supabase.

## For the next session

Slice E is done. Natural next step is **slice F — `links` module**
(array-shaped block with a drag-reorder LinkTree editor), which
now has a real builder to land in. Slice F will also be the first
consumer of `nanoid` (which is why slice E deferred installing it)
and will reuse the same `@dnd-kit/*` packages slice E added.

Alternative: **slice H — theme editor** is fully independent and
landed in around a session.

When slice F (or the draft/publish follow-up) opens its PR, append
a section to `scratchpads/mvp-surfaces/verification-outstanding.md`
with the runtime checklist so a cloud sandbox without Supabase
can still record what the human needs to re-verify.
