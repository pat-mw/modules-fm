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

export function getAssetPublicUrl(storageKey: string): string {
  return `${clientEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${TENANT_ASSETS_BUCKET}/${storageKey}`;
}
