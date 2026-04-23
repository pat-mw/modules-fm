import type { ReactNode } from 'react';

import { requireSession } from '@modules-fm/auth/server';

/**
 * Minimal auth gate for every `/dashboard/*` route. The sidebar chrome
 * lives one level down in `(shell)/layout.tsx` so that full-viewport
 * surfaces like the page builder (`pages/[pageId]/*`) can opt out of
 * the shell by living outside the `(shell)` route group while still
 * inheriting the auth check from here.
 */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSession();
  return <>{children}</>;
}
