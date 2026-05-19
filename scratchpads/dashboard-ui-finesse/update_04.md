# dashboard-ui-finesse · update_04 — modules physics variant

Branch: `dashboard-ui-finesse-modules-physics`, stacked off
`dashboard-ui-finesse-nav-modes` (PR #84). Stays separate so the
Skiper52/53/48 implementation from update_03 remains reachable on
PR #84 and can be diff'd / A-B'd against this variant.

## Why a separate branch?

The user wants both gallery treatments testable side-by-side. The
Skiper variants on PR #84 keep the previewImage / picsum imagery
story; this branch swaps desktop+tablet for a Three.js-driven
physics grid + Power Hub dock, while preserving the Skiper48
mobile carousel as a switchable option.

## Decision summary (locked from this thread)

- **Scope.** Replace the *desktop and tablet* gallery with a single
  responsive physics grid (4 cols → 3 → 2). Mobile keeps the existing
  Skiper48 carousel — user wants the swipe path preserved as a
  switchable option.
- **State model.** Render every catalog state on the grid. Non-`active`
  cards (deprecated / sync-pending) are visible but ungrabbable, with
  a status chip explaining why. Today's `hidden` filter on
  un-enabled modules stays.
- **Primary action = Manage.** Active card click → navigate to
  `/dashboard/modules/<slug>`. Active card hover overlay shows
  `MANAGE →` (neutral, not danger). Dock slot click also navigates
  to manage. Disable lives on the manage page only — out of scope
  for this PR; a follow-up will add the disable affordance there if
  it isn't already present.
- **Three.js.** Lazy-loaded via `next/dynamic({ ssr: false })` so the
  ~200 KB gzipped Three runtime only ships to artists who hit
  `/dashboard/modules`. Other dashboard surfaces stay slim.

## Open questions deferred (not blocking)

- Whether disable should also be doable from the dock as a
  long-press / right-click. For now, dock click = navigate, no
  disable. Revisit if usage data shows artists trying to disable
  from the dock.
- Whether the cable physics should run at full 60 fps in the
  background tab. RAF will throttle automatically; not pursued.

## File-level steps

1. `apps/web/package.json` — add `three` + `@types/three`.
2. New folder `_components/modules-physics/`:
   - `index.tsx` — dispatcher: mobile uses existing
     `ModulesCarousel`, `tablet`/`desktop` use the new physics
     grid. SSR seed via UA hint, same pattern as
     `modules-display.tsx`.
   - `physics-grid.tsx` — client component: grid + Power Hub dock +
     drag-source. Hosts the cable lazy import, drag pointer wiring,
     snap detection, server-action call (`enableModule` on drop).
   - `cable-canvas.tsx` — Three.js renderer. Verlet rope physics
     ported from the prototype, adapted to React lifecycle (single
     `<canvas>` mounted under the page, scene state held in refs,
     subscribes to a small event bus exposed by `physics-grid`).
     Imported via `next/dynamic({ ssr: false })`.
   - `module-icon.tsx` — module icon SVG. Picks an icon family by
     `manifest.category` with a slug-keyed gradient fallback.
3. `modules/page.tsx` — swap import from `./_components/modules-display`
   to `./_components/modules-physics`. Same `rows` + UA-seeded
   `initial` props.
4. No changes to `_actions.ts`. Grid calls `enableModule` on drop.
5. No new manifest fields. The physics grid does not use
   `previewImage` (kept for the Skiper variants on the parent
   branch).

## Test plan

- Drag from Power Hub onto an inactive module → cable connects,
  card flips active, dock slot appears, server action persists
  (refresh keeps it active).
- Refresh → active modules render with persistent cables on first
  paint (canvas mounts, replays the cable list).
- Click active card → navigate to `/dashboard/modules/<slug>`.
- Click dock slot → navigate to manage.
- Resize browser between desktop / tablet / mobile breakpoints —
  cables follow layout via the rAF reposition loop; mobile
  renders Skiper48 instead of physics.
- Network panel: confirm Three.js chunk only loads on
  `/dashboard/modules`, not on `/dashboard` or `/dashboard/settings`.

## State

`pending` — implementation begins now.
