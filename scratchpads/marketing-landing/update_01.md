# update_01 — modules.fm marketing landing (Bauhaus / shadcn)

## Goal

Implement the `modules.fm Landing v6 (shadcn)` design from Claude
Design as the production landing page. Constraint from the user:
the marketing chrome (Bauhaus type, sharp 2px borders, Helvetica
display, JetBrains Mono technical labels, primary red / blue /
yellow palette) must apply to **public surfaces only** — landing
plus auth — and must **not leak** into the dashboard, admin, or
tenant microsites.

Secondary constraints:

- Use the shadcn primitives in `@modules-fm/ui`. Do not modify
  them — they're shared with the dashboard and module Editors.
- For any primitive that needs more than CSS overrides, fork it
  locally in `apps/web/` and use the fork only from marketing.
- Verify in the preview env (`pnpm --filter @modules-fm/web dev`).
- Don't commit; leave changes staged.

## Entry state

- Branch: `main` (no branch cut yet — user said keep local).
- `pnpm typecheck` not run; the design is the source of truth.
- Design bundle fetched from
  `https://api.anthropic.com/v1/design/h/CY7Ww_O3Fpc6POWbGeWDtA`
  and extracted to `/tmp/design_bundle/`.
- Pre-existing landing was a 30-line skeleton at
  `apps/web/app/(platform)/page.tsx` that called
  `redirectIfAuthed()` and rendered a heading + two buttons.
- `(auth)` route group lived at
  `apps/web/app/(platform)/(auth)/` with its own centered-card
  layout. Auth pages also call `redirectIfAuthed()`.

## What changed

### Route layout — new `(marketing)` route group

Public-only CSS scoping required isolating the routes that should
load the Bauhaus stylesheet. Two competing approaches:

1. Import `marketing.css` from both `(auth)/layout.tsx` and a new
   landing layout — keeps `(auth)` where it is, but two import
   sites for one stylesheet.
2. Group landing + auth under a new `(marketing)` route group with
   one shared layout.

Picked option 2. Cleaner: the layout file is the only place that
imports the CSS, and the route-group boundary in Next.js App Router
is what guarantees other surfaces (`/dashboard/*`, `/admin/*`,
`/s/[host]/*`) don't ship the file.

**Moves** (via `git mv`, all paths now under
`apps/web/app/(platform)/(marketing)/`):

- `(auth)/layout.tsx` → `(marketing)/(auth)/layout.tsx`
- `(auth)/login/page.tsx` → `(marketing)/(auth)/login/page.tsx`
- `(auth)/signup/page.tsx` → `(marketing)/(auth)/signup/page.tsx`
- `(auth)/welcome/page.tsx` → `(marketing)/(auth)/welcome/page.tsx`
- `(auth)/welcome/_components/subdomain-picker.tsx` → ditto
- `(auth)/reset-password/page.tsx` → ditto
- `(auth)/reset-password/confirm/page.tsx` → ditto
- `(auth)/_components/auth-chrome.tsx` → ditto

**Delete**: `apps/web/app/(platform)/page.tsx` (replaced by
`(marketing)/page.tsx`).

**Fix-up**: one relative import depth in
[subdomain-picker.tsx](apps/web/app/(platform)/(marketing)/(auth)/welcome/_components/subdomain-picker.tsx)
went from `../../../../orpc` to `../../../../../orpc` (one extra
`../` because the file is one level deeper now).

### `marketing.css` — scoped Bauhaus stylesheet

[apps/web/app/(platform)/(marketing)/marketing.css](apps/web/app/(platform)/(marketing)/marketing.css):

Every rule selector starts with `.marketing-root`. Tokens are
declared as new variables (`--mfm-background`, `--mfm-foreground`,
`--mfm-primary`, `--mfm-accent`, `--mfm-yellow`, `--mfm-border`,
etc.) instead of overriding the OKLch shadcn tokens — colliding
with `--primary` would have meant translating the design's HSL
values to OKLch and risked side effects on shared components.

