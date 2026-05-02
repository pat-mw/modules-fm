# update_01 — `dashboard-theme-updates` workstream kickoff

## Context

Today the dashboard chrome (sidebar, header, settings, modules list) is
hard-pinned to the platform's shadcn light-mode defaults. Three knobs
are missing:

1. The dashboard has **no light/dark mode toggle** for the operator.
   `next-themes@^0.4.6` is already a dependency in `packages/ui` but
   isn't wired anywhere — `apps/web/app/providers.tsx` only mounts
   the QueryClient. `globals.css` already declares the full `:root` /
   `.dark` var pair so the `dark:` Tailwind variants would engage as
   soon as `<html>` carries the class.
2. There is **no way for a tenant to opt in to having the dashboard
   chrome use their own brand theme** — the architecture explicitly
   pins dashboard chrome to platform defaults
   ([theme.mdx §1](../../apps/docs/content/docs/theme.mdx)). Several
   tenants will reasonably want their dashboard to feel on-brand
   while logged in. The override should be opt-in, scoped to the
   logged-in user's session, and reuse the same serialiser the public
   tenant layout already uses.
3. Tenant sites today render in **exactly one** of light or dark —
   the artist picks via `theme.defaultMode`, and visitors get that
   one mode burned in. Many tenants will want both modes available
   to their audience, with a toggle on the microsite. This was
   explicitly flagged as deferred in
   [theme.mdx §8 — flagged follow-ups](../../apps/docs/content/docs/theme.mdx)
   and called out again in
   [scratchpads/theme-editor/update_01.md](../theme-editor/update_01.md)'s
   "Flagged follow-ups" list ("Class-based dark-mode toggle on tenant
   sites. v1 is preference-based; a future tenant-chrome slice can
   layer a `.dark`-class toggle without reshaping storage."). The
   user wants this **scoped only** in this workstream; not actioned.

This workstream lands #1 and #2 as code, and #3 as a scoping document
that subsequent sessions can pick up.

## Relationship to the `theme-editor` workstream

`scratchpads/theme-editor/` shipped the artist-facing editor at
`/dashboard/theme` plus the load-bearing serialiser, the
`tenants.updateTheme` oRPC procedure, the `[data-theme-preview]`
scoped-preview pattern, and the local-first draft (TanStack DB
collection in localStorage). This workstream **builds on top of all
of that, doesn't reshape any of it**. Specifically:

- **No change to `serializeThemeToCss` or `SHADCN_DEFAULTS`** — slice
  B uses the existing `'light-only'` and `'dark-only'` modes against
  `:root` and `.dark` scopes respectively to get a chrome-wide
  light + dark var pair. The serialiser already supports this; we
  just call it twice and concatenate.
- **No change to the local-first draft.** The dashboard chrome reads
  the **saved** tenant theme (via `caller.tenants.listMine()` in
  `(shell)/layout.tsx`), so the editor's in-progress draft can't
  bleed into the sidebar / header. Once the artist saves, the next
  navigation (or `router.refresh()`) picks up the new palette.
- **No change to scoped previews.** `[data-theme-preview]` rules
  override the chrome-level `:root` rule within the wrapper, so the
  theme editor's mode-switcher stays decoupled from the operator's
  chosen dashboard mode. Verified by inspection: scoped previews
  emit their own `<style>` tag with the same CSS vars at higher
  specificity (attribute selector beats element selector).
- **One architectural premise relaxes.** [theme.mdx §1](../../apps/docs/content/docs/theme.mdx)
  bullet 3 currently says **"Dashboard chrome is NOT themed; dashboard
  *previews* are."** Slice B turns this into **"Dashboard chrome is
  NOT themed by default; tenants may opt in via a settings toggle."**
  The doc must be updated in slice B's PR, not silently left out of
  date. The "rogue theme" guard rail still holds — it's now an
  informed opt-in by the tenant rather than an architectural pin.
- **Pre-committed decision #6 (fonts shared across light + dark)
  carries forward.** Slice B emits one fonts `<link>` for the
  whole chrome regardless of mode.

## Entry state

- Branch `claude/hardcore-feynman-4cadfd` (worktree), tracking
  `origin/main` at `038964e` (PR #69, shows-module/route-loading-error).
  `git fetch origin main` clean — no commits behind.
- Worktree clean (`git status` empty before any of this).
- All bootstrap + mvp-surfaces + theme-editor + shows-module + shows
  routes work merged and live.
- `apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx` is
  read-only — listing account email, tenant name/slug/role/domain.
  No form on it yet (comment says editing lands later).
- `tenants.updateTheme` exists in `packages/orpc/src/routers/tenants.ts`
  (lines 246–264) and writes the whole `TenantTheme` JSONB. There is
  no other `tenants.update*` procedure — `tenants.update` is a stub.
- `apps/web/lib/theme-preview.ts` exposes
  `computeDashboardPreviewAssets(theme, mode)` and
  `computeDashboardPreviewAssetsFromSaved(theme)`. Three dashboard
  surfaces consume it (canvas, page preview, theme editor inline
  preview).
- `serializeThemeToCss` modes: `'both-media'` (default — emits
  `:root { light } @media (prefers-color-scheme: dark) { :root { dark } }`),
  `'light-only'`, `'dark-only'`, `'dark-as-root'`. The `'-only'` modes
  emit `{scope} { vars }` with no media wrapper. (Source:
  `packages/tenant/src/theme.ts:523–550`.)

## Slice plan

Three slices. A is unblocked. B depends on A (the chrome serialiser
needs to know the user's chosen mode). C is documentation only and
can land in parallel with B.

| # | Slice | What it lands | Depends on |
|---|-------|---------------|------------|
| A | **Dashboard mode toggle (shadcn standard)** | Mount `<ThemeProvider>` from `next-themes` in `apps/web/app/providers.tsx` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`. Add `suppressHydrationWarning` to `<html>` in root layout. Add a `<ModeToggle>` client component in the sidebar — `DropdownMenu` with Light / Dark / System (icon button: Sun/Moon swap with `dark:` variants). Mounted in `<SidebarFooter>` above the user-email row, hidden when sidebar is collapsed (or rendered as an icon-only button so it survives collapse — pick one and stay consistent with the existing UserEmailRow pattern). | — |
| B | **Tenant theme override on dashboard chrome** | New `tenant_settings` table (Drizzle migration) — one row per tenant, columns `(tenant_id PK FK, dashboard_chrome_theme boolean default false, created_at, updated_at)`. New `tenantSettings` oRPC router with `get` (auto-creates missing row, returns defaults) + `update` procedures, both `tenantProcedure`-scoped. In `(shell)/layout.tsx` (server), read settings + tenant theme; if `dashboardChromeTheme === true`, emit `<style>` with both `:root { light-vars }` AND `.dark { dark-vars }` plus a `<link>` for fonts — using two calls to `serializeThemeToCss` (`{ scope: ':root', mode: 'light-only' }` and `{ scope: '.dark', mode: 'dark-only' }`) concatenated. Combined with slice A, this gives the chrome the tenant's palette in whichever mode the operator has selected. `/dashboard/settings` gains a "Theme on dashboard" section: a Switch + (when enabled-but-no-theme-saved) a warning row with a text link to `/dashboard/theme`. Save calls `tenantSettings.update`; `router.refresh()` after. | A |
| C | **Scoping doc — visitor-toggleable mode on tenant sites** | New doc at `scratchpads/dashboard-theme-updates/update_04.md` (and a stub section in `theme.mdx` §8 pointing at the scratchpad). Covers: the schema change (`theme.userToggleable: boolean`), the public-layout dual-mode emission (call `serializeThemeToCss` once with `mode: 'light-only'` against `:root` and once with `mode: 'dark-only'` against `.dark` — same shape slice B uses for the chrome), the SSR cookie + inline-script pattern on the tenant origin to avoid FOUC, the new "site-controls" module / "theme-toggle" block (or a header/navbar module slot), the dashboard-preview wiring (previews inherit dashboard mode when `userToggleable=true`, stay on `defaultMode` otherwise), and the migration path for existing tenants (default `userToggleable=false` → behaviour unchanged). No code, no schema migration — just open questions, recommended path, and pointers. | — |

## Critical files to be modified (slices A + B)

- `apps/web/app/layout.tsx` — `<html lang="en" suppressHydrationWarning>`.
- `apps/web/app/providers.tsx` — wrap `<QueryClientProvider>` in
  `<ThemeProvider attribute="class" defaultTheme="system" enableSystem>`.
- `apps/web/app/(platform)/dashboard/_components/app-sidebar.tsx` —
  add `<ModeToggle>` row to `<SidebarFooter>`.
- `apps/web/app/(platform)/dashboard/_components/mode-toggle.tsx`
  (new) — shadcn-standard mode toggle dropdown.
- `apps/web/app/(platform)/dashboard/(shell)/layout.tsx` — read
  `tenantSettings.get` + tenant theme; if `dashboardChromeTheme`,
  emit the two-block `<style>` + fonts `<link>` server-side.
- `apps/web/app/(platform)/dashboard/(shell)/settings/page.tsx` —
  add "Theme on dashboard" section.
- `apps/web/app/(platform)/dashboard/(shell)/settings/_components/dashboard-theme-toggle.tsx`
  (new) — client form: Switch + warning row when no theme saved
  (link to `/dashboard/theme`); save → `router.refresh()`.
- `packages/db/src/schema/core.ts` — new `tenantSettings` table
  + Drizzle types. **Migration required** (new table); generate via
  `pnpm db:generate` and squash if appropriate.
- `packages/orpc/src/routers/tenant-settings.ts` (new) — `get` +
  `update` procedures, both `tenantProcedure`. `get` upserts a
  default row if missing.
- `packages/orpc/src/routers/index.ts` — register the new router.
- `apps/docs/content/docs/theme.mdx` — update §1 ("Dashboard chrome
  is NOT themed") to reflect the opt-in, and §8 to mention slice C's
  scoping doc.
- `apps/docs/content/docs/architecture.mdx` — note the new
  `tenant_settings` table in §3 (DB schema list).

## Existing utilities to reuse (don't reinvent)

- `serializeThemeToCss` for the chrome `<style>` emission — same
  function the public layout uses. Two calls, concatenated, for
  `:root { light } .dark { dark }`.
- `extractFontFamilies` + `googleFontsHref` for the chrome's fonts
  `<link>` — same pattern as `apps/web/app/s/[host]/layout.tsx`.
- `SHADCN_DEFAULTS` layered under user vars so unset vars fall back
  to shadcn defaults, not platform defaults — same invariant the
  preview helper enforces.
- Sidebar primitives `<SidebarMenuItem>` / `<SidebarMenuButton>` —
  the toggle should match the existing footer rows visually.
- Settings page form pattern — currently no precedent in this repo;
  match the local-first + dirty-banner pattern from the theme editor
  if the form grows beyond one Switch, otherwise inline `useState` +
  `commitTheme`-style server action is fine.

## Key decisions (locked in)

1. **Per-tenant, not per-user.** Settings live on a new
   `tenant_settings` row keyed by `tenant_id`. Every member of a
   tenant team sees the same chrome behaviour. Future per-user
   override is a separate slice if it's ever wanted.
2. **New `tenant_settings` table, not a JSONB key on `tenants.theme`.**
   This is a dashboard-level preference, not a theme content
   concern. Mixing it into the theme JSONB would entangle the
   editor's local-first draft (the draft would have to ignore the
   key) and the settings form (the save path would have to reuse
   `tenants.updateTheme`). Future generic settings get columns on
   the new table.
3. **`next-themes` with `attribute="class"`, `defaultTheme="system"`,
   `enableSystem`.** Standard shadcn pattern. `suppressHydrationWarning`
   on `<html>` is required because `next-themes` rewrites the class
   client-side — the React tree on first paint won't match SSR until
   it does.
4. **Operator chooses mode via the dashboard toggle, independent of
   `theme.defaultMode`.** `theme.defaultMode` continues to mean
   "what the public site renders by default". The dashboard toggle
   is a separate, per-operator preference. This avoids forcing one
   field to do two jobs.
5. **The chrome `<style>` is server-rendered, then `next-themes`
   adds `.dark` to `<html>` client-side as needed.** Two `<style>`
   blocks (`:root { light }` + `.dark { dark }`) means we don't need
   to know the operator's mode at SSR — both are present, and the
   class on `<html>` decides which wins. No flash.
6. **Theme editor still uses its own `<ModeSwitcher>` for the
   preview, decoupled from the dashboard mode.** When editing, the
   artist often wants to preview their dark theme even while their
   dashboard is in light mode (or vice versa). The editor's local
   `mode` state stays, untouched by slice A/B.
7. **Slice C is doc-only.** The user explicitly asked for scope, not
   action, on the visitor-toggleable mode feature.
8. **Toggle UI** — shadcn-standard `DropdownMenu` with three
   options (Light / Dark / System). Trigger button shows the icon
   matching the current selection. Hidden when sidebar is collapsed
   (matching `<UserEmailRow>`).

## Open questions — resolved with the user (2026-04-28)

1. **Toggle UI:** standard shadcn `DropdownMenu` — single trigger
   button whose icon swaps between Sun / Moon / Monitor based on the
   currently selected theme; menu items for Light / Dark / System.
2. **Sidebar collapsed:** **hide** the toggle when collapsed,
   matching the existing `<UserEmailRow>` pattern (`state ===
   'collapsed' && !isMobile → return null`).
3. **`applyToDashboard=true` with no saved theme:** the chrome falls
   back to platform defaults (because `SHADCN_DEFAULTS` are layered
   under user vars — a layered no-op). Settings panel renders a
   warning row when the tenant has no theme overrides yet, with a
   text link to `/dashboard/theme`.
4. **Per-tenant** — confirmed. `applyToDashboard` lives on the new
   `tenant_settings` row (see §"Slice B — schema decision" below).
5. **Slice B schema decision (changed from earlier draft):** the
   flag does **not** live on `tenants.theme`. Instead, slice B
   introduces a new `tenant_settings` table — one row per tenant,
   shape `(tenant_id PK FK → tenants.id, dashboard_chrome_theme
   boolean default false, ...)` — accessible at the existing
   `/dashboard/settings` page. This is a **dashboard-level
   preference**, not a theme content concern; mixing it into
   `tenants.theme` would complicate the local-first draft (the
   editor's draft would need to ignore this key) and tie the
   settings page form to the same procedure that powers theme save.
   Future generic per-tenant settings (notifications, default
   timezone, billing toggles) get columns on this table without a
   new JSONB shape. The `tenant.theme.applyToDashboard` proposal
   is dropped.

## Verification plan (slices A + B)

End-to-end smoke on the local stack:

1. `supabase status` (start if needed); `pnpm install --frozen-lockfile`;
   `pnpm typecheck` (expect 11/11 green) before changes.
2. After slice A:
   - `pnpm dev` → log in at `localhost:3000` → click the new toggle
     in the sidebar footer → verify `<html>` gains/loses `.dark`,
     dashboard chrome (sidebar bg, header, content) flips correctly.
   - Reload — verify `next-themes` reads localStorage and applies
     same mode. Verify "System" mode follows OS preference (toggle
     OS dark mode if testable; else screenshot the resolved class).
   - Verify scoped previews (theme editor live preview, page
     builder canvas) still respect their own mode toggle, NOT the
     dashboard's. (They should — they emit `dark-as-root` under
     `[data-theme-preview]` which is independent of `<html>.dark`.)
3. After slice B:
   - Hit `/dashboard/settings`, flip the new "Apply tenant theme to
     the dashboard chrome" Switch on. Save.
   - Page refreshes; chrome adopts the tenant's saved palette.
     Sidebar background, primary buttons, etc. match the editor's
     **Live site** preview. Toggle dashboard mode — dashboard
     chrome flips between the tenant's light and dark palettes.
   - Disable the Switch — chrome reverts to platform defaults.
   - Edit and save the tenant theme — `router.refresh()` after the
     editor's commit pulls the new palette into the chrome.
   - Verify `:root` rule from the chrome doesn't leak into scoped
     previews: open `/dashboard/theme`, switch the editor's mode
     to the OPPOSITE of the dashboard's mode — the inline preview
     should show the chosen-mode tenant palette, not the chrome's.
4. `pnpm typecheck`, `pnpm modules:check-mount-paths`,
   `pnpm modules:check-vercel-json` — all green.
5. `curl http://demo.localhost:3000/` — public tenant site
   unchanged (no leak from the dashboard chrome change).

## State

complete — workstream stood up. Next concrete work is **slice A
(dashboard mode toggle)**, landing as `update_02.md`.

## For the next session

Read `scratchpads/dashboard-theme-updates/update_01.md` (this file)
plus the latest `update_NN.md` in this folder. Branch off `main`
(currently `038964e`) — name it `dashboard-theme-updates/<slice>` so
the workstream is greppable across PR titles. Cut PR per slice; A
and B can stack (B off A) since they share files.

Pre-flight before starting slice A:
`supabase status` (start if down) / `pnpm install --frozen-lockfile`
/ `pnpm typecheck` (11/11) /
`pnpm modules:check-mount-paths && pnpm modules:check-vercel-json`.
If a worktree-less setup, symlink `.env.local` from the repo root.

Confirm with the user the three open questions in §"Open questions"
before any code lands.
