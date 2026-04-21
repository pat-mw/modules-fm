'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { createBrowserSupabaseClient } from '../client/client';

/**
 * Subscribes to Supabase auth state changes on the client and triggers a
 * Next router refresh whenever the session transitions (sign-in, sign-out,
 * token refresh). Drop this once in the platform layout — tenant microsites
 * never read auth state and should not mount it.
 *
 * Renders `children` untouched; no context value exposed (deliberate — all
 * auth reads go through the server helpers in `@modules-fm/auth/server`).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  React.useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      // Only the events that flip UI state matter for RSC refresh.
      if (
        event === 'SIGNED_IN' ||
        event === 'SIGNED_OUT' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        router.refresh();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  return <>{children}</>;
}
