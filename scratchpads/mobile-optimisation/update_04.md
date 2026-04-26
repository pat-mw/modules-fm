# update_04 — Mobile UX audit (no code)

## Goal

Walk every page in `apps/web` at desktop (1440×900 / 1280×800) and
mobile (375×812) breakpoints and capture findings before fixing.
Slices 02 + 03 (PRs #56 + #57) shipped the responsive shell + the
theme editor's mobile slide-over; this slice audits everything
else and produces a prioritised punch list. **No code changes —
the user wants to review the audit before fixing.**

## Method

For each page, captured at 375×812 (mobile) and verified the inset
wrapper's `scrollWidth` vs. `clientWidth`. The shell's
`overflow-hidden` on `<SidebarInset>` (slice 02) clips horizontal
overflow visually rather than scrolling — meaning content wider
than the viewport is silently truncated, not surfaced as a
horizontal scrollbar. Audit therefore probes both:

1. Visual screenshot to spot truncation,
2. DOM `wrapper.scrollWidth > wrapper.clientWidth` to flag content
   overflow that's clipped.

Critique framework from `/design-critique`: First Impression,
Usability, Visual Hierarchy, Consistency, Accessibility. Severity:
🔴 critical (blocks user task on this viewport), 🟡 moderate (bad
UX, task achievable), 🟢 minor (polish).

## Findings

### Auth + marketing — `/`, `/login`, `/signup`, `/welcome`, `/reset-password`

Centered single-column form pattern across all pages.

| Severity | Finding | Pages affected |
|----------|---------|----------------|
| 🟡 | Form/content vertically centred, leaving ~30vh of empty space above the heading on tall mobile screens (812px tall). Top-aligning with reasonable margin reads better. | `/login`, `/signup`, `/welcome`, `/reset-password`, `/` |
| 🟢 | "Forgot your password? Reset it." wraps awkwardly across two visual lines on narrow widths. | `/login` |
| 🟢 | Marketing landing page has the same vertical-centre pattern; brand `modules.fm` ends up below mid-screen with empty space above. | `/` |

No horizontal overflow on any auth page. Inputs and buttons are
full-width and tappable on mobile.

### Artist dashboard — `(shell)/...`

These all live under the new `<SidebarInset>` shell from slice 02.

| Page | Severity | Finding |
|------|----------|---------|
| `/dashboard` (overview) | 🟢 | Cards stack vertically on mobile, full-width — works cleanly. The currently-focussed card retains a focus ring after navigating back; visual minor. |
| `/dashboard/pages` | 🔴 | The pages-list table (TITLE / SLUG / STATUS / LAST EDITED) overflows horizontally — content `scrollWidth` 447 vs. inset 375. "New page" button cut off ("+ New p"). Last column (LAST EDITED) truncated. The shell's `overflow-hidden` clips this silently — user can't scroll to see it. |
| `/dashboard/modules` | 🟢 | Module rows fold cleanly on mobile — title row + description + capability badges + Disable/Manage actions stack reasonably. Buttons reachable. |
| `/dashboard/modules/[slug]` | 🟢 | Detail page (Hero) folds cleanly — header + description + capability badges + "No manager UI" empty state + "Disable this module" card. No issues. |
| `/dashboard/domains` | 🔴 | Wrapper `scrollWidth` 618 vs. inset 375 — Custom Domain add card and the DomainsList rows ("Both domains are configured correctly.", DNS instructions) extend ~243px past the viewport. Silently clipped by the shell's `overflow-hidden`. Likely cause: the Vercel Platforms `<CustomDomain />` and `<DNSTable />` blocks have intrinsic min-widths designed for desktop. |
| `/dashboard/theme` | ✅ | Fixed in slice 03 (PR #57) — slide-over preview pattern. |
| `/dashboard/settings` | 🟢 | Two-column key-value layout (Account / Tenant cards) folds fine on mobile. |

### Page builder — `/dashboard/pages/[pageId]` (outside `(shell)`)

This is the biggest mobile gap. The builder is full-viewport and
uses a three-pane horizontal flex (Palette ▏ Canvas ▏ Inspector).

| Severity | Finding |
|----------|---------|
| 🔴 | Three-pane layout doesn't fold on mobile. At 375px wide, palette eats most of the viewport and the canvas is squeezed to ~10px slivers. Inspector is partially visible on the right with content cut off. The user explicitly called this out in the kickoff — both sidebars need to become collapsible with default-closed on mobile. |
| 🔴 | Top bar (`Home /`, Preview, Open live, Publish/Save) wraps awkwardly. "Open live" splits onto two lines, action buttons partly cut off. |
| 🟢 | `Cmd/Ctrl+P` shortcut for the preview route was flagged earlier as a polish-tier follow-on — not exercised in the audit. |

### Page builder preview route — `/dashboard/pages/[pageId]/preview`

| Severity | Finding |
|----------|---------|
| 🟢 | Top bar (`← Back to editor` + `PREVIEWING Home` page-picker) folds fine on mobile. Hero block content renders full-width. No horizontal overflow. |

### Platform admin — `/admin/...`

Horizontal `<AdminNav>` top bar instead of a sidebar.

| Page | Severity | Finding |
|------|----------|---------|
| `/admin` | 🔴 | `<AdminNav>` top bar (`admin · modules.fm · Overview · Modules · Tenants · Back to dashboard`) overflows on mobile — `scrollWidth` 600 vs. viewport 375. "Back to dashboard" hidden, "Tenants" and "Modules" partially cut off. Body content (Overview cards) is fine. |
| `/admin/modules` | 🔴 | Same nav overflow. Plus: each module-row uses a horizontal flex (`Name · slug · Status dropdown · Update button`) that squeezes the description column to **one-word-per-line** ("A", "single", "above-", "the-fold", ...). |
| `/admin/tenants` | 🔴 | Same nav overflow. Tenant rows use a similar horizontal flex with `Name · slug · Active badge · Suspend button` — tenant names wrap to two visual lines ("Demo / Artist") because the right side eats too much horizontal space. |

### Tenant microsites — `s/[host]/...`

Public artist sites, no dashboard chrome. Audited via `curl` of
`http://demo.localhost:3000/` and the inline preview iframe in the
theme editor.

| Severity | Finding |
|----------|---------|
| 🟢 | Hero block uses `max-w-3xl px-6 py-20` — the section caps at 768px wide with 24px horizontal padding, so on a 375px viewport the content sits inside 327px of breathing room. No overflow. |
| 🟢 | Headline uses `text-5xl` (48px / 3rem). Aggressive on a 375px viewport but readable; could use responsive sizing (`text-4xl md:text-5xl`) if the audit is later scoped to typography. |

### Tablet (768–1023px) — boundary case

| Severity | Finding |
|----------|---------|
| 🟡 | Theme editor's slide-over kicks in below `lg:` (1024px), so tablets see single-pane mode even at 1023px wide. With ~40rem available width, the dual-column layout is technically usable; consider letting it stay dual-column at `md:`+ (768px+) and only swap to slide-over below `md:`. |
| 🟡 | The shadcn primitive's `useIsMobile` hook splits at 768px for the sidebar Sheet/rail switch — that means tablet (768–1023px) gets the desktop sidebar treatment. That seems correct, but verify the icon-rail width plus a ~750px content area is enough at the very bottom of the tablet range. |

### Cross-cutting patterns

These themes recur across pages and would benefit from a single fix:

1. **Inset clips horizontal overflow silently.** The shell's
   `<SidebarInset className="h-svh overflow-hidden">` (from slice
   02's scroll-containment fix) hides any horizontal overflow
   without exposing a scrollbar. That's correct for the document
   axis, but it means every child page that has wide content
   loses it without warning. Two paths:
   - (a) Fix every wide child to fold properly on mobile (preferred).
   - (b) Switch the wrapper's overflow handling to `overflow-x-auto
     overflow-y-hidden` so overflow becomes scrollable rather
     than clipped — a temporary safety net while children get
     audited individually.
2. **Horizontal flex rows with action buttons on the right.**
   Many cards (admin modules, admin tenants, dashboard modules,
   dashboard pages list rows) use `flex items-center
   justify-between` for `Title + actions`. On narrow viewports
   the right side dominates and squeezes the title/description
   into a thin column. Pattern: stack vertically below `sm:` or
   `md:` (`flex-col sm:flex-row`).
3. **Top bars / navs that don't fold.** Both the platform
   `<AdminNav>` and the page-builder `<TopBar>` are horizontal-only
   and overflow on mobile. Each needs its own folding strategy
   (overflow-x-auto with snap, or off-canvas menu via a
   `<DropdownMenu>` trigger like `<MoreHorizontal>`).
4. **Vertically-centered marketing/auth pages waste mobile real
   estate.** Pages built around centered cards on desktop
   (`/`, `/login`, etc.) leave huge top whitespace on mobile.
   Top-align with safe margin.

## Suggested fix slicing (for next slices)

Order to keep PRs reviewable:

| # | Slice | Pages |
|---|-------|-------|
| 05 | Auth + marketing top-align fixes | `/`, `/login`, `/signup`, `/welcome`, `/reset-password` (+ `/reset-password/confirm`) |
| 06 | Dashboard content overflow fixes | `/dashboard/pages` (responsive table or card list), `/dashboard/domains` (fold the DNS / Custom Domain blocks) |
| 07 | Admin pages — fold AdminNav + module/tenant rows | `/admin`, `/admin/modules`, `/admin/tenants` |
| 08 | Page builder mobile UX (largest scope) | `/dashboard/pages/[pageId]` — collapsible palette + inspector with default-closed on mobile, top bar reflow. The user's kickoff brief explicitly named this and the theme editor as the trickiest cases. |
| 09 | Cross-cutting hygiene | Optional `overflow-x-auto` fallback on the inset wrapper as a safety net; responsive helper utilities; tenant-microsite headline scaling. |

## Open questions for the user

1. **Slice ordering**: do you want to ship the easy wins first (auth + dashboard content) or attack the page-builder UX first since it's the largest gap?
2. **Inset overflow safety net**: should the inset wrapper switch to `overflow-x-auto` to avoid silent clipping while the child pages are being fixed one by one?
3. **Page-builder mobile pattern**: the theme editor uses a slide-over (slice 03). The page builder has *two* sidebars (Palette + Inspector) — should both collapse to slide-overs with two trigger buttons (`Add block`, `Inspect`)? Or stack vertically as collapsible drawers?
4. **AdminNav fold**: convert to a hamburger menu, or wrap with `overflow-x-auto` and snap?

## State

complete — audit captured, no code changes. Awaiting user review
before slicing fixes.

## For the next session

Read `update_01.md` (workstream kickoff), `update_02.md` (shell
shipped on PR #56), `update_03.md` (theme editor mobile slide-over
on PR #57), this file (`update_04.md`).

Slice 05+ are per-page fixes. The user wants to review the audit
findings + approve a slice order before fixes start. Don't begin
implementation until that conversation lands.

Pre-flight: `supabase status`, `pnpm install --frozen-lockfile`,
`pnpm typecheck` (expect 11/11), `pnpm dev`. The seeded user is
`pat@modules.fm` / `Hello_123` (in `.env.local`); platform admin
flag is on the seed.

Branch lineage: `mobile-optimisation/update-02-shadcn-sidebar` (PR
#56) → `mobile-optimisation/update-03-theme-mobile-preview` (PR
#57) → `mobile-optimisation/update-04-mobile-audit` (this branch,
docs only). Next slices stack off this one.
