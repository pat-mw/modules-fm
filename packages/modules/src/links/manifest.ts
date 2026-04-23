import type { Manifest } from '@modules-fm/module-kit';

/**
 * The `links` module is a block-only module with a single `link-tree`
 * block — an artist's Linktree-style stack of label/URL pairs. No
 * routes, no oRPC router, no settings, no owned tables.
 *
 * Builds on top of `hero`: exercises the page-builder's second block
 * type (proving the palette / inspector aren't hero-shaped by accident)
 * and the first array-configured block with drag-reorder inside the
 * Editor. The pattern generalises to any future list-shaped block
 * (`shows`'s `featured-show`, `photo-gallery`'s `image-list`, …).
 */
export const manifest = {
  slug: 'links',
  version: 1,
  name: 'Links',
  description:
    'A vertical stack of outbound links — a simple Linktree. Drag to reorder.',
  category: 'content',
  capabilities: {
    blocks: ['link-tree'],
  },
} as const satisfies Manifest;
