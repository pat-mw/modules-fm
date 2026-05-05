'use client';

/**
 * Physics-grid variant of `/dashboard/modules` for tablet + desktop.
 *
 * Layout:
 *   - Responsive grid of `<ModuleCard>` (2 → 3 → 4 cols).
 *   - `<ModuleHubDock>` pinned to the bottom of the page region with
 *     a drag-source button + slots for currently-enabled modules.
 *   - `<CableCanvas>` (lazy-loaded Three.js) renders verlet-rope
 *     cables behind the grid: one persistent cable per enabled
 *     module, plus a transient drag cable while the user is
 *     dragging from the hub.
 *
 * Interaction model (locked in update_04):
 *   - Drag from hub → snap to nearest *available, not-yet-enabled*
 *     card → release to enable. Snap radius = `SNAP_RADIUS` px.
 *   - Click an enabled card → navigate to `/dashboard/modules/<slug>`
 *     (manage page). The active hover overlay reads `MANAGE →`,
 *     not `DISCONNECT`.
 *   - Click a dock slot → also navigates to manage.
 *   - Cards in non-`active` catalog states (deprecated, sync-pending)
 *     render a status chip and are non-droppable; the snap detector
 *     skips them.
 *   - Disable lives on the manage page only — out of scope here.
 *
 * Three.js is loaded lazily via `next/dynamic({ ssr: false })` so
 * the bundle only ships to artists who land on this surface.
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { ChevronRight, Zap } from 'lucide-react';

import { cn } from '@modules-fm/ui/lib/utils';

import { enableModule } from '../../_actions';
import type { ModuleRow } from '../types';
import type { CableDescriptor, CableEndpoint } from './cable-canvas';
import { ModuleIcon } from './module-icon';

const CableCanvas = dynamic(
  () => import('./cable-canvas').then((m) => m.CableCanvas),
  { ssr: false },
);

/** Pixel radius around a card centre that counts as a drop target. */
const SNAP_RADIUS = 110;

