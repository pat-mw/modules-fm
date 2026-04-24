import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { clientEnv } from '@modules-fm/env/client';
import { resolveTenant } from '@modules-fm/tenant';
import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import { serializeThemeToCss } from '@modules-fm/tenant/theme';

import { ThemePreviewBridge } from './_components/theme-preview-bridge';

/**
 * Tenant microsite layout. Reached via the middleware rewrite from
 * `<slug>.modules.fm/foo` → `/s/<slug>.modules.fm/foo`.
 *
 * Responsibilities:
 *   1. Resolve the tenant for the current host (shares the RSC
 *      `unstable_cache` entry the child page also uses — no extra
 *      DB hit in the common path).
 *   2. Emit a `<link rel="stylesheet">` for each Google Fonts
 *      family referenced by the theme (so `--font-sans` /
 *      `--font-display` actually render in the picked face, not
 *      just in the CSS variable).
 *   3. Serialise the tenant's theme overrides into a `<style>` tag.
 *      Emits `:root { --foo: x }` for light vars and
 *      `@media (prefers-color-scheme: dark) { :root { --foo: y } }`
 *      for dark vars. Empty overrides → no tag emitted.
 *   4. Forward children unchanged for real rendering.
 *
 * Deliberately does NOT mount `AuthProvider` — tenant microsites are
 * fully public and never read auth state. Future additions (logo /
 * favicon asset, preview bridge) layer onto this same layout in
 * later slices of the theme-editor workstream.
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
      {/* Client-side bridge for the theme editor's live iframe
          preview. No-op when `?theme-preview=1` isn't on the
          URL — regular visitors are unaffected. */}
      <Suspense fallback={null}>
        <ThemePreviewBridge appUrl={clientEnv.NEXT_PUBLIC_APP_URL} />
      </Suspense>
      {children}
    </>
  );
}
