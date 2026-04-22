# Monorepo Structure — modules.fm

Turborepo layout: apps, packages, dependency graph, conventions. Companion to `architecture.md`.

## TL;DR

Two apps, ten packages, three tooling configs.

- **`apps/web`** — the main Next.js platform app
- **`apps/docs`** — fumadocs for artist documentation
- **`packages/db`** — Drizzle client, core schema, migrations
- **`packages/env`** — Zod-validated environment variables
- **`packages/auth`** — Supabase Auth config + login/signup forms
- **`packages/ui`** — shadcn base + external registries + brand/blocks
- **`packages/tenant`** — host parsing + tenant resolution
- **`packages/orpc`** — core oRPC procedures + core routers + client
- **`packages/module-kit`** — the SDK modules build against (types + helpers)
- **`packages/modules`** — the module catalog (one folder per module)
- **`packages/domains`** — Vercel SDK wrapper (stubbed in dev)
- **`packages/email`** — React Email templates + sender
- **`tooling/{typescript-config,eslint-config,tailwind-config}`** — shared configs

---

## Full Tree

```
modules-fm/
├── apps/
│   ├── web/                          # the main Next.js app
│   │   ├── app/
│   │   ├── middleware.ts             # imports host parsing from @modules-fm/tenant
│   │   ├── next.config.ts
│   │   ├── drizzle.config.ts         # points at @modules-fm/db schema barrel
│   │   ├── components.json           # shadcn config for this app
│   │   └── package.json
│   │
│   └── docs/                         # fumadocs
│       ├── app/
│       ├── content/docs/
│       ├── source.config.ts
│       └── package.json
│
├── packages/
│   ├── db/                           # Drizzle: client, core schema, migrations
│   ├── env/                          # typed env loader
│   ├── auth/                         # Supabase Auth + forms
│   ├── ui/                           # shadcn base + external registries + brand/ + blocks/
│   ├── tenant/                       # host parsing, resolveTenant, reserved paths
│   ├── orpc/                         # procedures, context, core routers, client & server helpers
│   ├── module-kit/                   # types & helpers modules import to define themselves
│   ├── modules/                      # the catalog (one folder per module, plus registry)
│   ├── domains/                      # Vercel SDK wrapper (dev stub + prod real)
│   └── email/                        # React Email templates + sender
│
├── tooling/
│   ├── typescript-config/            # shared tsconfig base + variants
│   ├── eslint-config/                # shared flat config
│   └── tailwind-config/              # preset + design tokens
│
├── supabase/                         # created by `supabase init` — local-dev config
│   └── config.toml
│
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.json
```

Package scope: `@modules-fm/*` (e.g. `@modules-fm/db`, `@modules-fm/module-kit`).

---

## Dependency Graph

```
                  apps/web                           apps/docs
                 /   |    \                            /    \
                /    |     \                          /      \
   ┌────────────┐    │      \                        /        \
   │  modules   │────│───────┐                      /          \
   └──────┬─────┘    │       │                     /            \
          │          │       │                    /              \
    ┌─────▼────┐  ┌──▼──┐  ┌─▼────┐              /                \
    │module-kit│  │orpc │  │auth  │◀────────────────(ui)─────(tailwind-config)
    └─────┬────┘  └──┬──┘  └──┬───┘                                 │
          │          │        │                                     │
          └──────────┼────────┤                                     │
                     │        │                                     │
               ┌─────▼────────▼───┐  ┌──────────┐  ┌──────────────┐ │
               │     tenant       │  │  domains │  │    email     │ │
               └────────┬─────────┘  └────┬─────┘  └──────┬───────┘ │
                        │                 │               │         │
                        └──────┬──────────┴───────┬───────┘         │
                               │                  │                 │
                          ┌────▼────┐        ┌────▼────┐     ┌──────▼──────┐
                          │   db    │        │   env   │◀────│ (everyone)  │
                          └─────────┘        └─────────┘     └─────────────┘
```

Three invariants:

1. **`db` and `env` depend on nothing internal.** Any package can pull them in.
2. **`modules` sits above everything** — it composes `db`, `orpc`, `module-kit`, `ui`, `email`, `domains`, etc. Nothing consumes `modules` except `apps/web`.
3. **`module-kit` never imports from `modules`.** The kit defines the contract; modules implement it. Reverse that and the whole abstraction inverts.

---

## Package-by-Package

### `@modules-fm/db`

Drizzle client, core schema, migration runner.

