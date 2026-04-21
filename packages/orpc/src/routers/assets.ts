/**
 * `assets` router — tenant-scoped uploads in Supabase Storage.
 *
 * `list` is real; upload/register/delete are stubs pending the Storage
 * integration (which wants the signed-URL helper from Supabase SSR — not
 * in scope for this update).
 */

import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { assets } from '@modules-fm/db/schema/core';

import { tenantProcedure } from '../procedures.js';
import { notImplemented } from '../errors.js';

export const assetsRouter = {
  /** All assets owned by the current tenant. */
  list: tenantProcedure.handler(async ({ context }) => {
    const rows = await context.db
      .select()
      .from(assets)
      .where(eq(assets.tenantId, context.tenant.id));
    return rows;
  }),

  /** Get a short-lived signed URL for a direct Storage upload. */
  signUpload: tenantProcedure
    .input(
      z.object({
        filename: z.string().min(1),
        mimeType: z.string().min(1),
        sizeBytes: z.number().int().positive(),
      }),
    )
    .handler(async () => {
      throw notImplemented(
        'assets.signUpload — pending Supabase Storage integration',
      );
    }),

  /** Commit the upload to the assets table after a successful client PUT. */
  register: tenantProcedure
    .input(
      z.object({
        storageKey: z.string().min(1),
        mimeType: z.string().min(1),
        sizeBytes: z.number().int().positive(),
        width: z.number().int().positive().nullable().optional(),
        height: z.number().int().positive().nullable().optional(),
      }),
    )
    .handler(async () => {
      throw notImplemented('assets.register');
    }),

  delete: tenantProcedure
    .input(z.object({ assetId: z.string().uuid() }))
    .handler(async () => {
      throw notImplemented('assets.delete');
    }),
};
