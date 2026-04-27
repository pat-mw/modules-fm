'use client';

/**
 * Client-side provider mounted once at the dashboard layout.
 *
 * Three concerns rolled together:
 *
 *   1. `ModuleOrpcProvider` — hands a tenant-scoped oRPC HTTP client
 *      to every module-contributed surface (block Editors in the
 *      page builder, Manager / Settings in module detail pages).
 *      The client carries an `x-tenant-id` header on every call so
 *      `tenantProcedure`-backed routes (e.g. `modules.shows.list`)
 *      authenticate correctly without each call site computing the
 *      tenant id.
 *   2. `<Toaster />` — sonner mount for module-side `toast()` calls.
 *      Single instance for the whole dashboard subtree.
 *   3. (future) — a `<QueryClientProvider>` could land here if a
 *      module needs cross-page query caching beyond what
 *      `useQuery`'s lazy default provides.
 *
 * Why a per-tenant client (not the apps/web `client` singleton):
 * the singleton's `RPCLink` is constructed without headers; setting
 * `x-tenant-id` requires a fresh link. We construct one per provider
 * mount. With the single-tenant convention from
 * `bootstrap/update_17`, the dashboard layout resolves the user's
 * primary tenant via `tenants.listMine()` and hands it down — when
 * a tenant-switcher lands, the dashboard layout swaps the prop and
 * the link rebuilds.
 *
 * The wrapper exists so the RSC dashboard layout can compose a
 * client-side provider without itself becoming a client component.
 */

import { useMemo, type ReactNode } from 'react';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { RouterClient } from '@orpc/server';

import { ModuleOrpcProvider } from '@modules-fm/module-kit/orpc-context';
import type { AppRouter } from '@modules-fm/router';
import { Toaster } from '@modules-fm/ui/components/sonner';

export function DashboardOrpcProvider({
  tenantId,
  children,
}: {
  tenantId: string;
  children: ReactNode;
}) {
  const client = useMemo(() => {
    const link = new RPCLink({
      url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/api/orpc`,
      headers: { 'x-tenant-id': tenantId },
    });
    return createORPCClient(link) as RouterClient<AppRouter>;
  }, [tenantId]);

  return (
    <ModuleOrpcProvider client={client}>
      {children}
      <Toaster richColors closeButton />
    </ModuleOrpcProvider>
  );
}
