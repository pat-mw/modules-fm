# Handoff prompt for the next session

Paste-in prompt. Self-contained. Reads kickoff + latest, then
starts work.

```
/warm

We're continuing the `scratchpads/theme-editor/` workstream.

Read these first, in order:
  1. scratchpads/theme-editor/update_01.md  — workstream kickoff (slice plan, ground rules, data model, pre-committed decisions)
  2. scratchpads/theme-editor/update_13.md  — most recent slice (controls split into tabs, preview pinned right, color categories, layout fix)

Don't read every update_NN.md end-to-end — only open one if a
specific decision lands you there. The kickoff names which slice
owns which decision.

## What's open

Two follow-up slices were planned at the end of update_13:

A. **update_14 — font picker rebuild (full Google Fonts + searchable).**
   Current picker (`apps/web/app/(platform)/dashboard/(shell)/theme/_components/font-picker-card.tsx`)
   is a shadcn `DropdownMenu` over a 36-family curated list. UI
   says "type any font" but only the Custom… escape-hatch row
   accepts free text. Plan:
   - Replace `DropdownMenu` with shadcn `Command` (cmdk) inside a
     `Popover`. `<CommandInput>` filters live; `<CommandList>`
     virtualises so 1500+ items render fine.
   - Source: bundle a static snapshot of Google Fonts metadata at
     `packages/tenant/src/google-fonts.ts` (family + category,
     ~150KB gzipped). Add a `pnpm` task to refresh the snapshot
     from the Google Fonts API metadata endpoint.
   - Keep the curated 36 as a "Featured" group at the top.
   - Render visible items in their own family — only AFTER the
     user has selected one before (prevents flooding the
     dashboard with `<link>` requests).
   - Custom… stays as the explicit free-text escape hatch.
   - Reuse `googleFontsHref` for loading. The 5-family cap is
     fine — the artist still only loads what they pick.

B. **update_15 — shadow controls.** New `ShadowControlsCard` in
   the **Other** tab. Sliders for `--shadow-x`, `--shadow-y`,
   `--shadow-blur`, `--shadow-spread`, `--shadow-opacity` plus a
   `<ColorSwatchPicker>` for `--shadow-color`. Live preview of
   the resulting `box-shadow`. Auto-compute the 8-step scale
   (`--shadow-2xs` → `--shadow-2xl`) from the components
   (tweakcn's pattern) so the artist edits one shadow and the
   whole scale updates. Wire `globals.css` `@theme inline` so
   shadcn primitives that consume `shadow-md` etc. respect the
   override.

C. **update_16 — spacing + tracking + secondary fonts.** Single
   `--spacing` slider (default `0.25rem`). Tracking: single base
   slider OR six sliders for the scale (decide on first contact
   with the UI — single base is simpler). Extend the font picker
   from update_14 to four rows: Sans / Display / Serif / Mono.

Recommended order: A → B → C. A is small and clean; B has the
biggest visual impact; C is mostly mechanical once A lands.

## Ground rules carried forward

- **PR stack model stays.** Stack on the parent branch with
  `gh pr create --base <previous-branch>`. Don't close parent
  PRs — they preserve scratchpad history. See the user's memory
  note on stacked-PR rebasing if a parent merges before yours.
- **`@modules-fm/tenant` is server + client safe.** Subpath
  exports (`/theme`, `/fonts`) must stay that way — the editor's
  client components import from them.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`.** `@modules-fm/tenant` already is; new
  workspace packages need adding.
- **Google Fonts loading is runtime CDN, not `next/font/google`.**
  Per pre-committed decision in update_01 — `next/font/google`
  requires static imports, doesn't fit the dynamic-pick model.
- **Match runtimes when verifying.** Use `pnpm dev` (Next App
  Router) for any runtime check. No Vite smoke apps.
- **The theme IS the set of shadcn CSS variables.** No custom
  token layer. Every editable key maps 1:1 to a var in
  `packages/ui/src/styles/globals.css`.

## Pre-flight (run before writing code)

```bash
cd /Users/patmw/dev/modules-fm
git fetch origin main
supabase status || supabase start
pnpm install --frozen-lockfile
pnpm typecheck                       # expect 11/11 green
pnpm modules:check-mount-paths
pnpm modules:check-vercel-json
pnpm db:seed                         # idempotent
```

Test creds: `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` in
repo-root `.env.local`.

## Branch + PR

Latest tip: `theme-editor/update-13-editor-layout` (PR #45),
based on `theme-editor/update-12-inline-preview` (PR #44).

If the rebase chain (PRs #35 → #45 onto main) has been completed
in a prior session, start update_14 by branching off the
rebased `update-13-editor-layout`:

```bash
git fetch origin
git checkout -b theme-editor/update-14-font-picker origin/theme-editor/update-13-editor-layout
```

If the rebase chain is still outstanding, finish that first
(see scratchpads/theme-editor/update_13.md "Rebase status"
section, if present).
```
