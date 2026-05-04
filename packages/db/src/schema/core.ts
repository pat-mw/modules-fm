import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/* ─── enums ───────────────────────────────────────────────────────── */

export const tenantStatus = pgEnum('tenant_status', [
  'active',
  'suspended',
  'deleted',
]);

export const domainStatus = pgEnum('domain_status', [
  'pending',
  'verifying',
  'active',
  'misconfigured',
  'removed',
]);

export const pageStatus = pgEnum('page_status', ['draft', 'published']);

export const memberRole = pgEnum('member_role', ['owner', 'editor', 'viewer']);

export const moduleStatus = pgEnum('module_status', [
  'active',
  'deprecated',
  'hidden',
]);

/* ─── jsonb types ─────────────────────────────────────────────────── */

/**
 * One layout segment a module contributes. Translated by the route
 * codegen (`pnpm modules:sync`) into a `<dir>/layout.tsx` re-export
 * shim under `apps/web/app/s/[host]/(modules)/<mountPath>/`. The
 * `export` field is the named export from the module's
 * `routes/index.ts` barrel that the shim re-exports as `default`.
 *
 * `pattern` is the URL pattern relative to the mountPath, in
 * filesystem-shape:
 *   ''                  module root (sits inside the auto-emitted guard)
 *   '[showSlug]'        single dynamic segment
 *   'products/[slug]'   nested
 *   '(gated)'           route group (folder, no URL segment)
 *
 * Optional `loading` / `error` fields generate the matching
 * `<dir>/loading.tsx` / `<dir>/error.tsx` Next.js convention files.
 * Next.js cascades these up the tree: a `loading` declared at a
 * layout's pattern covers every page underneath it unless a child
 * pattern overrides. Same for `error`.
 */
export type ModuleRouteLayout = {
  pattern: string;
  export: string;
  loading?: string;
  error?: string;
};

/**
 * One page segment a module contributes. Translated by the route
 * codegen into a `<dir>/page.tsx` re-export shim. The `page` field
 * is the named export from the module's `routes/index.ts` barrel.
 *
 * `loading` / `error` cascade per Next.js convention — see the
 * matching fields on `ModuleRouteLayout`.
 */
export type ModuleRoutePage = {
  pattern: string;
  page: string;
  loading?: string;
  error?: string;
};

export type ModuleCapabilities = {
  blocks?: string[];
  /**
   * Tenant-side public routes the module owns. `mountPath` is the
   * URL prefix on every tenant host (e.g. `/shows`); `layouts` and
   * `pages` declare the segment tree the codegen materialises under
   * `apps/web/app/s/[host]/(modules)/<mountPath>/`. A module with
   * just `mountPath` and no `pages` reserves the prefix without
   * generating any shims (useful as a v1 placeholder).
   */
  routes?: {
    mountPath: string;
    layouts?: ModuleRouteLayout[];
    pages?: ModuleRoutePage[];
    /**
     * Pages mounted at the **tenant root**, not under `mountPath`.
     * Use for short, branded URLs that the module owns conceptually
     * but whose URL form would be ugly under a namespace — e.g. the
     * stream module's share-link resolver lives at `/share/<id>`,
     * not `/music/share/<id>`, because share URLs are pasted into
     * messages and need to read short.
     *
     * The codegen materialises each entry under
     * `apps/web/app/s/[host]/<pattern>/page.tsx` (outside the
     * `(modules)/` group), wraps it with the same
     * `enabledModules.includes(slug)` gate every module route uses,
     * and adds the leading path segment of `pattern` to
     * `RESERVED_MOUNT_PATHS` so tenant page slugs can't collide.
     *
     * Two modules declaring the same leading segment is a sync-time
     * error.
     */
    topLevelPages?: ModuleRoutePage[];
  };
  server?: {
    orpc?: boolean;
    webhooks?: string[];
    cron?: { slug: string; schedule: string }[];
  };
  schema?: { prefix: string };
  settings?: boolean;
};

/**
 * Per-tenant theme = partial overrides of shadcn CSS variables,
 * split by colour scheme. Keys in each map match `globals.css`'s
 * vars without the leading `--`; unspecified keys inherit the
 * shadcn defaults at render time. Shape mirrors shadcn's own
 * `registry:theme.cssVars` so preset pastes drop straight in.
 *
 * The full variable list + Zod validator live in
 * `@modules-fm/tenant/theme`. The DB schema intentionally types
 * the JSONB as a wide `Record<string, string>` here to avoid a
 * cross-package import in the schema file (packages/db must stay
 * dep-minimal); the oRPC `updateTheme` procedure validates the
 * narrow shape before write.
 */
export type TenantThemeVarMap = Partial<Record<string, string>>;

export type TenantThemeDefaultMode = 'light' | 'dark';

export type TenantTheme = {
  vars?: {
    light?: TenantThemeVarMap;
    dark?: TenantThemeVarMap;
  };
  /**
   * Which scheme the live tenant site renders. Set on save by the
   * editor's mode toggle. Absent → treated as `'light'`. v1 emits
   * the chosen scheme unconditionally (`light-only` / `dark-only`)
   * — no `@media (prefers-color-scheme)` fallback.
   *
   * When `userToggleable === true` (see below), `defaultMode` is
   * still emitted to distinguish "the artist's preferred initial
   * appearance" from runtime visitor choice; the public layout
   * then emits BOTH modes' CSS and lets `next-themes` flip
   * `<html>.dark` at runtime.
   */
  defaultMode?: TenantThemeDefaultMode;
  /**
   * When true, the public site emits both light + dark CSS blocks
   * and lets the operator-side `next-themes` provider (mounted at
   * the app root) flip between them at runtime via a visitor-side
   * toggle block. When absent / false, behaviour is preserved
   * exactly: only `defaultMode`'s CSS is emitted and a `.dark`
   * wrapper is added when dark.
   *
   * Scoping in `scratchpads/dashboard-theme-updates/update_04.md`;
   * incremental rollout in update_05+.
   */
  userToggleable?: boolean;
};

