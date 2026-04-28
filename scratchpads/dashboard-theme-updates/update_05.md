# update_05 — Slice C / Sub-slice 1: schema + public dual-emit

## Goal

First of three sub-slices implementing slice C from update_04.md.
Lands the schema flag and the public layout's dual-emit behaviour.
**No UI** — verify via direct DB write + curl. Sub-slice 2 ships
the toggle block; sub-slice 3 wires editor + dashboard previews.

## Entry state

- Branch `dashboard-theme-updates/update-05-visitor-mode-public`,
  stacked on slice C scoping doc (#76).
- `tenant_settings` table from slice B is shipped (#75).
- `next-themes` already mounted at `apps/web/app/providers.tsx`
  with `attribute="class"`, `defaultTheme="system"`, `enableSystem`,
  `disableTransitionOnChange`. Active on every origin including
  the tenant subdomain (because the root provider wraps the entire
  app tree).

## Deviation from the scoping doc

The scoping doc (update_04.md) recommended a custom cookie +
inline FOUC `<script>` because it argued **"don't use next-themes
on the tenant origin"**. On revisit, `<ThemeProvider>` is **already
mounted root-wide** so the tenant origin gets next-themes for
free — the doc's premise was wrong. Using next-themes on the
tenant origin is now strictly simpler:

- No new cookie code (next-themes uses localStorage; per-origin
  isolation is automatic)
- No new inline script (next-themes ships its own FOUC blocker)
- Toggle block (sub-slice 2) just uses `<ToggleTheme>` from slice
  A directly — zero customisation
- One theme system across dashboard + tenant rather than two

**One known consequence — accepted, flagged for follow-up.** With
`defaultTheme="system"`, first-time visitors to a `userToggleable=true`
tenant see their OS preference, not the artist's `defaultMode`.
The scoping doc said `defaultMode` should be the initial mode for
no-cookie visitors. To honour that exactly, the root
`<ThemeProvider>` would need to be re-architected per-origin
(dashboard mounts with `defaultTheme="system"`; tenant mounts with
`defaultTheme={tenant.defaultMode}`). That's a bigger refactor
than this sub-slice; flagged in the follow-ups section below.

## What changed

### Schema (no migration — JSONB type extension only)

- **`packages/db/src/schema/core.ts`** — extends the `TenantTheme`
  type with `userToggleable?: boolean`. Same wide-DB / narrow-Zod
  pattern the rest of the JSONB shapes use.

### Validator + serialiser type

- **`packages/tenant/src/theme.ts`** — `themeUpdateInputSchema`
  gains `userToggleable: z.boolean().optional()`. `SerializableTheme`
  gains the same optional key so the serialiser's input type
  accepts it.

### oRPC handler round-trips the flag

- **`packages/orpc/src/routers/tenants.ts`** — `updateTheme`'s
  `nextTheme` constructor adds `userToggleable: input.userToggleable
  ?? false`, defaulting to false on writes that omit it. The
  `bustTenantCaches` call already invalidates the resolver cache,
  so save → curl shows the new render shape immediately.

### Public layout — dual-emit when flag is on

- **`apps/web/app/s/[host]/layout.tsx`** — branches on
  `tenant.theme.userToggleable`:
  - **`true`**: emit `:root { ...light vars } .dark { ...dark vars }`
    (two `serializeThemeToCss` calls, same shape slice B uses for
    the dashboard chrome). Skip the `<div className="dark">`
    wrapper — `<html>.dark` is owned by the root-mounted
    `next-themes` and a static wrapper would conflict with the
    runtime toggle.
  - **`false` (default)**: identical to pre-slice behaviour —
    single mode emit, `.dark` wrapper based on `defaultMode`.

## Verification

End-to-end via direct DB write + curl. Both paths confirmed.

### `userToggleable = true`

```bash
docker exec -i supabase_db_modules-fm psql -U postgres -d postgres \
  <<<"UPDATE tenants SET theme = jsonb_set(theme, '{userToggleable}', 'true'::jsonb) WHERE slug='demo';"
# clear .next cache + restart dev server
curl -s http://demo.localhost:3000/ | python3 -c '...'
# → 1 <style> block, selectors=[":root", ".dark"],
#   :root --background = oklch(0.9692 0.0192 343.9344) (LIGHT)
#   .dark --background = oklch(0.1808 0.0535 313.7159) (DARK)
# → no <div className="dark"> wrapper
```

### `userToggleable = false` (post-revert)

```bash
docker exec -i supabase_db_modules-fm psql -U postgres -d postgres \
  <<<"UPDATE tenants SET theme = theme - 'userToggleable' WHERE slug='demo';"
# clear .next cache + restart dev server
curl -s http://demo.localhost:3000/ | python3 -c '...'
# → 1 <style> block, selectors=[":root"],
#   :root --background = oklch(0.1808...) (defaultMode='dark', so dark vars)
# → <div class="dark"> wrapper present
```

### Typecheck + drift checks

- `pnpm typecheck` 13/13 green.
- No module-graph changes; mount-paths / vercel-json drift checks
  not re-run (no module touched).

### Cache-busting note

Direct SQL writes don't go through `tenants.updateTheme` and so
don't call `bustTenantCaches`. To verify after a manual write, the
`.next` cache had to be deleted and the dev server restarted.
Once sub-slice 3 lands the editor Switch, the proper save path
will bust automatically.

## Decisions made

- **Use root-mounted next-themes on the tenant origin** instead
  of a custom cookie + inline script. Strictly simpler given the
  existing infrastructure. See "Deviation from the scoping doc"
  above for the reasoning + the one known consequence.
- **Default `userToggleable` to `false` in the oRPC handler.**
  Existing rows with no key behave exactly as before; new writes
  that omit the key persist `false` explicitly so the value
  round-trips deterministically.
- **Skip the `<div className="dark">` wrapper when the flag is
  on.** Forcing a static wrapper would fight against next-themes'
  runtime class management. The `<html>.dark` class set by
  next-themes engages all `dark:` Tailwind variants regardless
  of where the `.dark` ancestor is.

## Editor Switch (folded in mid-slice)

Initial sub-slice 1 had no UI — the user flagged "where does the
tenant edit this prop?" while reviewing PR #77. Adding the Switch
to the existing **Other** tab is a tiny incremental change and
without it the feature is unreachable to artists. Done in the
same PR rather than its own sub-slice.

### Plumbing

- `ThemeDraftShape` (`apps/web/collections/theme-draft.ts`) gains
  optional `userToggleable: boolean`. `canonicalThemeJson` includes
  it in the dirty-state hash so flipping the switch dirties the
  row and saves cleanly.
- `InitialTheme` and `normaliseTheme` in
  `theme-editor.tsx` mirror the same shape; `setUserToggleable`
  callback added next to `setMode` (same `mutateDraft` path).
- `commitTheme` server action's `CommitThemeResult` extends the
  return shape with `userToggleable: boolean`. The action passes
  the input through to `tenants.updateTheme` and reads the
  persisted value back out.
- Theme editor's RSC page (`page.tsx`) now seeds
  `initialTheme.userToggleable` from the DB row.
- `OtherControlsPanel` accepts `userToggleable` + `setUserToggleable`
  props and renders a `<Switch>` row at the bottom of the tab.

### Verified end-to-end

Editor → flip Switch → dirty banner → Save → DB persists
`theme.userToggleable: true` → `bustTenantCaches` invalidates the
resolver → `curl http://demo.localhost:3000/` returns dual-emit
HTML with `:root { ...light... } .dark { ...dark... }` and **no**
`<div class="dark">` wrapper. Then flip Switch off → Save →
single-mode emit + wrapper restored.

## Follow-ups (not this sub-slice)

- **First-time visitor mode = `defaultMode`, not system.**
  Requires moving `<ThemeProvider>` out of the root layout into
  per-origin layouts: dashboard mounts with `defaultTheme="system"`,
  tenant mounts with `defaultTheme={tenant.defaultMode}`. Fits
  naturally inside sub-slice 3 (editor + preview re-wiring) which
  already touches per-origin theming.
- **Toggle block** lives in sub-slice 2 — without it, the artist
  can flip the flag but visitors still have no UI to actually
  switch modes (next-themes resolves to system pref by default).
- **Dashboard preview re-wiring** (page builder canvas + preview
  route inheriting `<html>.dark` when `userToggleable=true`) lives
  in sub-slice 3.
- **CSP nonce** for inline scripts — N/A here (we don't add one)
  but next-themes' own inline script will need a nonce strategy
  if/when CSP gets tightened. That's a platform-wide concern, not
  this slice.

## State

complete — committed locally on
`dashboard-theme-updates/update-05-visitor-mode-public`. Ready to
push + PR (stacked on #76).
