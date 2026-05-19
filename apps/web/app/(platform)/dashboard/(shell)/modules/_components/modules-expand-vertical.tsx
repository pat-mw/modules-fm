'use client';

/**
 * Tablet module gallery — vertical hover-to-expand. Adapted from
 * Skiper53's `HoverExpand_002`. Same interaction model as the
 * horizontal variant but on the vertical axis, so cards stay
 * touch-friendly on narrow desktop / wide phone widths.
 *
 * Uses the same `<ModuleCardActions>` overlay as the horizontal
 * variant. Image source via `previewImageFor` with picsum
 * fallback.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';

import { cn } from '@modules-fm/ui/lib/utils';

import { ModuleCardActions } from './module-card-actions';
import { previewImageFor } from './preview-image';
import type { ModuleRow } from './types';

const PREVIEW_W = 600;
const PREVIEW_H = 400;

export function ModulesExpandVertical({
  rows,
  className,
}: {
  rows: ModuleRow[];
  className?: string;
}) {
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
      <div className="mx-auto flex w-full max-w-2xl flex-col items-stretch gap-1.5 py-2">
        {rows.map((row, index) => {
          const isActive = activeIndex === index;
          const src = previewImageFor(row.slug, row.manifest, {
            w: PREVIEW_W,
            h: PREVIEW_H,
          });
          return (
            <motion.div
              key={row.slug}
              className="bg-muted group relative cursor-pointer overflow-hidden rounded-2xl"
              initial={{ height: '3rem' }}
              animate={{ height: isActive ? '20rem' : '3rem' }}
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

              {/* Always-visible label strip on the collapsed card,
                  swapped for an over-image label when expanded. */}
              <div
                className={cn(
                  'pointer-events-none absolute left-4 right-4 flex items-baseline gap-2 transition-colors',
                  isActive
                    ? 'bottom-3 text-white'
                    : 'top-1/2 -translate-y-1/2 text-foreground',
                )}
              >
                <p className="truncate text-sm font-medium">
                  {row.manifest.name}
                </p>
                <p
                  className={cn(
                    'truncate text-xs',
                    isActive ? 'text-white/70' : 'text-muted-foreground',
                  )}
                >
                  v{row.manifest.version} · {row.manifest.category}
                </p>
              </div>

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
