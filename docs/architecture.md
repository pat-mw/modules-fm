# Architecture Spec — modules.fm

**Platform:** modules.fm
**Stack:** Next.js 15 (App Router) · Turborepo · oRPC · Supabase (Postgres, Auth, Storage) · Drizzle ORM · shadcn/ui · Vercel (production target)

One Next.js deployment serves:

- The **marketing site** at `modules.fm` / `www.modules.fm`
- The **artist dashboard** at `modules.fm/dashboard`
- The **platform admin** (you) at `modules.fm/admin`
- Every artist's **microsite** at both `{slug}.modules.fm` and their own custom domain

The system is organised around one central abstraction: the **Module**.

---

## 1. The Central Abstraction: Modules

A **Module** is a feature pack. Each module can contribute any mix of these surfaces:

| Surface        | What it is                                                                           | Example (Shows module)                                  |
|----------------|--------------------------------------------------------------------------------------|---------------------------------------------------------|
| **Blocks**     | In-page components artists drop into the builder                                     | "Upcoming Shows" list, "Featured Show" hero            |
| **Routes**     | Dedicated pages mounted at a reserved path on the tenant's site                      | `/shows`, `/shows/[showSlug]`                           |
| **Server**     | oRPC procedures, webhook handlers, cron jobs, email templates                        | `shows.create`, `shows.list`                            |
| **Schema**     | Module-owned database tables (namespaced)                                            | `m_shows_shows`                                         |
| **Settings**   | Per-tenant configuration (validated JSON)                                            | Default timezone                                        |

Modules sit on a **spectrum of complexity**:

- **Block-only** (e.g., `hero`, `links`) — one or more blocks, nothing else.
- **Content module** — multiple blocks, minimal server, no dedicated routes.
- **Full-feature module** (e.g., `shows`, `store`, `fan-club`) — blocks + routes + server + schema + settings.

Same abstraction end-to-end. The system asks each module's manifest "what surfaces do you provide?" and wires them up.

### Why this matters

Everything else in this spec flows from this. The page builder knows about blocks. The router knows about routes. The oRPC tree knows about server procedures. All three resolve the same underlying concept: *"which module, enabled for which tenant?"*

The three real modules spec'd in `docs/modules.md` exercise the full range: `hero` (block-only, simplest possible), `links` (block-only with a richer editor), `shows` (full-feature with every surface except webhooks/cron, which more advanced modules like `tickets` would add later).

---

## 2. Conceptual Model

```
Platform (modules.fm)
├── Admin (you)
│   └── publishes / deprecates Modules in the catalog
│
├── Tenants (artists)
│   ├── Members
│   ├── Theme
│   ├── Hosts (1 subdomain + 0..n custom domains)
│   ├── Enabled Modules     ← per-tenant feature switch + settings
│   └── Pages
│       └── Blocks           ← instances of module-provided blocks
│
└── Module Catalog (admin-managed, code-backed)
    └── Module
        ├── Blocks    ← page-builder components
        ├── Routes    ← dedicated pages mounted at a reserved path
        ├── Server    ← oRPC router, webhooks, jobs, emails
        ├── Schema    ← namespaced tables (m_<slug>_*)
        └── Settings  ← per-tenant config shape
```

---

## 3. Domain Strategy

### Production — Vercel project configuration

In your Vercel project's **Domains** tab, once you deploy:

1. `modules.fm` (apex)
2. `www.modules.fm` (redirect → apex, or vice versa — pick one canonical)
3. `*.modules.fm` (wildcard)

The wildcard requires `modules.fm` to use Vercel's nameservers so Vercel can solve the DNS-01 challenge for wildcard SSL.

### Custom domains (artist-owned) — production

Added to the same Vercel project at runtime via the Vercel SDK. Vercel provisions per-domain SSL automatically once DNS is verified.

DNS instructions shown to the artist:

