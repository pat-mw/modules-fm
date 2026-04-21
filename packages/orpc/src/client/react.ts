/**
 * React (TanStack Query) client factory.
 *
 * Returns `(client, utils, link)`:
 *
 *   - `client.foo.bar({ ... })` — plain call (Promise).
 *   - `utils.foo.bar.queryOptions({ input })` — TanStack Query options
 *     object, used as `useQuery(utils.foo.bar.queryOptions({ input }))`.
 *   - `utils.foo.bar.mutationOptions()` — TanStack Query mutation options.
 *   - `link` — the underlying RPCLink, for anyone who needs to attach
 *     interceptors.
 *
 * The caller owns the `QueryClient`; this module deliberately doesn't
 * create one, so React state stays in the app.
 *
 * Usage in `apps/web` (or any app consuming the core router):
 *
 * ```tsx
 * 'use client';
 * import { createORPCReactClient } from '@modules-fm/orpc/client/react';
 * import type { CoreRouter } from '@modules-fm/orpc';
 *
 * export const { client: api, utils } =
 *   createORPCReactClient<CoreRouter>({
 *     url: '/api/orpc',
 *     headers: () => ({ 'x-tenant-id': useCurrentTenantId() }),
 *   });
 * ```
 *
 * Apps that extend the core router with module routers should pass
 * their own combined `AppRouter` type as the generic so inference
 * picks up the module procedures.
 */

import type { ClientContext } from '@orpc/client';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { AnyRouter, RouterClient } from '@orpc/server';
import type { RouterUtils } from '@orpc/tanstack-query';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';

import type { CoreRouter } from '../router-core';

export type ReactClientOptions = {
  /** Fully-qualified or relative URL to the oRPC route. Defaults to `/api/orpc`. */
  url?: string;
  /**
   * Extra headers to include on every request. Pass a function to
   * re-compute on each call (e.g. to read the currently-selected tenant
   * from client state).
   */
  headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /**
   * Override the `fetch` implementation. Useful for tests or SSR where
   * calls need to be redirected.
   */
  fetch?: typeof fetch;
};

/**
 * Build the React-side client for a given router type. `TRouter`
 * defaults to `CoreRouter`; pass your app-specific router type when
 * modules are merged in.
 */
export function createORPCReactClient<TRouter extends AnyRouter = CoreRouter>(
  options: ReactClientOptions = {},
): {
  client: RouterClient<TRouter>;
  utils: RouterUtils<RouterClient<TRouter>>;
  link: RPCLink<ClientContext>;
} {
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

  // Annotation (not `as`) so contextual typing flows into
  // `createORPCClient`'s return-type inference. A post-hoc `as` cast
  // leaves `TRouter` unresolved at the subsequent
  // `createTanstackQueryUtils(client)` call, which erases the
  // procedure inference (e.g. mutation input is typed `void` and
  // query data as `unknown`). With this annotation, types flow
  // end-to-end: `utils.health.echo.mutationOptions()` correctly
  // types its input as `{ message: string }`.
  const client: RouterClient<TRouter> = createORPCClient(link);
  const utils: RouterUtils<RouterClient<TRouter>> = createTanstackQueryUtils(
    client,
  );

  return { client, utils, link };
}

export type { CoreRouter };
