import { unstable_cache } from 'next/cache';

import { loadTenantContextByHost } from '@modules-fm/db/queries';
import { clientEnv } from '@modules-fm/env/client';

/**
 * Shape returned to RSC / oRPC callers. Narrower than the raw DB row —
 * only the fields a page renderer needs, plus the convenience
 * `enabledModules` array and per-module `settings` bag.
 */
export type ResolvedTenant = NonNullable<
  Awaited<ReturnType<typeof loadTenantContextByHost>>
>;

/**
 * Resolve a canonical host to its tenant context, with Next's per-request
 * cache layered over the DB lookup. Returns `null` for unknown or
 * suspended tenants so callers can `notFound()` uniformly.
 *
 * **Important**: `host` must already be the canonical shape produced by
 * `parseHost` in `@modules-fm/tenant/host` (e.g. `artist1.modules.fm`,
 * not `artist1.localhost`). Passing a dev / preview host defeats the
 * cache and misses the DB index.
 *
 * Tagged `host:<host>`. Callers that need tenant-id-scoped invalidation
 * (module enable/disable, settings change) should either also call
 * `revalidateTag('host:<host>')` if the host is known, or layer their
 * own `unstable_cache` inside page rendering with both tags attached
 * — `tenant:<id>` is only meaningful once the id has been resolved,
 * which defeats attaching it to the resolver cache itself.
 *
 * Wrapper is per-call because Next's `unstable_cache` takes a static
 * `tags` array — per-host tags require per-call key parts + tag arrays.
 */
export async function resolveTenant(host: string) {
  const load = unstable_cache(
    () => loadTenantContextByHost(host, clientEnv.NEXT_PUBLIC_ROOT_DOMAIN),
    ['resolve-tenant', host],
    { tags: [`host:${host}`], revalidate: 300 },
  );
  return load();
}
