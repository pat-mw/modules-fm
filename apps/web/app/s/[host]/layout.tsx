import type { ReactNode } from 'react';

import { resolveTenant } from '@modules-fm/tenant';
import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import { serializeThemeToCss } from '@modules-fm/tenant/theme';

/**
 * Tenant microsite layout. Reached via the middleware rewrite from
 * `<slug>.modules.fm/foo` → `/s/<slug>.modules.fm/foo`.
 *
 * Responsibilities:
 *   1. Resolve the tenant for the current host (shares the RSC
 *      `unstable_cache` entry the child page also uses — no extra
 *      DB hit in the common path).
 *   2. Emit a `<link rel="stylesheet">` for each Google Fonts
 *      family referenced by the theme.
 *   3. Serialise the tenant's theme overrides into a `<style>` tag,
 *      under `:root`, in the scheme the artist saved (`light-only`
 *      or `dark-only`). The editor's mode toggle is the source of
 *      truth — v1 emits one scheme unconditionally; the dual-mode
 *      `@media (prefers-color-scheme:dark)` path is reserved for
 *      a future class-based dark-toggle slice.
 *   4. Forward children unchanged for real rendering.
 *
 * Deliberately does NOT mount `AuthProvider` — tenant microsites are
 * fully public and never read auth state.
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
  const renderMode =
    tenant?.theme.defaultMode === 'dark' ? 'dark-only' : 'light-only';
  const css = tenant ? serializeThemeToCss(tenant.theme, { mode: renderMode }) : '';
  const fontsHref = tenant
    ? googleFontsHref(extractFontFamilies(tenant.theme))
    : null;

  return (
    <>
      {fontsHref ? (
        // Google Fonts CDN. `next/font/google` is not usable here —
        // it requires static build-time family literals, and the
        // artist can pick arbitrary families at runtime. CDN link
        // is what shadcn/create and every theme generator uses.
        <link rel="stylesheet" href={fontsHref} />
      ) : null}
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