```
packages/db/
├── src/
│   ├── client.ts                     # drizzle({ connection })
│   ├── schema/
│   │   ├── index.ts                  # barrel: re-exports core + module schemas
│   │   ├── core.ts                   # profiles, tenants, members, domains, pages, etc.
│   │   └── modules.ts                # modules, tenant_modules (catalog tables)
│   ├── queries/                      # shared query helpers (getPageWithBlocks, …)
│   ├── types.ts                      # inferred types
│   └── index.ts
├── drizzle/                          # generated migrations
├── drizzle.config.ts
└── package.json
```

**Exports:** `db` (client), all table objects, inferred types, enums, shared query helpers.

Module schemas (e.g. `m_shows_shows`) live in `packages/modules/src/<slug>/schema.ts` and are re-exported from `packages/db/src/schema/index.ts` via one import per module. This creates a soft cycle with `modules`, which pnpm workspaces handle fine.

### `@modules-fm/env`

One place to declare and validate every env var, using `@t3-oss/env-core` or a thin Zod wrapper.

```ts
// packages/env/src/server.ts
export const serverEnv = createEnv({
  server: {
    DATABASE_URL: z.string().url(),
    SUPABASE_SECRET_KEY: z.string().min(1),    // new-style "secret" (was SERVICE_ROLE_KEY)
    VERCEL_TOKEN: z.string().optional(),       // optional — stubbed in dev
    VERCEL_TEAM_ID: z.string().optional(),
    VERCEL_PROJECT_ID: z.string().optional(),
    DEV_STUB_VERCEL: z.coerce.boolean().optional().default(false),
  },
  runtimeEnv: process.env,
});
```

Dev-sensitive vars (Vercel token et al.) are `optional()` with the `DEV_STUB_VERCEL` switch controlling runtime behaviour.

### `@modules-fm/tenant`

Host parsing, tenant resolution, and the union of reserved subdomains + module mount paths.

```
packages/tenant/
├── src/
│   ├── host.ts                       # parseHost(hostname) — edge-safe, no DB
│   ├── reserved.ts                   # RESERVED_SUBDOMAINS constant
│   ├── resolve.ts                    # resolveTenant(host), unstable_cache wrapped
│   ├── invalidate.ts                 # revalidate helpers
│   └── index.ts
└── package.json
```

Two distinct subpath exports:

- `@modules-fm/tenant/host` — edge-safe, zero dependencies beyond constants. Used by middleware.
- `@modules-fm/tenant` — includes DB-backed `resolveTenant`. Used by RSCs and route handlers.

Keeping these separate prevents pulling Drizzle/Postgres code into edge middleware.

### `@modules-fm/auth`

Supabase Auth configuration, server helpers, session utilities, and auth UI.

```
packages/auth/
├── src/
│   ├── server/
│   │   ├── client.ts                 # createServerClient (RSC / Route Handler variants)
│   │   ├── session.ts                # getSession, requireSession
│   │   └── actions.ts                # signIn, signUp, signOut, resetPassword
│   ├── client/
│   │   └── client.ts                 # browser Supabase client
│   ├── components/
│   │   ├── LoginForm.tsx
│   │   ├── SignupForm.tsx
│   │   ├── ResetPasswordForm.tsx
│   │   └── AuthProvider.tsx
│   └── index.ts                      # distinct `/server` and `/client` subpath exports
└── package.json
```

Subpath exports matter: `@modules-fm/auth/server` in RSCs, `@modules-fm/auth/client` in client components. Mixing them bundles Supabase server code into edge runtime.

**Depends on:** `ui` (form primitives), `db` (for `profiles` writes), `env`.

### `@modules-fm/ui`

shadcn is the base design system. This package hosts every shadcn-installed component plus your own authored components, with registry configuration for the whole monorepo.

```
packages/ui/
├── src/
│   ├── components/
│   │   ├── button.tsx            ┐
│   │   ├── input.tsx             │
│   │   ├── card.tsx              ├── shadcn base + external registries
│   │   ├── dialog.tsx            │   (flat, installed via shadcn CLI)
│   │   ├── form.tsx              │
│   │   ├── ...                   ┘
│   │   │
│   │   ├── brand/                # YOUR authored brand components
│   │   │   ├── logo.tsx
│   │   │   └── brand-footer.tsx
│   │   │
│   │   └── blocks/               # YOUR authored compositions (page-header, empty-state, etc.)
│   │
│   ├── hooks/                    # use-mobile, use-toast, …
│   ├── lib/
│   │   └── utils.ts              # cn() — imported by every component
│   └── styles/
│       └── globals.css           # Tailwind v4 + design tokens (CSS variables)
│
├── registry/                     # OPTIONAL: your own private registry sources
│   ├── registry.json
│   └── items/
│
├── components.json               # shadcn CLI config for this package
├── package.json
└── tsconfig.json
```

