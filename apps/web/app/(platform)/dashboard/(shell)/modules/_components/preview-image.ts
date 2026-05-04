/**
 * Resolve the preview image URL for a module card.
 *
 * Order of precedence:
 *   1. `manifest.previewImage` if set (typically a curated PNG
 *      served from `apps/web/public/modules/<slug>.png`).
 *   2. picsum.photos seeded by slug — a stable, deterministic
 *      placeholder so reloads don't shuffle imagery and so the
 *      gallery always has visuals to show, even when no manifest
 *      has supplied one.
 *
 * Curated assets accrete per-module by setting `previewImage` on
 * the manifest. No other code change required.
 */

import type { Manifest } from '@modules-fm/module-kit';

export type PreviewSize = { w: number; h: number };

export function previewImageFor(
  slug: string,
  manifest: Manifest,
  { w, h }: PreviewSize,
): string {
  if (manifest.previewImage) return manifest.previewImage;
  return `https://picsum.photos/seed/${encodeURIComponent(slug)}/${w}/${h}`;
}
