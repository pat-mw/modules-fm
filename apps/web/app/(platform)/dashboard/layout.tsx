import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { headers as nextHeaders } from 'next/headers';

import { requireSession } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { extractFontFamilies, googleFontsHref } from '@modules-fm/tenant/fonts';
import {
  SHADCN_DEFAULTS,
  serializeThemeToCss,
} from '@modules-fm/tenant/theme';

import { DashboardOrpcProvider } from './_components/orpc-provider';

/**
 * Auth + onboarding gate for every `/dashboard/*` route. The sidebar
 * chrome lives one level down in `(shell)/layout.tsx` so that
 * full-viewport surfaces like the page builder (`pages/[pageId]/*`)
 * can opt out of the shell by living outside the `(shell)` route
 * group while still inheriting the checks from here.
 *
 * Two gates in order:
 *   1. `requireSession()` — bounces to `/login` if not signed in.
 *   2. No-tenant redirect — if the caller has a Supabase session but
 *      never completed step 2 of signup (closed the tab, signed in
 *      again, whatever), push them to `/welcome` so every tenant-
 *      scoped page below can assume `myTenants[0]` exists.
 *
 * `<DashboardOrpcProvider>` then wraps everything below: any module-
 * contributed surface (block Editors in the page builder, Manager /
 * Settings in `/dashboard/modules/<slug>`) gets the per-app oRPC
 * client typed against `AppRouter` via `useModuleOrpc()`.
 */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSession();
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const myTenants = await caller.tenants.listMine();
  if (myTenants.length === 0) {
    redirect('/welcome');
  }
  const first = myTenants[0]!.tenant;

  // Per-tenant chrome theme opt-in (slice B of
  // `dashboard-theme-updates`). Lives at the dashboard root so
  // every dashboard surface — including full-viewport routes
  // outside the `(shell)` group like the page builder at
  // `pages/[pageId]/*` — picks up the theme. The operator's
  // next-themes `<html>.dark` toggle from slice A flips between
  // the tenant's light and dark variants. Scoped previews inside
  // `[data-theme-preview]` continue to win locally — closer
  // ancestor wins for inherited custom properties.
  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.id);
  const scopedCaller = await createServerCaller(scoped);
  const settings = await scopedCaller.tenantSettings.get();

  let chromeStyleCss = '';
  let chromeFontsHref: string | null = null;
  if (settings.preferences?.dashboardChromeTheme) {
    const userLight = (first.theme.vars?.light ?? {}) as Record<string, string>;
    const userDark = (first.theme.vars?.dark ?? {}) as Record<string, string>;
    const fullLight = { ...SHADCN_DEFAULTS.light, ...userLight };
    const fullDark = { ...SHADCN_DEFAULTS.dark, ...userDark };
    chromeStyleCss =
      serializeThemeToCss(
        { vars: { light: fullLight } },
        { scope: ':root', mode: 'light-only' },
      ) +
      serializeThemeToCss(
        { vars: { dark: fullDark } },
        { scope: '.dark', mode: 'dark-only' },
      );
    chromeFontsHref = googleFontsHref(extractFontFamilies(first.theme));
  }

  // Single-tenant convention: pass the user's primary tenant id to
  // the provider so module-contributed surfaces (Manager, Settings,
  // featured-show Editor) can call `tenantProcedure`-backed routes
  // without each call site computing the tenant id. Swap to the
  // active tenant id when a switcher lands.
  return (
    <>
      {chromeFontsHref ? (
        <link rel="stylesheet" href={chromeFontsHref} />
      ) : null}
      {chromeStyleCss ? (
        <style dangerouslySetInnerHTML={{ __html: chromeStyleCss }} />
      ) : null}
      <DashboardOrpcProvider tenantId={first.id}>
        {children}
      </DashboardOrpcProvider>
    </>
  );
}
