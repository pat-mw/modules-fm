# update_01 — `shadcn-cli` workstream kickoff

## Goal

Restore the `pnpm dlx shadcn@latest add …` flow in this turborepo so
future module work (slices F/G/H of `mvp-surfaces` and beyond) can
install primitives via the CLI instead of fetching registry JSON by
hand and rewriting imports.

This update is the **workstream kickoff**: directory stood up, plan
committed, branch + PR opened. The actual config edits land in
`update_02.md` (single small commit, three-file diff) and verification
in `update_03.md`.

## Why this is its own workstream

Not in `mvp-surfaces/` because it's tooling/infrastructure, not a
product slice on the MVP-surfaces slice plan. Not in `bootstrap/`
because that workstream is archived. Single-purpose, small enough that
one PR will likely cover plan + fix + verification + doc updates —
the user has already greenlit keeping it in a single PR.

## Entry state

- Branch `shadcn-cli/update-01-restore-cli`, cut off `origin/main` (up
  to date as of fetch — last commit `988b2f6` "Merge pull request #28
  from pat-mw/fix/domains-dns-records").
- Clean working tree.
- The previous workstream (`mvp-surfaces/update_09`) is already merged
  to `main` and is unrelated.
- All seven+ "handrolled" primitives currently in
  `packages/ui/src/components/` (button, card, dialog, dropdown-menu,
  form, input, label, table, textarea, tooltip) stay put. They are not
  rewritten by this slice.

## Plan reference

The full diagnosis and per-file plan is in
[`scratchpads/shadcn-cli/plan.md`](./plan.md). One-paragraph summary:

The shadcn CLI fails on this repo because its
`getProjectInfo`/`getTsConfigAliasPrefix` walk needs at least one
tsconfig `paths` prefix matching `./`, `./src/`, `./app/`, or
`./resources/js/`. Neither `apps/web/tsconfig.json` nor
`packages/ui/tsconfig.json` declares `paths`. The bootstrap-era
hypothesis ("`tailwind.config = ""` trips the CLI") was wrong — the
official `templates/next-monorepo` uses the same shape. Fix is three
small config additions: `paths` to both tsconfigs, plus a new
`apps/web/components.json` modelled on the official monorepo template.

## Slice plan (within this workstream)

| # | Update | What it lands |
|---|--------|---------------|
| 01 | This file | Workstream + branch + PR. No code. |
| 02 | `update_02.md` | The three-file config diff. Run `pnpm typecheck` clean. |
| 03 | `update_03.md` | End-to-end CLI verification (install a primitive from each workspace; confirm typecheck + dev render). Doc updates: `apps/docs/content/docs/monorepo.mdx`, the carry-forward note in `mvp-surfaces/update_01.md`, and the "for the next session" note in `.claude/commands/warm.md` if needed. |

If `update_02` blows the typecheck or the CLI install in `update_03`
emits surprising imports, the workstream branches further. Otherwise
expect to land all three updates inside the single PR.

## Ground rules carried forward

Non-obvious decisions/gotchas already established that this slice has
to respect:

- **`@modules-fm/ui` package-name self-imports** stay the canonical
  import style (bootstrap/update_07). Adding tsconfig `paths` is
  additive — TS resolves via package `exports` today and continues to.
- **`radix-ui` meta package, not per-primitive `@radix-ui/*`**
  (bootstrap/update_07). The current shadcn registry's
  `new-york-v4/<name>.json` declares `radix-ui` as the only Radix dep,
  so CLI installs won't drift away from this convention.
- **Workspace packages must be in `apps/web/next.config.ts`'s
  `transpilePackages`** (bootstrap/update_14/17). Already covered for
  `@modules-fm/ui`; no new packages are introduced.
- **`apps/docs` is pinned to fumadocs v16** (bootstrap/update_18). Don't
  touch it while updating monorepo docs.
- **Vercel Platforms blocks live in `apps/web`, not `packages/ui`**
  (bootstrap/update_17, mvp-surfaces/update_01). That decision stands
  even after the CLI is fixed — it's a separation-of-concerns call,
  not a CLI workaround. The `mvp-surfaces/update_01.md` ground rule
  needs the *reasoning* corrected (CLI is fine; blocks live in
  `apps/web` because they import app-specific server actions), not the
  decision itself.

## What changed this update

- `scratchpads/shadcn-cli/` directory created.
- `scratchpads/shadcn-cli/plan.md` — full diagnosis + per-file plan
  (verbatim copy of the approved plan).
- `scratchpads/shadcn-cli/update_01.md` — this file.
- Branch `shadcn-cli/update-01-restore-cli` cut off `origin/main`.

## Decisions made

- **One PR for the whole workstream**, per the user's directive. The
  changes are tightly coupled (config + verification + doc update) and
  the diff is small.
- **Don't migrate existing primitives.** Re-running the CLI on the
  current 10 primitives would just produce byte-identical files
  (registry JSON is what we already used). Skip the churn.
- **Don't touch `apps/ui-smoke`** even though it's symmetrical to
  `apps/web`. We don't `shadcn add` from there, and the smoke app's
  job is to be the minimal Next runtime — adding `paths` would dilute
  that.

## Open questions / blockers

- **CLI version pinning.** If `update_03` fails with "Invalid
  configuration" even after the config fix, the next move is to pin
  shadcn to the version used by the official `templates/next-monorepo`
  template (`gh api
  repos/shadcn-ui/ui/contents/templates/next-monorepo/package.json`)
  rather than `@latest`. Flagging here so the next session doesn't
  spend time re-diagnosing.

## State

complete — workstream stood up. Next concrete work is `update_02.md`
(the three-file config diff).

## For the next session

Read `scratchpads/shadcn-cli/plan.md` for the full diagnosis and
target diff. Make exactly the three edits listed under "What to
change" §1, §2, §3. Run `pnpm install --frozen-lockfile` (should be a
no-op) then `pnpm typecheck` — expect 11/11 green. Commit as
`shadcn-cli: update_02 — tsconfig paths + apps/web/components.json`.

Then in `update_03.md`, run the verification steps from
`plan.md` §"Verification": install `@shadcn/separator` from `apps/web`,
install something else (e.g. `@shadcn/popover`) from `packages/ui`,
spot-check the generated source uses `radix-ui` meta + the
`@modules-fm/ui/lib/utils` import. Update `apps/docs/content/docs/monorepo.mdx`
to strike the "by hand" caveat and the
`mvp-surfaces/update_01.md` ground rule's reasoning (keep the
"blocks-in-apps/web" decision, fix the *why*).

Pre-flight: `git status` clean, `supabase status` (only relevant for
`update_03` step 5 where we boot the dev server to spot-check the
primitive renders).