- Apex (`artist1.com`): `A @ 76.76.21.21`
- `www` or subdomain: `CNAME www cname.vercel-dns.com`

### Local development — no Vercel involvement

Locally, the platform domain is `localhost` on port 3000. Subdomain-based tenant sites work via `*.localhost` which all modern browsers resolve to `127.0.0.1`. Custom-domain testing uses `/etc/hosts` entries (e.g. `127.0.0.1 artist1.test`).

The Vercel SDK calls (add / verify / remove custom domain) are **stubbed in dev** — a `DEV_STUB_VERCEL=true` env var routes through a fake client that always succeeds and marks domains verified. See `docs/getting-started.md` for the stub details.

### Reserved subdomains

Block these as artist slugs: `www`, `app`, `api`, `admin`, `dashboard`, `auth`, `mail`, `static`, `assets`, `cdn`, `cdn-cgi`, `help`, `status`, `blog`, `docs`, `go`.

---

## 4. Routing & Middleware

One source of truth for *"which tenant am I serving?"* — the hostname, resolved in `apps/web/middleware.ts`.

### Middleware logic

```ts
// apps/web/middleware.ts
import { NextRequest, NextResponse } from 'next/server';
import { parseHost } from '@modules-fm/tenant/host';  // edge-safe, no DB

export const config = {
  matcher: [
    '/((?!_next/|_static/|_vercel|favicon\\.ico|robots\\.txt|sitemap\\.xml|[\\w-]+\\.\\w+).*)',
  ],
};

export function middleware(req: NextRequest) {
  const hostname = (req.headers.get('host') ?? '').split(':')[0];
  const parsed = parseHost(hostname);
  const { pathname, search } = req.nextUrl;

  if (parsed.kind === 'root') return NextResponse.next();

  // On tenant hosts, redirect platform paths to `/` on the same host.
  // The user lands on the tenant home rather than being yanked to the
  // platform — matches the Vercel platforms reference. We deliberately
  // do NOT redirect to `NEXT_PUBLIC_APP_URL` here: in dev the platform
  // and tenant share a port, so Next strips the absolute Location to a
  // relative path and creates an infinite redirect loop. See
  // apps/web/middleware.ts for the full rationale.
  if (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/auth')
  ) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  // Rewrite: /shows/abc → /s/artist1.modules.fm/shows/abc
  const url = req.nextUrl.clone();
  const rest = pathname === '/' ? '' : pathname;
  url.pathname = `/s/${encodeURIComponent(parsed.host)}${rest}`;
  return NextResponse.rewrite(url);
}
```

`parseHost` handles five shapes, normalising dev/preview hosts to their canonical production form so everything downstream sees only two cases:

| Input                              | Output                                       |
|------------------------------------|----------------------------------------------|
| `modules.fm`, `www.modules.fm`     | `{ kind: 'root' }`                           |
| `artist1.modules.fm`               | `{ kind: 'tenant', host: 'artist1.modules.fm' }` |
| `artist1.com`                      | `{ kind: 'tenant', host: 'artist1.com' }`    |
| `artist1.localhost`                | `{ kind: 'tenant', host: 'artist1.modules.fm' }` |
| `artist1---branch.vercel.app`      | `{ kind: 'tenant', host: 'artist1.modules.fm' }` |
| reserved sub (`www`, `app`, …)     | `{ kind: 'root' }`                           |

### App Router layout

