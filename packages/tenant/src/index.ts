/**
 * Root entry — DB-backed surface. Pulls `@modules-fm/db`, so it only
 * works in the Node.js runtime (RSCs, route handlers, server actions).
 *
 * For middleware and other Edge-runtime code, import from
 * `@modules-fm/tenant/host` instead — that entry is edge-safe and has
 * no DB dep.
 */
export { resolveTenant, type ResolvedTenant } from './resolve';
export {
  invalidateTenantByHost,
  invalidateTenantById,
} from './invalidate';

// Re-exports for convenience so the common imports don't need to
// remember which subpath they come from.
export { RESERVED_SUBDOMAINS, SLUG_REGEX, isValidTenantSlug } from './reserved';
export {
  parseHost,
  getTenantPublicUrl,
  type ParsedHost,
} from './host';
