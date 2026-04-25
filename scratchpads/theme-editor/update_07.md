# update_07 — docs + verification sweep + workstream close

## Goal

Close the theme-editor workstream. Ship the canonical doc at
`apps/docs/content/docs/theme.mdx`, thread it into the sidebar,
fix the stale `TenantTheme` snippet in `architecture.mdx`, and
drop a per-PR verification checklist into the workstream so
reviewers (or future-me) can smoke-test each PR without
re-deriving what changed.

## What changed

- **`apps/docs/content/docs/theme.mdx`** (new). 7-section doc:
  premise (theme IS shadcn CSS variables), storage shape,
  rendering path (including the `<style>` + fonts `<link>`
  emitted by the tenant layout), the 4 editor surfaces (preset
  paste, fonts, controls, preview tabs), the `<ThemePreviewBridge>`
  architecture + security, custom-domain cache busting, and
  flagged follow-ups.
- **`apps/docs/content/docs/meta.json`** — added `theme` between
  `page-builder` and `tanstack-db-collections`.
- **`apps/docs/content/docs/architecture.mdx`** — replaced the
  stale `TenantTheme` stub type (the old
  `{ colors, font, logoAssetId, favicon }` shape from
  `mvp-surfaces/` planning) with the shipped
  `{ vars: { light?, dark? } }` shape + a pointer to the new
  theme doc.
- **`scratchpads/theme-editor/verification-outstanding.md`**
  (new). Per-PR smoke checklists for #30 – #36. Shared
  pre-flight block + gotcha about `unstable_cache` persisting
  across dev restarts.

## Decisions made (as executed)

1. **Own doc page, not a section inside `architecture.mdx`.**
   The theme surface is load-bearing for every downstream
   visual concern — component design, custom-domain theming,
   future asset-picker integration. Worth a dedicated page that
   reviewers + future contributors can link to.
2. **Inline the full rendering path snippet in the doc.** The
   layout code is short and future-proof (it's the canonical
   write path). Having it in the doc rather than just linking
   to the file means the doc still reads usefully when the
   line numbers drift.
3. **Keep the registry-theme JSON + raw-CSS paste formats
   documented here, not just in `update_05.md`.** The editor
   has a first-class paste surface; docs should tell new users
   where to get themes from (shadcn/create, tweakcn) without
   making them read the scratchpad.
4. **Per-PR verification sheet lives in the workstream
   directory**, not `mvp-surfaces/verification-outstanding.md`.
   Keeps that workstream's list uncluttered; the theme-editor
   file is self-contained and can be archived or deleted when
   all 7 PRs merge.

## Open questions / blockers

None.

## State

complete — docs shipped, `meta.json` wired, `architecture.mdx`
updated, per-PR verification checklist in place.

## Workstream close

Seven PRs opened (one per update). All branches stack:

| Update | PR | Lands |
|---|---|---|
| 01 kickoff | #30 | Workstream scaffolding — docs-only. |
| 02 core foundation | #31 | `serializeThemeToCss`, `SHADCN_DEFAULTS`, `tenants.updateTheme`, tenant-layout `<style>` injection, 126 vitest tests + drift assertions. |
| 03 editor shell | #32 | `/dashboard/theme` rewrite, mode switcher, grouped controls, debounced save, scoped shadcn-primitive preview. |
| 04 fonts | #33 | `packages/tenant/src/fonts.ts`, 18 tests, `FontPickerCard`, runtime Google Fonts `<link>` loading. |
| 05 preset paste | #34 | `parseThemePreset`, 17 tests, `PresetImportCard` with diff preview + merge/replace. |
| 06 live preview | #35 | `SitePreviewPanel` iframe + `postMessage` bridge + page switcher + fallback Components tab. |
| 07 docs + close | #36 | `theme.mdx`, sidebar entry, `architecture.mdx` patch, per-PR verification sheet. |

Merge order (top → bottom): #30 → #31 → #32 → #33 → #34 → #35 →
#36. Each PR's base updates automatically as the parent merges;
rebase is usually unnecessary unless the carry-forward rule
("rebase stacked PRs after parent merges") kicks in from a
squash-merge rewriting parent history.

## For the next session

Theme-editor workstream is complete. Natural follow-ups (flagged
in `update_01.md` and `theme.mdx`):

- **Class-based dark-mode toggle on tenant sites.** v1 uses
  `prefers-color-scheme`; a tenant-chrome slice can add a
  user-facing toggle without reshaping storage.
- **Logo + favicon asset picker.** Gated on the asset pipeline.
- **OKLCH colour picker component.** Polish over v1 text input.
- **Build-time Google Fonts optimisation.** Curated list →
  `next/font/google` at build time for the common case.
- **Theme preset gallery.** Pre-bundle popular themes as one-click
  buttons above the paste box.
- **`bustTenantCaches` extraction.** Now duplicated in four
  routers — `tenantModules`, `admin`, `pages`, and `tenants`
  (the copy this workstream added). Extracting to
  `packages/orpc/src/cache-bust.ts` is a focused cross-router
  refactor.

If picking up anything above, stand up a new workstream
(`scratchpads/<feature>/`) or extend `mvp-surfaces/` if the
scope fits a single slice.

Pre-flight (shared): `supabase status || supabase start`,
`pnpm install --frozen-lockfile`, `pnpm typecheck` (11/11),
`pnpm -F @modules-fm/tenant test` (160), `pnpm db:seed`.