```
apps/web/app/
├── (platform)/                     # all root-domain traffic
│   ├── layout.tsx
│   ├── page.tsx                    # marketing
│   ├── (auth)/ login/ signup/
│   ├── dashboard/                  # artist
│   │   ├── pages/[pageId]/page.tsx
│   │   ├── modules/                # enable/disable, per-module manager UIs
│   │   ├── domains/
│   │   ├── theme/
│   │   └── settings/
│   └── admin/                      # platform admin
│       ├── modules/
│       └── tenants/
│
├── s/[host]/                       # tenant microsite (rewrite target)
│   ├── layout.tsx
│   ├── (modules)/                  # dedicated routes contributed by modules
│   │   └── shows/                  # shows module mounts here
│   │       ├── layout.tsx          # guard: is `shows` enabled for this tenant?
│   │       ├── page.tsx            # re-exports from @modules-fm/modules/shows/routes
│   │       └── [showSlug]/
│   │           └── page.tsx
│   │
│   └── (builder)/                  # artist-built pages
│       └── [[...slug]]/page.tsx
│
└── api/
    ├── orpc/[[...orpc]]/route.ts
    ├── modules/[moduleSlug]/
    │   └── webhooks/[hookSlug]/route.ts  # module-owned webhooks (not used by MVP modules)
    └── cron/[jobSlug]/route.ts            # module-owned cron targets
```

**Routing precedence:** Next.js prefers static segments over catch-alls. `/shows/abc` matches `(modules)/shows/[showSlug]/page.tsx`; `/about` has no static match and falls into `(builder)/[[...slug]]` to resolve from the `pages` table.

---

## 5. Database Schema

Schema lives in two places:

- **Core tables** in `packages/db/src/schema/core.ts` — platform-level (tenants, users, pages, etc.)
- **Module-owned tables** in `packages/modules/src/<slug>/schema.ts` — prefixed `m_<slug>_`

A single barrel in `packages/db/src/schema/index.ts` re-exports both so Drizzle migrations see the full picture.

### Core tables

```ts
import {
  pgTable, uuid, text, timestamp, boolean, integer, jsonb,
  uniqueIndex, index, primaryKey, pgEnum,
} from 'drizzle-orm/pg-core';

export const tenantStatus = pgEnum('tenant_status', ['active', 'suspended', 'deleted']);
export const domainStatus = pgEnum('domain_status', [
  'pending', 'verifying', 'active', 'misconfigured', 'removed',
]);
export const pageStatus = pgEnum('page_status', ['draft', 'published']);
export const memberRole = pgEnum('member_role', ['owner', 'editor', 'viewer']);
export const moduleStatus = pgEnum('module_status', ['active', 'deprecated', 'hidden']);

// Profile extends Supabase auth.users
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),          // == auth.users.id
  email: text('email').notNull(),
  displayName: text('display_name'),
  isPlatformAdmin: boolean('is_platform_admin').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  status: tenantStatus('status').default('active').notNull(),
  primaryDomain: text('primary_domain'),
  theme: jsonb('theme').$type<TenantTheme>().default({} as TenantTheme).notNull(),
  ownerId: uuid('owner_id').notNull().references(() => profiles.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ slugIdx: uniqueIndex('tenants_slug_idx').on(t.slug) }));

export const tenantMembers = pgTable('tenant_members', {
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  role: memberRole('role').default('editor').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.tenantId, t.userId] }),
  userIdx: index('tenant_members_user_idx').on(t.userId),
}));

export const customDomains = pgTable('custom_domains', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  domain: text('domain').notNull(),
  status: domainStatus('status').default('pending').notNull(),
  isApex: boolean('is_apex').notNull(),
  redirectTo: text('redirect_to'),
  vercelConfig: jsonb('vercel_config'),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  domainIdx: uniqueIndex('custom_domains_domain_idx').on(t.domain),
  tenantIdx: index('custom_domains_tenant_idx').on(t.tenantId),
}));

// Catalog row per module. One row = one module in the platform.
// NB: `slug` is a UNIQUE CONSTRAINT, not just a unique index, so that
// `tenant_modules.module_slug` and `page_blocks.module_slug` can FK to it.
// Postgres foreign keys require a PK or UNIQUE constraint as their target;
// a plain unique index does not qualify.
export const modules = pgTable('modules', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique('modules_slug_key'),
  name: text('name').notNull(),
  description: text('description'),
  category: text('category').notNull(),
  iconUrl: text('icon_url'),
  version: integer('version').default(1).notNull(),
  status: moduleStatus('status').default('active').notNull(),
  capabilities: jsonb('capabilities').$type<ModuleCapabilities>().notNull(),
  blockSchemas: jsonb('block_schemas').$type<Record<string, unknown>>().notNull(),
  settingsSchema: jsonb('settings_schema').$type<unknown>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Which modules a tenant has enabled, and their per-tenant settings.
export const tenantModules = pgTable('tenant_modules', {
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  moduleSlug: text('module_slug').notNull().references(() => modules.slug),
  enabledAt: timestamp('enabled_at', { withTimezone: true }).defaultNow().notNull(),
  settings: jsonb('settings').default({}).notNull(),
  pinnedVersion: integer('pinned_version'),
}, (t) => ({ pk: primaryKey({ columns: [t.tenantId, t.moduleSlug] }) }));

// Artist-built pages and the blocks on them.
export const pages = pgTable('pages', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  status: pageStatus('status').default('draft').notNull(),
  seo: jsonb('seo'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ tenantSlugIdx: uniqueIndex('pages_tenant_slug_idx').on(t.tenantId, t.slug) }));

export const pageBlocks = pgTable('page_blocks', {
  id: uuid('id').defaultRandom().primaryKey(),
  pageId: uuid('page_id').notNull().references(() => pages.id, { onDelete: 'cascade' }),
  moduleSlug: text('module_slug').notNull().references(() => modules.slug),
  blockSlug: text('block_slug').notNull(),
  moduleVersion: integer('module_version').notNull(),
  position: integer('position').notNull(),
  config: jsonb('config').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ pagePositionIdx: index('page_blocks_page_position_idx').on(t.pageId, t.position) }));

export const assets = pgTable('assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ tenantIdx: index('assets_tenant_idx').on(t.tenantId) }));

// types used in JSONB
export type ModuleCapabilities = {
  blocks?: string[];
  routes?: { mountPath: string };
  server?: {
    orpc?: boolean;
    webhooks?: string[];
    cron?: { slug: string; schedule: string }[];
  };
  schema?: { prefix: string };
  settings?: boolean;
};

export type TenantTheme = {
  colors?: { bg?: string; fg?: string; accent?: string };
  font?: string;
  logoAssetId?: string;
  favicon?: string;
};
```

