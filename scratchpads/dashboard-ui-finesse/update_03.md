# update_03 — Slice B: modules page redesign

Implementation plan for the second slice of `dashboard-ui-finesse`.
Surface map and decisions live in `update_01.md`. This doc is the
implementation-time runbook.

## Goal

Replace `/dashboard/modules`'s plain `<ul>` of bordered rows with a
breakpoint-aware gallery treatment that matches the page's
importance ("modules first" platform):

- **Desktop (≥ md)** — Skiper52 horizontal expand-on-hover gallery.
- **Tablet (sm–md)** — Skiper53 vertical companion.
- **Mobile (< sm)** — Skiper48 swipeable carousel.

Each card overlays the existing enable/disable/manage actions so the
behavioural surface matches today's row-based UI.

Out of scope:
- Any change to the module registry, `tenantModules.list/catalog`,
  or the enable/disable server actions. The redesign is a pure
  presentation layer swap.
- A backend hook for "did this tenant install module X via this
  surface" — the Slice B redesign reuses the existing actions.

## Branch / PR shape

> **Deviation from the original Slice plan.** Slice B was originally
> scoped as its own stacked PR (`dashboard-ui-finesse-modules-redesign`).
> The user opted to land Slice B on the **same branch** as Slice A
> (`dashboard-ui-finesse-nav-modes` → PR #84) so Slice A adjustments
> and Slice B can be reviewed together without context-switching.
>
> If Slice A needs reshaping during review, Slice B's commits will
> need a corresponding rebase. No mid-flight branch cut.

## Decisions locked

- **Q3 — preview imagery**: optional `previewImage?: string` on
  `Manifest`. Modules without one fall back to a deterministic
  picsum.photos URL keyed by slug
  (`https://picsum.photos/seed/<slug>/<w>/<h>`). Real assets accrete
  per-module by setting `previewImage` to a `/modules/<slug>.png`
  served from `apps/web/public`.
- **Q5 — hero asset**: ship Slice B with the picsum fallback;
  curated PNGs follow per-module without a code change.
  `previewImage` is a one-line addition to any manifest.
- Manifest field type: optional `string` so existing manifests pass
  the `as const satisfies Manifest` check unchanged.

## Prereqs

- Slice A's chrome dispatcher and dock are already on this branch
  (commits `cb3d071` + `907e021`); no chrome work in Slice B.
- `apps/web/components.json` already lists `@skiper-ui` as a
  registry. The `apps/web` `framer-motion` dep is already present.
- `swiper` is **not** in `apps/web/package.json`. Skiper48 needs it;
  add directly to `apps/web/package.json`, **not** `packages/ui`.

## Implementation steps (in order)

### 1. Manifest field + preview-image helper

Files:

- `packages/module-kit/src/types.ts` — add `previewImage?: string`
  to `Manifest`, sibling of `iconUrl?: string`. Document the
  picsum fallback behaviour.
- `apps/web/app/(platform)/dashboard/(shell)/modules/_components/preview-image.ts`
  — tiny helper `previewImageFor(slug, manifest, { w, h })` that
  returns the manifest's `previewImage` if set, else
  `https://picsum.photos/seed/${slug}/${w}/${h}`. Stable per slug
  so reloads don't shuffle imagery.

No manifest changes — `hero` and `shows` stay as they are; both
rely on the picsum fallback for now.

### 2. Skiper components install (one batch)

For each registry component, follow the manual-install routine
(canonical reference: `scratchpads/marketing-landing/update_02.md`):

1. `npx shadcn add @skiper-ui/skiper52 -c apps/web`
2. `npx shadcn add @skiper-ui/skiper53 -c apps/web`
3. `npx shadcn add @skiper-ui/skiper48 -c apps/web`

Each will write into `packages/ui/src/components/ui/skiper-ui/`.
Move each file into
`apps/web/app/(platform)/dashboard/(shell)/modules/_components/`,
revert any `packages/ui/package.json` + `pnpm-lock.yaml` deltas
the CLI introduces.

`framer-motion` is already in `apps/web` deps; nothing to add for
Skiper52/53. **For Skiper48**, manually add `swiper` to
`apps/web/package.json` (latest stable) and run `pnpm install`.

### 3. Card data adapter

`apps/web/app/(platform)/dashboard/(shell)/modules/_components/card-data.ts`
— pure transform from `Row` (the page's existing `{ slug, manifest,
enabled, catalogStatus }` shape) to the props each Skiper component
expects:

- Skiper52/53 expect `{ id, title, src, alt, code? }[]` (typically).
  Map `code?` to a short status pill string (e.g. "Enabled", "v1")
  if useful.
- Skiper48 expects `{ src; alt }[]`.

Encapsulating the transform once means the dispatcher passes
`rows` and the wrapper components don't each re-derive the shape.

### 4. Card-action overlay

`_components/module-card-actions.tsx` — small client component that
takes a `Row` and renders the appropriate action (Enable / Disable +
Manage / Unavailable pill). Reuses `disableModule` /
`enableModule` server actions from `_actions.ts` exactly as the
current page does.

Position: top-right of each card with `backdrop-blur` so it reads
on any underlying image. For the carousel variant the actions
render in a fixed footer below the swiper viewport (per update_01
B6 — actions caught by swipe gesture otherwise).

### 5. Per-variant wrappers

Three small wrappers, each consuming `Row[]`:

- `_components/modules-expand-horizontal.tsx` — wraps Skiper52,
  overlays `<ModuleCardActions>` per cell.
- `_components/modules-expand-vertical.tsx` — wraps Skiper53,
  same overlay.
- `_components/modules-carousel.tsx` — wraps Skiper48, renders
  `<ModuleCardActions>` in the fixed footer below the swiper.

If the Skiper components don't expose a slot for overlays, wrap
each card in a relative div and render the actions absolutely.
The card images should be `object-cover` and fill the
Skiper-defined cell so the overlay sits cleanly.

### 6. Breakpoint dispatcher

`_components/modules-display.tsx`:

- Server component reads the User-Agent hint via `userAgent()` from
  `next/headers` to seed the initial variant (`mobile` if mobile UA,
  `desktop` otherwise — tablet detection is unreliable from UA, so
  default to desktop and let the client narrow on mount).
- Renders a small client wrapper `<BreakpointSwitcher>` that uses
  `window.matchMedia` (`(max-width: 767px)` for mobile,
  `(min-width: 768px) and (max-width: 1023px)` for tablet,
  `(min-width: 1024px)` for desktop) to pick the correct wrapper
  on mount and on resize.
- Pass `rows` once; the switcher swaps which wrapper component
  receives them based on the current breakpoint.

Avoid the hydration-flash trap by accepting that the SSR-rendered
variant might briefly render before the client-side
`matchMedia` corrects. The fallback is the desktop variant which
still works at any width (it's just visually denser than ideal).

### 7. Wire the page

`apps/web/app/(platform)/dashboard/(shell)/modules/page.tsx`:

- Strip the inline `<ul>`.
- Keep the empty-tenant fallback and the `rows` derivation.
- Render `<ModulesDisplay rows={rows} />` instead.
- Header copy stays.

The page stays a server component; the dispatcher hydrates the
client switcher.

## Verification

Local:

- `pnpm typecheck` from repo root.
- `pnpm dev` from `apps/web`.
- Visit `/dashboard/modules` at desktop width — expect Skiper52
  horizontal expand-on-hover; per-card actions visible top-right.
- Resize to tablet (~900px) — expect Skiper53 vertical layout.
- Resize to mobile (~600px) — expect Skiper48 swipe carousel
  with actions below.
- Click Enable / Disable on a card → server action runs, page
  revalidates, card state flips.
- Click Manage on an enabled card → navigates to
  `/dashboard/modules/<slug>`.

If the dev sandbox can't host Supabase, log to
`scratchpads/dashboard-ui-finesse/verification-outstanding.md`.

## Test plan additions for PR #84

(Append to the existing PR description once Slice B lands.)

- [ ] Modules page renders Skiper52 on desktop, Skiper53 on tablet,
      Skiper48 on mobile.
- [ ] Each card surfaces the correct action per `enabled` /
      `catalogStatus` state.
- [ ] picsum fallback fires for modules without `previewImage`.
- [ ] Setting `previewImage: '/modules/foo.png'` on a manifest
      uses the curated asset instead.
- [ ] No regression in enable/disable behaviour — actions hit the
      same `enableModule` / `disableModule` server actions.
- [ ] `Manage` link still navigates to `/dashboard/modules/<slug>`.

## Open follow-ups (post-merge)

- Curated `previewImage` PNGs per shipped module. One-line manifest
  edits, no code change.
- If the Skiper components prove visually noisy alongside the
  per-card actions, revisit the overlay positioning or swap the
  desktop variant for a denser grid.

## State

`pending` — implementation begins now on
`dashboard-ui-finesse-nav-modes`.
