import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { headers as nextHeaders } from 'next/headers';
import type { ReactNode } from 'react';

import { requireUser } from '@modules-fm/auth/server';
import { db, profiles } from '@modules-fm/db';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { AdminNav } from './_components/admin-nav';

/**
 * Auth + onboarding + platform-admin gate for `/admin/*`. Three checks:
 *
 *   1. `requireUser` — verified Supabase identity (round-trips to Auth).
 *   2. No-tenant redirect to `/welcome` — a signed-in user without any
 *      tenant memberships hasn't finished onboarding yet; the admin
 *      flag survives the redirect and they'll return here after
 *      creating their tenant.
 *   3. `profiles.is_platform_admin` — the application-level admin
 *      flag. Anyone signed in (with a tenant) but without the flag
 *      gets redirected to `/dashboard` instead of `/login`.
 *
 * The nav is a horizontal top bar (three routes, not enough surface to
 * justify a full-height sidebar). Routes gate individually via
 * `platformAdminProcedure`; this layout is the top-level security seam.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  const caller = await createServerCaller(await nextHeaders());
  const myTenants = await caller.tenants.listMine();
  if (myTenants.length === 0) {
    redirect('/welcome');
  }

  const [profile] = await db
    .select({ isPlatformAdmin: profiles.isPlatformAdmin })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  if (!profile?.isPlatformAdmin) {
    redirect('/dashboard');
  }

  return (
    <div className="bg-background min-h-screen">
      <AdminNav />
      <main>{children}</main>
    </div>
  );
}