### Module-owned tables — convention

Every module-owned table follows these rules:

1. Table name is prefixed with `m_<moduleSlug>_`.
2. First column after `id` is `tenant_id`, with `ON DELETE CASCADE` to `tenants.id`.
3. The Drizzle schema file lives at `packages/modules/src/<slug>/schema.ts`.
4. It's re-exported from `packages/db/src/schema/index.ts` so migrations pick it up.

Modules never reference another module's tables directly — cross-module interaction goes through oRPC.

### Row Level Security

Tenant-scoped tables use Supabase RLS as a second line of defence. The oRPC layer enforces tenant scoping as the primary boundary (every procedure runs with a known tenant in context), but RLS prevents accidents at the DB level.

Standard policy:

```sql
create policy "tenant members can read"
on <table> for select
using (
  exists (
    select 1 from tenant_members
    where tenant_members.tenant_id = <table>.tenant_id
      and tenant_members.user_id = auth.uid()
  )
);
```

Public-facing procedures (e.g. a site visitor viewing a show page) run with the service role and enforce scoping manually from the resolved host.

---

## 6. Module System

### Anatomy of a module

```
packages/modules/src/shows/
├── manifest.ts                  # slug, version, capabilities, category
├── schema.ts                    # Drizzle tables: m_shows_*
├── settings.ts                  # Zod schema + default for per-tenant settings
│
├── blocks/                      # page-builder blocks
│   ├── upcoming-shows/
│   │   ├── schema.ts            # Zod config schema + default config
│   │   ├── Render.tsx           # RSC rendered on tenant sites
│   │   └── Editor.tsx           # Client component rendered in the builder
│   └── featured-show/
│       └── ...
│
├── routes/                      # dedicated pages, re-exported from apps/web/app/s/[host]/(modules)/...
│   ├── ShowsIndex.tsx           # /shows
│   └── ShowPage.tsx             # /shows/[showSlug]
│
├── server/
│   └── orpc.ts                  # oRPC router for this module
│
├── dashboard/                   # admin UI this module contributes
│   ├── Settings.tsx
│   └── Manager.tsx              # CRUD shows
│
└── index.ts                     # defineModule() export
```

