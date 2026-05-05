'use client';

/**
 * Breakpoint dispatcher for the physics-variant modules gallery.
 *
 *   - `< 768px`  → existing Skiper48 swipe carousel (preserved per
 *                  user direction so the swipe path stays available
 *                  as a switchable option).
 *   - `>= 768px` → new physics grid + Module Hub dock (this branch).
 *
 * SSR seed comes from the parent — `desktop` for non-mobile UAs,
 * `mobile` for mobile UAs. The `matchMedia` pass on mount corrects
 * if the UA hint guessed wrong.
 */

import { useEffect, useState } from 'react';

import { ModulesCarousel } from '../modules-carousel';
import type { ModuleRow } from '../types';
import { ModulesPhysicsGrid } from './physics-grid';

export type Breakpoint = 'mobile' | 'desktop';

function pickBreakpoint(): Breakpoint {
  if (typeof window === 'undefined') return 'desktop';
  return window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop';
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
    setBreakpoint(pickBreakpoint());
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setBreakpoint(pickBreakpoint());
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  if (breakpoint === 'mobile') return <ModulesCarousel rows={rows} />;
  return <ModulesPhysicsGrid rows={rows} />;
}
