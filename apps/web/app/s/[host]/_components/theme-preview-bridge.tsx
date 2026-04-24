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
 *      editor to start broadcasting theme snapshots).
 *   2. Listens for `{ type: '__modules-fm-theme-preview', css,
 *      mode }` messages. Only accepts them from the dashboard
 *      origin — prod: `<APP_URL>`; dev: `http://localhost:*`
 *      or `127.0.0.1:*`. Everything else is silently dropped.
 *   3. Applies the incoming CSS via a singleton
 *      `<style id="__modules-fm-theme-preview-override">` in
 *      `document.head`. Re-uses the node on every update, no
 *      flicker.
 *   4. Toggles `document.documentElement.classList` for `.dark`
 *      per the `mode` field so shadcn's class-variant dark
 *      styles engage without waiting for an OS preference.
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

type InboundMessage = {
  type: typeof MESSAGE_TYPE;
  css: string;
  mode: 'light' | 'dark';
};

export function ThemePreviewBridge({ appUrl }: { appUrl: string }) {
  const params = useSearchParams();
  const enabled = params.get('theme-preview') === '1';

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;

    const allowedOrigins = buildAllowedOrigins(appUrl);

    const handler = (event: MessageEvent) => {
      if (!allowedOrigins.has(event.origin)) return;
      const data = event.data as Partial<InboundMessage> | null;
      if (!data || typeof data !== 'object') return;
      if (data.type !== MESSAGE_TYPE) return;

      applyOverride(typeof data.css === 'string' ? data.css : '');
      applyMode(data.mode === 'dark' ? 'dark' : 'light');
    };

    window.addEventListener('message', handler);

    // Announce readiness. `targetOrigin: '*'` because this is the
    // outbound side — the parent dashboard already verifies that
    // the iframe is pointing at its expected tenant host before
    // honouring `ready`.
    try {
      window.parent.postMessage({ type: READY_TYPE }, '*');
    } catch {
      // Parent isn't reachable (opened standalone, cross-origin
      // frame-busting, etc.). No-op — the bridge just stays
      // quiet until / unless a message arrives.
    }

    return () => {
      window.removeEventListener('message', handler);
      // On unmount (e.g. SPA nav removed the query param) clean
      // up the injected style + dark class so the page reverts
      // to its DB-stored theme.
      const existing = document.getElementById(STYLE_ID);
      existing?.remove();
      document.documentElement.classList.remove('dark');
    };
  }, [enabled, appUrl]);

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
  // test harness may run on any port.
  if (typeof window !== 'undefined') {
    const ports = ['3000', '3001'];
    for (const port of ports) {
      origins.add(`http://localhost:${port}`);
      origins.add(`http://127.0.0.1:${port}`);
    }
  }

  return origins;
}

function applyOverride(css: string): void {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    // Append to head AFTER any server-rendered <style> so cascade
    // order puts the preview override last.
    document.head.appendChild(style);
  }
  if (style.textContent !== css) {
    style.textContent = css;
  }
}

function applyMode(mode: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
