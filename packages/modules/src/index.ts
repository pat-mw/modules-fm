/**
 * `@modules-fm/modules` — the module catalog.
 *
 * This root barrel is intentionally narrow. Most consumers should read
 * from a subpath export instead:
 *
 *   - `@modules-fm/modules/registry`     — `MODULE_REGISTRY`, `getModule`
 *   - `@modules-fm/modules/routers`      — `moduleRouters` (oRPC composition)
 *   - `@modules-fm/modules/schemas`      — table barrel for drizzle-kit
 *   - `@modules-fm/modules/mount-paths`  — `RESERVED_MOUNT_PATHS` (generated)
 *   - `@modules-fm/modules/<slug>`       — the module's default export
 *
 * Keeping the root barrel small means `apps/web` can pick exactly the
 * surface it needs at any import site — e.g. the page renderer imports
 * `registry`, the root oRPC router imports `routers`, and `packages/db`'s
 * schema barrel imports `schemas`. Nobody reaches for this root barrel
 * in practice; it's here so `import '@modules-fm/modules'` doesn't 404
 * when a reader is exploring.
 */

export { MODULE_REGISTRY, getModule, type ModuleSlug } from './registry';
export { moduleRouters, type ModuleRouters } from './routers';
export { RESERVED_MOUNT_PATHS } from './mount-paths';
