'use client';

/**
 * Mobile module gallery — Swiper-based card carousel. Adapted from
 * Skiper48's `Carousel_002`. Swiping is the canonical mobile
 * gesture for this kind of stack, so per-card actions render in a
 * fixed footer **below** the swiper viewport rather than overlaid
 * on each card (overlay buttons collide with the swipe handler).
 *
 * The footer reflects the currently-centred card via Swiper's
 * `onSlideChange` callback.
 */

import { useState } from 'react';
import { motion } from 'framer-motion';
import { EffectCards } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/effect-cards';

import { cn } from '@modules-fm/ui/lib/utils';

import { ModuleCardActions } from './module-card-actions';
import { previewImageFor } from './preview-image';
import type { ModuleRow } from './types';

const PREVIEW_W = 520;
const PREVIEW_H = 760;

export function ModulesCarousel({
  rows,
  className,
}: {
  rows: ModuleRow[];
  className?: string;
}) {
  // Track the active slide so the footer actions reflect the card
  // the user is currently looking at. Default to first enabled or 0.
  const initialActive = (() => {
    const enabledIdx = rows.findIndex((r) => r.enabled);
    return enabledIdx >= 0 ? enabledIdx : 0;
  })();
  const [activeIndex, setActiveIndex] = useState<number>(initialActive);
  const activeRow = rows[activeIndex] ?? rows[0];

  return (
    <motion.div
      initial={{ opacity: 0, translateY: 12 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ duration: 0.3 }}
      className={cn('flex flex-col items-center gap-6', className)}
    >
      <Swiper
        spaceBetween={32}
        effect="cards"
        grabCursor
        loop={rows.length > 2}
        initialSlide={initialActive}
        onSlideChange={(swiper) => setActiveIndex(swiper.realIndex)}
        modules={[EffectCards]}
        className="h-[420px] w-[280px]"
      >
        {rows.map((row) => {
          const src = previewImageFor(row.slug, row.manifest, {
            w: PREVIEW_W,
            h: PREVIEW_H,
          });
          return (
            <SwiperSlide
              key={row.slug}
              className="bg-muted overflow-hidden rounded-3xl"
            >
              <div className="relative h-full w-full">
                <img
                  src={src}
                  alt={`${row.manifest.name} preview`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 text-white">
                  <p className="truncate text-base font-semibold tracking-tight">
                    {row.manifest.name}
                  </p>
                  <p className="truncate text-xs text-white/70">
                    v{row.manifest.version} · {row.manifest.category}
                  </p>
                </div>
              </div>
            </SwiperSlide>
          );
        })}
      </Swiper>

      {activeRow ? (
        <div className="w-full max-w-xs space-y-2 text-center">
          {activeRow.manifest.description ? (
            <p className="text-muted-foreground text-sm">
              {activeRow.manifest.description}
            </p>
          ) : null}
          <ModuleCardActions row={activeRow} layout="footer" />
        </div>
      ) : null}
    </motion.div>
  );
}
