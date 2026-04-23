# update_07 — Slice F: `links` module (`link-tree` block)

## Goal

Land the `links` block-only module called for by `update_01.md` row F,
per `apps/docs/content/docs/modules.mdx` §2. One block, array-shaped
config, drag-to-reorder Editor. Establishes the reusable array-config
Editor pattern that slice G's `featured-show` and any future list-
shaped block will copy.

No schema changes, no oRPC changes, no new app-level seams — slice E
already wired every integration point (palette / inspector /
`_actions` config validation / `modules:sync`) to walk
`MODULE_REGISTRY` generically. This slice was a test of whether that's
actually true.

## Entry state

- Branch: `mvp-surfaces/update-07-links`, stacked off
  `origin/mvp-surfaces/update-06-page-builder` (PR #21 tip).
  `origin/…-update-06-page-builder` already carries pt11 (Page Builder
  doc + capture script) + pt12 (update_06 scratchpad).
- Only `hero` was in `MODULE_REGISTRY`; `packages/modules` had no
  `nanoid`, no `@dnd-kit/*`, no `lucide-react` as direct deps.
- Slice E's Inspector mounted `<def.Editor config={def.schema.parse(block.config)}
  onChange={...} />` from whatever module the registry resolved;
  Palette walked the registry once at server-load time;
  `_actions.ts`'s `validateBlockConfig` ran
  `MODULE_REGISTRY[slug].blocks[b].schema.safeParse` before every oRPC
  write. Everything was module-agnostic.

## What changed

### Commit pt1 — deps + package.json subpath

- `packages/modules/package.json` gains `@dnd-kit/core`,
  `@dnd-kit/sortable`, `@dnd-kit/utilities`, `lucide-react`,
  `nanoid`. Versions match `apps/web`'s pins (slice E). `exports`
  map gains a `./links` subpath for symmetry with `./hero`.

### Commit pt2 — `packages/modules/src/links/`

- `manifest.ts`: block-only, v1, `category: 'content'`,
  `capabilities: { blocks: ['link-tree'] }`.
- `blocks/link-tree/schema.ts`: `linkItemSchema` (id, label, url) +
  `linkTreeConfigSchema` (heading, items). No `.default()` /
  `.optional()` / `.url()` / `.uuid()` — mirrors `hero/schema.ts`
  for the symmetric `ZodType<TConfig, ZodTypeDef, TConfig>`
  constraint `BlockDef<TConfig>` needs. `url` is `max(2048)` so the
  500ms debounce doesn't reject partial typing; `id` is `min(1)`
  because nanoid isn't a UUID.
- `blocks/link-tree/Render.tsx`: synchronous server component. Drops
  items with empty label/URL; renders items whose URL fails
  `new URL(...)` as a plain-text `<span>` rather than a broken `<a>`.
  Section carries `data-module="links"` / `data-block="link-tree"`
  like hero.
- `blocks/link-tree/Editor.tsx`: `'use client'`. Scoped
  `<DndContext>` + `<SortableContext>`, PointerSensor with 8px
  activation, `CSS.Translate.toString(transform)` per slice E
  ground rule. `nanoid()` generates new item ids. Uses
  `@modules-fm/ui/components/{button,input,label}` primitives and
  `lucide-react` icons (GripVertical, Plus, Trash2). 20-item cap
  enforced in both the Add button and the schema.
- `blocks/link-tree/index.ts`: `defineBlock<LinkTreeConfig>` with
  `default: { heading: '', items: [] }`.
- `index.ts`: `defineModule({ manifest, blocks: { 'link-tree':
  linkTreeBlock } })`. Quoted key because kebab-case isn't a valid
  JS shorthand.

### Commit pt3 — registry wiring

- `packages/modules/src/registry.ts`: added `import linksModule` +
  `links: linksModule` entry. Single source of truth; every
  downstream consumer (palette, inspector, `_actions`,
  `modules:sync`) picks it up automatically.

### Commit pt4 — `pnpm modules:sync` output

- No file diff. `modules:sync` logged:
  - `› regenerating mount-paths.ts` — `✓ 0 reserved paths` (links
    declares no routes).
  - `› regenerating apps/web/vercel.json` — `✓ 0 cron jobs`.
  - `› upserting 2 modules` — `hero@v1`, `links@v1`.
- `packages/modules/src/mount-paths.ts` and `apps/web/vercel.json`
  byte-identical after the run — no route mount, no cron added by
  `links`. Both drift checks still green.

### Commit pt5 — `modules.mdx` §2 schema correction

- Schema code block rewritten to match what's on disk: no
  `.default()`, no `.optional()`, no `.uuid()`, no `.url()`.
- New **Schema shape constraints** sub-section documents the three
  deviations (symmetric type constraint / nanoid-not-uuid / debounce-
  friendly url validation) so the next agent doesn't re-derive them.
- Editor code block left as-is — it's still an accurate sketch of
  the pattern (manual `translate3d(...)` is equivalent to the
  `CSS.Translate.toString` helper output we actually use).

## Runtime verification (end-to-end, local Supabase + preview)

Worked through the §8 verification list from the plan:

1. `supabase status` — running.
2. `pnpm db:seed` — dev user + demo tenant + hero block.
3. `preview_start web` on port 3000.
4. Login via `/login` → `/dashboard`. `/dashboard/pages` → Home row
   visible.
5. Opened Home builder. Palette BLOCKS tab now shows **two** module
   groups: `Hero` (1 block) and `Links` (1 block).
6. `Links` block initially **disabled** in the palette with "Enable
   Links to use this block" hover — demo tenant only had `hero`
   enabled from seed. Inline **Enable** action flipped it on.
7. Clicked the enabled `Links` block → link-tree added to canvas,
   rendering its empty-state section (no items, no heading).
8. Selected the block → Inspector showed the LinkTree Editor:
   Heading input, empty-state placeholder "No links yet — add one
   below.", Add link button, `0 / 20` counter.
9. Filled heading to "Find me elsewhere". Added 3 items with label +
   URL via programmatic input (Spotify / Bandcamp / Instagram).
   Counter advanced `0 → 3`. Canvas reflected the heading + three
   `<a>` anchors after ~500ms debounce.
10. `curl demo.localhost:3000/` → hero HTML plus link-tree section
    with correct `<h2>` + three `<a>` anchors pointing at the entered
    URLs, all `target="_blank" rel="noopener noreferrer"`.
11. Malformed URL test: changed Spotify's URL to `not-a-url` → canvas
    dropped back to two anchors (Bandcamp, Instagram) and rendered a
    plain-text `<span>` row for Spotify. No broken anchor, no crash.
    Restored the URL.
12. Removal: trashed Bandcamp row → canvas + inspector both dropped
    to 2 items within debounce. `curl` confirmed public tenant URL
    showed only Spotify + Instagram.
13. 20-cap: clicked Add link 17 more times (with short sleeps so
    React state committed between clicks) → button disabled at
    row 20, counter `20 / 20`. Trimmed back to 2.
14. Page outline (PAGE tab in the palette, from slice E pt8) surfaces
    the link-tree with "Find me elsewhere" as its preview — the
    heuristic's priority list picks `heading` ahead of other keys,
    so this worked out of the box.

No console errors. Typecheck 11/11. Both drift checks green.

### Commit pt6 — shadcn Tooltip primitive

- `packages/ui/src/components/tooltip.tsx` — hand-rolled over
  `radix-ui`'s `Tooltip` meta export. Same pattern as the
  `dropdown-menu.tsx` slice E added, because the shadcn CLI still
  trips on our Tailwind v4 + empty `tailwind.config` setup
  (bootstrap/update_17). Primitive is reusable across the
  dashboard, but driven by slice F's need for the LinkTree editor's
  pages-picker button.

### Commit pt7 — `EditorOrpcContext` in `@modules-fm/module-kit`

- `packages/module-kit/src/editor-context.tsx` — `'use client'`
  React context exposing the core `RouterClient<CoreRouter>` via
  `useEditorOrpc()` / `useEditorOrpcOrThrow()`. Inspector wraps the
  Editor mount; Editor pulls tenant-scoped data from the core
  router without per-module client instances.
- Chose a React context over extending `BlockEditorProps` — trivial
  Editors (hero, future content blocks) don't need to thread a prop
  they don't care about.
- New `./editor-context` subpath export. Kept off the barrel since
  nothing else needs it yet.
- `@orpc/server` added as a direct module-kit dep (type-only import
  for `RouterClient`).

### Commit pt8 — `editor` oRPC router

- `packages/orpc/src/routers/editor.ts` — new `editor.*` namespace
  for admin-side helpers driven by artist UI inside block Editors.
  First (and only) procedure: `editor.pages.list`, a lightweight
  `{id, slug, title, status}` shape for dropdown pickers.
- `authedProcedure` (not `tenantProcedure`) — resolves the caller's
  tenant from `tenant_members` inline, same single-tenant
  server-action convention from bootstrap/update_17. The browser
  doesn't need to set `x-tenant-id`, so the Editor can just call
  `client.editor.pages.list()`.
- Registered in `coreRouter` alongside `pages` / `admin` / etc.
- `resolveCallerTenantId` helper inlined here for now; when a
  tenant-switcher lands, lift it (together with the server-action
  `callerForTenant()` copy) into a shared place.

### Commit pt9 — inspector wraps Editor mount

- `apps/web/app/(platform)/dashboard/pages/[pageId]/_components/inspector.tsx` —
  imports `client` from `apps/web/app/orpc.ts` and wraps
  `<def.Editor />` in `<EditorOrpcProvider client={client}>`.
- Relative import path rather than `@/` alias (not configured in
  `apps/web/tsconfig.json`).

### Commit pt10 — LinkTree editor: internal-path picker + tooltip

- `packages/modules/src/links/blocks/link-tree/Editor.tsx` —
  per-row `DropdownMenu` with controlled `open` state, triggered
  by both:
  - typing `/` as the first character of an empty URL input
    (`wasEmpty && nextValue === '/'`), and
  - clicking the Files-icon button to the right of the URL input.
  Selecting a page fills the URL with `/` (home) or `/{slug}`.
- Pages sourced from `editor.pages.list` via `useEditorOrpc()` +
  `useQuery` (`@tanstack/react-query` added as a direct
  `packages/modules` dep). 30s `staleTime` is plenty — pages
  rarely change mid-editor-session.
- **Nested-asChild order matters**: first pass had
  `TooltipTrigger asChild` wrapping `DropdownMenuTrigger asChild`,
  which caused radix's inner-asChild to win prop-forwarding and
  drop the outer trigger's handlers. Rendered button ended up with
  `data-slot="tooltip-trigger"` only, no
  `data-slot="dropdown-menu-trigger"`, and clicks silently failed
  to open the dropdown. Fix: flip to `DropdownMenuTrigger asChild`
  outer, `TooltipTrigger asChild` inner. Button gets both data-slots.
- Tooltip copy: "Link to one of your pages", side="left" so it
  doesn't clip against the inspector's right edge.
- Dropdown rows show `{title}` + `{/slug or /}` + status pill
  (Live/Draft). Inline status pill rather than the `PageStatusPill`
  export from `apps/web` (wrong dep direction).
- `Render.tsx` `safeHref` → `resolveHref` returning a tagged union:
  `{kind: 'internal', href}` for paths starting with `/`,
  `{kind: 'external', href}` for things `new URL(...)` parses,
  `null` otherwise. Internal anchors drop `target="_blank"` +
  `rel="noopener"` so navigation feels native-to-the-site.

### Runtime verification for pt6–pt10 (end-to-end)

1. Created an "About" page via `/dashboard/pages` → `2d8d8c29-...`
   slug `about`, status draft.
2. Back in the Home builder, selected the link-tree block.
3. Pages-picker button had `data-slot="dropdown-menu-trigger"` +
   `data-slot="tooltip-trigger"` on the same element (post-fix).
4. Programmatic `pointerdown` on the picker button opened the
   dropdown with `YOUR PAGES` label + two rows:
   `Home / Live` and `about /about Draft`.
5. Selecting `/about` filled the URL input with `/about` in the
   active row.
6. Clearing URL and retyping `/` alone auto-opened the dropdown.
7. Completed a row with `About me` / `/about` + added a second row
   with `Spotify` / `https://open.spotify.com/artist/demo`.
8. Canvas rendered:
   - `<a href="/about">About me</a>` (no target, no rel)
   - `<a href="https://…" target="_blank" rel="noopener noreferrer">Spotify</a>`
9. `curl demo.localhost:3000/` returned both anchors with the
   expected attributes.
10. Hovering the pages-picker button showed the tooltip with text
    "Link to one of your pages".
11. No console errors throughout.

## Decisions made (as executed)

1. **Schema mirrors hero, not modules.mdx §2.** Hero's symmetric-type
   + no-`.default()` pattern is load-bearing for `BlockDef<TConfig>`
   inference. Doc updated to match the code, not vice versa.
2. **`url` validated as `max(2048)`**, not `z.string().url()`. The
   builder's 500ms debounced save would reject half-typed URLs
   otherwise. `Render.tsx` handles malformed URLs by rendering a
   plain-text row — validation shifts from schema to rendering,
   where it can degrade gracefully.
3. **`id` validated as `min(1)`**, not `z.string().uuid()`. nanoid
   generates 21-char base-64-ish strings. Ids only serve as drag-
   reorder keys inside a single config — no cross-block or cross-
   tenant scoping, so the exact format is irrelevant.
4. **Explicit `@dnd-kit/*` deps in `packages/modules`**, not
   transitive from `apps/web`. Makes the module's dep closure self-
   describing (matches how `@modules-fm/ui` is declared by its
   consumers). No version drift risk — all three pins match
   `apps/web`'s.
5. **`lucide-react` as a direct dep of `packages/modules`** too —
   discovered during typecheck. `@modules-fm/ui` declares it but
   downstream consumers still need their own declaration for
   TypeScript's module resolution.
6. **Editor uses shadcn primitives** (`Button`, `Input`, `Label`)
   rather than raw HTML + Tailwind like hero's Editor does. Hero's
   Editor comment anticipates this migration; the real builder is
   live now and the palette / inspector are built on shadcn, so
   matching is the natural choice.
7. **Scoped `<DndContext>` inside the Editor** rather than reusing
   the canvas's. @dnd-kit wants independent contexts for independent
   sortable lists; slice E already proved this pattern with the
   page-outline's separate context in pt8.
8. **Render's malformed-URL fallback** (plain-text `<span>`) instead
   of a broken anchor. Keeps the server-rendered public output safe
   regardless of what the Editor happens to persist mid-typing.
9. **Block-level 20-item cap enforced in both the schema and the
   Add button.** Schema cap is the safety net; Add-button disabled
   state is the affordance. Either alone would be a bug: schema-only
   would let the button look clickable past the cap; button-only
   would let a malformed `createBlock` call bypass the limit.

## Additional decisions from pt6–pt10 (as executed)

1. **EditorOrpcProvider, not a prop on `BlockEditorProps`.** Prop-drill
   would force every Editor — even trivial ones — to thread or opt out.
   Context scales: Editors that don't need the client (hero, future
   content blocks) never touch it.