A block-only module (like `hero` or `links`) omits `routes/`, `server/`, `schema.ts`, `settings.ts`, and `dashboard/`. It just has `manifest.ts`, a `blocks/` folder, and `index.ts`.

### The registry

The registry is the bridge between code and the database. It holds everything the runtime needs to find a module's pieces.

```ts
// packages/modules/src/registry.ts
import shows from './shows';
import hero from './hero';
import links from './links';

export const MODULE_REGISTRY = { shows, hero, links } satisfies Record<string, ModuleExport>;
```

`ModuleExport` and the `defineModule` helper live in `packages/module-kit`. They exist purely for type inference — at runtime they're identity functions.

### Rendering a block in the builder

```tsx
// apps/web/app/s/[host]/(builder)/[[...slug]]/page.tsx
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';
import { getPageWithBlocks } from '@modules-fm/db/queries';
import { MODULE_REGISTRY } from '@modules-fm/modules/registry';

export default async function BuilderPage({ params }) {
  const { host, slug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const pageSlug = slug?.[0] ?? 'home';
  const page = await getPageWithBlocks(tenant.id, pageSlug);
  if (!page || page.status !== 'published') notFound();

  const enabled = new Set(tenant.enabledModules);

  return page.blocks.map((b) => {
    if (!enabled.has(b.moduleSlug)) return null;
    const mod = MODULE_REGISTRY[b.moduleSlug];
    const def = mod?.blocks?.[b.blockSlug];
    if (!def) return null;
    const parsed = def.schema.safeParse(b.config);
    if (!parsed.success) return null;
    const Render = def.Render;
    return <Render key={b.id} config={parsed.data} tenant={tenant} />;
  });
}
```

### Module routes with layout guards

Dedicated module pages live under `apps/web/app/s/[host]/(modules)/<mountPath>/...` with a shared guard:

```tsx
// apps/web/app/s/[host]/(modules)/shows/layout.tsx
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';

export default async function ShowsLayout({ params, children }) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant?.enabledModules.includes('shows')) notFound();
  return <>{children}</>;
}
```

The actual page files are thin re-exports pointing into the module package:

```tsx
// apps/web/app/s/[host]/(modules)/shows/page.tsx
import { ShowsIndex } from '@modules-fm/modules/shows/routes';
export default ShowsIndex;
```

### Module oRPC routers

Each module exports an oRPC router that's merged into the main tree. Modules use `moduleProcedure(slug)` (for artist-facing dashboard actions) and `publicTenantProcedure` (for site-visitor actions):

```ts
// packages/modules/src/shows/server/orpc.ts
export const showsRouter = router({
  // artist-facing (dashboard)
  create: moduleProcedure('shows')
    .input(createShowInput)
    .handler(async ({ ctx, input }) => { /* … */ }),

  list: moduleProcedure('shows')
    .handler(async ({ ctx }) => { /* … */ }),

  // visitor-facing (public viewing)
  public: router({
    listUpcoming: publicTenantProcedure
      .handler(async ({ ctx }) => { /* … */ }),
    getBySlug: publicTenantProcedure
      .input(z.object({ slug: z.string() }))
      .handler(async ({ ctx, input }) => { /* … */ }),
  }),
});
```

Merging into the root router happens in `apps/web`:

