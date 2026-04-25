/**
 * Shared helper for emitting the tenant theme inside dashboard
 * preview surfaces.
 *
 * Three call sites today:
 *   - `app/(platform)/dashboard/(shell)/theme/_components/inline-site-preview-panel.tsx`
 *     — the theme editor's live preview (in-progress draft theme)
 *   - `app/(platform)/dashboard/pages/[pageId]/_components/canvas.tsx`
 *     — the page builder's block canvas (saved tenant theme)
 *   - `app/(platform)/dashboard/pages/[pageId]/preview/_components/preview-canvas.tsx`
 *     — the standalone page preview (saved tenant theme)
 *
 * The fourth — the public tenant render path at
 * `app/s/[host]/layout.tsx` — uses a slightly different shape
 * (`scope: ':root'`, no scope wrapper) so it lives apart.
 *
 * Why a helper:
 *   - SHADCN_DEFAULTS layering is invariant: vars the artist
 *     hasn't customised must fall through to shadcn defaults,
 *     not to whatever `:root` is in the dashboard. The dashboard
 *     itself uses light defaults, so a tenant in dark mode
 *     would otherwise inherit light-mode chrome inside the
 *     scope. Layer `SHADCN_DEFAULTS[mode]` UNDER user vars and
 *     emit the result under the scope selector.
 *   - The scope selector + `data-theme-preview` attribute pair
 *     is contractual — change one and the other must follow.
 *   - `dark-as-root` mode is the right one for scoped previews
 *     (the wrapper carries a `.dark` class explicitly, so we
 *     don't want a `@media (prefers-color-scheme: dark)`
 *     wrapper).
 */

import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import {
  SHADCN_DEFAULTS,
  serializeThemeToCss,
  type SerializableTheme,
} from '@modules-fm/tenant/theme';

/**
 * The CSS selector the helper emits its rules under, paired
 * with the wrapper attribute `data-theme-preview=""`. Components
 * that surface a preview write the attribute on the wrapper div;
 * the helper writes the matching selector inside the `<style>`
 * block.
 */
export const THEME_PREVIEW_SCOPE = '[data-theme-preview]';

export type DashboardPreviewAssets = {
  /** Ready to drop into `<style dangerouslySetInnerHTML>`. Empty when no theme. */
  css: string;
  /** Ready to set as `<link rel="stylesheet" href={...} />`. Null when no families to load. */
  fontsHref: string | null;
  /** True when the resolved mode is dark — caller should add `.dark` to the wrapper. */
  isDark: boolean;
  /** The mode that was resolved — caller may use this for downstream UI bits. */
  mode: 'light' | 'dark';
};

/**
 * Build the CSS + Google Fonts link for a dashboard preview
 * surface. Pass the tenant's saved theme (or the editor's
 * in-progress draft) and an explicit mode; the editor mode-
 * switcher diverges from `theme.defaultMode` so it can't be
 * derived implicitly.
 */
export function computeDashboardPreviewAssets(
  theme: SerializableTheme | null | undefined,
  mode: 'light' | 'dark',
): DashboardPreviewAssets {
  const isDark = mode === 'dark';
  const userVars = (theme?.vars?.[mode] ?? {}) as Record<string, string>;
  const fullVars = { ...SHADCN_DEFAULTS[mode], ...userVars };
  const css = serializeThemeToCss(
    { vars: { [mode]: fullVars } },
    {
      scope: THEME_PREVIEW_SCOPE,
      mode: isDark ? 'dark-as-root' : 'light-only',
    },
  );
  const fontsHref = googleFontsHref(extractFontFamilies(theme ?? {}));
  return { css, fontsHref, isDark, mode };
}

/**
 * Convenience for the saved-theme cases (page editor, page
 * preview): resolve mode from `theme.defaultMode`, default to
 * light when undefined.
 */
export function computeDashboardPreviewAssetsFromSaved(
  theme: SerializableTheme | null | undefined,
): DashboardPreviewAssets {
  const mode: 'light' | 'dark' =
    theme?.defaultMode === 'dark' ? 'dark' : 'light';
  return computeDashboardPreviewAssets(theme, mode);
}
