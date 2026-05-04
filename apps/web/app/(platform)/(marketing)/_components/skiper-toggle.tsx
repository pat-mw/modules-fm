'use client';

/**
 * Adapted from Skiper UI's skiper26 (https://skiper-ui.com/v1/skiper26).
 * Original concept by @gurvinder-singh02 / inspired by rudrodip's
 * theme-toggle-effect. Attribution preserved per Skiper UI's license.
 *
 * Adaptations for modules.fm marketing:
 * 1. Theme state comes from `useMarketingTheme()` instead of `next-themes`,
 *    so the toggle only flips the marketing-scoped theme — dashboard and
 *    tenant routes are unaffected.
 * 2. View Transitions CSS uses `[data-mfm-theme='dark']::view-transition-new(root)`
 *    instead of `.dark::...`. The MarketingShell mirrors the attribute
 *    onto `<html>` while marketing pages are mounted.
 * 3. Dropped the demo wrapper (`<Skiper26 />`) and the draggable Options
 *    panel — pure dev tooling, not for production.
 */

import { motion } from 'framer-motion';
import * as React from 'react';

import { cn } from '@modules-fm/ui/lib/utils';

import { useMarketingTheme } from './marketing-shell';

// ----- Animation types -------------------------------------------------------

export type AnimationVariant = 'circle' | 'rectangle' | 'gif' | 'polygon' | 'circle-blur';
export type AnimationStart =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center'
  | 'top-center'
  | 'bottom-center'
  | 'bottom-up'
  | 'top-down'
  | 'left-right'
  | 'right-left';

interface Animation {
  name: string;
  css: string;
}

// ----- Animation CSS builder -------------------------------------------------

const getPositionCoords = (position: AnimationStart) => {
  switch (position) {
    case 'top-left':
      return { cx: '0', cy: '0' };
    case 'top-right':
      return { cx: '40', cy: '0' };
    case 'bottom-left':
      return { cx: '0', cy: '40' };
    case 'bottom-right':
      return { cx: '40', cy: '40' };
    case 'top-center':
      return { cx: '20', cy: '0' };
    case 'bottom-center':
      return { cx: '20', cy: '40' };
    case 'bottom-up':
    case 'top-down':
    case 'left-right':
    case 'right-left':
      return { cx: '20', cy: '20' };
    default:
      return { cx: '20', cy: '20' };
  }
};

