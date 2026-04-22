# update_15b — CI drift check for `mount-paths.ts`

## Goal

Close the "CI drift check for `mount-paths.ts`" follow-up carried forward
from update_13 / update_14 / update_15. After `pnpm modules:sync`
regenerates `packages/modules/src/mount-paths.ts` locally, CI should
fail any PR whose committed version is out of sync with what the
current `MODULE_REGISTRY` would produce.

Small, self-contained PR. Stacks off PR #11 only because
`@modules-fm/modules` (and therefore the script being checked) doesn't
exist on `main` yet — PRs #7–#11 are still open at the time this
lands.

## What changed

- `packages/modules/scripts/mount-paths-codegen.ts` — new pure helper.
  `buildMountPathsFile()` returns `{ body, paths }`; the body string is
  byte-identical to what `sync.ts` wrote previously. Lifted out of
  `sync.ts` verbatim so the shared source-of-truth lives in one place.
- `packages/modules/scripts/sync.ts` — now imports
  `buildMountPathsFile()` instead of inlining the header template. No
  behaviour change for `pnpm modules:sync`.
- `packages/modules/scripts/check-mount-paths.ts` — new CI check. Calls
  `buildMountPathsFile()`, reads the committed file, compares byte-for-
  byte, exits non-zero on mismatch. Prints a minimal unified diff
  (first ≤10 changed lines) for quick inspection in CI logs, and tells
  the PR author exactly how to fix (`run pnpm modules:sync locally,
  commit the regenerated file, and push`).
- `packages/modules/package.json` — new `modules:check-mount-paths`
  script, wrapping `tsx --env-file-if-exists=../../.env.local`. Same
  env-loading pattern as `modules:sync` and `db:seed` (repo convention).
- `package.json` (root) — new `modules:check-mount-paths` script
  delegating through turbo (`--filter=@modules-fm/modules`).
- `turbo.json` — task entry for `modules:check-mount-paths` with
  `cache: false`. No `dependsOn` because the check reads files only,
  no DB migration needed.
- `.github/workflows/ci.yml` — new `Check mount-paths drift` step
  between Lint and Build. Inherits the same CI placeholder env block
  the Build step uses (the check transitively imports
  `@modules-fm/env/server` through the registry → db chain; env
  validation runs at import time, so placeholder values satisfy Zod
  without ever being dereferenced).
- `packages/modules/src/mount-paths.ts` — header comment updated from
  `(no CI check yet; follow-up)` to `catch drift via
  \`pnpm modules:check-mount-paths\``. Committed via a fresh
  `pnpm modules:sync` so the check itself stays green.

## Verification

| Check | Result |
|-------|--------|
| `pnpm install` | clean |
| `pnpm typecheck` | 11/11 pass |
| `pnpm modules:sync` | regenerates `mount-paths.ts` with updated header |
| `pnpm modules:check-mount-paths` (clean) | ✓ mount-paths.ts is up-to-date |
| `pnpm modules:check-mount-paths` after `echo 'export const DRIFT = true;' >> mount-paths.ts` | ✗ non-zero exit, prints unified diff + fix instructions |
| `git checkout packages/modules/src/mount-paths.ts` (restore clean state) | ✓ back to passing |

## Decisions made

- **Extract pure codegen into a sibling module** (`mount-paths-codegen.ts`)
  rather than duplicate the header template. Only one place in the
  codebase owns the generated file's shape; if the comment drifts,
  both scripts move together and the check stays accurate.
- **Check script does not touch the DB.** `modules:sync` has to (it
  upserts catalog rows) but the drift check has no reason to —
  mount-paths is a file-only artefact. Separate script, no
  `dependsOn`.
- **Placeholder env in CI mirrors the Build step's block.** The check
  transitively imports `@modules-fm/env/server`; validation runs at
  import time. Placeholder values satisfy the Zod schema. No
  dereferencing happens — the check only touches the module registry
  (which reaches into module manifests) and the filesystem.
- **`tsx --env-file-if-exists=../../.env.local`** in the script
  command. Matches `modules:sync` and `db:seed` — local dev gets
  real env, CI doesn't need the file.
- **Small independent PR stacked off #11.** The tip of the open PR
  chain. Branching off main would skip packages/modules entirely
  (doesn't exist there), so `pnpm modules:check-mount-paths` wouldn't
  run. Stacked is the minimum.
- **Minimal unified-diff output** in the error path, not a full
  character-accurate diff. CI logs are the consumption surface; a
  one-liner "run modules:sync locally" + first ≤10 changed lines is
  enough signal. Anything deeper is one `git diff` away locally.

## Open questions / blockers

- None. The drift check catches today's one moving part (the
  `MODULE_REGISTRY` → `mount-paths.ts` chain). If another generated
  file lands in `packages/modules/` later (e.g. a generated
  `block-schemas.ts`), the same `mount-paths-codegen.ts` pattern
  extends naturally.

## State

complete — clean pass + forced-drift failure locally verified; CI step
wired with placeholder env. No-op for feature work, closes one of the
open follow-ups.
