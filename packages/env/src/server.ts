import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

/**
 * Server-only env. Never import this from client-side code — @t3-oss/env-core
 * will refuse to read non-`NEXT_PUBLIC_` keys on the client anyway, but keeping
 * a separate subpath keeps the boundary explicit.
 */
export const serverEnv = createEnv({
  server: {
    // ── Platform identity ───────────────────────────────────────────
    NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1),
    NEXT_PUBLIC_APP_URL: z.string().url(),

    // ── Database ────────────────────────────────────────────────────
    DATABASE_URL: z.string().url(),

    // ── Supabase (new-style keys — see apps/docs/content/docs/getting-started.mdx §3) ──
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    SUPABASE_SECRET_KEY: z.string().min(1),

    // ── Vercel (optional; dev stubs everything) ─────────────────────
    VERCEL_TOKEN: z.string().optional(),
    VERCEL_TEAM_ID: z.string().optional(),
    VERCEL_PROJECT_ID: z.string().optional(),
    DEV_STUB_VERCEL: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),

    // ── Node env ────────────────────────────────────────────────────
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

    // ── Dev test user (consumed by `pnpm db:seed` — see update_15) ──
    //   Not wired to any production path; seed-only. Empty values are
    //   treated as "unset" so CI / ephemeral runs that don't need a
    //   seeded dev user don't fall over.
    TEST_USER_EMAIL: z.string().email().optional(),
    TEST_USER_PASSWORD: z.string().min(6).optional(),
  },
  runtimeEnv: process.env,
  // Treat an empty string the same as missing.
  emptyStringAsUndefined: true,
});

export type ServerEnv = typeof serverEnv;
