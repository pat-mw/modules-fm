'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

import { clientEnv } from '@modules-fm/env/client';

let cachedClient: SupabaseClient | null = null;

/**
 * Browser-side Supabase client — singleton per tab so realtime subscriptions
 * and auth state stay consistent. Safe to call from any client component;
 * `createBrowserClient` is cheap but reusing avoids spawning parallel auth
 * state listeners.
 */
export function createBrowserSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;
  cachedClient = createBrowserClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  return cachedClient;
}
