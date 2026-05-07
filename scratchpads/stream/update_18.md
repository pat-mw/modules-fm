# update_18 — slice H polish: editor drawers, share-link UX, drag-reorder

## Goal

Land the deferred slice-H surface area on top of PR #90 — full
album/track editor drawers, mobile-aware share-link create/revoke
UX, tenant-host URL synthesis, drag-reorder for albums + tracks.
Verify end-to-end on desktop + mobile breakpoints via Playwright.

Branch: `stream/e5-mobile-ui-1` (worktree-suffixed; PR #90). Added
commits, no new branch — all chunks tightly coupled to the same seam
per `feedback_stacked_prs.md`.

## What changed

### New files

- `packages/modules/src/stream/dashboard/AlbumEditorDialog.tsx` —
  full album create/edit drawer. Uses `<DialogDrawer drawerDesktop>`
  so the form scrolls inside a 92dvh-capped pane on every viewport.
  Title auto-derives slug until manually edited (`slugTouched`
  latch). Wired to `streamRouter.albumCreate` / `albumUpdate`,
  invalidates both `ALBUMS_KEY` and `TRACKS_KEY` (titles surface
  in the tracks list). Cover via `<AssetPicker>`. Visibility radio.
- `packages/modules/src/stream/dashboard/TrackEditorDialog.tsx` —
  full track create/edit drawer. Wired to
  `streamRouter.trackCreate` / `trackUpdate`. Audio uploaded via
  `<AudioAssetPicker>` from `@modules-fm/ui/audio` — duration probe
  flows from picker to row. Album selector with "Single (no album)"
  option, optional cover override. Optional `defaultAlbumId` prop
  preselects the album when the dialog launches from inside an
  album group.

### Manager.tsx — full rewrite

- Three tabs (Albums / Tracks / Share links).
- **Albums tab**: SortableList with drag handle, per-row visibility
  toggle (now type-safe — see DTO update below), edit button → opens
  `<AlbumEditorDialog mode="edit">`, delete button → AlertDialog
  confirm → `albumRemove`, "+ New album" → `<AlbumEditorDialog
  mode="create">`. Optimistic reorder via local state, reverts on
  mutation error.
- **Tracks tab**: groups tracks by album with a "Singles" virtual
  group; each group is its own SortableList. Per-group "+ Add to
  album" preselects the group's album in the create drawer.
- **Share links**: kept the list; converted the inline
  `window.confirm()` revoke to an `<AlertDialog>` confirm.
  `<CreateShareLinkDialog>` converted from `<Dialog>` to
  `<DialogDrawer>` with proper `<DialogDrawerFooter>`.
- **Tenant-host URL synthesis**: `tenants.get()` query at the top;
  `useMemo` builds `tenantHostUrl` via `getTenantPublicUrl(...)`
  for production hosts, or detects dev-tunnel mode
  (`*.ts.net`/`*.trycloudflare.com`/`*.ngrok*`) on
  `window.location.host` and substitutes `<tunnel-origin>/?_tenant=<slug>`
  so the copy-able URL works end-to-end from a phone.
- **Drag-reorder lives outside drawers** — confirmed in the
  Playwright runs.

### Backend additions

- `streamRouter.albumsReorder({ ids })` — single-transaction
  position rewrite. Mirrors `showsRouter.reorder`. Busts
  `tenant:{id}:stream` tag.
- `streamRouter.tracksReorder({ albumId, ids })` — same shape, plus
  optional `albumId` so we can bust the per-album cache tag too
  (`tenant:{id}:stream:album:{albumId}`).

### Tenant package — `getTenantPublicUrl`

- `packages/tenant/src/host.ts` exports
  `getTenantPublicUrl({ slug, primaryDomain }, rootDomain)` —
  edge-safe, no env reads, returns `https://<primaryDomain>` or
  `https://<slug>.<rootDomain>`. Re-exported from
  `@modules-fm/tenant` root.

### DTO extension — visibility surfaces in catalog reads

The dashboard's per-row visibility toggle was reading
`'public'` always (the field wasn't on the DTO; the cast just
silently fell through to the default). To fix:

- `packages/modules/src/stream/server/types.ts` — `AlbumRow` +
  `TrackRow` gain `visibility: 'public' | 'private'`,
  `coverAssetId: string | null`. `TrackRow` also gains
  `audioAssetId: string | null` so the editor can pre-select
  the existing audio.
- `packages/modules/src/stream/server/queries.ts` — `toAlbumRow`
  and the `buildTrackRows` / `loadAllTracks` paths populate the
  new fields.
- `packages/modules/src/stream/server/share-links.ts` —
  `resolveTrackShare` populates the new fields too.

Public-tier reads always return `visibility = 'public'` because
`visibilityCond('public')` filters the SQL — so adding the field
to the DTO doesn't leak private-row metadata to public callers.

### Stale-file cleanup

- Deleted `packages/modules/src/stream/dashboard/{AlbumEditor,AlbumsTab,TracksTab}.tsx`
  — slice E.5 mocks that were never wired into the active
  Manager.tsx. Kept Settings.tsx untouched (still wired; its
  enum is stale but out of scope per the prompt).
- Deleted `packages/modules/src/stream/server/mock-data.ts` —
  unused after slice F's queries swap; would have broken
  typecheck after the AlbumRow/TrackRow extension.

## Decisions made

- **Editor drawers as separate files** (not inline in Manager.tsx)
  — manager already at 700+ lines with the new sortables, AlertDialogs,
  share-link dialog. Splitting the editors keeps the manager scannable
  and matches the prompt's `<AlbumEditorDialog>` / `<TrackEditorDialog>`
  naming.
- **`drawerDesktop` on the editors** — both forms are tall enough
  that a centered dialog overflows a laptop viewport.
  `drawerDesktop` forces the Vaul drawer at every breakpoint, caps at
  92dvh, scrolls internally. Same call as `shows` Manager.
- **Drag-reorder OUTSIDE drawers** — both AlbumsList and TracksList
  use `<SortableList>` in the *tab body*, never inside an editor.
  Avoided the documented vaul/dnd-kit gesture collision.
- **Tunnel mode detection inside Manager.tsx, not in the helper** —
  `getTenantPublicUrl` stays a pure host helper (canonical URL only).
  Manager checks `window.location.host` for tunnel suffixes and
  swaps. Production callers never hit the tunnel branch.
- **Visibility on the DTO**: opted to extend the public DTO (with
  always-`'public'` for public-tier callers) rather than carve a
  separate `AdminAlbumRow`/`AdminTrackRow` shape. Extending one DTO
  is less typesystem churn and the public-tier filter already
  upholds the "no private rows leak" invariant.

## Verification

- **`pnpm -w typecheck` — 13/13 green**.
- **Playwright flow tests** at desktop (1280×800) + mobile
  (390×844). All passed:
  - `/dashboard/modules/stream` renders the three tabs.
  - "+ New album" opens the editor drawer; title auto-derives slug;
    save creates the row; new row appears in the list.
  - "Edit" prefills the drawer with the existing values.
  - "Tracks" tab → "+ New track" opens the editor with
    `<AudioAssetPicker>` + album select visible.
  - Per-track "Share" opens the `<DialogDrawer>` create flow;
    the URL field populates after Create link.
  - "Share links" tab lists the link; "Revoke" opens the
    `<AlertDialog>` confirm; confirming revokes the link.
- Screenshots under `/tmp/stream-update-18/`.
- Smoke checks via curl on `http://demo.localhost:3010` —
  catalog `/music` and an active share link both 200.

## Outstanding / known limitations

- **iOS Safari real-device range-seek (slice F sign-off gate)** —
  not done this session; needs an iPhone on the tailnet. Punted
  to next live-testing session.
- **Settings.tsx still uses the stale `'draft' | 'unlisted' | 'public'`
  enum** — the new model is `'public' | 'private'`. The Settings
  panel toast-mocks save (`toast.info('Settings saved (mocked)')`).
  Out of scope for this session per the prompt's priority list (#5
  "lighter polish if time"). Lifted to next session.
