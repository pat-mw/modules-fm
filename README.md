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

Planned structure (see `apps/docs/content/docs/monorepo.mdx` for full details):

- `apps/web` - platform app (marketing, dashboard, admin, tenant sites)
- `apps/docs` - docs site (canonical documentation, Fumadocs)
- `packages/db` - Drizzle schema, client, migrations
- `packages/env` - typed env validation
- `packages/auth` - Supabase auth helpers and forms
- `packages/ui` - shadcn primitives and shared UI
- `packages/tenant` - host parsing and tenant resolution
- `packages/orpc` - procedures, core routers, clients
- `packages/module-kit` - SDK/types for module authors
- `packages/modules` - module catalog and registry
- `packages/domains` - Vercel domain client + dev stub
- `packages/email` - email templates/sender

## First Modules

Defined in `apps/docs/content/docs/modules.mdx`:

1. `hero` - minimal block-only module
2. `links` - block-only module with richer editor UX
3. `shows` - full-feature module (blocks + routes + server + schema + dashboard + settings)

These three validate the full architecture from simple to complex.

## Local-First Development

Everything is designed to run locally first:

- Tenant routing works on `*.localhost` (for example, `demo.localhost:3000`)
- Supabase runs in Docker via CLI
- Custom domain operations are stubbed in dev with `DEV_STUB_VERCEL=true`
- No cloud accounts are required for initial development

Read `apps/docs/content/docs/getting-started.mdx` for the full bootstrap flow.

## Tenant & Security Model

- Tenant is resolved from hostname in middleware
- Platform routes are blocked on tenant hosts
- Module routes are guarded by enabled-module checks
- Tenant-scoped data is enforced in oRPC and backed by DB-level RLS
- Module-owned tables always include `tenant_id`

## Recommended Reading Order

The canonical docs live in the Fumadocs app under `apps/docs/content/docs/`. Read the raw MDX there, or run `pnpm -F docs dev` and visit `http://localhost:3001/docs`:

1. `apps/docs/content/docs/architecture.mdx` - end-to-end system design
2. `apps/docs/content/docs/monorepo.mdx` - packages, boundaries, conventions
3. `apps/docs/content/docs/getting-started.mdx` - local setup and bootstrap sequence
4. `apps/docs/content/docs/modules.mdx` - implementation targets for the first modules

## Notes

This repository currently documents the implementation plan and target architecture. Build work should follow the docs and record incremental progress in `scratchpads/`.
