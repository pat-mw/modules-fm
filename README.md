# modules.fm

Multi-tenant white-label platform for artists to run microsites on `{slug}.modules.fm` and custom domains, powered by a modular feature system.

## What This Project Builds

One Next.js deployment serves:

- Marketing site (`modules.fm`)
- Artist dashboard (`/dashboard`)
- Platform admin (`/admin`)
- Artist microsites on subdomains and custom domains

Every feature ships as a **module**. Modules can contribute any combination of:

- Builder blocks
- Dedicated routes (for example, `/shows`)
- Server procedures (oRPC)
- Module-owned database tables (`m_<slug>_*`)
- Per-tenant settings

## Current Stack

- Next.js 15 (App Router)
- Turborepo + pnpm workspaces
- oRPC
- Supabase local stack (Postgres, Auth, Storage, Mailpit)
- Drizzle ORM
- shadcn/ui
- Vercel (production target, stubbed in local dev)

## Monorepo Overview

See [`apps/docs/content/docs/monorepo.mdx`](apps/docs/content/docs/monorepo.mdx) for full details.

- `apps/web` - platform app (marketing, dashboard, admin, tenant sites)
- `apps/docs` - docs site (canonical documentation, Fumadocs)
- `apps/ui-smoke` - Next.js sandbox for shadcn primitives and brand components
- `packages/db` - Drizzle schema, client, migrations
- `packages/env` - typed env validation
- `packages/auth` - Supabase auth helpers and forms
- `packages/ui` - shadcn primitives and shared UI
- `packages/tenant` - host parsing, tenant resolution, theme serializer
- `packages/orpc` - procedures, core routers, clients
- `packages/module-kit` - SDK/types for module authors
- `packages/modules` - module catalog and registry
- `packages/router` - composes `coreRouter` + module routers into the root `appRouter`
- `packages/domains` - Vercel domain client + dev stub
- `packages/email` - email templates/sender

## Modules

Defined in [`apps/docs/content/docs/modules.mdx`](apps/docs/content/docs/modules.mdx):

1. `hero` - minimal block-only module
2. `links` - block-only module with richer editor UX
3. `shows` - full-feature module (blocks + routes + server + schema + dashboard + settings)
4. `stream` - music catalog. Albums, tracks, share links, private audio storage with signed URLs, browser-side waveform peak extraction, native OS media controls, and an in-page audio engine. The biggest module in the repo. See [`stream-module.mdx`](apps/docs/content/docs/stream-module.mdx).

## Local-First Development

Everything is designed to run locally first:

- Tenant routing works on `*.localhost` (for example, `demo.localhost:3000`)
- Supabase runs in Docker via CLI
- Custom domain operations are stubbed in dev with `DEV_STUB_VERCEL=true`
- No cloud accounts are required for initial development
- Phone previews via Tailscale Serve (`pnpm dev:mobile`) — see [`dev-mobile.mdx`](apps/docs/content/docs/dev-mobile.mdx)

Read [`apps/docs/content/docs/getting-started.mdx`](apps/docs/content/docs/getting-started.mdx) for the full bootstrap flow.

## Tenant & Security Model

- Tenant is resolved from hostname in middleware
- Platform routes are blocked on tenant hosts
- Module routes are guarded by enabled-module checks
- Tenant-scoped data is enforced in oRPC and backed by DB-level RLS
- Module-owned tables always include `tenant_id`

## Recommended Reading Order

The canonical docs live in the Fumadocs app under [`apps/docs/content/docs/`](apps/docs/content/docs/). Read the raw MDX there, or run `pnpm -F docs dev` and visit `http://localhost:3001/docs`:

1. [`getting-started.mdx`](apps/docs/content/docs/getting-started.mdx) - local setup and bootstrap sequence
2. [`architecture.mdx`](apps/docs/content/docs/architecture.mdx) - end-to-end system design (routing, modules, DB, oRPC, caching, auth, custom domains)
3. [`monorepo.mdx`](apps/docs/content/docs/monorepo.mdx) - packages, boundaries, conventions
4. [`modules.mdx`](apps/docs/content/docs/modules.mdx) - implementation targets for the first modules
5. [`stream-module.mdx`](apps/docs/content/docs/stream-module.mdx) - the full music-catalog module — albums, tracks, share links, private audio bucket, two-tier oRPC reads, real waveforms, native OS media controls, dashboard manager
6. [`tenant-routing.mdx`](apps/docs/content/docs/tenant-routing.mdx) - how tenant URLs resolve, dev-tunnel host parsing, module-route codegen, `topLevelPages` capability, manifest schema for `routes`/`layouts`/`loading`/`error`, and deferred Next.js capabilities
7. [`page-builder.mdx`](apps/docs/content/docs/page-builder.mdx) - artist page builder (list, blocks, save / publish, preview, mobile shell)
8. [`theme.mdx`](apps/docs/content/docs/theme.mdx) - tenant theme editor (shadcn variable overrides, inline preview)
9. [`dashboard-chrome.mdx`](apps/docs/content/docs/dashboard-chrome.mdx) - per-tenant dashboard chrome preferences: `navMode` (sidebar vs floating Spotlight dock) and `dashboardChromeTheme` (colour opt-in)
10. [`tanstack-db-collections.mdx`](apps/docs/content/docs/tanstack-db-collections.mdx) - local-first reactive state pattern shared by the page builder and theme editor
11. [`ui-components.mdx`](apps/docs/content/docs/ui-components.mdx) - cross-cutting `packages/ui` patterns (`DialogDrawer` responsive modal incl. `drawerDesktop`; `AssetPicker` / `AssetImage` / `AssetImageBare`; the audio engine + audio primitives)
12. [`dev-mobile.mdx`](apps/docs/content/docs/dev-mobile.mdx) - `pnpm dev:mobile` Tailscale Serve flow, dev-tunnel host routing, `?_tenant=<slug>` opt-in, `STORAGE_TUNNEL_URL` storage rewrites, paseo worktree hooks
13. [`ci-cd.mdx`](apps/docs/content/docs/ci-cd.mdx) - GitHub Actions workflows (`ci.yml` PR gate; `migrate-prod.yml` push-on-`main` schema sync; `migrate-preview.yml` manual preview-DB migrations) + required secrets and rationale
14. [`patches.mdx`](apps/docs/content/docs/patches.mdx) - local patches applied to upstream npm packages (current: `vaul@1.1.2` Android keyboard fix)
