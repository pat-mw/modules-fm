import type { ReactNode } from 'react';

import { resolveTenant } from '@modules-fm/tenant';
import { serializeThemeToCss } from '@modules-fm/tenant/theme';

/**
 * Tenant microsite layout. Reached via the middleware rewrite from
 * `<slug>.modules.fm/foo` → `/s/<slug>.modules.fm/foo`.
 *
 * Responsibilities:
 *   1. Resolve the tenant for the current host (shares the RSC
 *      `unstable_cache` entry the child page also uses — no extra
 *      DB hit in the common path).
 *   2. Serialise the tenant's theme overrides into a `<style>` tag.
 *      Emits `:root { --foo: x }` for light vars and
 *      `@media (prefers-color-scheme: dark) { :root { --foo: y } }`
 *      for dark vars. Empty overrides → no tag emitted.
 *   3. Forward children unchanged for real rendering.
 *
 * Deliberately does NOT mount `AuthProvider` — tenant microsites are
 * fully public and never read auth state. Future additions (logo /
 * favicon asset, fonts `<link>`, preview bridge) layer onto this
 * same layout in later slices of the theme-editor workstream.
 */
export default async function TenantSiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  const css = tenant ? serializeThemeToCss(tenant.theme) : '';

  return (
    <>
      {css ? (
        // Tenant-controlled CSS values are validated by the
        // `themeUpdateInputSchema` Zod regex before write, and
        // again filtered at serialisation time. `<style>` with
        // declaration-level content can't escape to JS without
        // one of those layers being defeated.
        <style dangerouslySetInnerHTML={{ __html: css }} />
      ) : null}
      {children}
    </>
  );
}
