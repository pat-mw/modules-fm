# update_04 — Slice C: `pnpm modules:sync` — vercel.json regeneration + drift check

## Goal

Finish the `pnpm modules:sync` pipeline called for by architecture §7:

> Run `pnpm modules:sync` — this script:
>   - Runs Drizzle migrations for any new module tables.
>   - Upserts `modules` catalog rows with the manifest and Zod→JSON Schema snapshots.
>   - Regenerates `packages/modules/src/mount-paths.ts` for the reserved-paths check.
>   - Regenerates `vercel.json` cron entries.

Everything above except the last bullet already works (bootstrap
update_13–15b). Slice C lands **vercel.json regeneration** and its CI
drift check, mirroring the `mount-paths.ts` pattern so the same
generator-plus-check discipline covers both generated artefacts.

## Entry state

- Branch: `mvp-surfaces/update-04-modules-sync`, stacked off
  `mvp-surfaces/update-03-modules-ui` (PR #18 open, not yet merged).
- Pre-flight: `pnpm install --frozen-lockfile` clean, `pnpm typecheck`
  11/11 green, `pnpm modules:check-mount-paths` passes with CI-style
  placeholder env (`.env.local` not required for the check).
- `packages/modules/scripts/`:
  - `sync.ts` — regenerates `mount-paths.ts`, upserts catalog rows.
    No vercel.json work today.
  - `mount-paths-codegen.ts` — pure `buildMountPathsFile()` helper.
  - `check-mount-paths.ts` — CI drift check; reads the committed file
    and compares byte-for-byte.
- No `vercel.json` exists anywhere in the repo.
- `ModuleCapabilities['server']['cron']` in
  `packages/db/src/schema/core.ts` is typed as
  `{ slug: string; schedule: string }[]` — the source of truth for
  what a module can declare. Hero doesn't declare anything here.
- Naming convention (from `monorepo.mdx` → Naming Conventions):
  cron paths are `/api/cron/<module-slug>.<cron-slug>`.

## Plan

### Shape

Mirror the existing mount-paths split so both generated files share the
same discipline:

- `scripts/vercel-json-codegen.ts` — pure helper exporting
  `buildVercelJsonFile()` returning `{ body: string; crons: VercelCron[] }`.
  Iterates `MODULE_REGISTRY`, collects every
  `manifest.capabilities.server?.cron` entry, maps each to a Vercel
  cron object `{ path, schedule }` with `path =
  /api/cron/<moduleSlug>.<cronSlug>`, sorts by `path` for diff
  stability.
- `scripts/sync.ts` — imports `buildVercelJsonFile()` and writes it
  to `apps/web/vercel.json`. Logs `✓ N cron job(s)` like the
  mount-paths leg.
- `scripts/check-vercel-json.ts` — CI drift check. Same structure as
  `check-mount-paths.ts`: reads committed file, compares byte-for-byte,
  exits non-zero on mismatch, prints minimal unified diff + fix
  instructions.
- `apps/web/vercel.json` — committed initial output. With MVP's
  hero/links/shows none declaring cron, the file is:
  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "crons": []
  }
  ```
  Still worth committing: (a) the drift check needs something to diff
  against, (b) forces the pipeline to work end-to-end, (c) exercises
  the pattern that future cron-bearing modules will slot into.

### Why vercel.json lives in `apps/web/`, not the repo root

`apps/web` is the deployment target; in a Vercel monorepo the project's
Root Directory points at `apps/web`, and that's where Vercel reads
`vercel.json`. Repo-root vercel.json wouldn't be consulted. The
architecture spec doesn't specify location, but the cron **routes**
live at `apps/web/app/api/cron/[jobSlug]/route.ts` per architecture §4,
so the config lives next to them.

### Why empty crons, not omit the file

Architecture §7 lists vercel.json as one of the three things
`modules:sync` regenerates. The drift check is easier if the file
always exists (one shape, not two: "empty" vs "missing"). And the
day a cron module lands, the pattern is "same check catches the
drift" rather than "oh, we need to create the file now".

### No header comment in the JSON

vercel.json is plain JSON; no comment syntax. A `"//"` key or similar
injection would be ignored by Vercel today but is brittle. Instead:

- `vercel-json-codegen.ts` has the "GENERATED FILE" note as a code
  comment at the top, and it's shared between sync and check.
- `$schema` gives editors schema validation + hover, which signals to
  readers that this isn't an arbitrary config file.

A dev who edits `apps/web/vercel.json` by hand will fail
`modules:check-vercel-json` on their next PR and get the fix
instruction ("run `pnpm modules:sync` locally, commit, push") printed
right in the CI log — same discipline as mount-paths.

### Wiring

- `packages/modules/package.json` — add
  `modules:check-vercel-json` script, same `tsx --env-file-if-exists`
  prefix as the other two.
- `package.json` (root) — add
  `modules:check-vercel-json` delegating via turbo.
- `turbo.json` — add `modules:check-vercel-json` task entry,
  `cache: false`, no `dependsOn` (file-only check).
- `.github/workflows/ci.yml` — new `Check vercel.json drift` step
  between `Check mount-paths drift` and `Build`, inheriting the same
  placeholder env block (the codegen transitively imports the module
  registry → db → env chain just like mount-paths-codegen does).

### No other changes

- `apps/web/next.config.ts` — no new `transpilePackages` entry needed
  (nothing new is imported from a workspace).
- `apps/docs` — untouched.
- No new deps.

## Verification

1. `pnpm typecheck` — still 11/11 green.
2. `supabase status` up → `pnpm modules:sync` → expect:
   - `✓ mount-paths.ts regenerated`
   - `✓ 0 cron job(s)` (MVP registry has none)
   - `✓ modules synced`
   - `apps/web/vercel.json` unchanged after the run (already in
     its committed form).
3. `pnpm modules:check-mount-paths` — passes (regression).
4. `pnpm modules:check-vercel-json` — passes (new).
5. Forced-drift: append a line to `apps/web/vercel.json`, run
   `pnpm modules:check-vercel-json` → non-zero exit, unified-diff
   output, fix instruction. `git checkout` to restore.
6. `pnpm dev` (or `pnpm build` via CI) — should be unaffected. Next
   ignores unknown vercel.json keys in dev; the `$schema` attribute is
   also ignored.

## Decisions made

(To record as I implement — below is the plan-level set.)

- **Regenerate even when empty.** Drift check is simpler with one
  shape (file exists with empty array) than two (file exists vs.
  missing). Future-proof: the day a cron-bearing module lands, the
  check catches it without needing a "file might not exist" branch.
- **`apps/web/vercel.json`, not repo root.** Next.js app is the
  deployment target; Vercel reads vercel.json from the project's
  Root Directory, which for this monorepo is `apps/web`.
- **Separate codegen module + check script, mirroring mount-paths.**
  Keeps the generator pure (shared between sync and check), keeps
  the check DB-free (so it runs under the same CI env block), and
  makes the drift-check discipline uniform across all generated
  files. Easy pattern to extend (e.g. a generated
  `block-schemas.ts`) later.
- **Cron path format `/api/cron/<moduleSlug>.<cronSlug>`.** Documented
  naming convention from `monorepo.mdx`; the cron route file is
  already scoped to receive `[jobSlug]` which matches this shape.
- **`$schema` reference, no "//" comment injection.** The JSON-Schema
  link gives editors hover docs; relying on Vercel to ignore an
  injected comment key is fragile.

## Open questions / blockers

- None anticipated. The one subtlety — whether Vercel treats an
  unknown `$schema` key as an error — is resolved: Vercel ignores it
  (every real-world vercel.json in the wild has it), and we're not
  relying on Vercel for the drift check anyway.

## What changed

- `packages/modules/scripts/vercel-json-codegen.ts` (new) — pure
  `buildVercelJsonFile()` that walks `MODULE_REGISTRY`, collects every
  `capabilities.server?.cron` entry, maps each to
  `{ path: '/api/cron/<moduleSlug>.<cronSlug>', schedule }`, sorts by
  path, and returns `{ body, crons }`. Body is JSON with `$schema` +
  `crons`, 2-space indent, trailing newline.
- `packages/modules/scripts/check-vercel-json.ts` (new) — structural
  twin of `check-mount-paths.ts`. Reads `apps/web/vercel.json`,
  compares byte-for-byte against `buildVercelJsonFile().body`, exits
  non-zero on mismatch with the same minimal unified diff + fix
  instruction. DB-free.
- `packages/modules/scripts/sync.ts` — imports `buildVercelJsonFile`,
  writes to `apps/web/vercel.json` right after the mount-paths leg.
  New `regenerateVercelJson()` helper + `✓ N cron job(s)` log line.
- `apps/web/vercel.json` (new, generated) — initial output with empty
  `crons` array. `$schema` reference for editor affordance. None of
  hero/links/shows declare cron, so the file will stay at `[]` until
  the first cron-bearing module (likely `tickets`) lands.
- `packages/modules/package.json` — new `modules:check-vercel-json`
  script mirroring the `modules:check-mount-paths` shape (same
  `tsx --env-file-if-exists=../../.env.local` prefix).
- `package.json` (repo root) — new `modules:check-vercel-json`
  script delegating through turbo with `--filter=@modules-fm/modules`.
- `turbo.json` — new `modules:check-vercel-json` task entry,
  `cache: false`, no `dependsOn` (file-only check).
- `.github/workflows/ci.yml` — new `Check vercel.json drift` step
  between `Check mount-paths drift` and `Build`, inheriting the same
  placeholder env block. The codegen transitively imports the module
  registry → db → env chain, so Zod-validated env is needed at
  import time; placeholders satisfy the schema without ever being
  dereferenced.

## State

complete — slice C landed. Both drift checks pass locally with the
CI-style placeholder env, forced-drift fires the expected non-zero
exit + diff + fix instructions, typecheck is 11/11 green.

## Decisions made (as executed)

- **Regenerate even when empty.** Drift check is simpler with one
  shape (file exists) than two. Future cron-bearing modules slot in
  without needing a "file might not exist" branch.
- **`apps/web/vercel.json`, not repo root.** Vercel reads vercel.json
  from the project's Root Directory, which for a Next monorepo app
  targets `apps/web`. Cron route handlers live next door at
  `apps/web/app/api/cron/[jobSlug]/route.ts` per architecture §4.
- **Separate codegen module + check script, mirroring mount-paths.**
  One discipline across all generated artefacts. Easy to extend
  (e.g. a future generated `block-schemas.ts`) without inventing a
  new pattern.
- **`$schema` reference, no "//" comment injection.** Relying on
  Vercel to ignore an injected comment key is fragile; `$schema` is
  a standard JSON-editor convention and ignored by Vercel's runtime.
- **Cron path `/api/cron/<moduleSlug>.<cronSlug>`.** Documented
  convention from `monorepo.mdx` — same `[jobSlug]` shape the route
  handler will consume.

New during implementation:

- **Full-file management, not partial-key preservation.** The
  codegen owns the entire file contents. If a non-cron Vercel
  config (rewrites, headers) ever needs to live here, extend the
  codegen template rather than teach sync.ts to merge keys. Keeps
  the drift check trivial — byte-for-byte equality, not structural.

## Verification

- `pnpm typecheck` — 11/11 green.
- `pnpm modules:check-mount-paths` (CI placeholder env) —
  `✓ mount-paths.ts is up-to-date`.
- `pnpm modules:check-vercel-json` (same env) —
  `✓ vercel.json is up-to-date`.
- Forced-drift: appended a stray newline to `apps/web/vercel.json`,
  reran the check → non-zero exit, unified diff printed, fix
  instruction ("run `pnpm modules:sync` locally, commit, push")
  shown. Regenerated clean via the codegen to restore.
- Full `pnpm modules:sync` not re-run this session (requires
  Supabase up for the catalog upsert leg); the two parts that are
  file-only — mount-paths regeneration and vercel.json regeneration
  — are verified via their respective drift checks.

## Open questions / blockers

- None.

## For the next session

Slice C is done. Next is **slice D** — `/admin/modules` and
`/admin/tenants`, platform-admin-gated by `profiles.isPlatformAdmin`.
That extends the `admin` router in `packages/orpc` and reads from the
`modules` catalog rows that `modules:sync` now reliably maintains.
Branch off `main` once the current stack (PR #18 slice B + this
slice's PR) lands. If the stack is still open when slice D starts,
branch off this slice's head. The `vercel.json` file is fully
code-owned from here on — treat hand-edits as CI bugs, not
customisation points.
