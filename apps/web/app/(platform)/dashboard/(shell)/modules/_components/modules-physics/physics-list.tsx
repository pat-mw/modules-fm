'use client';

/**
 * Mobile variant of the physics modules gallery: stacked rows with
 * swipe-right-to-enable. No Three.js cables (the cable visual makes
 * little sense on a single-column layout, and the gesture model is
 * the same outcome anyway).
 *
 * Interaction:
 *   - Inactive `active`-status card → swipe right past
 *     `SWIPE_THRESHOLD` to enable. While swiping, a "Connect →"
 *     hint fades in proportional to the drag distance.
 *   - Active card → tap to navigate to `/dashboard/modules/<slug>`.
 *     Same Manage-only model as the desktop physics grid.
 *   - Non-`active` catalog states (deprecated / sync-pending) render
 *     a status chip and are non-swipeable.
 *   - Disable lives on the manage page only — never on this surface.
 *
 * `touch-action: pan-y` lets the browser still handle vertical
 * scrolling natively; we only translate the card horizontally.
 */

import Link from 'next/link';
import {
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { ChevronRight, Zap } from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

import { enableModule } from '../../_actions';
import type { ModuleRow } from '../types';
import { ModuleIcon } from './module-icon';

const SWIPE_THRESHOLD = 80;
const SWIPE_MAX = 140;

export function ModulesPhysicsList({ rows }: { rows: ModuleRow[] }) {
  const enabledRows = rows.filter((r) => r.enabled);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        {rows.map((row) => (
          <MobileCard key={row.slug} row={row} />
        ))}
      </div>
      <ModuleHubMini enabledRows={enabledRows} />
    </div>
  );
}

function MobileCard({ row }: { row: ModuleRow }) {
  const [tx, setTx] = useState(0);
  const [bgOpacity, setBgOpacity] = useState(0);
  const [pendingEnable, setPendingEnable] = useState(false);
  const [, startTransition] = useTransition();
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const swipingRef = useRef(false);

  const isActive = row.enabled;
  const isAvailable = row.catalogStatus === 'active';
  const canSwipe = !isActive && isAvailable;

  const onTouchStart = (e: ReactTouchEvent) => {
    if (!canSwipe) return;
    const t = e.touches[0];
    if (!t) return;
    startXRef.current = t.clientX;
    currentXRef.current = t.clientX;
    swipingRef.current = true;
  };

  const onTouchMove = (e: ReactTouchEvent) => {
    if (!swipingRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    currentXRef.current = t.clientX;
    const dx = currentXRef.current - startXRef.current;
    if (dx <= 0) {
      setTx(0);
      setBgOpacity(0);
      return;
    }
    setTx(Math.min(dx, SWIPE_MAX));
    setBgOpacity(Math.min(dx / SWIPE_THRESHOLD, 1));
  };

  const onTouchEnd = () => {
    if (!swipingRef.current) return;
    swipingRef.current = false;
    const dx = currentXRef.current - startXRef.current;
    setTx(0);
    setBgOpacity(0);
    if (canSwipe && dx > SWIPE_THRESHOLD) {
      setPendingEnable(true);
      startTransition(async () => {
        try {
          await enableModule(row.slug);
        } finally {
          setPendingEnable(false);
        }
      });
    }
  };

  const cardClasses = cn(
    'relative flex items-center gap-3 overflow-hidden rounded-xl border p-4',
    isActive
      ? 'border-foreground/80 bg-foreground/5'
      : 'border-dashed border-border/60 bg-card/40',
    !isAvailable && !isActive && 'opacity-60',
    pendingEnable && 'opacity-50',
  );

  const cardStyle: CSSProperties = {
    transform: `translateX(${tx}px)`,
    transition: swipingRef.current ? 'none' : 'transform 200ms ease',
    touchAction: 'pan-y',
  };

  const inner = (
    <>
      {canSwipe ? (
        <div
          className="bg-foreground/10 pointer-events-none absolute inset-0 flex items-center justify-end pr-5 font-mono text-xs font-bold uppercase tracking-[0.18em]"
          style={{ opacity: bgOpacity, zIndex: 0 }}
        >
          Connect →
        </div>
      ) : null}

      <div className="relative z-[1] flex flex-1 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center">
          <ModuleIcon slug={row.slug} className="size-9" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs font-bold uppercase tracking-[0.18em]">
            {row.manifest.name}
          </div>
          {row.manifest.description ? (
            <div className="text-muted-foreground mt-0.5 truncate text-xs leading-relaxed">
              {row.manifest.description}
            </div>
          ) : null}
        </div>

        {isActive ? (
          <span className="text-muted-foreground inline-flex items-center gap-0.5 font-mono text-[10px] uppercase tracking-wider">
            Manage <ChevronRight className="size-3" />
          </span>
        ) : !isAvailable ? (
          <span className="border-border/60 text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider">
            {row.catalogStatus === 'deprecated' ? 'Deprecated' : 'Unavail.'}
          </span>
        ) : (
          <span className="text-muted-foreground font-mono text-[9px] uppercase tracking-wider">
            Swipe →
          </span>
        )}
      </div>
    </>
  );

  if (isActive) {
    return (
      <Link
        href={`/dashboard/modules/${row.slug}`}
        className={cardClasses}
        prefetch={false}
        style={cardStyle}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div
      className={cardClasses}
      style={cardStyle}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {inner}
    </div>
  );
}

function ModuleHubMini({ enabledRows }: { enabledRows: ModuleRow[] }) {
  if (enabledRows.length === 0) return null;
  return (
    <div className="border-border/60 bg-card/30 sticky bottom-3 z-[3] flex items-center gap-3 rounded-xl border px-3 py-3 backdrop-blur">
      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em]">
        <Zap className="size-3" />
        Hub
      </div>
      <div className="flex flex-1 gap-2 overflow-x-auto py-1">
        {enabledRows.map((row) => (
          <Link
            key={row.slug}
            href={`/dashboard/modules/${row.slug}`}
            className="border-border/60 bg-foreground/5 hover:border-foreground hover:bg-foreground/10 flex size-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg border transition-colors"
            prefetch={false}
          >
            <ModuleIcon slug={row.slug} className="size-4" />
            <span className="block max-w-full truncate px-1 font-mono text-[6px] uppercase tracking-wider">
              {row.manifest.name}
            </span>
          </Link>
        ))}
      </div>
      <span className="text-muted-foreground whitespace-nowrap font-mono text-[10px]">
        {enabledRows.length}
      </span>
    </div>
  );
}
