# update_02 — Slice A: dashboard shell

## Goal

Replace the placeholder `/dashboard` page with real shell chrome — a
persistent sidebar nav plus empty-state pages for every top-level artist
surface the kickoff calls out. Pure UI shell, no new oRPC procedures.
After this slice, every subsequent slice (B–H) has a mount point in the
sidebar and the dashboard stops looking like a stub.

## Entry state

- Branch: `mvp-surfaces/update-02-dashboard-shell`, stacked on
  `mvp-surfaces/update-01-workstream-kickoff` (parent not yet merged,
  commit 5c5096f).
- Pre-flight: `supabase status` running, `pnpm typecheck` 11/11 green,
  `pnpm db:seed` produces dev user + `demo` tenant + hero block.
- Today `/dashboard` is a single page showing the signed-in email and a
  sign-out button. `/dashboard/domains` already exists from bootstrap
  (Vercel Platforms blocks). Nothing else under `/dashboard/*`.
- `packages/ui` primitives present: `button`, `card`, `dialog`, `form`,
  `input`, `label`, `table`, `textarea`. `lucide-react` available.

## Plan

### Shape

- `layout.tsx` loads the user's primary tenant once (via
  `tenants.listMine`, matching the single-tenant convention from
  update_17) and renders a two-column shell:
  - Left sidebar (`w-60`): brand mark, tenant name + "View site" link,
    primary nav, user email + sign-out in footer.
  - Right pane: `<main>` with the page's own content.
- If `listMine` returns empty (rare — only if somebody bypassed seed),
  render a "no tenant" empty state inside the shell rather than 404ing.
  Link to `pnpm db:seed` docs inline.

### Navigation

Sidebar items in order, all under `/dashboard`:

| Label    | Href                   | Icon (lucide)     | Status after this slice              |
|----------|------------------------|-------------------|--------------------------------------|
| Overview | `/dashboard`           | `LayoutDashboard` | New — replaces placeholder           |
| Pages    | `/dashboard/pages`     | `FileText`        | New empty-state, slice E wires it    |
| Modules  | `/dashboard/modules`   | `Blocks`          | New empty-state, slice B wires it    |
| Domains  | `/dashboard/domains`   | `Globe`           | Already live (bootstrap update_17)   |
| Theme    | `/dashboard/theme`     | `Palette`         | New empty-state, slice H wires it    |
| Settings | `/dashboard/settings`  | `Settings`        | New empty-state, later slice         |

Active-link highlighting uses `usePathname()` in a tiny client
component; everything else stays server-rendered.

### Files to add

- `apps/web/app/(platform)/dashboard/_components/sidebar.tsx`
  — server component. Takes `{ tenant, userEmail }` props. Composes
  `SidebarNav`, `ViewSiteLink`, and a sign-out form (server action
  inline — `'use server'`, pattern matches current page.tsx).
- `apps/web/app/(platform)/dashboard/_components/sidebar-nav.tsx`
  — client component. Renders the nav list, reads `usePathname()` to
  highlight the active row.
- `apps/web/app/(platform)/dashboard/_components/empty-state.tsx`
  — small reusable empty-state card (icon + title + body + optional
  footer). Used by the four new pages and the no-tenant fallback.
- `apps/web/app/(platform)/dashboard/pages/page.tsx` — empty state,
  "No custom pages yet". Mentions the seeded `home` page so artists
  don't think their site is broken.
- `apps/web/app/(platform)/dashboard/modules/page.tsx` — empty state,
  points forward: "Enable modules to add blocks to your pages."
- `apps/web/app/(platform)/dashboard/theme/page.tsx` — empty state,
  "Theme editor coming soon".
- `apps/web/app/(platform)/dashboard/settings/page.tsx` — empty state
  showing tenant name/slug + user email as a read-only summary. No
  writes yet.

### Files to modify

- `apps/web/app/(platform)/dashboard/layout.tsx` — call `listMine`
  after `requireSession`, render sidebar + main scaffold. The
  `tenantProcedure`-gated pages still set `x-tenant-id` themselves
  (matching `domains/page.tsx`); the layout's job is chrome only.
- `apps/web/app/(platform)/dashboard/page.tsx` — trim to a real
  "Overview" page: welcome copy, tenant summary, "View site" card,
  quick links to the other surfaces. Sign-out moves to the sidebar.
- `apps/web/app/(platform)/dashboard/domains/page.tsx` — drop its
  bespoke `max-w-3xl py-12` container since the layout now provides
  page padding. Keep the local `listMine + x-tenant-id` call because
  the page needs the scoped caller for `domains.list`.

### No changes needed