2. **`editor.pages.list`, not `pages.list`.** Browser-side calls can't
   easily set `x-tenant-id`. An editor-namespaced procedure that
   resolves tenant from `tenant_members` inline (same as server
   actions) keeps the Editor self-contained and makes the
   editor-focused-surfaces convention explicit.
3. **Tooltip + DropdownMenu nesting order**: DropdownMenuTrigger OUTER,
   TooltipTrigger INNER — radix's nested asChild only forwards the
   innermost trigger's handlers if the outer wraps it, not the other
   way around. The rendered `data-slot` attributes are the quickest
   verification.
4. **Render accepts internal paths** via a tagged union
   (`{kind: 'internal', href}` vs `{kind: 'external', href}`) rather
   than widening the original `safeHref` return signature. Keeps the
   same-tab-vs-new-tab decision at the render layer where it belongs,
   and leaves room for a future third kind (e.g. anchor-in-page `#`
   targets) without reshaping the function.
5. **30-second `staleTime` on the pages query.** The artist rarely
   creates new pages mid-editor-session; a stale cache during a short
   visit is better than refetching on every block click.

## Open questions / blockers

- **Drag-reorder integration test.** The verification exercised
  add/remove/fill paths but didn't programmatically trigger a drag
  (dnd-kit's PointerSensor is hard to simulate via `preview_eval`
  without true pointer events). The `handleDragEnd` → `arrayMove` →
  `patch({ items })` path is identical to the verified remove path
  structurally, so the confidence level is high, but a human should
  manually drag once in PR review.