const generateSVG = (variant: AnimationVariant, start: AnimationStart) => {
  if (variant === 'circle-blur') {
    if (start === 'center') {
      return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><filter id="blur"><feGaussianBlur stdDeviation="2"/></filter></defs><circle cx="20" cy="20" r="18" fill="white" filter="url(%23blur)"/></svg>`;
    }
    const { cx, cy } = getPositionCoords(start);
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><filter id="blur"><feGaussianBlur stdDeviation="2"/></filter></defs><circle cx="${cx}" cy="${cy}" r="18" fill="white" filter="url(%23blur)"/></svg>`;
  }
  if (start === 'center') return '';
  if (variant === 'rectangle') return '';
  const { cx, cy } = getPositionCoords(start);
  if (variant === 'circle') {
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="${cx}" cy="${cy}" r="20" fill="white"/></svg>`;
  }
  return '';
};

const getTransformOrigin = (start: AnimationStart) => {
  switch (start) {
    case 'top-left':
      return 'top left';
    case 'top-right':
      return 'top right';
    case 'bottom-left':
      return 'bottom left';
    case 'bottom-right':
      return 'bottom right';
    case 'top-center':
      return 'top center';
    case 'bottom-center':
      return 'bottom center';
    default:
      return 'center';
  }
};

/**
 * Builds the CSS that drives the View Transition animation. The selectors
 * key off `[data-mfm-theme='dark']` on `<html>` (set by MarketingShell)
 * instead of the upstream `.dark` class — so the animation belongs to the
 * marketing scope alone.
 */
export const createAnimation = (
  variant: AnimationVariant,
  start: AnimationStart = 'center',
  blur = false,
  url?: string,
): Animation => {
  const svg = generateSVG(variant, start);
  const transformOrigin = getTransformOrigin(start);
  const darkSel = "[data-mfm-theme='dark']";
  const blurFilter = blur ? 'filter: blur(2px);' : '';
  const blurFrom = blur ? 'filter: blur(8px);' : '';
  const blurMid = blur ? '50% { filter: blur(4px); }' : '';
  const blurTo = blur ? 'filter: blur(0px);' : '';

  if (variant === 'rectangle') {
    const clipMap: Record<string, { from: string; to: string }> = {
      'bottom-up': {
        from: 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)',
        to: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
      },
      'top-down': {
        from: 'polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)',
        to: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
      },
      'left-right': {
        from: 'polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)',
        to: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
      },
      'right-left': {
        from: 'polygon(100% 0%, 100% 0%, 100% 100%, 100% 100%)',
        to: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
      },
    };
    const clip = clipMap[start] ?? clipMap['bottom-up']!;
    return {
      name: `${variant}-${start}${blur ? '-blur' : ''}`,
      css: `
        ::view-transition-group(root) {
          animation-duration: 0.7s;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        }
        ::view-transition-new(root) {
          animation-name: reveal-light-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) { animation: none; z-index: -1; }
        ${darkSel}::view-transition-new(root) {
          animation-name: reveal-dark-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        @keyframes reveal-dark-${start}${blur ? '-blur' : ''} {
          from { clip-path: ${clip.from}; ${blurFrom} }
          ${blurMid}
          to { clip-path: ${clip.to}; ${blurTo} }
        }
        @keyframes reveal-light-${start}${blur ? '-blur' : ''} {
          from { clip-path: ${clip.from}; ${blurFrom} }
          ${blurMid}
          to { clip-path: ${clip.to}; ${blurTo} }
        }
      `,
    };
  }

  if (variant === 'circle' && start === 'center') {
    return {
      name: `${variant}-${start}${blur ? '-blur' : ''}`,
      css: `
        ::view-transition-group(root) {
          animation-duration: 0.7s;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        }
        ::view-transition-new(root) {
          animation-name: reveal-light${blur ? '-blur' : ''};
          ${blurFilter}
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) { animation: none; z-index: -1; }
        ${darkSel}::view-transition-new(root) {
          animation-name: reveal-dark${blur ? '-blur' : ''};
          ${blurFilter}
        }
        @keyframes reveal-dark${blur ? '-blur' : ''} {
          from { clip-path: circle(0% at 50% 50%); ${blurFrom} }
          ${blurMid}
          to { clip-path: circle(100% at 50% 50%); ${blurTo} }
        }
        @keyframes reveal-light${blur ? '-blur' : ''} {
          from { clip-path: circle(0% at 50% 50%); ${blurFrom} }
          ${blurMid}
          to { clip-path: circle(100% at 50% 50%); ${blurTo} }
        }
      `,
    };
  }

  if (variant === 'gif') {
    return {
      name: `${variant}-${start}`,
      css: `
        ::view-transition-group(root) { animation-timing-function: cubic-bezier(0.95, 0.05, 0.795, 0.035); }
        ::view-transition-new(root) {
          mask: url('${url}') center / 0 no-repeat;
          animation: scale 3s;
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) { animation: scale 3s; }
        @keyframes scale {
          0% { mask-size: 0; }
          10% { mask-size: 50vmax; }
          90% { mask-size: 50vmax; }
          100% { mask-size: 2000vmax; }
        }
      `,
    };
  }

  if (variant === 'circle-blur') {
    if (start === 'center') {
      return {
        name: `${variant}-${start}`,
        css: `
          ::view-transition-group(root) { animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
          ::view-transition-new(root) {
            mask: url('${svg}') center / 0 no-repeat;
            mask-origin: content-box;
            animation: scale 1s;
            transform-origin: center;
          }
          ::view-transition-old(root),
          ${darkSel}::view-transition-old(root) {
            animation: scale 1s;
            transform-origin: center;
            z-index: -1;
          }
          @keyframes scale { to { mask-size: 350vmax; } }
        `,
      };
    }
    return {
      name: `${variant}-${start}`,
      css: `
        ::view-transition-group(root) { animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
        ::view-transition-new(root) {
          mask: url('${svg}') ${start.replace('-', ' ')} / 0 no-repeat;
          mask-origin: content-box;
          animation: scale 1s;
          transform-origin: ${transformOrigin};
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) {
          animation: scale 1s;
          transform-origin: ${transformOrigin};
          z-index: -1;
        }
        @keyframes scale { to { mask-size: 350vmax; } }
      `,
    };
  }

  if (variant === 'polygon') {
    const polygonMap: Record<string, { darkFrom: string; darkTo: string; lightFrom: string; lightTo: string }> = {
      'top-left': {
        darkFrom: 'polygon(50% -71%, -50% 71%, -50% 71%, 50% -71%)',
        darkTo: 'polygon(50% -71%, -50% 71%, 50% 171%, 171% 50%)',
        lightFrom: 'polygon(171% 50%, 50% 171%, 50% 171%, 171% 50%)',
        lightTo: 'polygon(171% 50%, 50% 171%, -50% 71%, 50% -71%)',
      },
      'top-right': {
        darkFrom: 'polygon(150% -71%, 250% 71%, 250% 71%, 150% -71%)',
        darkTo: 'polygon(150% -71%, 250% 71%, 50% 171%, -71% 50%)',
        lightFrom: 'polygon(-71% 50%, 50% 171%, 50% 171%, -71% 50%)',
        lightTo: 'polygon(-71% 50%, 50% 171%, 250% 71%, 150% -71%)',
      },
    };
    const paths = polygonMap[start] ?? polygonMap['top-left']!;
    return {
      name: `${variant}-${start}${blur ? '-blur' : ''}`,
      css: `
        ::view-transition-group(root) {
          animation-duration: 0.7s;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        }
        ::view-transition-new(root) {
          animation-name: reveal-light-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) { animation: none; z-index: -1; }
        ${darkSel}::view-transition-new(root) {
          animation-name: reveal-dark-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        @keyframes reveal-dark-${start}${blur ? '-blur' : ''} {
          from { clip-path: ${paths.darkFrom}; ${blurFrom} }
          ${blurMid}
          to { clip-path: ${paths.darkTo}; ${blurTo} }
        }
        @keyframes reveal-light-${start}${blur ? '-blur' : ''} {
          from { clip-path: ${paths.lightFrom}; ${blurFrom} }
          ${blurMid}
          to { clip-path: ${paths.lightTo}; ${blurTo} }
        }
      `,
    };
  }

  if (variant === 'circle' && start !== 'center') {
    const posMap: Record<string, string> = {
      'top-left': '0% 0%',
      'top-right': '100% 0%',
      'bottom-left': '0% 100%',
      'bottom-right': '100% 100%',
      'top-center': '50% 0%',
      'bottom-center': '50% 100%',
    };
    const clipPosition = posMap[start] ?? '50% 50%';
    return {
      name: `${variant}-${start}${blur ? '-blur' : ''}`,
      css: `
        ::view-transition-group(root) {
          animation-duration: 1s;
          animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        }
        ::view-transition-new(root) {
          animation-name: reveal-light-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        ::view-transition-old(root),
        ${darkSel}::view-transition-old(root) { animation: none; z-index: -1; }
        ${darkSel}::view-transition-new(root) {
          animation-name: reveal-dark-${start}${blur ? '-blur' : ''};
          ${blurFilter}
        }
        @keyframes reveal-dark-${start}${blur ? '-blur' : ''} {
          from { clip-path: circle(0% at ${clipPosition}); ${blurFrom} }
          ${blurMid}
          to { clip-path: circle(150% at ${clipPosition}); ${blurTo} }
        }
        @keyframes reveal-light-${start}${blur ? '-blur' : ''} {
          from { clip-path: circle(0% at ${clipPosition}); ${blurFrom} }
          ${blurMid}
          to { clip-path: circle(150% at ${clipPosition}); ${blurTo} }
        }
      `,
    };
  }

  return {
    name: `${variant}-${start}${blur ? '-blur' : ''}`,
    css: `
      ::view-transition-group(root) { animation-timing-function: cubic-bezier(0.95, 0.05, 0.795, 0.035); }
      ::view-transition-new(root) {
        mask: url('${svg}') ${start.replace('-', ' ')} / 0 no-repeat;
        mask-origin: content-box;
        animation: scale-${start}${blur ? '-blur' : ''} 1s;
        transform-origin: ${transformOrigin};
        ${blurFilter}
      }
      ::view-transition-old(root),
      ${darkSel}::view-transition-old(root) {
        animation: scale-${start}${blur ? '-blur' : ''} 1s;
        transform-origin: ${transformOrigin};
        z-index: -1;
      }
      @keyframes scale-${start}${blur ? '-blur' : ''} {
        from { ${blurFrom} }
        ${blurMid}
        to { mask-size: 2000vmax; ${blurTo} }
      }
    `,
  };
};

// ----- Hook ------------------------------------------------------------------

interface UseThemeToggleOpts {
  variant?: AnimationVariant;
  start?: AnimationStart;
  blur?: boolean;
  gifUrl?: string;
}

const STYLE_ID = 'mfm-theme-transition-styles';

function updateStyles(css: string) {
  if (typeof window === 'undefined') return;
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = css;
}

export function useThemeToggle({
  variant = 'circle',
  start = 'center',
  blur = false,
  gifUrl = '',
}: UseThemeToggleOpts = {}) {
  const { theme, setTheme } = useMarketingTheme();
  const isDark = theme === 'dark';

  const toggleTheme = React.useCallback(() => {
    const animation = createAnimation(variant, start, blur, gifUrl);
    updateStyles(animation.css);

    const next = isDark ? 'light' : 'dark';
    const apply = () => setTheme(next);

    if (typeof document === 'undefined' || !document.startViewTransition) {
      apply();
      return;
    }
    document.startViewTransition(apply);
  }, [variant, start, blur, gifUrl, isDark, setTheme]);

  return { isDark, toggleTheme };
}

// ----- Button ----------------------------------------------------------------

interface ThemeToggleButtonProps {
  className?: string;
  variant?: AnimationVariant;
  start?: AnimationStart;
  blur?: boolean;
  gifUrl?: string;
}

export function ThemeToggleButton({
  className,
  variant = 'circle',
  start = 'top-right',
  blur = false,
  gifUrl,
}: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useThemeToggle({ variant, start, blur, gifUrl });

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle theme"
      aria-pressed={isDark}
      className={cn(
        'mfm-theme-toggle inline-flex size-10 cursor-pointer items-center justify-center rounded-full p-0 transition-transform active:scale-95',
        className,
      )}
    >
      <span className="sr-only">Toggle theme</span>
      <svg
        viewBox="0 0 240 240"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-6"
      >
        <motion.g
          animate={{ rotate: isDark ? -180 : 0 }}
          transition={{ ease: 'easeInOut', duration: 0.5 }}
          style={{ transformOrigin: '120px 120px' }}
        >
          <path
            d="M120 67.5C149.25 67.5 172.5 90.75 172.5 120C172.5 149.25 149.25 172.5 120 172.5"
            fill="currentColor"
          />
          <path
            d="M120 67.5C90.75 67.5 67.5 90.75 67.5 120C67.5 149.25 90.75 172.5 120 172.5"
            className="mfm-theme-toggle-inner"
          />
        </motion.g>
        <motion.path
          animate={{ rotate: isDark ? 180 : 0 }}
          transition={{ ease: 'easeInOut', duration: 0.5 }}
          style={{ transformOrigin: '120px 120px' }}
          d="M120 3.75C55.5 3.75 3.75 55.5 3.75 120C3.75 184.5 55.5 236.25 120 236.25C184.5 236.25 236.25 184.5 236.25 120C236.25 55.5 184.5 3.75 120 3.75ZM120 214.5V172.5C90.75 172.5 67.5 149.25 67.5 120C67.5 90.75 90.75 67.5 120 67.5V25.5C172.5 25.5 214.5 67.5 214.5 120C214.5 172.5 172.5 214.5 120 214.5Z"
          fill="currentColor"
        />
      </svg>
    </button>
  );
}