- `packages/ui` — all primitives we need (Button) exist. Sidebar chrome
  is hand-rolled Tailwind + lucide icons; no new shadcn blocks.
  (Ground rule: shadcn CLI trips on our Tailwind-v4 components.json —
  but we don't need to run it here.)
- `apps/web/next.config.ts` — no new workspace packages consumed.
- oRPC procedures — slice A is pure UI shell. `tenants.listMine` and
  the existing sign-out action already exist.

### "View site" link

Format: `http://{tenant.slug}.localhost:3000` in dev,
`https://{tenant.primaryDomain ?? tenant.slug + '.modules.fm'}` in prod.
Detect via `NEXT_PUBLIC_APP_URL`. Opens in a new tab. Gives an easy way
to flip between builder and rendered site during development.

## Verification

1. `pnpm typecheck` — still 11/11.
2. `pnpm dev`, sign in at `http://localhost:3000/login` with seeded
   user, land on `/dashboard`. Expect the new sidebar + overview page.
3. Click each nav entry — every route renders its empty state without
   errors. Active link highlights correctly.
4. `/dashboard/domains` still renders the domains table (regression
   check for the layout refactor).
5. "View site" opens `http://demo.localhost:3000` and shows the seeded
   hero block.
6. Sign-out from the sidebar footer returns to `/` as before.

Use `preview_start` + `preview_snapshot` / `preview_screenshot` for the
verification pass before committing.

## Decisions made

- **Sidebar in the layout, not per-page chrome.** Every dashboard
  surface gets the same nav without re-declaring it. The few places
  with tenant-scoped callers (domains today, modules/pages tomorrow)
  still set `x-tenant-id` locally — the layout only loads tenant for
  display, not for RPC scoping.
- **Single-tenant without a switcher UI.** Matches the update_17
  server-action convention: `tenants.listMine[0]` for display; when a
  switcher lands, swap one helper. No new convention invented.
- **Sign-out moves to the sidebar footer.** Standard SaaS placement,
  frees the overview page from chrome concerns, still one click.
- **Hand-rolled sidebar vs. shadcn `sidebar`.** Skip the shadcn
  primitive for now — the CLI-vs-Tailwind-v4 friction (kickoff ground
  rule) isn't worth it for something a handful of flex containers
  covers. Revisit if the nav grows collapsible/multi-section.
- **Empty-state component up front.** Four pages share the same shape;
  one local component keeps them consistent and trivial to delete
  later when the real UI lands.

## Open questions / blockers

None. If the user later wants a dark-mode toggle or a mobile hamburger,
those are follow-ups.

## What changed

- `apps/web/app/(platform)/dashboard/layout.tsx` — now loads the
  primary tenant via `tenants.listMine` and renders the shell (sidebar
  + `<main>`) around every dashboard child.
- `apps/web/app/(platform)/dashboard/_components/sidebar.tsx` — new
  server component: brand mark + tenant name + "View site" link + nav
  + user email + sign-out form (inline server action).
- `apps/web/app/(platform)/dashboard/_components/sidebar-nav.tsx` —
  new client component, `usePathname()`-driven active-link styling,
  exact match on `/dashboard` so Overview doesn't light up on child
  routes.
- `apps/web/app/(platform)/dashboard/_components/empty-state.tsx` —
  small reusable placeholder card for the four stubbed surfaces.
- `apps/web/app/(platform)/dashboard/page.tsx` — rewritten as an
  Overview page: tenant summary line + quick-link cards into every
  other surface. Sign-out moved to the sidebar.
- `apps/web/app/(platform)/dashboard/pages/page.tsx` — new empty state.
- `apps/web/app/(platform)/dashboard/modules/page.tsx` — new empty state.
- `apps/web/app/(platform)/dashboard/theme/page.tsx` — new empty state.
- `apps/web/app/(platform)/dashboard/settings/page.tsx` — new
  read-only summary of account + tenant (email, slug, role, primary
  domain).
- `apps/web/app/(platform)/dashboard/domains/page.tsx` — swapped its
  bespoke `<main className="max-w-3xl py-12">` wrapper for the same
  `<div className="max-w-4xl py-10">` the other pages use, so layout
  padding is consistent.

## Decisions made

(Carried over from the plan, all held up during implementation.)

- Sidebar lives in the layout; pages just render their own content.
- Single-tenant via `tenants.listMine[0]` — same convention the server
  actions use. Swap one helper when a tenant switcher lands.
- Sign-out in the sidebar footer (standard SaaS placement).
- Hand-rolled sidebar using Tailwind + lucide, no new shadcn
  primitives fetched. Nothing here justified the CLI-vs-Tailwind-v4
  friction.
- Shared `EmptyState` component up front. Four pages benefit; trivial
  to remove once the real UIs land.

Additional decision during build:

- **View-site URL is computed in `sidebar.tsx`, not a helper in
  `@modules-fm/tenant`.** Needs `clientEnv.NEXT_PUBLIC_APP_URL` to
  decide dev vs prod, and the function is only used here. If another
  surface needs it (e.g. Overview's "View site" card later), promote
  to `packages/tenant` at that point.

## Verification

- `pnpm typecheck` — 11/11 green.
- `pnpm dev` + preview server at `http://localhost:3000/login`: signed
  in as `pat@modules.fm`, landed on `/dashboard`. Sidebar renders
  brand + `Demo Artist` + `View site` (→ `http://demo.localhost:3000/`)
  + six nav entries + `pat@modules.fm` + Sign out.
- Clicked through `/dashboard/pages`, `/dashboard/modules`,
  `/dashboard/theme`, `/dashboard/settings`, `/dashboard/domains`.
  Every route returns 200, renders its content, and the correct nav
  entry has `aria-current="page"` + the active pill.
- `/dashboard/domains` still shows the `<CustomDomain />` block and
  the rows list — layout refactor didn't regress it.
- Overview page's quick-link cards all link to the right surface.

## Open questions / blockers

None.

## State

complete — slice A (dashboard shell) landed.

## For the next session

Slice A is done. Next concrete work is **slice B** — wiring
`/dashboard/modules` against `tenantModules.list` / `.enable` /
`.disable` / `.updateSettings` (confirm they exist in
`packages/orpc/src/routers/tenant-modules.ts` — add them if not). The
list renders `MODULE_REGISTRY` rows against per-tenant enabled state,
with a toggle. `/dashboard/modules/[moduleSlug]` renders each module's
`dashboard.Manager` + `dashboard.Settings` when present. Today only
`hero` is in the registry, but landing this slice unblocks enabling
`shows` once it arrives in slice G. Branch off
`mvp-surfaces/update-02-dashboard-shell` (stacked PR) unless update_02
has since landed on main. Slice A's shell already exposes
`/dashboard/modules` as an empty state — replace that page's contents.