- **Dev-mode 404s on `/api/orpc/displayName/{toString,valueOf}`** —
  a known artifact: something (likely React DevTools or React
  Query's mutationFn inspection) reads `.displayName` on the
  oRPC proxy, which spawns an HTTP call. The 404s are non-blocking
  and disappear in production. Not introduced by this session;
  pre-existing behaviour of the orpc proxy + Next dev overlay.
- **Password-gated share links + expiry pickers** — backend
  already supports `expiresAt`; UI just needs the date picker
  binding. Password requires a hash column migration. Both are
  optional polish items punted from this session.

## State

complete

## For the next session

1. **Real-iPhone range-seek test** for slice F sign-off — open a
   share link on iPhone Safari via the tunnel, scrub aggressively,
   watch desktop devtools remote inspector for 416/stalls.
2. **Settings.tsx rewrite** — port the `defaultVisibility` field to
   the new `'public' | 'private'` enum, wire to
   `streamRouter.updateSettings` instead of the toast mock. The
   procedure already exists; it's a UI swap.
3. **Share-link expiry picker** — add a `<DatetimePicker>` input
   to `<CreateShareLinkDialog>`. Backend takes
   `expiresAt: ISO datetime` already.
4. **Drag-reorder optimistic UX**: I left the optimistic order
   simple (clear when a fresh fetch lands). If reorder feels janky
   on slow networks, hoist a separate "pending" state per row.

Pre-flight for the next session is unchanged (Docker DB, tailscale
serve mappings, env vars). The branch is still
`stream/e5-mobile-ui-1` (PR #90) — keep adding commits.
