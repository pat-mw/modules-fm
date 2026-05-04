/**
 * Type surface for module authors.
 *
 * Everything here is type-only — no runtime imports. The kit is the
 * single import source modules read their contract from:
 *
 *   import type {
 *     Manifest, Capabilities, BlockDef, ModuleExport,
 *     BlockRenderProps, BlockEditorProps, TenantContext,
 *   } from '@modules-fm/module-kit';
 *
 * `Capabilities` is re-exported from `@modules-fm/db/schema/core` so the
 * `modules.capabilities` JSONB column and module manifests share one
 * authoritative shape. Duplicating it here would bit-rot.
 *
 * `TenantContext` is re-exported from `@modules-fm/orpc`, which in turn
 * sources it from `@modules-fm/tenant`'s `resolveTenant`. The kit never
 * imports from `tenant` directly — routing through `orpc` keeps the kit's
 * dep graph narrow (two workspace packages instead of three).
 */

import type { ComponentType } from 'react';
import type { ZodType, ZodTypeDef } from 'zod';

import type {
  ModuleCapabilities,
  ModuleRouteLayout,
  ModuleRoutePage,
} from '@modules-fm/db/schema/core';
import type { ResolvedTenant } from '@modules-fm/orpc';

/**
 * The capabilities an module declares in its manifest. This is the exact
 * shape stored in the `modules.capabilities` JSONB column.
 *
 * Typed once in `@modules-fm/db/schema/core` and re-exported here so
 * module authors can `import { Capabilities } from '@modules-fm/module-kit'`
 * without reaching into the db package.
 */
export type Capabilities = ModuleCapabilities;

/**
 * One layout / page segment a module contributes via
 * `manifest.capabilities.routes`. The codegen
 * (`pnpm modules:sync`) materialises each into a thin re-export
 * shim under `apps/web/app/s/[host]/(modules)/<mountPath>/`.
 */
export type RouteLayout = ModuleRouteLayout;
export type RoutePage = ModuleRoutePage;

/**
 * The resolved-tenant shape a block renderer sees on the public site.
 *
 * A superset of the `tenants` row with `enabledModules` and per-module
 * settings already joined. Produced by `resolveTenant(host)` on every
 * tenant-host request and cached per `host:<host>` tag.
 */
export type TenantContext = ResolvedTenant;

/**
 * Props passed to a block's server `Render` component.
 *
 * Both `config` and `tenant` come from the page-builder runtime:
 *   - `config` is parsed through `BlockDef.schema` before the component
 *      is called, so it's guaranteed to match `TConfig`.
 *   - `tenant` is the resolved tenant for the current host.
 *   - `data` is supplied by the module's optional server loader (see
 *     `packages/modules/src/server-loaders.ts`) when the block needs
 *     server-fetched data. Pure-render blocks (hero, link-tree) leave
 *     it `undefined`. Renders cast it to the shape they expect; the
 *     `unknown` type keeps `Render` itself client-bundleable so the
 *     page-builder palette doesn't drag DB imports into the browser.
 */
export type BlockRenderProps<TConfig> = {
  config: TConfig;
  tenant: TenantContext;
  data?: unknown;
};

/**
 * Props passed to a block's client `Editor` component in the page
 * builder. The builder treats the block config as a controlled value —
 * the editor fires `onChange` with the full next config and the builder
 * persists via oRPC on debounce / explicit save.
 */
export type BlockEditorProps<TConfig> = {
  config: TConfig;
  onChange: (next: TConfig) => void;
};

/**
 * One block contributed by a module. The module's `index.ts` registers
 * blocks under their slug via `defineBlock`.
 *
 * `TConfig` flows from the Zod `schema` → `default` → `Render`/`Editor`
 * props. Use `defineBlock` (not a raw object literal) to get inference.
 */
