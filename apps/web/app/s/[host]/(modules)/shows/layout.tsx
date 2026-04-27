import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';

import { resolveTenant } from '@modules-fm/tenant';

/**
 * Layout guard for the shows module's public routes. Mounted under
 * the `(modules)` route group so it sits alongside the
 * `(builder)` catch-all at `[host]/[[...slug]]/page.tsx`. Next
 * prefers static segments, so `/shows` and `/shows/<slug>` resolve
 * here, never to the builder catch-all.
 *
 * The guard:
 *   1. Resolves the tenant (host → DB, cached per `host:<host>`).
 *   2. 404s if `shows` isn't in `tenant.enabledModules` so a
 *      disabled module doesn't keep its routes live.
 *
 * The actual page renderers (`ShowsIndex`, `ShowPage`) live in the
 * module package and are imported as default exports by the thin
 * `page.tsx` files in this same directory.
 */
export default async function ShowsLayout({
  params,
  children,
}: {
  params: Promise<{ host: string }>;
  children: ReactNode;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant?.enabledModules.includes('shows')) {
    notFound();
  }
  return <>{children}</>;
}
