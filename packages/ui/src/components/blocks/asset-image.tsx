import Image from 'next/image';

import { getAssetPublicUrl } from '@modules-fm/db/storage/url';
import { loadAsset } from '@modules-fm/db/storage/server';

import { cn } from '../../lib/utils';

/**
 * Server component that resolves an asset id to a public URL and
 * renders it via `next/image`. Returns `null` (no fallback) when:
 *   - `assetId` is missing.
 *   - The asset row doesn't exist for the given tenant (cross-tenant
 *     or orphaned).
 *
 * Caller decides what to render in the empty case — most module
 * surfaces conditionally render the wrapping container only when an
 * image is present.
 *
 * Width / height props default to the asset row's stored dimensions
 * (populated client-side at upload time via `<img>.naturalWidth`).
 * Falls back to 1200 × 630 when those are missing — common cover-image
 * proportions, sane default for first-paint until a re-upload populates
 * the row.
 *
 * `next/image` handles server-side resize. The Supabase Storage host
 * is allowed via `apps/web/next.config.ts`'s `images.remotePatterns`.
 *
 * Used by:
 *   - `ShowPage.tsx` (shows module) — gig hero band.
 *   - `featured-show/Render.tsx` (shows module) — featured-show block
 *     hero layout.
 *   - Any future module rendering tenant-uploaded assets.
 */
export async function AssetImage({
  assetId,
  tenantId,
  alt,
  width,
  height,
  className,
  priority,
  sizes,
}: {
  assetId: string | null | undefined;
  tenantId: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  if (!assetId) return null;
  const asset = await loadAsset(tenantId, assetId);
  if (!asset) return null;

  const w = width ?? asset.width ?? 1200;
  const h = height ?? asset.height ?? 630;

  return (
    <Image
      src={getAssetPublicUrl(asset.storageKey)}
      alt={alt}
      width={w}
      height={h}
      className={cn(className)}
      priority={priority}
      sizes={sizes}
    />
  );
}
