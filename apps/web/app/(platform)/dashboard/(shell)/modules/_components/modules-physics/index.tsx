'use client';

/**
 * Breakpoint dispatcher for the physics-variant modules gallery.
 *
 *   - `< 768px`  → `ModulesPhysicsList` — stacked rows, swipe-right
 *                  to enable. No Three.js cables (the canvas would
 *                  add little to a single-column layout).
 *   - `>= 768px` → `ModulesPhysicsGrid` — grid + Module Hub dock +
 *                  verlet-rope cables.
 *
 * SSR seed comes from the parent — `desktop` for non-mobile UAs,
 * `mobile` for mobile UAs. The `matchMedia` pass on mount corrects
 * if the UA hint guessed wrong.
 *
 * The previous Skiper48 swipe carousel (`../modules-carousel`)
 * still lives in the codebase and can be reinstated by swapping
 * the mobile branch back — leaving it dead-code-but-reachable
 * keeps the previous PR's behaviour one revert away.
 */

import { useEffect, useState } from 'react';

import type { ModuleRow } from '../types';
import { ModulesPhysicsGrid } from './physics-grid';
import { ModulesPhysicsList } from './physics-list';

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

  if (breakpoint === 'mobile') return <ModulesPhysicsList rows={rows} />;
  return <ModulesPhysicsGrid rows={rows} />;
}