**Consumes:** `tooling/tailwind-config` (as a preset).

#### Initialising shadcn in the monorepo

Use the CLI 3.0 monorepo flow — it scaffolds the dual `components.json` files (one in `packages/ui`, one in `apps/web`) and the `@modules-fm/ui` aliases automatically:

```bash
pnpm dlx shadcn@latest init
# Select: Next.js (Monorepo) → pick your style / icon library
```

From then on, run `add` from inside `apps/web` and the CLI routes components to `packages/ui/src/components/`:

```bash
cd apps/web
pnpm dlx shadcn@latest add button card dialog form input label textarea
```

Import as `@modules-fm/ui/components/button` from anywhere in the monorepo.

#### Multiple registries

```jsonc
// packages/ui/components.json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/styles/globals.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@modules-fm/ui/components",
    "ui":         "@modules-fm/ui/components",
    "hooks":      "@modules-fm/ui/hooks",
    "lib":        "@modules-fm/ui/lib",
    "utils":      "@modules-fm/ui/lib/utils"
  },
  "registries": {
    "@shadcn":     "https://ui.shadcn.com/r/{name}.json",
    "@magicui":    "https://magicui.design/r/{name}.json",
    "@originui":   "https://originui.com/r/{name}.json",
    "@aceternity": "https://ui.aceternity.com/registry/{name}.json"
  }
}
```

Install from any of them with the namespaced syntax:

```bash
pnpm dlx shadcn@latest add @shadcn/button
pnpm dlx shadcn@latest add @magicui/bento-grid
```

#### The caveat

