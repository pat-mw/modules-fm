# Getting Started — Local Development

This guide takes you from an empty directory to a running local dev environment where you can:

- Sign up a user
- Create a tenant (artist)
- Visit their microsite at `http://demo.localhost:3000`
- Add blocks in the page builder
- Enable a module and see its routes light up

**Zero cloud accounts required.** No Vercel, no Supabase cloud, no domain, no Stripe. Everything runs on your machine via Docker.

---

## 1. Prerequisites

Install these if you don't have them:

| Tool              | Version    | How to install                                                              |
|-------------------|------------|-----------------------------------------------------------------------------|
| **Docker**        | latest     | [docker.com/get-started](https://docker.com/get-started) — you already have this |
| **Node.js**       | 20.x or 22.x | [nodejs.org](https://nodejs.org) or via `fnm` / `nvm`                        |
| **pnpm**          | 9.x+       | `corepack enable pnpm` or `npm i -g pnpm`                                   |
| **Supabase CLI**  | latest     | `brew install supabase/tap/supabase` (mac) or see [supabase docs](https://supabase.com/docs/guides/local-development/cli/getting-started) |
| **Git**           | any recent | [git-scm.com](https://git-scm.com)                                          |

Verify:

```bash
docker --version        # Docker version 24+
node --version          # v20.x or v22.x
pnpm --version          # 9.x+
supabase --version      # 1.x+
```

Make sure **Docker Desktop is running** before proceeding — the Supabase CLI needs it to start containers.

---

## 2. Initialise the Repo

From the directory where your starter docs live:

```bash
cd ~/code/modules-fm   # wherever you copied the starter kit

# Turn it into a git repo
git init
git add .
git commit -m "docs: starter kit"
```

Now scaffold the pnpm workspace skeleton:

```bash
# Root package.json
cat > package.json <<'EOF'
{
  "name": "modules-fm",
  "private": true,
  "packageManager": "pnpm@9.15.0",
  "scripts": {
    "build":       "turbo build",
    "dev":         "turbo dev",
    "lint":        "turbo lint",
    "typecheck":   "turbo typecheck",
    "db:generate": "turbo db:generate --filter=@modules-fm/db",
    "db:migrate":  "turbo db:migrate --filter=@modules-fm/db",
    "db:push":     "turbo db:push --filter=@modules-fm/db",
    "db:studio":   "turbo db:studio --filter=@modules-fm/db",
    "db:seed":     "turbo db:seed --filter=@modules-fm/db",
    "modules:sync":"turbo modules:sync --filter=@modules-fm/modules",
    "supabase:start": "supabase start",
    "supabase:stop":  "supabase stop",
    "supabase:status":"supabase status"
  },
  "devDependencies": {
    "turbo": "^2.3.0",
    "typescript": "^5.6.0"
  }
}
EOF

# pnpm workspace config
cat > pnpm-workspace.yaml <<'EOF'
packages:
  - apps/*
  - packages/*
  - tooling/*
EOF

# .gitignore
cat > .gitignore <<'EOF'
# deps
node_modules
.pnpm-store

# builds
.next
.turbo
dist
out
*.tsbuildinfo

# env
.env
.env.local
.env.*.local

# supabase local
supabase/.branches
supabase/.temp

# IDE
.vscode
.idea
.DS_Store

# logs
*.log
npm-debug.log*
pnpm-debug.log*
EOF

# Create the workspace directories
mkdir -p apps/web apps/docs
mkdir -p packages/{db,env,auth,ui,tenant,orpc,module-kit,modules,domains,email}
mkdir -p tooling/{typescript-config,eslint-config,tailwind-config}

pnpm install
```

---

## 3. Start the Local Supabase Stack

Initialise Supabase in the repo. This creates a `supabase/` directory with local config:

```bash
supabase init
```

Start the stack — this pulls and runs Docker containers for Postgres, Auth (GoTrue), Storage, Studio, and Mailpit (local email):

```bash
supabase start
```

First run takes a few minutes to pull images. When it finishes, `supabase status` prints something like:

```
╭──────────────────────────────────────╮
│ 🔧 Development Tools                 │
├─────────┬────────────────────────────┤
│ Studio  │ http://127.0.0.1:54323     │
│ Mailpit │ http://127.0.0.1:54324     │
│ MCP     │ http://127.0.0.1:54321/mcp │
╰─────────┴────────────────────────────╯

╭──────────────────────────────────────────────────────╮
│ 🌐 APIs                                              │
├────────────────┬─────────────────────────────────────┤
│ Project URL    │ http://127.0.0.1:54321              │
│ REST           │ http://127.0.0.1:54321/rest/v1      │
│ GraphQL        │ http://127.0.0.1:54321/graphql/v1   │
│ Edge Functions │ http://127.0.0.1:54321/functions/v1 │
╰────────────────┴─────────────────────────────────────╯

╭───────────────────────────────────────────────────────────────╮
│ ⛁ Database                                                    │
├─────┬─────────────────────────────────────────────────────────┤
│ URL │ postgresql://postgres:postgres@127.0.0.1:54322/postgres │
╰─────┴─────────────────────────────────────────────────────────╯

╭──────────────────────────────────────────────────────────────╮
│ 🔑 Authentication Keys                                       │
├─────────────┬────────────────────────────────────────────────┤
│ Publishable │ sb_publishable_…                               │
│ Secret      │ sb_secret_…                                    │
╰─────────────┴────────────────────────────────────────────────╯
```

The keys are **local-dev-only** — they're generated per-project by the CLI and the stack warns `Do not use in production`. They can differ between machines; copy them from *your* `supabase status` into your `.env.local` below (they're gitignored).

> **Heads up — key naming (Supabase CLI 2.x):** the CLI now prints `Publishable` and `Secret` instead of the older `anon key` and `service_role key`. Same two concepts, different names: publishable is the client-safe key (replaces anon) and secret bypasses RLS (replaces service_role). This repo's env uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` accordingly.

Useful URLs:

- **Studio** (visual DB explorer): `http://127.0.0.1:54323`
- **Mailpit** (catches all outbound email): `http://127.0.0.1:54324`
- **Postgres**: direct connection at `127.0.0.1:54322` (user `postgres`, pass `postgres`, db `postgres`)

When you're done for the day: `supabase stop`. Your data persists until you `supabase stop --no-backup` or `supabase db reset`.

---

## 4. Create the Root Environment File

Create `.env.local` at the repo root. Turbo 2.x reads it and propagates declared env vars to the right workspaces.

```bash
# Get the fresh values
supabase status
```

Then:

```bash
cat > .env.local <<'EOF'
# ── Platform identity ────────────────────────────────────────────────
NEXT_PUBLIC_ROOT_DOMAIN=modules.fm
NEXT_PUBLIC_APP_URL=http://localhost:3000

# ── Supabase (values from `supabase status` — local-dev only, gitignored) ──
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<paste the Publishable key from supabase status>
SUPABASE_SECRET_KEY=<paste the Secret key from supabase status>

# ── Vercel (not needed in dev — stubbed) ─────────────────────────────
DEV_STUB_VERCEL=true
# VERCEL_TOKEN=
# VERCEL_TEAM_ID=
# VERCEL_PROJECT_ID=
EOF
```

> **Note:** `NEXT_PUBLIC_ROOT_DOMAIN` stays `modules.fm` even in dev. The middleware's host parser treats `*.localhost` as equivalent to `*.modules.fm` for tenant-matching. You don't have to use `localhost` as the root domain.

---

## 5. Scaffold the Packages

The Claude Code agent (or you) now builds out each package in the order listed in `monorepo.md` section "Setup Order". A rough sequence:

1. `tooling/typescript-config` — `base.json`, `nextjs.json`, `react-library.json`
2. `tooling/eslint-config` — flat config
3. `tooling/tailwind-config` — Tailwind v4 preset
4. `packages/env` — Zod env validator
5. `packages/db` — Drizzle client + `drizzle.config.ts` + initial migration for core tables
6. `packages/ui` — run `pnpm dlx shadcn@latest init` and pick **Next.js (Monorepo)**; add `button input card dialog form label textarea`
7. `packages/auth` — Supabase clients + session helpers + login/signup forms
8. `packages/tenant` — `host.ts` (edge-safe) and `resolve.ts` (DB-backed, separate subpath)
9. `packages/orpc` — context, procedures, core routers
10. `apps/web` — Next.js app, middleware, root-router composition, basic dashboard shell
11. `packages/module-kit` — types + `defineModule`
12. `packages/modules` — the `hero` module first (it's the simplest)
13. `packages/domains` — real + stub clients
14. `packages/email` — layout + `sendEmail` sender (for **application-level** emails only; Supabase Auth handles signup/reset/invite emails itself via `[auth.email.smtp]` — see `docs/monorepo.md#modules-fmemail`)
15. `apps/docs` — fumadocs app

Work in small scratchpad updates at each step. Each package gets a section in `scratchpads/bootstrap/update_NN.md`.

---

## 6. Run Database Migrations

Once `packages/db` has a Drizzle schema and config:

```bash
# Generate SQL from the Drizzle schema
pnpm db:generate

# Apply it to local Supabase Postgres
pnpm db:migrate
```

Verify in Studio: open `http://127.0.0.1:54323`, navigate to the database, confirm tables exist.

---

## 7. Seed a Test Tenant

A seed script at `packages/db/src/seed.ts` creates enough data to test the system end-to-end:

- A dev user (via Supabase Auth admin API)
- A tenant with slug `demo`
- That user as the tenant's owner
- The `hero` module enabled for the tenant
- A published `home` page with one hero block

```bash
pnpm db:seed
```

The seed script prints the login credentials it created (e.g. `dev@modules.fm` / `devdevdev`).

---

## 8. Verify Subdomain Routing Works

Start the dev server:

```bash
pnpm dev
```

Visit these URLs and check each loads what you'd expect:

| URL                                   | Should show                                     |
|---------------------------------------|-------------------------------------------------|
| `http://localhost:3000`               | The marketing / landing page                   |
| `http://localhost:3000/login`         | Login form                                      |
| `http://localhost:3000/dashboard`     | Redirect to login (not authed)                 |
| `http://demo.localhost:3000`          | The demo tenant's home page with the hero block|
| `http://demo.localhost:3000/about`    | 404 (no "about" page yet — that's correct)     |

If `http://demo.localhost:3000` doesn't resolve, check your browser: **Safari on some configurations needs explicit `*.localhost` entries**. Chrome and Firefox resolve `*.localhost` to 127.0.0.1 by default. If yours doesn't, add an entry to `/etc/hosts`:

```
127.0.0.1 demo.localhost
```

Sign in with the seeded user at `http://localhost:3000/login`. You should land on `/dashboard`.

---

## 9. Test a Custom Domain Locally

To exercise the custom-domain flow end-to-end without a real registrar, use `/etc/hosts` to point a test domain at your machine:

```bash
sudo sh -c 'echo "127.0.0.1 artist1.test" >> /etc/hosts'
sudo sh -c 'echo "127.0.0.1 www.artist1.test" >> /etc/hosts'
```

Then in `/dashboard/domains`, enter `artist1.test` and go through the connect flow. Because `DEV_STUB_VERCEL=true`, the Vercel SDK calls short-circuit:

- `addProjectDomain` → logged, fake DNS instructions shown
- `verifyProjectDomain` → returns `{ verified: true }` immediately
- The `custom_domains` row flips to `active`
- `http://artist1.test:3000` now serves the demo tenant's site

To clean up:

```bash
sudo sed -i '' '/artist1.test/d' /etc/hosts  # macOS
sudo sed -i '/artist1.test/d' /etc/hosts     # Linux
```

---

## 10. Enable a Module

The `hero` module is trivial — one block, no routes, no schema. For a more interesting test, enable the `shows` module (once scaffolded per `docs/modules.md`):

1. In the web app, visit `/dashboard/modules`
2. Click **Enable** on Shows
3. Visit `/dashboard/modules/shows` → the Shows Manager appears
4. Create a show (title, date, venue, city)
5. Visit `http://demo.localhost:3000/shows` → your show is listed
6. Click the show → see `http://demo.localhost:3000/shows/<slug>`

That round-trip exercises: module enable → module routes guarded by tenant module gate → module oRPC procedure → module-owned DB table → public route rendering from the module package. The architecture spec §6 describes each leg.

---

## 11. Day-to-Day Commands

```bash
# Dev
pnpm dev                      # start all apps (web on :3000, docs on :3001)
pnpm supabase:start           # start Postgres/Auth/Storage via Docker
pnpm supabase:stop            # stop the stack
pnpm supabase:status          # print URLs + keys

# Database
pnpm db:generate              # generate migrations from Drizzle schema
pnpm db:migrate               # apply pending migrations
pnpm db:studio                # open Drizzle Studio
pnpm db:seed                  # re-run seed

# Modules
pnpm modules:sync             # sync catalog rows + regen mount-paths.ts

# Quality
pnpm lint
pnpm typecheck
pnpm build                    # turbo-cached
```

---

## 12. Troubleshooting

**`supabase start` hangs or fails.**
Make sure Docker Desktop is running. Try `docker ps` to confirm the daemon is reachable. On low-memory systems, give Docker at least 4 GB.

**`pnpm dev` starts, but `http://demo.localhost:3000` shows the landing page instead of the tenant site.**
Your browser isn't resolving `*.localhost`. Either use Chrome/Firefox, or add explicit entries to `/etc/hosts`.

**"Relation does not exist" from Drizzle after pulling main.**
Someone added a new migration. Run `pnpm db:migrate`. If the schema is diverged, `supabase db reset` wipes the local DB and re-runs migrations + seed.

**Sign-up doesn't produce a confirmation email.**
In local dev, `supabase/config.toml` defaults to `[auth.email] enable_confirmations = false`, so Supabase Auth sends no confirmation email on signup — the user is signed in immediately. If you want to exercise the confirmation flow, flip that to `true` and restart Supabase. When confirmations are enabled (or you're testing password reset / magic link), emails land at Mailpit (`http://127.0.0.1:54324`) — that's Supabase Auth talking directly to the local inbucket, not anything the application code routes through.

**"DEV_STUB_VERCEL is required" on `/dashboard/domains`.**
Set `DEV_STUB_VERCEL=true` in `.env.local` and restart the dev server. Without it, the domains package tries to call the real Vercel API.

**Tenant middleware isn't firing.**
Check `apps/web/middleware.ts`'s `matcher` — if it's too broad it catches `_next/*` and breaks everything; if it's too narrow it misses tenant hosts. The reference matcher is in `docs/architecture.md` §4.

**Drizzle migrations complain about module tables.**
Module schemas must be re-exported from `packages/db/src/schema/index.ts`. If you added a new module and forgot to import its schema, Drizzle won't see the tables. Run `pnpm modules:sync` to regenerate the barrel.

---

## What's Next

Once the local stack runs end-to-end with the `hero`, `links`, and `shows` modules described in `docs/modules.md`:

- Build out the page builder UI (drag, drop, reorder, edit block config)
- Add the platform admin pages (`/admin/modules`, `/admin/tenants`)
- Design the tenant theme editor
- Then, and only then, start thinking about Vercel deployment. The architecture is already deployment-ready; what changes is swapping `DEV_STUB_VERCEL` off and adding real Vercel/Supabase cloud credentials.
