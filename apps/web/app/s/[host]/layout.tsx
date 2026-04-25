import type { ReactNode } from 'react';

import { resolveTenant } from '@modules-fm/tenant';
import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import { SHADCN_DEFAULTS, serializeThemeToCss } from '@modules-fm/tenant/theme';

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
 *      or `dark-only`). Layers `SHADCN_DEFAULTS[mode]` UNDER user
 *      vars so EVERY shadcn variable is authoritative — even keys
 *      the artist hasn't customised (e.g. dark `--background` when
 *      the saved `vars.dark` map only contains tweakcn extras).
 *      Without this, missing keys fall back to the dashboard's
 *      light-mode `:root` defaults from `globals.css`, which on
 *      dark mode produces a light/dark mash-up.
 *   4. Add `.dark` class to a wrapper when `defaultMode === 'dark'`
 *      so shadcn primitives' `dark:` Tailwind variants and any
 *      `.dark .foo` rules also resolve correctly.
 *   5. Forward children unchanged for real rendering.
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

  const isDark = tenant?.theme.defaultMode === 'dark';
  const mode: 'light' | 'dark' = isDark ? 'dark' : 'light';

  // Layer shadcn defaults UNDER user vars so every shadcn variable
  // is set in the active mode. Otherwise vars the artist hasn't
  // customised fall through to globals.css's light-mode `:root`
  // defaults — a particular problem in dark mode where the user's
  // `vars.dark` map may only carry tweakcn extras.
  const userVars = (tenant?.theme.vars?.[mode] ?? {}) as Record<string, string>;
  const fullVars = { ...SHADCN_DEFAULTS[mode], ...userVars };
  const css = tenant
    ? serializeThemeToCss(
        { vars: { [mode]: fullVars } },
        { mode: isDark ? 'dark-only' : 'light-only' },
      )
    : '';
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
      {/* `.dark` wrapper so shadcn `dark:` variants apply. Children
          are unchanged for the light path. */}
      {isDark ? <div className="dark">{children}</div> : children}
    </>
  );
}
