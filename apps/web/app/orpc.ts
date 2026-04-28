'use client';

/**
 * Canonical oRPC Next.js pattern. Adapted from
 * `unnoq/orpc/playgrounds/next/src/lib/orpc.ts` for our `/api/orpc`
 * route prefix and our composed `AppRouter` type from
 * `@modules-fm/router` (= `coreRouter` + module routers).
 *
 * This file lives in the app — not in the shared package — because URL
 * + SSR-optimization hooks are per-app concerns. The router types come
 * from `@modules-fm/router`; each app owns its own client INSTANCE.
 *
 * Typed against `AppRouter` (not just `CoreRouter`) so module-contributed
 * surfaces (Editors, Manager, Settings) can reach
 * `client.modules.<slug>.*` without casting.
 */

import type { RouterClient } from '@orpc/server';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import { createRouterUtils } from '@orpc/tanstack-query';
import type { AppRouter } from '@modules-fm/router';

const link = new RPCLink({
  url: `${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/api/orpc`,
});

export const client: RouterClient<AppRouter> = createORPCClient(link);
export const orpc = createRouterUtils(client);
