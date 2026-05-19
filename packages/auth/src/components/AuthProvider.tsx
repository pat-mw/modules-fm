'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { createBrowserSupabaseClient } from '../client/client';

/**
 * Subscribes to Supabase auth state changes on the client and triggers
 * a Next router refresh on **real identity transitions** only — i.e.
 * the authenticated `user.id` actually changed (sign-in, sign-out,
 * account swap). Drop this once in the platform layout — tenant
 * microsites never read auth state and should not mount it.
 *
 * Renders `children` untouched; no context value exposed (deliberate —
 * all auth reads go through the server helpers in
 * `@modules-fm/auth/server`).
 *
 * **Why we compare user ids and not the event name**: supabase-js
 * fires `SIGNED_IN` (and `INITIAL_SESSION`) periodically as part of
 * its silent token-rotation cycle even when nothing about the user
 * changes — every ~30-60s in practice. Refreshing the router on each
 * of those events re-fetches the RSC payload mid-flow, which in
 * client components inside the dashboard manifests as visible state
 * resets (Tabs snapping back to defaults, open drawer stacks
 * collapsing) during long-running operations like an audio upload.
 * Identity-only triggering keeps the dashboard stable while still
 * flushing the RSC cache when a real auth boundary is crossed.
 *
 * `TOKEN_REFRESHED` is also a no-op for the same reason; the
 * `Authorization` header on subsequent requests gets the new access
 * token automatically without any router work.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  React.useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let lastUserId: string | null | undefined = undefined;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null;
      const identityChanged =
        lastUserId !== undefined && lastUserId !== nextUserId;
      const trace = (kind: 'init' | 'change' | 'noop' | 'refresh') => {
        void fetch('/api/debug-trace', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            event: 'auth-state-change',
            payload: { name: event, kind, lastUserId, nextUserId },
            at: new Date().toISOString(),
          }),
          keepalive: true,
        }).catch(() => {});
      };
      if (lastUserId === undefined) {
        // First event of this session — adopt the id, do nothing
        // else. We were already rendered with whatever auth state
        // the server sent; refreshing here is redundant.
        lastUserId = nextUserId;
        trace('init');
        return;
      }
      if (!identityChanged) {
        trace('noop');
        return;
      }
      lastUserId = nextUserId;
      trace('refresh');
      router.refresh();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  return <>{children}</>;
}
