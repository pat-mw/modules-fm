/**
 * `assets` router — tenant-scoped uploads in Supabase Storage.
 *
 * Three-step upload flow (canonical Supabase pattern):
 *
 *   1. Client → `assets.signUpload({ filename, mimeType, sizeBytes })`
 *      Server validates mime + size, generates `assetId = uuid()`,
 *      computes `storageKey`, calls Supabase Storage's
 *      `createSignedUploadUrl(storageKey)`, returns
 *      `{ assetId, storageKey, uploadUrl, token }`.
 *
 *   2. Client → `PUT uploadUrl` with the file body. Direct to Storage,
 *      not through the platform — no proxy bandwidth.
 *
 *   3. Client → `assets.register({ assetId, storageKey, mimeType,
 *      sizeBytes, width?, height? })`
 *      Server inserts the `assets` row. Width/height optional — image
 *      probing happens client-side via `<img>.naturalWidth` etc.
 *
 * Why split signUpload + register: the signed-URL flow doesn't tell us
 * when the upload finishes server-side. Without `register`, partial
 * uploads (network drop after PUT acknowledged) would leave the row
 * never existing. With it, the row only lands once the client
 * confirms the file's there.
 *
 * RLS guards everything: even if a caller forges `signUpload` to write
 * to another tenant's path, the `tenant_assets_insert` policy in
 * `0002_tenant_assets_bucket.sql` would reject the upload at Storage
 * itself. The server-side `tenantId` check is defence-in-depth.
 */

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { assets } from '@modules-fm/db/schema/core';
import { TENANT_ASSETS_BUCKET } from '@modules-fm/db/storage/url';
import { getStorageAdmin, loadAsset } from '@modules-fm/db/storage/server';

import { tenantProcedure } from '../procedures';
import { badRequest, notFound } from '../errors';

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * Compute the storage path for a new asset. Matches the path scheme
 * the RLS policies in `0002_tenant_assets_bucket.sql` enforce.
 *
 *   `tenants/<tenantId>/<assetId>.<ext>`
 *
 * Including the extension makes asset URLs sniffable as their actual
 * type (e.g. `Content-Type` from Storage matches the path). The ext
 * is derived from mime type, not from the original filename, to
 * avoid `<filename>.exe.png` confusion.
 */
function buildStorageKey(
  tenantId: string,
  assetId: string,
  mimeType: string,
): string {
  const ext = MIME_TO_EXT[mimeType] ?? 'bin';
  return `tenants/${tenantId}/${assetId}.${ext}`;
}

export const assetsRouter = {
  /**
   * All assets owned by the current tenant. Used by `<AssetPicker>`'s
   * Browse tab (commit 4) to render existing-asset thumbnails.
   */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(assets)
      .where(eq(assets.tenantId, context.tenant.id));
    return rows;
  }),

  /**
   * Step 1 of the upload flow: validate + sign. Returns everything the
   * client needs to PUT to Storage and call `register` afterwards.
   */
  signUpload: tenantProcedure
    .input(
      z.object({
        filename: z.string().min(1).max(255),
        mimeType: z.string().min(1).max(100),
        sizeBytes: z.number().int().positive(),
      }),
    )
    .handler(async ({ context, input }) => {
      if (!ALLOWED_MIME_TYPES.includes(input.mimeType as (typeof ALLOWED_MIME_TYPES)[number])) {
        throw badRequest(
          `Unsupported file type "${input.mimeType}". Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`,
        );
      }
      if (input.sizeBytes > MAX_SIZE_BYTES) {
        throw badRequest(
          `File too large (${input.sizeBytes} bytes). Max ${MAX_SIZE_BYTES} bytes (${MAX_SIZE_BYTES / 1024 / 1024} MB).`,
        );
      }

      const assetId = randomUUID();
      const storageKey = buildStorageKey(
        context.tenant.id,
        assetId,
        input.mimeType,
      );

      const supabase = getStorageAdmin();
      const { data, error } = await supabase.storage
        .from(TENANT_ASSETS_BUCKET)
        .createSignedUploadUrl(storageKey);

      if (error || !data) {
        throw badRequest(
          `Failed to sign upload: ${error?.message ?? 'unknown error'}`,
        );
      }

      return {
        assetId,
        storageKey,
        uploadUrl: data.signedUrl,
        token: data.token,
      };
    }),

  /**
   * Step 3 of the upload flow: commit the asset row. Server defends
   * tenant scope on the storageKey (the path's [1] segment must match
   * the caller's tenant id) before inserting.
   */
  register: tenantProcedure
    .input(
      z.object({
        assetId: z.string().uuid(),
        storageKey: z.string().min(1),
        mimeType: z.string().min(1).max(100),
        sizeBytes: z.number().int().positive(),
        width: z.number().int().positive().nullable().optional(),
        height: z.number().int().positive().nullable().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      // Defence-in-depth: enforce that the storageKey belongs to the
      // caller's tenant. RLS on Storage already enforces this at the
      // Storage layer, but the assets row is in `public.*` and we
      // shouldn't trust the client-supplied path.
      const expectedPrefix = `tenants/${context.tenant.id}/`;
      if (!input.storageKey.startsWith(expectedPrefix)) {
        throw badRequest('storageKey does not match caller tenant');
      }

      const [row] = await context.db
        .insert(assets)
        .values({
          id: input.assetId,
          tenantId: context.tenant.id,
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          width: input.width ?? null,
          height: input.height ?? null,
        })
        .returning();
      return row;
    }),

  /**
   * Delete an asset row + its Storage object. Best-effort on the
   * Storage side — if Storage is unreachable, the row deletion still
   * completes so the asset disappears from `<AssetPicker>` lists.
   */
  delete: tenantProcedure
    .input(z.object({ assetId: z.string().uuid() }))
    .handler(async ({ context, input }) => {
      const asset = await loadAsset(context.tenant.id, input.assetId);
      if (!asset) throw notFound('Asset not found');

      const supabase = getStorageAdmin();
      await supabase.storage
        .from(TENANT_ASSETS_BUCKET)
        .remove([asset.storageKey]);

      await context.db
        .delete(assets)
        .where(
          and(
            eq(assets.id, input.assetId),
            eq(assets.tenantId, context.tenant.id),
          ),
        );

      return { ok: true as const };
    }),
};
