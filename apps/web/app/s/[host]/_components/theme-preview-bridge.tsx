'use client';

/**
 * Tenant-side bridge for the theme editor's live iframe preview.
 *
 * Only active when the URL contains `?theme-preview=1` — every
 * normal visitor is unaffected, the component is a no-op. The
 * bridge:
 *
 *   1. Posts `{ type: '__modules-fm-theme-preview-ready' }` to
 *      `window.parent` on mount (this tells the dashboard
 *      editor to start broadcasting theme snapshots). Re-posts
 *      ready at small intervals for the first few seconds in
 *      case the parent's listener isn't attached yet.
 *   2. Listens for `{ type: '__modules-fm-theme-preview', css,
 *      mode }` messages. Only accepts them from the dashboard
 *      origin — prod: `<APP_URL>`; dev: `http://localhost:*`,
 *      `127.0.0.1:*`, or `*.localhost:*`. Everything else is
 *      silently dropped.
 *   3. Applies the incoming CSS via a singleton
 *      `<style id="__modules-fm-theme-preview-override">` in
 *      `document.head`. Re-uses the node on every update, no
 *      flicker.
 *   4. Toggles `document.documentElement.classList` for `.dark`
 *      per the `mode` field so shadcn's class-variant dark
 *      styles engage without waiting for an OS preference, and
 *      so the `@media (prefers-color-scheme: dark)` block in
 *      the server-rendered theme `<style>` is overridden by
 *      the explicit class-based mode the artist is editing.
 *
 * Cleanup: on TRUE unmount the listener is removed, but the
 * injected `<style>` and `.dark` class are intentionally LEFT in
 * place. They live with the document — when the iframe
 * navigates or reloads, the document is replaced anyway. Wiping
 * them on every effect re-run (the previous behaviour) was
 * causing dropped overrides during HMR / prop changes in dev.
 *
 * The CSS payload has already been through two layers of
 * validation on the editor side (Zod + the serialiser's regex)
 * and the dashboard origin is allowlisted here. There is no
 * attacker-controlled path to arbitrary DOM writes.
 */

import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

const MESSAGE_TYPE = '__modules-fm-theme-preview';
const READY_TYPE = '__modules-fm-theme-preview-ready';
const STYLE_ID = '__modules-fm-theme-preview-override';

// Toggle-able debug logging. Set in the URL via `&theme-preview-debug=1`
// to see message flow in the iframe's console (open DevTools on the
// iframe directly: right-click inside it → Inspect).
const DEBUG_PARAM = 'theme-preview-debug';

type InboundMessage = {
  type: typeof MESSAGE_TYPE;
  css: string;
  mode: 'light' | 'dark';
};

export function ThemePreviewBridge({ appUrl }: { appUrl: string }) {
  const params = useSearchParams();
  const enabled = params.get('theme-preview') === '1';
  const debug = params.get(DEBUG_PARAM) === '1';

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;

    const allowedOrigins = buildAllowedOrigins(appUrl);
    const log = debug
      ? (...args: unknown[]) => console.debug('[theme-preview-bridge]', ...args)
      : () => {};

    log('mount', { allowedOrigins: [...allowedOrigins], appUrl });

    const handler = (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) {
        log('drop: origin not allowed', { origin: event.origin });
        return;
      }
      const data = event.data as Partial<InboundMessage> | null;
      if (!data || typeof data !== 'object') return;
      if (data.type !== MESSAGE_TYPE) return;

      log('apply', {
        cssLen: typeof data.css === 'string' ? data.css.length : 0,
        mode: data.mode,
      });
      applyOverride(typeof data.css === 'string' ? data.css : '');
      applyMode(data.mode === 'dark' ? 'dark' : 'light');
    };

    window.addEventListener('message', handler);

    // Re-post ready a few times to cover the case where the
    // dashboard's message listener attaches AFTER our first
    // post (rare but possible during Next router transitions).
    // `targetOrigin: '*'` because this is the outbound side —
    // the parent already verifies the iframe is pointing at
    // its expected tenant host before honouring ready.
    const postReady = () => {
      try {
        window.parent.postMessage({ type: READY_TYPE }, '*');
        log('ready posted');
      } catch (err) {
        log('ready post failed', err);
      }
    };
    postReady();
    const retryAt = [50, 200, 500, 1000, 2000];
    const timers = retryAt.map((ms) => window.setTimeout(postReady, ms));

    return () => {
      window.removeEventListener('message', handler);
      timers.forEach((t) => window.clearTimeout(t));
      log('unmount');
      // NOTE: deliberately NOT removing the override <style> or
      // `.dark` class. The document is going away (iframe
      // navigation / reload); the next mount of the bridge will
      // overwrite them via applyOverride / applyMode. Keeping
      // them in place avoids a flash of unstyled content during
      // HMR / dev re-renders.
    };
  }, [enabled, appUrl, debug]);

  return null;
}

function buildAllowedOrigins(appUrl: string): Set<string> {
  const origins = new Set<string>();

  // Primary production origin (e.g. https://modules.fm or https://app.modules.fm).
  try {
    origins.add(new URL(appUrl).origin);
  } catch {
    // malformed config — fall through to just localhost allowlist
  }

  // Dev: common localhost variants. Port-agnostic because the
  // test harness may run on any port. Include `app.localhost`
  // as a hostname variant in case the dashboard runs at a
  // tenant-style subdomain in dev (some setups do).
  if (typeof window !== 'undefined') {
    const ports = ['3000', '3001'];
    const hosts = ['localhost', '127.0.0.1', 'app.localhost'];
    for (const host of hosts) {
      for (const port of ports) {
        origins.add(`http://${host}:${port}`);
      }
    }
  }

  return origins;
}

function applyOverride(css: string): void {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    // Append to BODY (not head) at the very end, so this style wins
    // CSS cascade against ALL other stylesheets — including the
    // server-rendered tenant theme `<style>` that the layout
    // fragment emits inside body. Putting the override in head
    // (the previous behaviour) lost the cascade because head styles
    // come before body styles in source order, and CSS variables
    // declared at `:root` follow the standard "last declaration
    // wins" rule across stylesheets of equal specificity.
    document.body.appendChild(style);
  } else if (style.parentElement !== document.body) {
    // Bridge re-mount edge case — relocate to body so we keep
    // winning the cascade.
    document.body.appendChild(style);
  }
  if (style.textContent !== css) {
    style.textContent = css;
  }
}

function applyMode(mode: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}
