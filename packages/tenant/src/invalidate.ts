import { revalidateTag } from 'next/cache';

/**
 * Invalidate the `resolveTenant(host)` cache entry for a given canonical
 * host. Call after:
 *   - Custom domain verified or removed.
 *   - Tenant suspended, restored, or renamed (the old host stops
 *     resolving; the new one is a cold read).
 *   - Any change that's scoped to public-facing output for this host.
 *
 * `host` must be the canonical shape (`<slug>.<rootDomain>` or a verified
 * custom domain) — the same string the resolver was called with.
 */
export function invalidateTenantByHost(host: string): void {
  revalidateTag(`host:${host}`);
}

/**
 * Invalidate any page / resource cached under `tenant:<id>`. Call after:
 *   - Tenant theme or settings changed.
 *   - A page was published.
 *   - A module was enabled/disabled or its settings changed.
 *
 * Page renderers and module routes are expected to tag their own
 * `unstable_cache` entries with `tenant:<id>`; `resolveTenant` itself
 * is keyed by host and isn't busted by this call. If you need BOTH —
 * e.g. a settings change that also affects the resolver output —
 * call `invalidateTenantByHost` as well with each associated host
 * (primary subdomain + any active custom domains).
 */
export function invalidateTenantById(tenantId: string): void {
  revalidateTag(`tenant:${tenantId}`);
}
