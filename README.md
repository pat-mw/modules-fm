# modules.fm — Starter Kit

This is a documentation-only starter for **modules.fm**, a multi-tenant white-label service for artists to host their own microsites. It contains everything a Claude Code session needs to start sketching the real implementation from an empty directory.

## What's here

```
.
├── README.md                 ← you are here
├── .claude/
│   └── commands/
│       └── warm.md           # /warm — loads project context into the session
├── docs/
│   ├── architecture.md       # the full system spec
│   ├── monorepo.md           # turborepo structure, packages, shadcn setup
│   ├── getting-started.md    # local dev setup (Docker + Supabase CLI)
│   └── modules.md            # the three real modules we're building first
└── scratchpads/
    └── README.md             # cross-session progress convention
```

**No code has been written yet.** That's the point — the repo will be built by Claude Code, guided by these docs.

## How to use this with Claude Code

1. Copy this folder into your new repo location:

   ```bash
   cp -r modules-fm-starter/. ~/code/modules-fm/
   cd ~/code/modules-fm
   ```

2. Open the directory in Claude Code and run:

   ```
   /warm
   ```

   The agent will read every doc and confirm its understanding before writing a single line.

3. Tell it what to work on. A good first prompt is:

   > Follow the instructions in `docs/getting-started.md` to scaffold the monorepo. Work through section by section. Record progress in `scratchpads/bootstrap/update_01.md` as you go.

4. For later sessions on the same work, use:

   > Continue the bootstrap work. Read all files under `scratchpads/bootstrap/` first to pick up where we left off.

## What modules.fm is, in one paragraph

Artists sign up at **modules.fm**, get their own microsite at `{their-slug}.modules.fm`, and can optionally connect their own domain (`artist1.com`). Each microsite is built from **modules** — feature packs authored by the platform (you). Some modules are simple in-page **blocks** (a hero, a link tree). Others are **full-feature modules** that ship blocks *plus* their own dedicated routes, database tables, server endpoints, and dashboard UI (e.g. a Shows module with event listings and individual show pages). Artists compose their site from the modules they enable. One Next.js deployment, one Postgres database, any number of artists.

## Local-first, always

Everything works offline before anything deploys. The docs assume you have **Docker** and will use the Supabase CLI's local stack for Postgres, Auth, and Storage. Vercel is only a target for eventual production; local dev runs on `localhost` subdomains with the real Next.js middleware doing real hostname routing.

You do **not** need a Supabase cloud account, a Vercel account, a domain, or Stripe to get to a working dev environment. Those come later.

## The philosophy, in three bullets

- **Modules are the central abstraction.** Every feature you ship is a module. Blocks, routes, server actions, DB tables, emails, cron jobs — all bundled in a module folder. Modules are feature flags with code attached.
- **Tenant scoping is enforced at every boundary.** The web middleware resolves tenant from hostname. oRPC procedures enforce tenant membership. Every module-owned table has `tenant_id`. No exceptions.
- **Local dev is first-class.** If something can't be exercised on `localhost` with Docker, it's stubbed. Production-only integrations (Vercel domain API, real email delivery) have dev shims.

## When you're ready to start

Read `docs/architecture.md` first if you want to understand the system. Read `docs/getting-started.md` first if you want to start building. Both are fine entry points.
