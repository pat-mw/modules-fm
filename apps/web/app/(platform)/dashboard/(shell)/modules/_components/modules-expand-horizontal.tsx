'use client';

/**
 * Desktop module gallery — horizontal hover-to-expand. Adapted from
 * Skiper52's `HoverExpand_001`: cards collapse to narrow strips and
 * the focused card animates wide. Click also activates so keyboard
 * + tap users get the same interaction.
 *
 * Adaptations versus the upstream registry component:
 *   - Items are ModuleRow (slug + manifest + state) instead of an
 *     `images: { src; alt; code }` literal. The image src comes from
 *     `previewImageFor(slug, manifest, …)` so manifests without a
 *     curated `previewImage` fall back to picsum seeded by slug.
 *   - Each card overlays `<ModuleCardActions>` (Enable / Disable /
 *     Manage / Unavailable) so the redesign keeps every affordance
 *     the legacy <ul> exposed.
 *   - Stripped upstream's `swiper/css` imports — the actual
 *     component doesn't use Swiper; those imports were dragged in
 *     from a sibling demo.
 *   - Card label (module name + version) renders bottom-left of the
 *     active card on the dark gradient overlay.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';

import { cn } from '@modules-fm/ui/lib/utils';

import { ModuleCardActions } from './module-card-actions';
import { previewImageFor } from './preview-image';
import type { ModuleRow } from './types';

const PREVIEW_W = 600;
const PREVIEW_H = 600;

export function ModulesExpandHorizontal({
  rows,
  className,
}: {
  rows: ModuleRow[];
  className?: string;
}) {
  // Default to the first enabled card if any, else the first row.
  const initialActive = (() => {
    const enabledIdx = rows.findIndex((r) => r.enabled);
    return enabledIdx >= 0 ? enabledIdx : 0;
  })();
  const [activeIndex, setActiveIndex] = useState<number>(initialActive);

  return (
    <motion.div
      initial={{ opacity: 0, translateY: 12 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ duration: 0.3 }}
      className={cn('relative w-full', className)}
    >
      <div className="flex w-full items-center justify-center gap-1.5 overflow-x-auto py-2">
        {rows.map((row, index) => {
          const isActive = activeIndex === index;
          const src = previewImageFor(row.slug, row.manifest, {
            w: PREVIEW_W,
            h: PREVIEW_H,
          });
          return (
            <motion.div
              key={row.slug}
              className="bg-muted relative shrink-0 cursor-pointer overflow-hidden rounded-2xl"
              initial={{ width: '5rem', height: '20rem' }}
              animate={{
                width: isActive ? '24rem' : '5rem',
                height: isActive ? '24rem' : '20rem',
              }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              onClick={() => setActiveIndex(index)}
              onHoverStart={() => setActiveIndex(index)}
            >
              <AnimatePresence>
                {isActive ? (
                  <motion.div
                    key="gradient"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
                  />
                ) : null}
              </AnimatePresence>

              <AnimatePresence>
                {isActive ? (
                  <motion.div
                    key="meta"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="pointer-events-none absolute bottom-3 left-4 right-4 flex flex-col gap-0.5 text-white"
                  >
                    <p className="truncate text-base font-semibold tracking-tight">
                      {row.manifest.name}
                    </p>
                    <p className="truncate text-xs text-white/70">
                      v{row.manifest.version} · {row.manifest.category}
                    </p>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {/* Per-card actions overlay — only render on the active
                  card so they never visually interrupt the collapsed
                  strips. */}
              <AnimatePresence>
                {isActive ? (
                  <motion.div
                    key="actions"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    <ModuleCardActions row={row} layout="overlay" />
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <img
                src={src}
                alt={`${row.manifest.name} preview`}
                className="size-full object-cover"
                loading="lazy"
              />
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
