/**
 * Server-only Supabase Storage helpers.
 *
 *   - `getStorageAdmin()` — singleton service-role Supabase client.
 *     Used by oRPC procedures (`assets.signUpload`, `assets.delete`)
 *     and any future server-side code that needs to bypass RLS.
 *     Same pattern as `seed.ts:91-95`.
 *   - `loadAsset(tenantId, assetId)` — Drizzle helper for the
 *     `<AssetImage>` server component. Looks up the row, scopes by
 *     tenant, returns the row or `null`.
 *
 * Pure URL synthesis (`getAssetPublicUrl`, `TENANT_ASSETS_BUCKET`)
 * lives in the client-safe sibling `./url.ts` so client components
 * can render asset URLs without pulling postgres into their bundle.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { and, eq } from 'drizzle-orm';

import { serverEnv } from '@modules-fm/env/server';

import { db } from '../client';
import { assets } from '../schema/core';

let storageAdminInstance: SupabaseClient | null = null;

/**
 * Module-level singleton service-role client for Storage operations.
 * Lazy-initialised so module imports don't trigger Supabase setup
 * during build / typecheck.
 */
export function getStorageAdmin(): SupabaseClient {
  if (!storageAdminInstance) {
    storageAdminInstance = createClient(
      serverEnv.NEXT_PUBLIC_SUPABASE_URL,
      serverEnv.SUPABASE_SECRET_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return storageAdminInstance;
}

/**
 * Load a single asset row, scoped to a tenant. Returns `null` when
 * missing or cross-tenant — callers (e.g. `<AssetImage>`) render an
 * empty fallback rather than leak existence.
 */
export async function loadAsset(
  tenantId: string,
  assetId: string,
): Promise<typeof assets.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, assetId), eq(assets.tenantId, tenantId)))
    .limit(1);
  return row ?? null;
}
