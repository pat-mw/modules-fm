import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import type { ReactNode } from 'react';

import { requireUser } from '@modules-fm/auth/server';
import { db, profiles } from '@modules-fm/db';

import { AdminNav } from './_components/admin-nav';

/**
 * Auth + platform-admin gate for `/admin/*`. Two checks:
 *
 *   1. `requireUser` — verified Supabase identity (round-trips to Auth).
 *   2. `profiles.is_platform_admin` — the application-level admin flag.
 *      Anyone signed in but without the flag gets redirected to
 *      `/dashboard` instead of `/login`, since they're already authed.
 *
 * The nav is a horizontal top bar (three routes, not enough surface to
 * justify a full-height sidebar). Routes gate individually via
 * `platformAdminProcedure`; this layout is the top-level security seam.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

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