- **Draft/publish gap (inherited).** Still deferred — same open item
  as slice E. Link-tree doesn't make it worse: edits to a published
  link-tree persist live immediately, same caveat as hero.
- **Async-Render blocks can't preview in the builder canvas
  (inherited).** Link-tree is synchronous — doesn't pressure this.

## State

complete — slice F landed, verified end-to-end, typecheck green,
drift checks green.

## For the next session

Slice F is done. Natural next targets:

- **Slice G — `shows` module (full-feature).** Adds two blocks
  (`upcoming-shows`, `featured-show`), `/shows` + `/shows/[slug]`
  routes, a `m_shows_shows` table, an oRPC artist + public router,
  per-tenant settings (timezone / showPastShows), dashboard
  Manager + Settings. First module to exercise every seam except
  webhooks/cron. `featured-show`'s editor reuses the array-config
  pattern slice F just established — though with a single-value
  dropdown rather than a stack, so the drag-reorder bit isn't
  carried over.
- **Draft/publish slice** (the parked slice E follow-up). Schema
  change + seam-swap; paired `page_block_drafts` table is the
  recommended option per `page-builder.mdx` §5. Also lands the
  preview route at `/dashboard/pages/[pageId]/preview` sketched in
  §6.
- **Slice H — theme editor**, still independent.

Pre-flight: `supabase status`, `pnpm typecheck` (11/11), `pnpm
modules:check-mount-paths` / `check-vercel-json`, `pnpm db:seed`.
If the PR stack has collapsed since (#18 → #21 all merging), branch
off main instead of PR #21's tip.