export function ModulesPhysicsGrid({ rows }: { rows: ModuleRow[] }) {
  const hubSourceRef = useRef<HTMLButtonElement>(null);
  const cardRefsRef = useRef(new Map<string, HTMLElement>());
  const dragMouseRef = useRef<CableEndpoint | null>(null);
  const snapTargetRef = useRef<string | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [snapTarget, setSnapTarget] = useState<string | null>(null);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // Keep ref mirror of snapTarget so the pointer-up handler (which
  // closes over the initial render's state) can read the latest value
  // without re-binding on every snap change.
  snapTargetRef.current = snapTarget;

  // Anchor helpers — read DOM rects fresh per frame.
  const getHubAnchor = useCallback((): CableEndpoint | null => {
    const el = hubSourceRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, []);

  const getCardAnchor = useCallback(
    (slug: string): CableEndpoint | null => {
      const el = cardRefsRef.current.get(slug);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      // Anchor low on the card so the cable visually lands on the
      // bottom edge rather than the geometric centre.
      return { x: r.left + r.width / 2, y: r.top + r.height * 0.78 };
    },
    [],
  );

  const enabledRows = rows.filter((r) => r.enabled);

  // Resolved per frame inside the cable canvas. The dependency list
  // intentionally excludes drag mouse position — that's read through
  // a ref to avoid re-creating the closure for every pointer move.
  const getCables = useCallback((): CableDescriptor[] => {
    const out: CableDescriptor[] = [];

    for (const row of enabledRows) {
      out.push({
        id: `mod:${row.slug}`,
        getStart: getHubAnchor,
        getEnd: () => getCardAnchor(row.slug),
      });
    }

    if (dragActive) {
      out.push({
        id: '__drag',
        getStart: getHubAnchor,
        getEnd: () => {
          const m = dragMouseRef.current;
          if (!m) return getHubAnchor();
          const target = snapTargetRef.current;
          if (target) {
            const targetAnchor = getCardAnchor(target);
            if (targetAnchor) {
              const dx = targetAnchor.x - m.x;
              const dy = targetAnchor.y - m.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              const blend = Math.max(0, 1 - dist / SNAP_RADIUS) * 0.6;
              return { x: m.x + dx * blend, y: m.y + dy * blend };
            }
          }
          return m;
        },
      });
    }

    return out;
  }, [enabledRows, dragActive, getHubAnchor, getCardAnchor]);

  // Drag handler: pointerdown on the hub source → globally listen
  // for move + up until the gesture ends.
  const onHubPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setDragActive(true);
      dragMouseRef.current = { x: e.clientX, y: e.clientY };

      const onMove = (ev: PointerEvent) => {
        dragMouseRef.current = { x: ev.clientX, y: ev.clientY };
        let nearest: { slug: string; dist: number } | null = null;
        for (const [slug, el] of cardRefsRef.current) {
          const row = rows.find((r) => r.slug === slug);
          if (!row) continue;
          if (row.enabled || row.catalogStatus !== 'active') continue;
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const dx = ev.clientX - cx;
          const dy = ev.clientY - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < SNAP_RADIUS && (!nearest || dist < nearest.dist)) {
            nearest = { slug, dist };
          }
        }
        const next = nearest?.slug ?? null;
        if (next !== snapTargetRef.current) setSnapTarget(next);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const dropOn = snapTargetRef.current;
        setDragActive(false);
        setSnapTarget(null);
        dragMouseRef.current = null;
        if (dropOn) {
          setPendingSlug(dropOn);
          startTransition(async () => {
            try {
              await enableModule(dropOn);
            } finally {
              setPendingSlug((p) => (p === dropOn ? null : p));
            }
          });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp, { once: true });
    },
    [rows],
  );

  // Defensive cleanup if the component unmounts mid-drag.
  useEffect(() => {
    return () => {
      dragMouseRef.current = null;
    };
  }, []);

  return (
    <div className="relative">
      <CableCanvas getCables={getCables} />

      <div className="relative z-[2] grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {rows.map((row) => (
          <ModuleCard
            key={row.slug}
            row={row}
            isSnapTarget={snapTarget === row.slug}
            isPendingEnable={pendingSlug === row.slug}
            registerRef={(el) => {
              if (el) cardRefsRef.current.set(row.slug, el);
              else cardRefsRef.current.delete(row.slug);
            }}
          />
        ))}
      </div>

      <ModuleHubDock
        enabledRows={enabledRows}
        hubSourceRef={hubSourceRef}
        onHubPointerDown={onHubPointerDown}
        dragActive={dragActive}
      />
    </div>
  );
}

// ---------------------------------------------------------------- //

function ModuleCard({
  row,
  isSnapTarget,
  isPendingEnable,
  registerRef,
}: {
  row: ModuleRow;
  isSnapTarget: boolean;
  isPendingEnable: boolean;
  registerRef: (el: HTMLElement | null) => void;
}) {
  const isActive = row.enabled;
  const isAvailable = row.catalogStatus === 'active';

  const sharedClasses = cn(
    'group relative flex min-h-[200px] flex-col items-center gap-3 rounded-xl border p-5 text-center transition-all duration-200',
    isActive
      ? 'border-foreground/80 bg-foreground/5'
      : 'border-dashed border-border/60 bg-card/40 hover:border-border hover:bg-card/60',
    isSnapTarget &&
      'border-solid border-foreground bg-foreground/10 shadow-[0_0_24px_rgba(255,255,255,0.08)]',
    isPendingEnable && 'opacity-60',
  );

  const inner = (
    <>
      <StatusBadge row={row} isActive={isActive} />

      <div className="mt-2 flex size-12 items-center justify-center">
        <ModuleIcon
          slug={row.slug}
          className={cn(
            'size-12 transition-opacity',
            isActive ? 'opacity-100' : 'opacity-70',
          )}
        />
      </div>

      <div className="space-y-1">
        <div className="font-mono text-xs font-bold uppercase tracking-[0.18em]">
          {row.manifest.name}
        </div>
        {row.manifest.description ? (
          <div className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
            {row.manifest.description}
          </div>
        ) : null}
      </div>

      <div className="mt-auto flex gap-1.5 pt-2">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              'size-2 rounded-full border',
              isActive
                ? i === 0
                  ? 'border-foreground bg-foreground'
                  : 'border-foreground'
                : 'border-border/60',
            )}
          />
        ))}
      </div>

      {isActive ? (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/85 opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100">
          <span className="font-mono text-xs font-bold uppercase tracking-[0.18em]">
            Manage <ChevronRight className="ml-0.5 inline size-3" />
          </span>
        </div>
      ) : null}
    </>
  );

  if (isActive) {
    return (
      <Link
        href={`/dashboard/modules/${row.slug}`}
        ref={registerRef as (el: HTMLAnchorElement | null) => void}
        className={sharedClasses}
        prefetch={false}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div
      ref={registerRef}
      className={cn(
        sharedClasses,
        !isAvailable && 'cursor-not-allowed opacity-60',
      )}
      data-droppable={isAvailable ? 'true' : 'false'}
    >
      {inner}
    </div>
  );
}

