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
    // Vercel's recommended IPv4 for apex domains. The real client
    // prefers `recommendedIPv4` from `domains.getDomainConfig`; this
    // value is (a) the dev stub's default and (b) a defensive fallback
    // if Vercel's response omits a recommendation. Default tracks the
    // current Vercel recommendation (216.150.1.1 supersedes the legacy
    // 76.76.21.21, which still works). Override via env if Vercel
    // changes it before we ship a code update.
    VERCEL_APEX_IP: z.string().default('216.150.1.1'),

    // ── Node env ────────────────────────────────────────────────────
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

    // ── Dev test user (consumed by `pnpm db:seed` — see update_15) ──
    //   Not wired to any production path; seed-only. Empty values are
    //   treated as "unset" so CI / ephemeral runs that don't need a
    //   seeded dev user don't fall over.
    TEST_USER_EMAIL: z.string().email().optional(),
    TEST_USER_PASSWORD: z.string().min(6).optional(),

    // ── Dev tunnel: Supabase Storage public-URL override ────────────
    //
    // Local Supabase binds to `http://127.0.0.1:54321` — unreachable
    // from a phone hitting the Tailscale tunnel. When this var is
    // set, `signAudioReadUrl` rewrites the signed-URL origin so the
    // phone fetches via the tailnet (e.g.
    // `https://<tailnet>:8484/storage/v1/object/sign/...`).
    //
    // To enable for a prod-on-mobile session:
    //   tailscale serve --https=8484 --bg 54321
    //   STORAGE_TUNNEL_URL=https://pat.tailfdf1e6.ts.net:8484 pnpm --filter @modules-fm/web build
    //   STORAGE_TUNNEL_URL=https://pat.tailfdf1e6.ts.net:8484 pnpm --filter @modules-fm/web start
    //
    // Unset in production deploys — the canonical Supabase URL is
    // already a real public URL there.
    STORAGE_TUNNEL_URL: z.string().url().optional(),
  },
  runtimeEnv: process.env,
  // Treat an empty string the same as missing.
  emptyStringAsUndefined: true,
});

export type ServerEnv = typeof serverEnv;
