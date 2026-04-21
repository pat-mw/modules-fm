'use client';

/**
 * Mirrors the canonical oRPC Next.js pattern from
 * `unnoq/orpc/playgrounds/next/src/lib/orpc.ts` verbatim, adapted for
 * our route prefix (`/api/orpc` instead of `/rpc`) and router type
 * source (`@modules-fm/orpc` instead of local `@/routers`).
 *
 * Why the file lives inside the app (not in `@modules-fm/orpc`):
 * the URL + SSR-optimization hook are per-app concerns. The oRPC
 * team puts this file in the app for that reason. The shared package
 * owns the router TYPE (`CoreRouter`) and the handler; each app owns
 * its client instance.
 */

import type { CoreRouter } from '@modules-fm/orpc';
import type { RouterClient } from '@orpc/server';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { createRouterUtils } from '@orpc/tanstack-query';

const link = new RPCLink({
  url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5199'}/api/orpc`,
});

export const client: RouterClient<CoreRouter> = createORPCClient(link);
export const orpc = createRouterUtils(client);