```ts
// apps/web/server/root-router.ts
import { coreRouter } from '@modules-fm/orpc/router-core';
import { moduleRouters } from '@modules-fm/modules/routers';

export const appRouter = router({
  ...coreRouter,
  modules: router(moduleRouters),
});
```

### Procedure middleware

```ts
// packages/orpc/src/procedures.ts
export const moduleProcedure = (moduleSlug: string) =>
  tenantProcedure.use(async ({ ctx, next }) => {
    const tm = await ctx.db.query.tenantModules.findFirst({
      where: and(
        eq(tenantModules.tenantId, ctx.tenant.id),
        eq(tenantModules.moduleSlug, moduleSlug),
      ),
    });
    if (!tm) throw new ORPCError('FORBIDDEN', { message: `Module ${moduleSlug} not enabled` });
    return next({ context: { ...ctx, moduleSettings: tm.settings } });
  });

export const publicTenantProcedure = procedure.use(async ({ ctx, next }) => {
  const host = ctx.headers.get('host') ?? '';
  const tenant = await resolveTenant(host);
  if (!tenant) throw new ORPCError('NOT_FOUND');
  return next({ context: { ...ctx, tenant, getTenantModule: tenantModuleLoader(tenant.id) } });
});
```

---

## 7. Module Lifecycle

### Shipping a new module (developer flow)

1. Create `packages/modules/src/<slug>/` with manifest, blocks, (and routes/server/schema if full-feature).
2. If the module has routes, add thin re-export files under `apps/web/app/s/[host]/(modules)/<mountPath>/`.
3. If the module has tables, the schema file is picked up via `packages/db/src/schema/index.ts`.
4. Import the module in `packages/modules/src/registry.ts`.
5. Run `pnpm modules:sync` — this script:
   - Runs Drizzle migrations for any new module tables.
   - Upserts `modules` catalog rows with the manifest and Zod→JSON Schema snapshots.
   - Regenerates `packages/modules/src/mount-paths.ts` for the reserved-paths check.
   - Regenerates `vercel.json` cron entries.
6. In `/admin/modules`, flip the module status → `active` to expose it to tenants.

### Enabling for a tenant

An artist on `/dashboard/modules` clicks **Enable** on a module:

1. `orpc.tenantModules.enable({ moduleSlug })` — inserts a `tenant_modules` row with default settings.
2. Dashboard reveals the module's Settings and Manager UIs.
3. The builder palette now shows the module's blocks.
4. The module's routes become live on the tenant's hosts.
5. `revalidateTag('tenant:{id}')` so public pages pick it up.

### Disabling

Soft-disable: delete the `tenant_modules` row. Routes 404, blocks skip rendering, dashboard surfaces hide. Module tables retain data. Re-enabling restores everything.

Hard-delete (GDPR / offboarding): admin path calls each module's optional `onUninstall(tenantId)` hook.

### Versioning

`modules.version` bumps when a block's Zod schema changes. `page_blocks.moduleVersion` is snapshotted on insert. When loading blocks, if stored version < current, run the module's `migrations[version]` function to upgrade config in memory.

---

## 8. Tenant Resolution

```ts
// packages/tenant/src/resolve.ts
import { unstable_cache } from 'next/cache';

export const resolveTenant = unstable_cache(
  async (host: string) => {
    // look up by subdomain or custom domain; join tenant_modules for enabled list
    const tenant = await loadTenantByHost(host);
    if (!tenant || tenant.status !== 'active') return null;
    const enabled = await loadEnabledModules(tenant.id);
    return { ...tenant, enabledModules: enabled.map((tm) => tm.moduleSlug) };
  },
  ['resolve-tenant'],
  { tags: (host) => [`host:${host}`], revalidate: 300 },
);
```

Invalidate with `revalidateTag('host:{host}')` on: tenant suspension/restoration, domain verification/removal, module enable/disable, module settings change affecting public output.

---

## 9. oRPC API Surface (top-level)