/* ─── profiles (extends Supabase auth.users) ──────────────────────── */

export const profiles = pgTable('profiles', {
  // Matches auth.users.id 1:1. We don't create an FK to the auth schema
  // from Drizzle because auth.users lives outside the application schema
  // and Drizzle's migrations shouldn't touch it; integrity is enforced
  // by the Supabase Auth trigger that inserts the profile row.
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  isPlatformAdmin: boolean('is_platform_admin').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/* ─── tenants ─────────────────────────────────────────────────────── */

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    status: tenantStatus('status').default('active').notNull(),
    primaryDomain: text('primary_domain'),
    theme: jsonb('theme')
      .$type<TenantTheme>()
      .default({} as TenantTheme)
      .notNull(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex('tenants_slug_idx').on(t.slug)],
);

export const tenantMembers = pgTable(
  'tenant_members',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    role: memberRole('role').default('editor').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.userId] }),
    index('tenant_members_user_idx').on(t.userId),
  ],
);

/* ─── tenant settings (generic per-tenant preferences) ────────────── */

/**
 * Generic per-tenant preferences. Extend this type as new keys are
 * added — JSONB storage means **no schema migration is required**
 * for new keys. Validation lives at the oRPC boundary; see
 * `packages/orpc/src/routers/tenant-settings.ts`. Same DB-wide /
 * Zod-narrow split as `TenantTheme` above.
 */
/**
 * Navigation chrome variant for the dashboard. `sidebar` is the
 * shadcn `Sidebar` primitive (default); `dock` is a floating
 * Spotlight Navbar at the bottom of the viewport. Per-tenant —
 * all operators on a tenant share the choice. Extend this union
 * (and the matching `NAV_MODES` constant in
 * `apps/web/app/(platform)/dashboard/_lib/nav-mode.ts`) when
 * adding future modes (`topbar`, `command`, …).
 */
export type NavMode = 'sidebar' | 'dock';

export type TenantPreferences = {
  /**
   * When true, the dashboard chrome (sidebar, header, content
   * backgrounds, primary buttons) adopts the tenant's saved theme.
   * Light/dark within the chrome follows the operator's sidebar
   * mode toggle (next-themes), independently of
   * `tenants.theme.defaultMode` (which controls the public site).
   */
  dashboardChromeTheme?: boolean;
  /**
   * Which dashboard chrome variant to render. Read in
   * `(platform)/dashboard/(shell)/layout.tsx` and dispatched to
   * either `<DashboardSidebarChrome>` or `<DashboardDockChrome>`.
   * Undefined / missing falls back to `'sidebar'`.
   */
  navMode?: NavMode;
};

export const tenantSettings = pgTable('tenant_settings', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  preferences: jsonb('preferences')
    .$type<TenantPreferences>()
    .default({})
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type TenantSettings = typeof tenantSettings.$inferSelect;
export type NewTenantSettings = typeof tenantSettings.$inferInsert;

/* ─── custom domains ──────────────────────────────────────────────── */

export const customDomains = pgTable(
  'custom_domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    domain: text('domain').notNull(),
    status: domainStatus('status').default('pending').notNull(),
    isApex: boolean('is_apex').notNull(),
    redirectTo: text('redirect_to'),
    vercelConfig: jsonb('vercel_config'),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('custom_domains_domain_idx').on(t.domain),
    index('custom_domains_tenant_idx').on(t.tenantId),
  ],
);

/* ─── module catalog ──────────────────────────────────────────────── */

export const modules = pgTable('modules', {
  id: uuid('id').defaultRandom().primaryKey(),
  // UNIQUE constraint (not just a unique index) so `tenant_modules` and
  // `page_blocks` can FK to `modules.slug`. Postgres FK targets must be
  // a PK or an explicit UNIQUE constraint; a plain unique index is not
  // sufficient. The constraint creates its own backing index.
  slug: text('slug').notNull().unique('modules_slug_key'),
  name: text('name').notNull(),
  description: text('description'),
  category: text('category').notNull(),
  iconUrl: text('icon_url'),
  version: integer('version').default(1).notNull(),
  status: moduleStatus('status').default('active').notNull(),
  capabilities: jsonb('capabilities').$type<ModuleCapabilities>().notNull(),
  blockSchemas: jsonb('block_schemas')
    .$type<Record<string, unknown>>()
    .notNull(),
  settingsSchema: jsonb('settings_schema').$type<unknown>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const tenantModules = pgTable(
  'tenant_modules',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    moduleSlug: text('module_slug')
      .notNull()
      .references(() => modules.slug),
    enabledAt: timestamp('enabled_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    settings: jsonb('settings').default({}).notNull(),
    pinnedVersion: integer('pinned_version'),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.moduleSlug] })],
);

/* ─── pages & blocks ──────────────────────────────────────────────── */

export const pages = pgTable(
  'pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    status: pageStatus('status').default('draft').notNull(),
    seo: jsonb('seo'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [uniqueIndex('pages_tenant_slug_idx').on(t.tenantId, t.slug)],
);

export const pageBlocks = pgTable(
  'page_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    moduleSlug: text('module_slug')
      .notNull()
      .references(() => modules.slug),
    blockSlug: text('block_slug').notNull(),
    moduleVersion: integer('module_version').notNull(),
    position: integer('position').notNull(),
    config: jsonb('config').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('page_blocks_page_position_idx').on(t.pageId, t.position)],
);

/* ─── assets ──────────────────────────────────────────────────────── */

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('assets_tenant_idx').on(t.tenantId)],
);