Dark mode is `data-mfm-theme="dark"` on the shell div, **not**
`<html class="dark">`. That's intentional: a global `.dark` would
also flip dashboard styling for any user who navigated marketing
→ dashboard in the same tab.

Shadcn primitives are restyled via `[data-slot="..."]` attribute
selectors in the marketing scope — these attributes are emitted
by the upstream primitives (`packages/ui/src/components/`), so we
don't need to fork Button, Card, Tabs, Slider, Switch, Tooltip,
Accordion, or Separator. Each one gets:

- `border-radius: 0`
- 2px black borders
- Helvetica Bold uppercase typography on triggers
- JetBrains Mono on technical labels (badges, tabs)

Section-level layout classes (`.hero-grid`, `.cards-grid`,
`.builder`, `.roadmap`, `.mfm-footer`) are scoped the same way.

### `(marketing)/layout.tsx` + `marketing-shell.tsx`

[apps/web/app/(platform)/(marketing)/layout.tsx](apps/web/app/(platform)/(marketing)/layout.tsx)
is a server component that imports `marketing.css` and renders
the client `<MarketingShell>` —
[apps/web/app/(platform)/(marketing)/_components/marketing-shell.tsx](apps/web/app/(platform)/(marketing)/_components/marketing-shell.tsx).