```
packages/orpc/src/
├── context.ts              # { user, db, headers, tenant?, … }
├── procedures.ts           # publicProcedure, authedProcedure,
│                           # tenantProcedure, platformAdminProcedure,
│                           # moduleProcedure(slug), publicTenantProcedure
├── router-core.ts          # core routers (see below)
├── server/handler.ts
└── client/{server,react}.ts

Core routers in router-core:
  auth, tenants, members, pages, pageBlocks,
  tenantModules (enable/disable/updateSettings),
  domains (add/verify/remove/setPrimary),
  assets, admin
```

Module routers live in `packages/modules/src/<slug>/server/orpc.ts` and are merged at `apps/web/server/root-router.ts`.

---

## 10. Custom Domain Lifecycle (production — dev stubs all calls)

```
[Artist enters domain] ── orpc.domains.add ──▶ Vercel SDK addProjectDomain
                                              │
                                 DB: custom_domains { status: 'pending' }
                                              │
            ◀── returns DNS instructions (A / CNAME) to show the artist
                                              │
          [Artist configures DNS at their registrar]
                                              │
     Artist hits "Verify" ── orpc.domains.verify ──▶ Vercel verifyProjectDomain
                                              │
                           verified? ── yes ──▶ DB: status = 'active'
                                              │                │
                                              no                ▼
                                              ▼      revalidateTag(host:…)
                                   DB: status = 'verifying'
```

Production cron re-verifies pending/verifying domains every 10 min.

**In dev**, the SDK wrapper in `packages/domains` switches to a stub when `DEV_STUB_VERCEL=true`. The stub:

- `addProjectDomain` → logs + returns fake DNS instructions
- `verifyProjectDomain` → always returns `{ verified: true }`
- `removeProjectDomain` → no-op

This lets the full UI flow (enter domain → see instructions → verify → live) be exercised locally without any external calls. Testing the actual "this resolves on my machine" leg uses `/etc/hosts` entries.

---

## 11. Caching

- **Tenant page rendering** uses `unstable_cache` with two tags: `tenant:{id}` and `host:{host}`.
- On publish or settings change → `revalidateTag('tenant:{id}')`.
- On domain status change → `revalidateTag('host:{host}')`.
- Modules may declare their own tags (e.g., `tenant:{id}:shows:{id}`) for precise invalidation.
- **Dev:** caching is on but the TTLs and tags behave identically — nothing special needed.

---

## 12. Auth & Authorization

- **Supabase Auth** — email/OAuth, shared user table for artists and platform admins.
- **Platform gate**: `profiles.isPlatformAdmin` for `/admin/**`.
- **Tenant gate**: `tenant_members` table, roles `owner`/`editor`/`viewer`.
- **Module gate**: `tenant_modules` enforced in `moduleProcedure` and in module route `layout.tsx`.
- **Public access**: resolve tenant from Host header in `publicTenantProcedure`; never trust a client-supplied tenant ID.

Auth cookies are set on `modules.fm` only (on `localhost` in dev). Tenant microsites are fully public and never read auth state.

---

## 13. Security & Abuse

- **Subdomain squatting**: reserved list + regex `^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$`. No underscores, no leading/trailing hyphens, 2–32 chars.
- **Reserved mount paths**: union of `RESERVED_SUBDOMAINS` and all `manifest.capabilities.routes.mountPath` values. Validate page slugs against this at write time.
- **Module isolation**: every module-owned table carries `tenant_id`, cascade-deletes, and has RLS. Modules never query other modules' tables directly.
- **Public procedures**: always re-resolve the tenant from Host; never accept a tenant ID from the client.
- **Secrets**: prefer a dedicated `secrets` table (or Vault) keyed by (tenantId, moduleSlug, key). Don't put API keys in `tenant_modules.settings` JSONB.
- **Rate limit** `domains.add` per user (e.g., 10/hour).
- **Canonical URLs**: when a tenant has both subdomain and custom domain, set `canonical` in metadata to the configured `primaryDomain`.

