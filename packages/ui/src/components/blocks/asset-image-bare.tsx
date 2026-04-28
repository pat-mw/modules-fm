import Image from 'next/image';

import { getAssetPublicUrl } from '@modules-fm/db/storage/url';

import { cn } from '../../lib/utils';

/**
 * Pure presentational variant of `<AssetImage>` — takes a pre-
 * resolved `storageKey` (or `null`/`undefined` for empty state)
 * instead of fetching the asset row server-side. No `loadAsset`
 * import, so this component is safe to reference from anywhere
 * in the page-builder palette / block Render chain without
 * dragging `@modules-fm/db/storage/server` (and through it,
 * `postgres-js`) into the client bundle.
 *
 * When the calling block needs the full row (and is the kind of
 * block whose Render is invoked via `<BlockListRenderer>`), the
 * module's server loader fetches the asset row and passes the
 * `storageKey` (plus dimensions) into the block's `data` prop.
 *
 * For tenant-route renderers (e.g. `ShowPage.tsx`) that already
 * run as server components, prefer the self-loading
 * `<AssetImage assetId tenantId .../>` — it's a single import.
 */
export function AssetImageBare({
  storageKey,
  alt,
  width,
  height,
  className,
  priority,
  sizes,
}: {
  storageKey: string | null | undefined;
  alt: string;
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  if (!storageKey) return null;
  return (
    <Image
      src={getAssetPublicUrl(storageKey)}
      alt={alt}
      width={width}
      height={height}
      className={cn(className)}
      priority={priority}
      sizes={sizes}
    />
  );
}