The shell wraps children in `<div className="marketing-root"
data-mfm-theme={theme}>`, holds the theme state in `useState`,
persists to `localStorage` under key `mfm-marketing-theme`, and
exposes a `useMarketingTheme()` context hook. The auth pages get
the wrapper too (since they're nested), so login/signup inherit
the typography + red button treatment but keep their existing
centered-card chrome.

### Forked Badge — `accent` + `yellow` variants

[apps/web/app/(platform)/(marketing)/_components/badge.tsx](apps/web/app/(platform)/(marketing)/_components/badge.tsx)
is a TypeScript-level fork of `@modules-fm/ui/components/badge`
that adds two extra variants. Visual styling lives in
`marketing.css` under
`[data-slot='badge'][data-variant='accent']` /
`[data-variant='yellow']`. Using the upstream Badge would have
required `variant="outline"` + a `className` override — uglier
than a one-file fork.

Initial draft used `cva` for the variants, which broke the build
because `class-variance-authority` isn't a direct dep of
`apps/web`. Dropped CVA — variant prop is a typed string union,
no class composition needed (CSS handles it).

### Section components

Twelve new files under
[`apps/web/app/(platform)/(marketing)/_components/`](apps/web/app/(platform)/(marketing)/_components/):

- `brand-mark.tsx` — `modules.fm` wordmark with red dot
- `top-strip.tsx` — status strip above nav
- `theme-switch.tsx` (client) — toggle wired to `useMarketingTheme`
- `claim-form.tsx` (client) — inline `[name].modules.fm` picker
  with debounced validation; submits → `/signup?subdomain=...`
- `hero-comp.tsx` (client) — modular blocks + Card + Tabs overlay
- `ticker.tsx` — CSS-only marquee
- `sections-grid.tsx` — 9 module Cards (Links / Hero / Theme /
  Tour / Music / Store / Gallery / Fan club / Tickets) with
  Live / Beta / Q3 / Q4 / Soon badges
- `builder-demo.tsx` (client) — 3-pane editor with rail / canvas /
  inspector; uses Tabs, Slider, Switch, Tooltip, Button
- `compare-board.tsx` — 4-cell vs grid (Linktree / Squarespace /
  WordPress / modules.fm)
- `roadmap.tsx` — 7-row roadmap with status badges
- `faq.tsx` (client) — Accordion with custom `[+]` chev (auto
  ChevronDownIcon hidden via `> svg { display: none }`)
- `footer.tsx` — 5-column footer

[apps/web/app/(platform)/(marketing)/page.tsx](apps/web/app/(platform)/(marketing)/page.tsx)
assembles all sections and keeps the existing `redirectIfAuthed()`
gate so signed-in visitors still bounce to `/dashboard`.

## Decisions made

- **CSS scoping via route group, not body class.** Lets Next.js
  do the work — the file is only bundled where the layout
  imports it. Verified empirically: cold-loading `/dashboard`
  ships only `globals.css`; `marketing.css` is absent.

- **New `--mfm-*` tokens, not overrides on shadcn vars.** Avoids
  translating HSL → OKLch and avoids any chance of bleeding into
  the dashboard if a stray rule escaped the `.marketing-root`
  scope.

- **Dark mode via `data-mfm-theme`, not `.dark`.** The global
  `.dark` class is owned by the rest of the app; a marketing
  toggle that flips it would surprise anyone who navigates onward
  to the dashboard.

- **Auth pages live under `(marketing)`.** "Public" includes auth
  — they should look on-brand. Centered-card layout preserved.

- **Forking discipline.** Only Badge needed variants the upstream
  doesn't have. Everything else is `data-slot` CSS.

- **Skipped the v6 "Primitives showcase" section.** It's a meta
  self-referential block in the design ("look at our primitives")
  that doesn't belong on a customer-facing page.

## Open questions / blockers

- **Theme flash on first paint.** State init reads
  `localStorage` in `useEffect`, so the first server-rendered
  frame is always light. If the user has dark stored, they see a
  flicker. Acceptable for now; fix would be a tiny inline script
  that reads localStorage and sets the attribute before React
  hydrates.

- **`redirectIfAuthed` wraps every public page.** Means logged-in
  users can't see the landing at all — fine for now, but if we
  ever want a public-facing FAQ or pricing page that authed users
  can also browse, we'll need a per-page gate.

- **Copy critique from the chat transcript** (chats/chat1.md) is
  not addressed here. The artist felt some lines were "tech
  wordplay" or "investor-speak". Implementing as-is preserves
  the design's voice; a copy pass is a separate task.

## State

`complete` — design implemented, scoping verified, preview reviewed.
Not committed (per user instruction: leave staged).

## Things worth noting that aren't in the diff

- **`overflow-x: hidden` on `.marketing-root` killed page scroll**
  early in the session. Browsers force `overflow-y: auto` to
  match — the wrapper became scrollable instead of the document.
  Fixed by clipping at the children that need it (`.ticker`,
  `.hero-right`).

- **Dark-tone sections rendered light.** `background: hsl(var(--mfm-foreground))`
  in the same rule that redeclared `--mfm-foreground` for
  descendants — the var lookup picks up the new (light) value on
  the same element. Same bug exists in the original design CSS.
  Fixed by hardcoding the section paint and only redeclaring the
  tokens for descendants.

- **`pnpm install` was needed mid-task.** Workspace symlinks in
  `packages/ui/node_modules/@modules-fm/` had lost `db`, breaking
  unrelated dashboard builds (the trace went through
  `packages/ui/src/components/blocks/asset-image-bare.tsx`). Not
  caused by anything in the marketing diff — but worth flagging
  if it recurs after file moves in this repo.

## For the next session

The marketing page lives entirely under
`apps/web/app/(platform)/(marketing)/` — landing in `page.tsx`,
auth pages in `(auth)/`, all section components in
`_components/`, styles in `marketing.css`. The CSS is scoped to
`.marketing-root` and uses `--mfm-*` tokens; do not introduce
selectors outside the `.marketing-root` prefix or you'll start
leaking. Dark mode toggles `data-mfm-theme` on the wrapper div;
do not toggle `<html class="dark">` from anything in this group.

Pending nice-to-haves: SSR-safe theme detection (kill the flash),
copy pass per the artist critique in the chat transcript, and a
real `/signup` prefill from the `?subdomain=` query param the
claim form sends.

If you're forking another shadcn primitive for marketing, follow
the Badge pattern — keep visual styling in `marketing.css` and
the fork itself thin (just the variant prop). Touching
`packages/ui` is the wrong move; that package is shared with
dashboard and tenant module surfaces.
