# update_03 — Supabase local stack + `.env.local` + doc corrections

## Goal
Execute getting-started §§3–4: initialise Supabase, bring up the local stack,
and write the root `.env.local`. Along the way, update the docs so the next
session doesn't rediscover the Supabase CLI 2.x naming changes.

## What changed
- `supabase/` — `supabase init` created `config.toml`, `.gitignore`, empty
  `snippets/`. Stack is up via `supabase start`. All 12 containers healthy
  (db, auth, kong, rest, realtime, storage, studio, mailpit, pg_meta,
  edge_runtime, analytics, vector; imgproxy and pooler stopped by default).
- `.env.local` — populated at repo root (gitignored by the root `.gitignore`
  we wrote in update_02). Uses the new Supabase key names:
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…`
  - `SUPABASE_SECRET_KEY=sb_secret_…`
- `docs/getting-started.md`:
  - §3 — replaced the old expected-output block (JWT anon/service_role keys
    + Inbucket) with the current CLI 2.x status output (Publishable/Secret
    keys + Mailpit + MCP endpoint). Dropped the "identical on every
    developer's machine" claim — the new per-project keys aren't guaranteed
    to be constant, so devs copy from their own `supabase status`. Added a
    "Heads up — key naming" callout explaining the Publishable/Secret vs
    anon/service_role rename.
  - §4 — `.env.local` template now uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
    and `SUPABASE_SECRET_KEY`.
  - §12 — troubleshooting: Inbucket → Mailpit.
- `docs/architecture.md`:
  - §14 — Inbucket → Mailpit; publishable/secret wording.
  - §15 — env table renames `NEXT_PUBLIC_SUPABASE_ANON_KEY` →
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` →
    `SUPABASE_SECRET_KEY`, with parenthetical noting the old names.
- `docs/monorepo.md`:
  - `@modules-fm/env` example uses `SUPABASE_SECRET_KEY`.
  - `@modules-fm/email` mentions Mailpit (with a parenthetical that Inbucket
    used to ship here on older CLI versions).

## Decisions made
- **Adopt the new Supabase key names natively.** This project is brand-new,
  so there's no migration pain; using `SUPABASE_SECRET_KEY` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` everywhere from day one avoids a
  second rename later and matches what the CLI actually prints. Note this
  means `packages/env`, `packages/auth`, seed scripts etc. should expect
  these names — no fallback to the old ones.
- **Do not commit the per-project Supabase keys to docs.** `supabase status`
  prints them on demand; devs copy them into their own gitignored
  `.env.local`. The scratchpad records them for this session only as a
  paper-trail of what was generated.
- **No seed data yet.** Supabase is up but empty — `public` schema is bare
  until `packages/db` lands in update_06 and `pnpm db:migrate` runs.

## Open questions / blockers
- None.

## State
complete — Supabase stack running, env file in place, docs synced.
Next: update_04 — `tooling/typescript-config`, `tooling/eslint-config`,
`tooling/tailwind-config`.

## For the next session
The Supabase stack is running at the standard local URLs (54321 API, 54322
Postgres, 54323 Studio, 54324 Mailpit). Keys for this machine live in
`.env.local` at the repo root. If `supabase status` shows something
different (e.g. after `supabase stop --no-backup` and a re-init), regenerate
`.env.local`. Everything downstream expects `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
and `SUPABASE_SECRET_KEY` — don't reintroduce the legacy `ANON_KEY` /
`SERVICE_ROLE_KEY` names.
