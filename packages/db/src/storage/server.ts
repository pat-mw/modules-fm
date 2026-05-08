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
import { TENANT_AUDIO_BUCKET } from './url';

// `serverEnv` is referenced by `rewriteStorageOrigin` further down.
// Already imported above for `getStorageAdmin`; declared once.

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

/**
 * Issue a short-lived signed read URL for a file in the private
 * `tenant-audio` bucket. Used by every audio read path — there is
 * no public-URL synthesiser for audio (see `./url.ts`'s comment on
 * `TENANT_AUDIO_BUCKET`).
 *
 * TTL recommendations (per `update_16_streaming-spec.md` §5.3):
 *   - 24h (`60 * 60 * 24`) for `publicTenantProcedure` reads on
 *     `visibility='public'` tracks. Pair with an oRPC
 *     `unstable_cache` keyed by `(trackId, day-bucket)` so the
 *     re-sign happens once per day per track, not per render.
 *   - 15min (`60 * 15`) for `tenantProcedure` reads (any visibility,
 *     auth-required). Don't cache — the predicate is per-user.
 *   - Slice I share-link reads use 24h with the same caveat as
 *     public reads.
 *
 * Returns `null` when Storage rejects the sign request (bucket
 * misconfigured, file deleted, etc.). Callers should fall back to
 * "track exists but cannot play" rather than 500ing.
 *
 * Dev-mobile tunnel: when `STORAGE_TUNNEL_URL` is set in the server
 * env, the signed URL's origin is rewritten so a phone fetching via
 * the Tailscale tunnel can reach the storage bytes. The signed JWT
 * is path-scoped (not host-scoped) so the swap doesn't break the
 * signature. Unset = no rewrite = production behaviour.
 */
export async function signAudioReadUrl(
  storageKey: string,
  ttlSeconds: number,
): Promise<string | null> {
  const admin = getStorageAdmin();
  const { data, error } = await admin.storage
    .from(TENANT_AUDIO_BUCKET)
    .createSignedUrl(storageKey, ttlSeconds);
  if (error || !data) {
    console.warn(
      `[stream] signAudioReadUrl failed for ${storageKey}: ${error?.message ?? 'unknown'}`,
    );
    return null;
  }
  return rewriteStorageOrigin(data.signedUrl);
}

/**
 * Rewrite a Supabase Storage URL's origin so it's reachable from a
 * device on the Tailscale tunnel (where `127.0.0.1:54321` is the
 * device's own loopback, not the Supabase host). No-op when
 * `STORAGE_TUNNEL_URL` is unset.
 *
 * Used both for signed READ URLs (`signAudioReadUrl`) and signed
 * UPLOAD URLs (the `assets.signUpload` oRPC procedure). Either
 * direction breaks on a phone via the tunnel without the rewrite.
 */
export function rewriteStorageOrigin(rawUrl: string): string {
  const override = serverEnv.STORAGE_TUNNEL_URL;
  if (!override) return rawUrl;
  const supabaseUrl = serverEnv.NEXT_PUBLIC_SUPABASE_URL;
  if (rawUrl.startsWith(supabaseUrl)) {
    return override + rawUrl.slice(supabaseUrl.length);
  }
  return rawUrl;
}
