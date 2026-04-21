import type { ReactNode } from 'react';

/**
 * Tenant microsite layout. Reached via the middleware rewrite from
 * `<slug>.modules.fm/foo` → `/s/<slug>.modules.fm/foo`.
 *
 * Deliberately does NOT mount `AuthProvider` — tenant microsites are
 * fully public and never read auth state. Per-tenant theming (colours,
 * font, logo) will hang off this layout once the theme system lands;
 * for now it's a passthrough so the page renders.
 *
 * The `(modules)` and `(builder)` subgroups that real modules attach to
 * (e.g. `/shows`, builder pages) ship with their respective scratchpads,
 * not here.
 */
export default function TenantSiteLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
