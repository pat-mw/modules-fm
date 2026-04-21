import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import { clientEnv } from '@modules-fm/env/client';

/**
 * Supabase server client, safe to use from React Server Components,
 * Route Handlers, and Server Actions.
 *
 * In RSC, cookie writes are a no-op (Next 15 forbids them — the catch
 * swallows the thrown error). Middleware and Server Actions are the
 * places auth cookies actually get refreshed; this client only reads
 * them in RSC.
 */
export async function createServerSupabaseClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component: cookies are read-only there.
            // Middleware / Server Actions handle refresh; ignoring here is safe.
          }
        },
      },
    },
  );
}
