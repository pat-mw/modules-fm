/**
 * Pure URL synthesis for the `tenant-assets` Supabase Storage bucket.
 *
 * Client-safe: reads `clientEnv.NEXT_PUBLIC_SUPABASE_URL` only — no
 * postgres connection, no admin client, no DB query. This file can be
 * imported from `'use client'` components without dragging the
 * server-side `postgres-js` pool into the browser bundle.
 *
 * Public-bucket URL format (per `0002_tenant_assets_bucket.sql`):
 *   `<NEXT_PUBLIC_SUPABASE_URL>/storage/v1/object/public/tenant-assets/<storageKey>`
 *
 * `next/image` consumes this via `apps/web/next.config.ts`'s
 * `images.remotePatterns`.
 *
 * Anything that needs DB access (`loadAsset`, `getStorageAdmin`) lives
 * in `./server.ts` instead.
 */

import { clientEnv } from '@modules-fm/env/client';

export const TENANT_ASSETS_BUCKET = 'tenant-assets' as const;

/**
 * Private audio bucket. Counterpart to `tenant-assets` for content
 * that must never be served via a permanent public URL — see
 * `scratchpads/stream/update_16_streaming-spec.md` §5.1.
 *
 * No `getAudioPublicUrl()` exists by design: every audio read goes
 * through the server-side `signAudioReadUrl()` helper in
 * `./server.ts`. Adding a public-URL synthesiser here would
 * undermine the privacy posture.
 */
export const TENANT_AUDIO_BUCKET = 'tenant-audio' as const;

export function getAssetPublicUrl(storageKey: string): string {
  // Dev-mobile tunnel override: when `NEXT_PUBLIC_STORAGE_TUNNEL_URL`
  // is set, prefer it as the storage origin so phones hitting the
  // Tailscale tunnel can reach `127.0.0.1`-bound dev Supabase. No-
  // op in production deploys (env unset).
  const origin =
    clientEnv.NEXT_PUBLIC_STORAGE_TUNNEL_URL ??
    clientEnv.NEXT_PUBLIC_SUPABASE_URL;
  return `${origin}/storage/v1/object/public/${TENANT_ASSETS_BUCKET}/${storageKey}`;
}
