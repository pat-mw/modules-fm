'use client';

/**
 * Embedded live-site iframe preview. The artist sees their real
 * tenant site on the right — the SAME RSC chain that serves
 * visitors — with the in-progress theme applied in real time via
 * `postMessage` to a `<ThemePreviewBridge>` inside the iframe.
 *
 * Architecture:
 *   1. `src = <tenantOrigin>/<selectedPageSlug>?theme-preview=1`.
 *      The query param activates the bridge inside the iframe.
 *   2. On mount / page-slug change, the iframe loads. The bridge
 *      posts `{ type: '__modules-fm-theme-preview-ready' }` to
 *      its parent (this component). That's the signal to start
 *      pushing theme snapshots.
 *   3. Whenever `theme` or `mode` change in the editor, this
 *      component serialises the theme and posts it. The bridge
 *      applies it via a singleton `<style>` + `.dark` class.
 *
 * Security: the bridge enforces an origin allowlist on incoming
 * messages (prod: APP_URL; dev: localhost:*). This component
 * sends with a specific `targetOrigin` (not `*`) so the payload
 * never reaches an unintended frame.
 *
 * UX note: saves happen on the normal debounced-save path; the
 * iframe gets live updates regardless of save state, so the
 * artist sees changes immediately even before the 500ms
 * auto-save fires.
 */

import { ChevronDown, ExternalLink } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@modules-fm/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@modules-fm/ui/components/dropdown-menu';
import { Label } from '@modules-fm/ui/components/label';

import {
  SHADCN_DEFAULTS,
  serializeThemeToCss,
  type SerializableTheme,
} from '@modules-fm/tenant/theme';

import type { Mode } from './mode-switcher';

const MESSAGE_TYPE = '__modules-fm-theme-preview';
const READY_TYPE = '__modules-fm-theme-preview-ready';

export type PreviewPage = {
  id: string;
  slug: string;
  title: string;
};

