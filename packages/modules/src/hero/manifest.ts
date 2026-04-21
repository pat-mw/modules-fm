import type { Manifest } from '@modules-fm/module-kit';

/**
 * The `hero` module is the minimum viable module: one block, no routes,
 * no server router, no per-tenant settings, no owned tables.
 *
 * It's the forcing function for every other piece of the stack —
 * `MODULE_REGISTRY`, `modules:sync`, the page-builder's block-render
 * pipeline, and the resolve-tenant → render-block chain in `apps/web`'s
 * `s/[host]` route group. If hero renders end-to-end, the seams are real.
 *
 * Kept `const` so the `slug`, `version`, and `category` literal types
 * propagate through `defineModule` — any tenant wiring that pivots off
 * the slug gets the tightest type. Anything JSON-ish inside `capabilities`
 * is a plain object because the `modules.capabilities` JSONB column is
 * typed `ModuleCapabilities` at the DB layer.
 */
export const manifest = {
  slug: 'hero',
  version: 1,
  name: 'Hero',
  description:
    'A single above-the-fold hero block: headline, subtitle, alignment. No server, no tables.',
  category: 'content',
  capabilities: {
    blocks: ['hero'],
  },
} as const satisfies Manifest;
