import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { headers as nextHeaders } from 'next/headers';

import { requireSession } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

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
  const caller = await createServerCaller(await nextHeaders());
  const myTenants = await caller.tenants.listMine();
  if (myTenants.length === 0) {
    redirect('/welcome');
  }
  // Single-tenant convention: pass the user's primary tenant id to
  // the provider so module-contributed surfaces (Manager, Settings,
  // featured-show Editor) can call `tenantProcedure`-backed routes
  // without each call site computing the tenant id. Swap to the
  // active tenant id when a switcher lands.
  return (
    <DashboardOrpcProvider tenantId={myTenants[0]!.tenant.id}>
      {children}
    </DashboardOrpcProvider>
  );
}