---

## 14. Local Development — at a Glance

All details are in `docs/getting-started.md`. In summary:

- **Docker** hosts the Supabase local stack (Postgres, Auth, Storage, Studio, Mailpit).
- `DATABASE_URL`, `SUPABASE_URL`, publishable + secret keys come from `supabase status` — local-dev-only values, gitignored, regenerated per machine.
- Subdomains work via `*.localhost` (browsers resolve these to 127.0.0.1 automatically). `http://demo.localhost:3000` is a valid tenant URL with zero config.
- Custom-domain testing uses `/etc/hosts` entries.
- Vercel SDK is stubbed via `DEV_STUB_VERCEL=true`.
- Real email delivery is replaced by Mailpit on `localhost:54324`.

---

## 15. Env Summary

Production:

| Name                                 | Purpose                                         |
|--------------------------------------|-------------------------------------------------|
| `NEXT_PUBLIC_ROOT_DOMAIN`            | `modules.fm`                                    |
| `NEXT_PUBLIC_APP_URL`                | Canonical platform URL                          |
| `DATABASE_URL`                       | Postgres connection string                      |
| `NEXT_PUBLIC_SUPABASE_URL`           | Supabase API URL                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client-side Supabase (new-style "publishable"; replaces `ANON_KEY`) |
| `SUPABASE_SECRET_KEY`                | Server-only; bypasses RLS (new-style "secret"; replaces `SERVICE_ROLE_KEY`) |
| `VERCEL_TOKEN`                       | Scoped PAT for domain ops                       |
| `VERCEL_TEAM_ID`                     | Vercel team                                     |
| `VERCEL_PROJECT_ID`                  | For all domain SDK calls                        |

Dev overrides (in addition to the above with local values):

| Name                       | Purpose                                                         |
|----------------------------|-----------------------------------------------------------------|
| `DEV_STUB_VERCEL=true`     | Route Vercel SDK calls through the dev stub                     |
| `NEXT_PUBLIC_ROOT_DOMAIN=modules.fm` | (unchanged — the middleware also treats `*.localhost` as `*.modules.fm` for parsing purposes) |
| `NEXT_PUBLIC_APP_URL=http://localhost:3000` | Canonical for redirects in dev                           |

---

## Appendix A: Invalidation Table

| Event                            | `revalidateTag`                          |
|----------------------------------|------------------------------------------|
| Tenant created                   | `host:{slug}.modules.fm`                 |
| Tenant slug changed              | old + new host tags                      |
| Tenant suspended / restored      | all of that tenant's host tags           |
| Custom domain verified / removed | `host:{domain}`                          |
| Module enabled / disabled        | `tenant:{id}` + all host tags            |
| Module settings changed          | `tenant:{id}` (+ module-specific tags)   |
| Page published / unpublished     | `tenant:{id}`                            |
| Theme changed                    | `tenant:{id}`                            |
| Module-owned data mutated        | module-declared tags                      |

## Appendix B: Shipping a Module — Checklist

- [ ] Folder `packages/modules/src/<slug>/` with `manifest.ts`, `index.ts`
- [ ] Blocks (if any): `schema.ts`, `Render.tsx`, `Editor.tsx` per block
- [ ] Routes (if any): mirrored under `apps/web/app/s/[host]/(modules)/<mountPath>/` with a layout guard
- [ ] Schema (if any): Drizzle tables with `m_<slug>_` prefix, all with `tenant_id`
- [ ] Settings (if any): Zod schema + default
- [ ] oRPC router, webhook handlers, cron handlers, emails (as needed)
- [ ] Dashboard `Settings.tsx` and/or `Manager.tsx`
- [ ] Added to `MODULE_REGISTRY` in `packages/modules/src/registry.ts`
- [ ] `pnpm modules:sync` runs successfully
- [ ] Flipped to `active` in `/admin/modules`