export function SitePreviewPanel({
  pages,
  tenantOrigin,
  theme,
  mode,
}: {
  pages: PreviewPage[];
  /** e.g. `http://demo.localhost:3000` — the iframe's parent origin. */
  tenantOrigin: string;
  theme: SerializableTheme;
  mode: Mode;
}) {
  const initialSlug = useMemo(() => {
    if (pages.some((p) => p.slug === 'home')) return 'home';
    return pages[0]?.slug ?? 'home';
  }, [pages]);

  const [activeSlug, setActiveSlug] = useState<string>(initialSlug);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [bridgeReady, setBridgeReady] = useState(false);

  const src = useMemo(() => {
    const path = activeSlug === 'home' ? '' : `/${activeSlug}`;
    return `${tenantOrigin}${path}?theme-preview=1`;
  }, [tenantOrigin, activeSlug]);

  // Compute the preview CSS for the active mode.
  //
  // Build a COMPLETE override by layering shadcn defaults UNDER
  // the user's edits. Without the defaults, vars the artist
  // hasn't customised fall through to the server-rendered
  // `@media (prefers-color-scheme: dark)` block — which means
  // the iframe shows whatever mode the visitor's OS prefers for
  // those vars, regardless of which mode the editor is in.
  // With defaults inlined, the override's `:root { ... }` is
  // authoritative for every shadcn variable in the active mode,
  // and since it's appended LAST in the cascade (the bridge adds
  // a fresh `<style>` tag in `document.head`), it wins over the
  // server's own `:root` + `@media` blocks.
  //
  // `dark-as-root` / `light-only` keep the override unwrapped so
  // the bridge controls light vs dark via the `.dark` class on
  // the iframe's `<html>` (set by the same bridge), independent
  // of OS preference.
  const css = useMemo(() => {
    const fullVars = {
      ...SHADCN_DEFAULTS[mode],
      ...((theme?.vars?.[mode] ?? {}) as Record<string, string>),
    };
    return serializeThemeToCss(
      { vars: { [mode]: fullVars } },
      {
        scope: ':root',
        mode: mode === 'dark' ? 'dark-as-root' : 'light-only',
      },
    );
  }, [theme, mode]);

  // ---------------------------------------------------------------
  // Live-preview bug fix (update_11):
  //
  // Pre-fix, `pushSnapshot` was a `useCallback` with deps
  // `[css, mode, tenantOrigin]`. Every css change recreated it,
  // which TORE DOWN AND RE-ATTACHED the message listener (its dep
  // array included `pushSnapshot`). When edits arrived faster than
  // the listener could re-bind, ready handshakes from a freshly-
  // navigated iframe could land in the gap and never reach the
  // post-snapshot path — leaving the iframe stuck on the
  // last-pushed CSS until the user toggled tabs (which forced a
  // remount + fresh ready handshake).
  //
  // The fix: stash the latest CSS / mode / origin in refs and make
  // `pushSnapshot` reference-stable. The message listener never
  // rebinds; the push effect still fires on every css/mode change.
  // ---------------------------------------------------------------

  const cssRef = useRef(css);
  const modeRef = useRef(mode);
  const tenantOriginRef = useRef(tenantOrigin);
  useEffect(() => {
    cssRef.current = css;
    modeRef.current = mode;
    tenantOriginRef.current = tenantOrigin;
  }, [css, mode, tenantOrigin]);

  // Optional debug logging — toggle via `?theme-preview-debug=1`
  // in the dashboard URL (then look at the dashboard's own console,
  // not the iframe's). Read ONCE at mount via a ref so the
  // function identity stays stable; otherwise the message listener
  // re-attaches on every render and the bug we're trying to fix
  // recurs.
  const debugRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    debugRef.current =
      new URLSearchParams(window.location.search).get(
        'theme-preview-debug',
      ) === '1';
  }, []);
  const log = useCallback((...args: unknown[]) => {
    if (debugRef.current) console.debug('[site-preview-panel]', ...args);
  }, []);

  // Stable across renders — closes only over refs.
  const pushSnapshot = useCallback(
    (target: Window | null = iframeRef.current?.contentWindow ?? null) => {
      if (!target) {
        log('push skipped: no target');
        return;
      }
      log('push', {
        cssLen: cssRef.current.length,
        mode: modeRef.current,
        targetOrigin: new URL(tenantOriginRef.current).origin,
      });
      target.postMessage(
        { type: MESSAGE_TYPE, css: cssRef.current, mode: modeRef.current },
        new URL(tenantOriginRef.current).origin,
      );
    },
    [log],
  );

  // Listen for the bridge's ready signal. Bound ONCE per
  // tenantOrigin change (effectively for the lifetime of this
  // component, since tenantOrigin is a stable prop).
  useEffect(() => {
    const expected = new URL(tenantOrigin).origin;
    const handler = (event: MessageEvent) => {
      if (event.origin !== expected) return;
      const data = event.data as { type?: string } | null;
      if (!data || data.type !== READY_TYPE) return;
      log('ready received', { from: event.origin });
      setBridgeReady(true);
      pushSnapshot(event.source as Window | null);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [tenantOrigin, pushSnapshot, log]);

  // Reset ready state when the iframe navigates (page change).
  // The new document mounts a fresh bridge, which will post
  // `ready` again.
  useEffect(() => {
    setBridgeReady(false);
  }, [src]);

  // Push on css / mode change once ready.
  useEffect(() => {
    if (!bridgeReady) return;
    pushSnapshot();
  }, [css, mode, bridgeReady, pushSnapshot]);

  const currentPageTitle =
    pages.find((p) => p.slug === activeSlug)?.title ?? activeSlug;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label className="text-muted-foreground text-xs">Page</Label>
          {pages.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5"
                >
                  <span className="max-w-[14rem] truncate">
                    {currentPageTitle}
                  </span>
                  <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64" align="start">
                {pages.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onSelect={() => setActiveSlug(p.slug)}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{p.title}</span>
                      <span className="text-muted-foreground truncate text-[11px]">
                        /{p.slug === 'home' ? '' : p.slug}
                      </span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="text-xs font-medium">{currentPageTitle}</span>
          )}
        </div>
        <a
          href={src.replace('?theme-preview=1', '')}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
          title="Open this page in a new tab (without preview overrides)"
        >
          Open live
          <ExternalLink className="size-3" />
        </a>
      </div>

      <div className="bg-muted overflow-hidden rounded-lg border">
        <iframe
          ref={iframeRef}
          key={src}
          src={src}
          // Sandbox is identical to a same-site third-party frame:
          // same-origin so the bridge can read search params + make
          // its postMessage handshake, scripts so Next hydration
          // runs. No allow-top-navigation — a rogue theme value
          // still couldn't navigate the dashboard away.
          sandbox="allow-same-origin allow-scripts"
          title={`Preview: ${currentPageTitle}`}
          className="h-[48rem] w-full bg-white"
          // Push a snapshot the moment the iframe document loads,
          // regardless of whether the ready handshake has come
          // through yet. Belt-and-braces: the bridge ALSO retries
          // its ready post a few times, but if both sides race we
          // still want the iframe to receive the override quickly
          // so the artist doesn't see a flash of OS-preference
          // mode after a refresh / page nav.
          onLoad={() => {
            log('iframe onLoad — push');
            pushSnapshot();
          }}
        />
      </div>
    </div>
  );
}
