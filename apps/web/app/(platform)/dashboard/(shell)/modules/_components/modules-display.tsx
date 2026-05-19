'use client';

/**
 * Breakpoint dispatcher for the modules gallery. Picks the right
 * variant based on viewport width:
 *   - `< 768px`  → mobile carousel (Skiper48)
 *   - `768–1023` → tablet vertical hover-expand (Skiper53)
 *   - `≥ 1024px` → desktop horizontal hover-expand (Skiper52)
 *
 * The breakpoints match Tailwind's `md` (768) / `lg` (1024) so the
 * dispatch lines up with the rest of the dashboard's responsive
 * utilities.
 *
 * SSR seed comes from the parent — mobile UA hints rendered as
 * `mobile`, everything else as `desktop`. The on-mount matchMedia
 * pass corrects to `tablet` (or vice versa) without remounting
 * the children, but the wrapping framer-motion fade absorbs the
 * brief transition.
 */

import { useEffect, useState } from 'react';

import { ModulesCarousel } from './modules-carousel';
import { ModulesExpandHorizontal } from './modules-expand-horizontal';
import { ModulesExpandVertical } from './modules-expand-vertical';
import type { ModuleRow } from './types';

export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

function pickBreakpoint(): Breakpoint {
  if (typeof window === 'undefined') return 'desktop';
  if (window.matchMedia('(max-width: 767px)').matches) return 'mobile';
  if (window.matchMedia('(max-width: 1023px)').matches) return 'tablet';
  return 'desktop';
}

export function ModulesDisplay({
  rows,
  initial = 'desktop',
}: {
  rows: ModuleRow[];
  initial?: Breakpoint;
}) {
  const [breakpoint, setBreakpoint] = useState<Breakpoint>(initial);

  useEffect(() => {
    // Correct on mount.
    setBreakpoint(pickBreakpoint());

    // Re-evaluate on resize. Listen to both bracket queries so we
    // get one event per crossing rather than wiring a generic
    // resize listener.
    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqTablet = window.matchMedia(
      '(min-width: 768px) and (max-width: 1023px)',
    );
    const update = () => setBreakpoint(pickBreakpoint());
    mqMobile.addEventListener('change', update);
    mqTablet.addEventListener('change', update);
    return () => {
      mqMobile.removeEventListener('change', update);
      mqTablet.removeEventListener('change', update);
    };
  }, []);

  if (breakpoint === 'mobile') return <ModulesCarousel rows={rows} />;
  if (breakpoint === 'tablet') return <ModulesExpandVertical rows={rows} />;
  return <ModulesExpandHorizontal rows={rows} />;
}
