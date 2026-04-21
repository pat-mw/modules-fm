# update_02 — Workspace skeleton + Supabase CLI installed

## Goal
Execute getting-started §§1–2: get the Supabase CLI installed and stand up
the empty pnpm workspace so that `pnpm install` runs clean.

## What changed
- Installed Supabase CLI via `brew install supabase/tap/supabase` — 2.90.0 now
  on PATH. Needed for `supabase init` / `supabase start` in update_03.
- `git init` at repo root. No commits yet; will commit per-update later
  once the first real code lands (uncommitted scaffolding is fine for now).
- `package.json`: root workspace package. Mirrors the getting-started spec
  with two adjustments — `packageManager: "pnpm@10.32.1"` (installed version,
  not doc's 9.15) and an `engines.node` floor of 20 (the machine has 25,
  which is fine; the floor documents what's supported).
- `pnpm-workspace.yaml`: apps, packages, tooling.
- `.gitignore`: verbatim from getting-started.
- Directory skeleton: `apps/{web,docs}`, `packages/{db,env,auth,ui,tenant,orpc,module-kit,modules,domains,email}`, `tooling/{typescript-config,eslint-config,tailwind-config}`. All empty.
- `pnpm install` at root — clean, installs turbo 2.9.6 + typescript 5.9.3
  into root devDependencies, no workspace packages exist yet so nothing else
  linked. Generated `pnpm-lock.yaml` and `node_modules`.

## Decisions made
- **Commits deferred.** Not committing empty directories + root configs yet;
  first commit will land when tooling-config and env have real content, so
  a review shows a coherent seam. `.gitignore` is in place from the start so
  future `git add -A` behaves.
- **Kept pnpm 10 and Node 25** per update_01's decision; package.json reflects
  the installed pnpm and floors node at 20 per the doc's supported range.

## Open questions / blockers
- `supabase start` not run yet. Image pull is a multi-minute first-run cost.
  Will do it in update_03 alongside `.env.local` authoring so the keys we
  capture are consumed immediately.

## State
in progress — next: update_03 (`supabase init` + `supabase start`, then write `.env.local`).

## For the next session
Workspace is pristine and ready for package scaffolding. The tooling packages
(update_04) are next on the critical path after Supabase is running, because
every downstream package imports one of them. If `supabase start` fails on
image pulls, check Docker Desktop RAM allocation (docs say 4 GB minimum).
