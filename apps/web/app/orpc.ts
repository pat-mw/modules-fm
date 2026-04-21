'use client';

/**
 * Canonical oRPC Next.js pattern (per update_10 follow-up 2). Mirrors
 * `unnoq/orpc/playgrounds/next/src/lib/orpc.ts` verbatim, adapted for our
 * `/api/orpc` route prefix and our router type source (`CoreRouter` from
 * `@modules-fm/orpc`).
 *
 * This file lives in the app — not in the shared package — because URL
 * + SSR-optimization hooks are per-app concerns. The shared package owns
 * the router TYPE; each app owns its own client INSTANCE.
 */

import type { CoreRouter } from '@modules-fm/orpc';
import type { RouterClient } from '@orpc/server';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { createRouterUtils } from '@orpc/tanstack-query';

const link = new RPCLink({
  url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/api/orpc`,
});

export const client: RouterClient<CoreRouter> = createORPCClient(link);
export const orpc = createRouterUtils(client);
