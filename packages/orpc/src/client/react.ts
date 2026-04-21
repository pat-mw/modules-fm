/**
 * React (TanStack Query) client.
 *
 * Returns the pair `(client, utils)` that components use:
 *
 *   - `client.foo.bar({ ... })` — plain call (returns a Promise).
 *   - `utils.foo.bar.queryOptions({ input })` — TanStack Query options
 *     object, used as `useQuery(utils.foo.bar.queryOptions({ input }))`.
 *   - `utils.foo.bar.mutationOptions()` — same for `useMutation`.
 *
 * The caller owns the `QueryClient`; this module deliberately doesn't
 * create one, so React state stays in the app.
 *
 * Usage in `apps/web`:
 *
 * ```tsx
 * 'use client';
 * import { createORPCReactClient } from '@modules-fm/orpc/client/react';
 *
 * export const { client: api, utils } = createORPCReactClient({
 *   url: '/api/orpc',
 *   headers: () => ({ 'x-tenant-id': useCurrentTenantId() }),
 * });
 * ```
 */

import { createORPCClient, type ClientContext } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';

import type { CoreRouter } from '../router-core.js';

export type ReactClientOptions = {
  /** Fully-qualified or relative URL to the oRPC route. Defaults to `/api/orpc`. */
  url?: string;
  /**
   * Extra headers to include on every request. Pass a function to
   * re-compute on each call (e.g. to read the currently-selected tenant
   * from client state).
   */
  headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
  /**
   * Override the `fetch` implementation. Useful for tests or server-side
   * rendering environments where you need to redirect calls.
   */
  fetch?: typeof fetch;
};

type InferRouterClient<T> = T extends Record<string, unknown>
  ? { [K in keyof T]: InferRouterClient<T[K]> }
  : never;

// The `CoreRouter` type is the server-side router shape. `createORPCClient`
// needs the inferred client type — oRPC derives this automatically when
// the router type flows through; we just re-export whatever the client
// actually is rather than spelling it out. The `utils` variant from
// `createTanstackQueryUtils` wraps the same client.
export function createORPCReactClient(options: ReactClientOptions = {}) {
  const { url = '/api/orpc', headers, fetch: fetchImpl } = options;

  const link = new RPCLink<ClientContext>({
    url,
    headers: headers
      ? typeof headers === 'function'
        ? headers
        : () => headers
      : undefined,
    fetch: fetchImpl,
  });

  // The client's type is derived from the router type at the call site
  // (apps/web wires it up with `InferRouterClient<CoreRouter>` or similar).
  // Here we expose the link + raw client; `createTanstackQueryUtils` takes
  // the client and produces the `.queryOptions` / `.mutationOptions` tree.
  const client = createORPCClient(link) as unknown;
  const utils = createTanstackQueryUtils(
    client as Parameters<typeof createTanstackQueryUtils>[0],
  );

  return { client, utils, link };
}

export type { CoreRouter };
