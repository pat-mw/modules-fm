'use client';

/**
 * Spotlight Navbar — adapted from vengenceui's
 * `https://www.vengenceui.com/r/spotlight-navbar.json`. Drives the
 * dock chrome variant for `/dashboard/*`.
 *
 * Adaptations versus the upstream registry component:
 *   - Items take a `LucideIcon` so dock cells can render icons +
 *     labels. Mobile (< sm) hides labels via Tailwind, leaving an
 *     icons-only dock.
 *   - Removed the styled-jsx `<style jsx>` block (project doesn't
 *     wire styled-jsx); the four utility classes plus light/dark
 *     CSS variables are defined in `apps/web/app/globals.css`
 *     scoped to `.dashboard-dock`.
 *   - Removed dead `isDark` state + MutationObserver (the upstream
 *     declared it but never read it; the dark/light swap is a pure
 *     CSS variable flip on `.dark`).
 *   - Active state is controlled by the parent (drives navigation),
 *     so `defaultActiveIndex` becomes a derived index from the
 *     current pathname. The cell's hover/spotlight animation stays
 *     internal.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { animate } from 'framer-motion';

import { cn } from '@modules-fm/ui/lib/utils';

import type { NavItem } from './nav-items';

export interface SpotlightNavbarProps {
  items: NavItem[];
  className?: string;
  onItemClick?: (item: NavItem, index: number) => void;
  defaultActiveIndex?: number;
}

export function SpotlightNavbar({
  items,
  className,
  onItemClick,
  defaultActiveIndex = 0,
}: SpotlightNavbarProps) {
  const navRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(defaultActiveIndex);
  const [hovered, setHovered] = useState(false);

  // Imperative animation targets for the moving spotlight + active
  // ambience. Stored on refs so the spring callbacks don't trigger
  // React re-renders on every frame.
  const spotlightX = useRef(0);
  const ambienceX = useRef(0);

  // Keep internal active index in sync if the parent re-derives one
  // (e.g. on route change).
  useEffect(() => {
    setActiveIndex(defaultActiveIndex);
  }, [defaultActiveIndex]);

  // Spotlight follows the mouse; on leave it springs back to the
  // active cell. Re-bound on activeIndex change so the spring target
  // updates when navigation happens.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = nav.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHovered(true);
      spotlightX.current = x;
      nav.style.setProperty('--spotlight-x', `${x}px`);
    };

    const handleMouseLeave = () => {
      setHovered(false);
      const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
      if (!(activeItem instanceof HTMLElement)) return;
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();
      const targetX = itemRect.left - navRect.left + itemRect.width / 2;
      animate(spotlightX.current, targetX, {
        type: 'spring',
        stiffness: 200,
        damping: 20,
        onUpdate: (v: number) => {
          spotlightX.current = v;
          nav.style.setProperty('--spotlight-x', `${v}px`);
        },
      });
    };

    nav.addEventListener('mousemove', handleMouseMove);
    nav.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      nav.removeEventListener('mousemove', handleMouseMove);
      nav.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [activeIndex]);

  // Ambience tracks the active cell. Re-runs on activeIndex change.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeItem = nav.querySelector(`[data-index="${activeIndex}"]`);
    if (!(activeItem instanceof HTMLElement)) return;
    const navRect = nav.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    const targetX = itemRect.left - navRect.left + itemRect.width / 2;
    animate(ambienceX.current, targetX, {
      type: 'spring',
      stiffness: 200,
      damping: 20,
      onUpdate: (v: number) => {
        ambienceX.current = v;
        nav.style.setProperty('--ambience-x', `${v}px`);
      },
    });
  }, [activeIndex]);

  const handleItemClick = (item: NavItem, index: number) => {
    setActiveIndex(index);
    onItemClick?.(item, index);
  };

  // Pre-render gradient styles (the inline gradients reference the
  // CSS variables set imperatively above — keep these stable).
  const spotlightStyle = useMemo(
    () => ({
      opacity: hovered ? 1 : 0,
      background:
        'radial-gradient(120px circle at var(--spotlight-x) 100%, var(--spotlight-color, rgba(0,0,0,0.1)) 0%, transparent 50%)',
    }),
    [hovered],
  );

  const ambienceStyle = useMemo(
    () => ({
      background:
        'radial-gradient(60px circle at var(--ambience-x) 0%, var(--ambience-color, rgba(0,0,0,1)) 0%, transparent 100%)',
    }),
    [],
  );

  return (
    <nav
      ref={navRef}
      className={cn(
        'spotlight-nav spotlight-nav-bg glass-border spotlight-nav-shadow',
        'relative h-11 overflow-hidden rounded-full transition-all duration-300',
        className,
      )}
      aria-label="Dashboard navigation"
    >
      <ul className="relative z-[10] flex h-full items-center gap-0 px-2">
        {items.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeIndex === idx;
          return (
            <li
              key={item.href}
              className="relative flex h-full items-center justify-center"
            >
              <a
                href={item.href}
                data-index={idx}
                onClick={(e) => {
                  e.preventDefault();
                  handleItemClick(item, idx);
                }}
                className={cn(
                  'flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors duration-200',
                  'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
                  isActive
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>

      {/* Moving spotlight (follows cursor) */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 z-[1] h-full w-full transition-opacity duration-300"
        style={spotlightStyle}
      />

      {/* Active-cell ambience (springs to active) */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 z-[2] h-[2px] w-full"
        style={ambienceStyle}
      />
    </nav>
  );
}
