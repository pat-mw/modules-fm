import type { ReactNode } from 'react';

import { StreamShell } from '@modules-fm/modules/stream/client';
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
 *   3. Serialise the tenant's theme overrides into a `<style>` tag.
 *      Two paths depending on `theme.userToggleable`:
 *      - **Off (default):** emit one mode's CSS under `:root`,
 *        whichever `defaultMode` says, and wrap children in
 *        `<div className="dark">` when dark. shadcn defaults are
 *        layered UNDER user vars so every shadcn variable is
 *        authoritative even when the artist hasn't customised it.
 *      - **On (slice C, update_05+):** emit BOTH modes —
 *        `:root { light } .dark { dark }` — and skip the wrapper.
 *        The root-mounted `next-themes` provider owns
 *        `<html>.dark`; a visitor-side toggle block (sub-slice 2)
 *        flips it. Any `dark:` Tailwind variants engage when the
 *        class lands. First-time visitor mode is decided by
 *        next-themes' `defaultTheme="system"` config — see
 *        `update_05.md` for the deliberate deviation from the
 *        scoping doc's cookie-driven design.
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

  const userToggleable = tenant?.theme.userToggleable === true;
  const isDark = tenant?.theme.defaultMode === 'dark';

  let css = '';
  if (tenant) {
    if (userToggleable) {
      // Dual-emit: both modes' vars present so the visitor toggle
      // can flip `<html>.dark` without re-rendering. SHADCN_DEFAULTS
      // layered UNDER user vars per mode, same invariant as the
      // single-emit path.
      const userLight = (tenant.theme.vars?.light ?? {}) as Record<string, string>;
      const userDark = (tenant.theme.vars?.dark ?? {}) as Record<string, string>;
      const fullLight = { ...SHADCN_DEFAULTS.light, ...userLight };
      const fullDark = { ...SHADCN_DEFAULTS.dark, ...userDark };
      css =
        serializeThemeToCss(
          { vars: { light: fullLight } },
          { scope: ':root', mode: 'light-only' },
        ) +
        serializeThemeToCss(
          { vars: { dark: fullDark } },
          { scope: '.dark', mode: 'dark-only' },
        );
    } else {
      const mode: 'light' | 'dark' = isDark ? 'dark' : 'light';
      const userVars = (tenant.theme.vars?.[mode] ?? {}) as Record<string, string>;
      const fullVars = { ...SHADCN_DEFAULTS[mode], ...userVars };
      css = serializeThemeToCss(
        { vars: { [mode]: fullVars } },
        { mode: isDark ? 'dark-only' : 'light-only' },
      );
    }
  }
  const fontsHref = tenant
    ? googleFontsHref(extractFontFamilies(tenant.theme))
    : null;

  // When `stream` is enabled, wrap the page tree in `<StreamShell>` so
  // a single `<AudioProvider>` covers every block on every tenant
  // page (playback persists across in-site navigation) and the
  // sticky mini-player surfaces once a queue exists. Cheap when
  // disabled — the StreamShell import is tree-shaken out of the
  // bundle on tenants that don't enable the module because the
  // conditional is a constant per RSC render.
  const streamEnabled =
    tenant?.enabledModules.includes('stream') === true;
  const wrapped = streamEnabled ? (
    <StreamShell>{children}</StreamShell>
  ) : (
    children
  );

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
      {/* When `userToggleable`, `<html>.dark` (managed by the
          root-mounted next-themes) drives the visual mode — no
          static wrapper needed, and forcing one would conflict
          with the toggle. Otherwise (default), keep the existing
          `.dark` wrapper for the artist-pinned mode. */}
      {userToggleable
        ? wrapped
        : isDark
          ? <div className="dark">{wrapped}</div>
          : wrapped}
    </>
  );
}