function StatusBadge({
  row,
  isActive,
}: {
  row: ModuleRow;
  isActive: boolean;
}) {
  if (isActive) return null;
  if (row.catalogStatus === 'deprecated') {
    return (
      <span className="absolute right-3 top-3 rounded border border-border/60 bg-background/80 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
        Deprecated
      </span>
    );
  }
  if (row.catalogStatus !== 'active') {
    return (
      <span className="absolute right-3 top-3 rounded border border-border/60 bg-background/80 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
        Unavailable
      </span>
    );
  }
  return null;
}

// ---------------------------------------------------------------- //

function ModuleHubDock({
  enabledRows,
  hubSourceRef,
  onHubPointerDown,
  dragActive,
}: {
  enabledRows: ModuleRow[];
  hubSourceRef: RefObject<HTMLButtonElement | null>;
  onHubPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  dragActive: boolean;
}) {
  const slotCount = Math.max(6, enabledRows.length + 2);
  const slots = Array.from({ length: slotCount }, (_, i) => enabledRows[i] ?? null);

  return (
    <div className="border-border/60 bg-card/30 sticky bottom-4 z-[3] mt-8 flex items-center gap-4 rounded-2xl border px-5 py-4 backdrop-blur">
      <div className="hidden min-w-[120px] flex-col gap-0.5 md:flex">
        <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em]">
          <Zap className="size-3.5" />
          Module Hub
        </div>
        <div className="text-muted-foreground text-[11px]">Drag to enable</div>
      </div>

      <button
        ref={hubSourceRef}
        type="button"
        onPointerDown={onHubPointerDown}
        className={cn(
          'relative z-[4] flex size-11 cursor-grab items-center justify-center rounded-full border-2 border-border bg-background transition-all',
          'hover:border-foreground hover:shadow-[0_0_16px_rgba(255,255,255,0.08)]',
          'active:cursor-grabbing',
          dragActive &&
            'border-foreground shadow-[0_0_24px_rgba(255,255,255,0.15)]',
        )}
        aria-label="Drag to enable a module"
      >
        <span
          className={cn(
            'size-5 rounded-full border-2 transition-colors',
            dragActive
              ? 'border-foreground bg-foreground'
              : 'border-muted-foreground',
          )}
        />
      </button>

      <div className="bg-border hidden h-8 w-px md:block" />

      <div className="flex flex-1 gap-2 overflow-x-auto py-1">
        {slots.map((row, i) =>
          row ? (
            <Link
              key={row.slug}
              href={`/dashboard/modules/${row.slug}`}
              className="border-border/60 bg-foreground/5 hover:border-foreground hover:bg-foreground/10 flex size-14 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border transition-colors"
              prefetch={false}
            >
              <ModuleIcon
                slug={row.slug}
                className="size-5 stroke-current"
              />
              <span className="font-mono text-[7px] uppercase tracking-wider">
                {row.manifest.name}
              </span>
            </Link>
          ) : (
            <div
              key={`empty-${i}`}
              className="border-border/40 size-14 shrink-0 rounded-lg border border-dashed"
            />
          ),
        )}
      </div>

      <div className="text-muted-foreground ml-auto whitespace-nowrap font-mono text-[11px]">
        {enabledRows.length} connected
      </div>
    </div>
  );
}
