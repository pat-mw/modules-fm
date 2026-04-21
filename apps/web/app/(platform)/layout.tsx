import type { ReactNode } from 'react';

import { AuthProvider } from '@modules-fm/auth/components/AuthProvider';

/**
 * Layout for the entire platform surface (marketing, auth, dashboard,
 * admin). Mounts `AuthProvider` once so any client component below it
 * gets a Supabase auth-state subscription that triggers `router.refresh()`
 * on sign-in / sign-out / token refresh.
 *
 * Tenant microsites (s/[host]/...) deliberately do NOT mount AuthProvider —
 * those pages are fully public and never read auth state.
 */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
