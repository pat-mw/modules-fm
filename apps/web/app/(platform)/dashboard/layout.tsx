import type { ReactNode } from 'react';
import { headers as nextHeaders } from 'next/headers';

import { getUser, requireSession } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { Sidebar } from './_components/sidebar';

/**
 * Dashboard shell. Gates on auth, loads the signed-in user's primary
 * tenant via `tenants.listMine` (single-tenant convention from
 * update_17 — no switcher yet), and renders the persistent sidebar +
 * main content area around every `/dashboard/*` page.
 *
 * Procedures that need tenant scoping still set `x-tenant-id` at the
 * page level (see `domains/page.tsx`); the layout's tenant fetch is
 * purely for chrome (display name, View-site link).
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireSession();
  const user = await getUser();
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const [myTenants, whoami] = await Promise.all([
    caller.tenants.listMine(),
    caller.auth.whoami(),
  ]);
  const first = myTenants[0]?.tenant ?? null;

  return (
    <div className="bg-background flex min-h-screen">
      <Sidebar
        tenant={
          first
            ? {
                slug: first.slug,
                name: first.name,
                primaryDomain: first.primaryDomain,
              }
            : null
        }
        userEmail={user?.email ?? null}
        isPlatformAdmin={whoami?.isPlatformAdmin ?? false}
      />
      <main className="flex-1 overflow-x-hidden">{children}</main>
    </div>
  );
}
