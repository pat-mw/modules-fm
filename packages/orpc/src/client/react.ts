/**
 * Type-only re-exports for apps that consume the core router on the
 * client side.
 *
 * The actual client instance lives in each consuming app's
 * `lib/orpc.ts` (or `app/orpc.ts`), following the canonical oRPC
 * Next.js pattern:
 *
 * ```ts
 * 'use client';
 * import type { CoreRouter } from '@modules-fm/orpc';
 * import type { RouterClient } from '@orpc/server';
 * import { createORPCClient } from '@orpc/client';
 * import { RPCLink } from '@orpc/client/fetch';
 * import { createRouterUtils } from '@orpc/tanstack-query';
 *
 * const link = new RPCLink({
 *   url: `${typeof window !== 'undefined'
 *     ? window.location.origin
 *     : 'http://localhost:3000'}/api/orpc`,
 * });
 *
 * export const client: RouterClient<CoreRouter> = createORPCClient(link);
 * export const orpc = createRouterUtils(client);
 * ```
 *
 * The file stays in the app because the URL + SSR optimization hook
 * (`declare global { var $client: ... }`) are per-app concerns. The
 * shared `@modules-fm/orpc` package owns the router TYPE (below), the
 * procedure factories, and the fetch handler; each app owns its own
 * client instance.
 *
 * The `'use client'` directive is required on that file — the RPCLink
 * must stay out of the RSC bundle.
 */

export type { CoreRouter } from '../router-core';
