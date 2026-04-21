'use client';

/**
 * Shared React-side oRPC client for the smoke app.
 *
 * Wired by hand rather than going through
 * `@modules-fm/orpc/client/react`'s factory so type inference lives
 * directly on the exports — some TS language-server configurations
 * refuse to unwind a generic factory's return type past the
 * `createORPCClient` call, which leaves mutation inputs typed as
 * `void` and query data as `unknown`. Annotating `api` explicitly
 * with `RouterClient<CoreRouter>` right here sidesteps that.
 *
 * `url` resolves through `window.location.origin` because oRPC's
 * `RPCLink` does `new URL(url)` under the hood, and bare paths
 * (`/api/orpc`) fail WHATWG URL parsing.
 */

import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { RouterClient } from '@orpc/server';
import type { RouterUtils } from '@orpc/tanstack-query';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';

import type { CoreRouter } from '@modules-fm/orpc';

export type Api = RouterClient<CoreRouter>;
export type ApiUtils = RouterUtils<Api>;

const apiUrl =
  typeof window === 'undefined'
    ? 'http://localhost:5199/api/orpc'
    : `${window.location.origin}/api/orpc`;

const link = new RPCLink({ url: apiUrl });

export const api: Api = createORPCClient(link);
export const utils: ApiUtils = createTanstackQueryUtils(api);
