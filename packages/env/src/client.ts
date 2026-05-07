import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

/**
 * Client-safe env. Only `NEXT_PUBLIC_*` keys belong here. `@t3-oss/env-core`
 * enforces the rule at build time; importing any non-public key from the
 * client bundle will throw.
 */
export const clientEnv = createEnv({
  clientPrefix: 'NEXT_PUBLIC_',
  client: {
    NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1),
    NEXT_PUBLIC_APP_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    /**
     * Optional dev-mobile override for the Supabase Storage public
     * origin. When set, `getAssetPublicUrl()` substitutes this for
     * `NEXT_PUBLIC_SUPABASE_URL` so phones reaching the prod build
     * via the Tailscale tunnel can fetch public-bucket assets
     * (`tenant-assets`) — the local Supabase URL `127.0.0.1:54321`
     * is unreachable from a phone. Same lifecycle as the
     * server-only `STORAGE_TUNNEL_URL`, but baked into the client
     * bundle at build time.
     *
     * Unset in production deploys.
     */
    NEXT_PUBLIC_STORAGE_TUNNEL_URL: z.string().url().optional(),
  },
  runtimeEnv: {
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_STORAGE_TUNNEL_URL: process.env.NEXT_PUBLIC_STORAGE_TUNNEL_URL,
  },
  emptyStringAsUndefined: true,
});

export type ClientEnv = typeof clientEnv;
