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
     * When set, requests landing on a recognised dev-tunnel suffix
     * (`.ts.net`, `.trycloudflare.com`, `.ngrok*`) resolve to this
     * tenant slug instead of falling through to the custom-domain
     * resolver. Lets a developer preview a tenant microsite from
     * another device over Tailscale Serve without seeding a real
     * `custom_domains` row. UNSET IN PRODUCTION.
     */
    NEXT_PUBLIC_DEV_TUNNEL_TENANT_SLUG: z.string().min(1).optional(),
  },
  runtimeEnv: {
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_DEV_TUNNEL_TENANT_SLUG: process.env.NEXT_PUBLIC_DEV_TUNNEL_TENANT_SLUG,
  },
  emptyStringAsUndefined: true,
});

export type ClientEnv = typeof clientEnv;