export type BlockDef<TConfig = unknown> = {
  /** Kebab-case slug, unique per module. Stored in `page_blocks.block_slug`. */
  slug: string;
  /** Human-readable label shown in the builder palette. */
  name: string;
  /** Zod schema validated at write-time (oRPC) and read-time (render). */
  schema: ZodType<TConfig>;
  /** Initial config inserted when the artist drops this block on a page. */
  default: TConfig;
  /** Server component rendered on the tenant's public site. */
  Render: ComponentType<BlockRenderProps<TConfig>>;
  /** Client component rendered in the dashboard page builder. */
  Editor: ComponentType<BlockEditorProps<TConfig>>;
  /**
   * Optional client-side data hook. When present, the page-builder
   * canvas + preview-canvas call this before rendering and pass the
   * result to `Render` via `BlockRenderProps.data`. Lets data-driven
   * blocks (e.g. shows' upcoming-shows) render live in the builder
   * without a server round-trip.
   *
   * Receives the same `tenant` the matching server loader sees, so
   * settings-driven shape (e.g. `tenant.moduleSettings.shows.timezone`)
   * stays identical across the server and client paths.
   *
   * This complements the server-side `SERVER_BLOCK_LOADERS` registry:
   * server contexts (public tenant routes) use the server loader;
   * client contexts (canvas, preview) use this hook. Both feed the
   * same `data` prop on `Render`.
   *
   * Implementation must follow Rules of Hooks: this is invoked from
   * a client component on every render, so use `useQuery` /
   * `useState` / `useMemo` etc. as appropriate.
   */
  useData?: (config: TConfig, tenant: TenantContext) => unknown;
};

/**
 * Static fields a module declares in its `manifest.ts`. These mirror the
 * `modules` catalog row columns that are authored in code (as opposed to
 * runtime state like `status` or `createdAt`, which the catalog owns).
 *
 * Keep authored `const`: `defineModule` infers the manifest shape through
 * to `ModuleExport<TSettings>`, and a `const`-asserted manifest gives
 * strongest inference for string-literal fields like `slug` and
 * `category`.
 */
export type Manifest = {
  /** Kebab-case slug, unique across the platform. */
  slug: string;
  /**
   * Bump when a block's Zod schema changes in a breaking way. Stored
   * per-block-instance in `page_blocks.module_version` so migrations can
   * walk old configs forward via `runMigrations`.
   */
  version: number;
  name: string;
  description?: string;
  /** e.g. 'content', 'events', 'commerce'. Drives admin-side grouping. */
  category: string;
  /** Absolute path served from the platform (e.g. '/module-icons/hero.svg'). */
  iconUrl?: string;
  /**
   * Optional preview image surfaced on `/dashboard/modules` cards.
   * Typically `/modules/<slug>.png` served from `apps/web/public`,
   * but any absolute URL works. When unset, the dashboard renders
   * a deterministic picsum.photos URL keyed off the module slug
   * so cards always have a visual.
   */
  previewImage?: string;
  capabilities: Capabilities;
};

/**
 * Optional dashboard surfaces contributed by full-feature modules.
 * Mounted in `/dashboard/modules/<slug>` by the platform app.
 *
 * - `Manager` — CRUD UI over the module's own tables (e.g. shows
 *   list). Renders prop-less; data fetching happens inside the
 *   component via the `<ModuleOrpcProvider>` mounted at the
 *   dashboard layout.
 * - `Settings` — per-tenant settings form driven by `settingsSchema`.
 *   Receives the current `tenant_modules.settings` JSONB as
 *   `initialSettings` so it renders against real values on first
 *   paint (no flash of "loading…"). The module's settings Zod
 *   schema parses the prop locally; defaults fill in for missing
 *   keys.
 *
 * Block-only modules omit this field entirely.
 */
export type ModuleDashboardSlots = {
  Manager?: ComponentType;
  Settings?: ComponentType<{ initialSettings?: unknown }>;
};

/**
 * The shape each module's `index.ts` default-exports. Assembled via
 * `defineModule(...)`.
 *
 * `orpcRouter` is typed `unknown` on purpose — oRPC's router type is
 * deeply generic and pinning it here would either leak oRPC's Builder
 * generics into every consumer or force a cast on every module. Modules
 * export their router with its own full type at declaration; the root
 * router composer in `apps/web/server/root-router.ts` imports the router
 * directly from the module package to preserve end-to-end type flow.
 */
export type ModuleExport<TSettings = unknown> = {
  manifest: Manifest;
  /** Blocks keyed by `BlockDef.slug`. Matches `manifest.capabilities.blocks`. */
  blocks: Record<string, BlockDef<any>>;
  /** Module-contributed oRPC router, merged into `modules.<slug>` at the app root. */
  orpcRouter?: unknown;
  /**
   * Zod schema for the per-tenant settings JSONB
   * (`tenant_modules.settings`). Asymmetric input/output is fine
   * here — settings are validated server-side at write time, so
   * `.default()` / `.optional()` widenings (input `string | undefined`,
   * output `string`) are a feature: missing keys land defaults.
   * That's the opposite of `BlockDef.schema` which does require
   * symmetry.
   */
  settingsSchema?: ZodType<TSettings, ZodTypeDef, unknown>;
  /** Dashboard surfaces mounted at `/dashboard/modules/<slug>`. */
  dashboard?: ModuleDashboardSlots;
};