**shadcn CLI 3.0 installs every component to the paths set in `aliases`, regardless of which registry it came from.** Per-registry target folders is a [requested feature](https://github.com/shadcn-ui/ui/discussions/6673), not shipped. So `@shadcn/button` and `@magicui/bento-grid` both land in `packages/ui/src/components/` flat.

**Default strategy — recommended:** accept flat for CLI-installed components, use `brand/` and `blocks/` subfolders for what you author yourself. Matches the CLI grain, zero friction.

**If you want per-registry folders later:** a one-time `scripts/organize-ui.ts` can post-install-reorg files into `components/magic/`, `components/origin/`, etc. Fragile when registry items update; only worth it if cross-registry name collisions become a real problem.

### `@modules-fm/orpc`

The oRPC contract plus client/server wiring. Exports **procedures** and **core routers** — not module-specific routers, which live in `modules`.

```
packages/orpc/
├── src/
│   ├── context.ts                    # builds ctx from Request
│   ├── procedures.ts                 # publicProcedure, authedProcedure, tenantProcedure,
│   │                                 # platformAdminProcedure, publicTenantProcedure,
│   │                                 # moduleProcedure(slug)
│   ├── errors.ts
│   ├── router-core.ts                # auth, tenants, members, pages, pageBlocks,
│   │                                 # tenantModules, domains, assets, admin
│   ├── server/handler.ts             # createHandler for Next route
│   └── client/
│       ├── server.ts                 # server-side caller (RSC)
│       └── react.ts                  # React hooks / query client
└── package.json
```

**Depends on:** `db`, `auth`, `tenant`, `env`.

**Critical:** `orpc` exports `moduleProcedure(slug)` but doesn't know about any specific module. The two never import each other. Root router composition happens in `apps/web/server/root-router.ts`.

### `@modules-fm/module-kit`

The SDK modules consume.

```
packages/module-kit/
├── src/
│   ├── types.ts                      # ModuleExport, Manifest, Capabilities, BlockDef, …
│   ├── define.ts                     # defineModule(), defineBlock() — inference helpers
│   ├── procedures.ts                 # re-export moduleProcedure, publicTenantProcedure
│   ├── versioning.ts                 # defineMigration(), runMigrations()
│   └── index.ts
└── package.json
```

`defineModule` is runtime identity — it's an inference helper. But every module having the same shape means TypeScript catches drift.

Example module export using it:

```ts
// packages/modules/src/shows/index.ts
import { defineModule } from '@modules-fm/module-kit';
import { manifest } from './manifest';
import * as blocks from './blocks';
import { showsRouter } from './server/orpc';
import { settingsSchema } from './settings';

export default defineModule({
  manifest,
  blocks: {
    'upcoming-shows': blocks.upcomingShows,
    'featured-show':  blocks.featuredShow,
  },
  orpcRouter: showsRouter,
  settingsSchema,
});
```

### `@modules-fm/modules`

The catalog.

```
packages/modules/
├── src/
│   ├── hero/                         # block-only module
│   ├── links/                        # block-only module
│   ├── shows/                        # full-feature module
│   │
│   ├── registry.ts                   # { hero, links, shows, ... }
│   ├── routers.ts                    # { shows: showsRouter, ... } — for oRPC composition
│   ├── schemas.ts                    # re-exports module schemas for db barrel
│   └── mount-paths.ts                # generated: reserved paths from module manifests
│
├── scripts/
│   └── sync.ts                       # pnpm modules:sync
└── package.json
```

**Exports (subpath):** `@modules-fm/modules/registry`, `/routers`, `/schemas`, `/mount-paths`, and each module under `/<slug>` + `/<slug>/routes` for `apps/web` to wire up dedicated routes.

**Depends on:** `module-kit`, `db`, `ui`, `orpc`, `email`, `domains`.

### `@modules-fm/domains`

Vercel SDK wrapper for custom domain management.

```
packages/domains/
├── src/
│   ├── client.ts                     # picks real or stub based on DEV_STUB_VERCEL
│   ├── real.ts                       # wraps @vercel/sdk
│   ├── stub.ts                       # in-memory fake for local dev
│   ├── operations.ts                 # addDomain, verifyDomain, removeDomain, getDomainInfo
│   ├── reconciler.ts                 # cron handler
│   └── index.ts
└── package.json
```

The `DEV_STUB_VERCEL` switch makes this package functional offline. See architecture spec §10.

### `@modules-fm/email`

React Email templates and a single `send()` function for **application-level emails**: module-contributed notifications (e.g. shows: "your gig is tomorrow"), platform notifications (admin alerts), transactional receipts. Modules ship module-specific templates inside their own folders; this package provides the layout + sender.

```
packages/email/
├── src/
│   ├── components/
│   │   ├── Layout.tsx                # branded base layout
│   │   └── Button.tsx
│   ├── send.ts                       # sendEmail() — Resend in prod, Mailpit in dev
│   └── index.ts
└── package.json
```

**Not for auth emails.** Supabase Auth (GoTrue) owns the entire auth-email pipeline — signup confirmation, magic link, password reset, email change, invite. Configure those via `supabase/config.toml`'s `[auth.email]` and `[auth.email.smtp]` blocks; GoTrue dispatches directly to the SMTP target. In local dev, `[auth.email.smtp]` is unset and auth emails go to the inbucket on port 54324 automatically. Auth-email templates are overridden via `[auth.email.template.<kind>] content_path = "./templates/<file>.html"`, NOT through this package.

In dev, Supabase local's Mailpit (port 54324) catches all mail — both the auth emails that flow through GoTrue and any application emails sent via `@modules-fm/email`'s `sendEmail()`. (Older Supabase CLI versions shipped Inbucket in the same slot; Mailpit replaced it in CLI 2.x. The `[inbucket]` section name in `config.toml` is preserved for back-compat but the container is Mailpit.)

---

### Tooling packages

Standard turborepo trio.

```
tooling/typescript-config/
├── base.json                         # strict, ES2022, NodeNext
├── nextjs.json
├── react-library.json
└── package.json

tooling/eslint-config/
├── base.js                           # flat config
├── nextjs.js
├── react.js
└── package.json

tooling/tailwind-config/
├── preset.css                        # shared design tokens (Tailwind v4 is CSS-first)
└── package.json
```

---

## turbo.json

```jsonc
{
  "$schema": "https://turbo.build/schema.json",
  "ui": "tui",
  "globalDependencies": [".env", ".env.local"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"],
      "env": ["NODE_ENV"]
    },
    "lint":      { "dependsOn": ["^build"], "cache": true },
    "typecheck": { "dependsOn": ["^build"], "cache": true },
    "dev":       { "cache": false, "persistent": true },

    "db:generate": { "cache": false },
    "db:migrate":  { "cache": false },
    "db:push":     { "cache": false },
    "db:studio":   { "cache": false, "persistent": true },
    "db:seed":     { "cache": false },

    "modules:sync": {
      "cache": false,
      "dependsOn": ["@modules-fm/db#db:migrate"]
    }
  }
}
```

## pnpm-workspace.yaml

```yaml
packages:
  - apps/*
  - packages/*
  - tooling/*
```

## Example: `packages/modules/package.json`

```jsonc
{
  "name": "@modules-fm/modules",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./registry": "./src/registry.ts",
    "./routers":  "./src/routers.ts",
    "./schemas":  "./src/schemas.ts",
    "./mount-paths": "./src/mount-paths.ts",
    "./hero":    "./src/hero/index.ts",
    "./links":   "./src/links/index.ts",
    "./shows":   "./src/shows/index.ts",
    "./shows/routes": "./src/shows/routes/index.ts"
  },
  "scripts": {
    "sync":      "tsx scripts/sync.ts",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@modules-fm/db":         "workspace:*",
    "@modules-fm/env":        "workspace:*",
    "@modules-fm/orpc":       "workspace:*",
    "@modules-fm/module-kit": "workspace:*",
    "@modules-fm/ui":         "workspace:*",
    "@modules-fm/email":      "workspace:*",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@modules-fm/typescript-config": "workspace:*",
    "tsx": "^4.0.0",
    "typescript": "^5.6.0"
  }
}
```

Subpath exports matter — `apps/web` imports module route renderers as:

```tsx
// apps/web/app/s/[host]/(modules)/shows/page.tsx
import { ShowsIndex } from '@modules-fm/modules/shows/routes';
export default ShowsIndex;
```

Route files in `apps/web` become trivial one-liner re-exports; all real code lives in the module.

---

## Where Things Live — Quick Reference

| What                                         | Lives in                                                   |
|----------------------------------------------|------------------------------------------------------------|
| `middleware.ts`                              | `apps/web/middleware.ts` (imports from `tenant/host`)      |
| Drizzle core schema                          | `packages/db/src/schema/core.ts`                           |
| Module-owned tables (`m_shows_*`)            | `packages/modules/src/<slug>/schema.ts`                    |
| Schema barrel for migrations                 | `packages/db/src/schema/index.ts` (re-exports everything)  |
| oRPC context & procedures                    | `packages/orpc/src/procedures.ts`                          |
| Core oRPC routers (auth, tenants, pages, …)  | `packages/orpc/src/router-core.ts`                         |
| Module oRPC routers                          | `packages/modules/src/<slug>/server/orpc.ts`               |
| Root oRPC router composition                 | `apps/web/server/root-router.ts`                           |
| oRPC Next route handler                      | `apps/web/app/api/orpc/[[...orpc]]/route.ts`               |
| Module webhook routes                        | `apps/web/app/api/modules/[slug]/webhooks/[hook]/route.ts` |
| Module cron routes                           | `apps/web/app/api/cron/[job]/route.ts`                     |
| Block Render / Editor components             | `packages/modules/src/<slug>/blocks/*/`                    |
| Module route renderers                       | `packages/modules/src/<slug>/routes/*.tsx`                 |
| Module route files (Next.js)                 | `apps/web/app/s/[host]/(modules)/<mountPath>/*` (re-exports)|
| Auth forms                                   | `packages/auth/src/components/`                            |
| Design primitives (Button, Input, …)         | `packages/ui/src/components/`                              |
| Tenant resolver + invalidation               | `packages/tenant/src/resolve.ts`                           |
| Reserved subdomains                          | `packages/tenant/src/reserved.ts`                          |
| Reserved mount paths (generated)             | `packages/modules/src/mount-paths.ts`                      |
| Custom-domain SDK wrapper                    | `packages/domains/`                                        |
| Email templates (module-specific)            | `packages/modules/src/<slug>/server/emails/`               |
| Email layout + sender                        | `packages/email/`                                          |
| Env schema                                   | `packages/env/src/server.ts`, `/client.ts`                 |
| Shared tsconfig / eslint / tailwind          | `tooling/*`                                                |

---

## Naming Conventions

| Thing                                 | Convention                                           |
|---------------------------------------|------------------------------------------------------|
| Package names                         | `@modules-fm/<kebab>`                                |
| Module slugs                          | kebab-case (`shows`, `hero`, `fan-club`)             |
| Module table prefix                   | `m_<module_slug>_` (underscore-separated)            |
| Block slugs                           | kebab-case, namespaced by module (`upcoming-shows`)  |
| Cache tags                            | `host:{host}`, `tenant:{id}`, `tenant:{id}:<module>:<detail>` |
| Webhook paths                         | `/api/modules/<slug>/webhooks/<hook>`                |
| Cron paths                            | `/api/cron/<slug>.<job>`                             |
| Scratchpad directories                | kebab-case by feature (`bootstrap`, `shows-module`)  |

---

## Trade-offs & Deferrals

- **`modules` as one package** (not one-per-module) — starts simpler. Promote individually later if needed.
- **No `@modules-fm/payments`, `@modules-fm/storage`** yet — extract when a second module/consumer appears.
- **Generated files committed** (`mount-paths.ts`, vercel.json crons) — keeps changes reviewable; CI verifies they're in sync.
- **Edge runtime for middleware** — `packages/tenant/host` stays edge-compatible. The DB-backed `resolveTenant` runs only in RSCs on the server.
