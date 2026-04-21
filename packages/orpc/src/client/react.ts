/**
 * React (TanStack Query) client for the core router.
 *
 * This module owns the client-side oRPC wiring so every consumer app
 * uses the same pattern. Apps should import the types and helpers
 * from here rather than reinventing `createORPCClient(link)` per app.
 *
 * Canonical pattern (from oRPC docs):
 *
 * ```tsx
 * 'use client';
 * import {
 *   type Api, type ApiUtils,
 *   createRPCLink, createApi, createApiUtils,
 * } from '@modules-fm/orpc/client/react';
 *
 * const link = createRPCLink({ url: `${window.location.origin}/api/orpc` });
 * export const api: Api = createApi(link);
 * export const utils: ApiUtils = createApiUtils(api);
 * ```
 *
 * Then in components:
 *
 * ```tsx
 * useQuery(utils.health.ping.queryOptions());
 * useMutation(utils.health.echo.mutationOptions());
 * api.tenants.listMine();  // plain promise
 * ```
 *
 * Apps that extend the core router with module routers should export
 * their own `AppApi = RouterClient<AppRouter>` + `AppApiUtils =
 * RouterUtils<AppApi>` alongside, mirroring this shape.
 */

import { createORPCClient } from '@orpc/client';
import type { ClientLink, ClientContext } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { RouterClient } from '@orpc/server';
import type { RouterUtils } from '@orpc/tanstack-query';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';

import type { CoreRouter } from '../router-core';

// ── Types ──────────────────────────────────────────────────────────
//
// `Api` is the procedure-shaped client for the core router. `ApiUtils`
// is the TanStack-Query utility tree built over it. Both are pre-bound
// to `CoreRouter` so consumers that don't extend the router can use
// them directly.

export type Api = RouterClient<CoreRouter>;
export type ApiUtils = RouterUtils<Api>;

// ── Helpers ────────────────────────────────────────────────────────
//
// Thin wrappers that exist purely so consumer apps don't have to know
// which oRPC sub-package each piece lives in. The annotations on the
// return types are load-bearing: some TS language-server configurations
// (notably Next's TS plugin) refuse to unwind a deep generic chain
// past `createORPCClient` + `createTanstackQueryUtils`, and leave
// mutation inputs typed as `void` / query data as `unknown`. Pinning
// the return types at the wrapper boundary shortens the inference
// chain the IDE has to walk.

export type RPCLinkOptions = {
  /** Absolute URL — bare paths (`/api/orpc`) fail `new URL()` parsing. */
  url: string;
  /** Extra headers to include on every request. */
  headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Override the `fetch` implementation (useful for tests / SSR). */
  fetch?: typeof fetch;
};

export function createRPCLink(options: RPCLinkOptions): RPCLink<ClientContext> {
  const { url, headers, fetch: fetchImpl } = options;
  return new RPCLink<ClientContext>({
    url,
    headers: headers
      ? typeof headers === 'function'
        ? headers
        : () => headers
      : undefined,
    fetch: fetchImpl,
  });
}

export function createApi(link: ClientLink<ClientContext>): Api {
  return createORPCClient(link);
}

export function createApiUtils(api: Api): ApiUtils {
  return createTanstackQueryUtils(api);
}

// ── Re-exports for convenience ─────────────────────────────────────

export type { CoreRouter, RouterClient, RouterUtils };
