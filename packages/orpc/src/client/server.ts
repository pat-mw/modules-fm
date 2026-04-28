/**
 * Server-side caller — for RSCs and server actions.
 *
 * Unlike the `react.ts` helper, this one *doesn't* go over HTTP. It
 * invokes procedures directly with a pre-built context, so the call
 * stays in-process. That's important for:
 *
 *   - RSCs that need data on the server before returning HTML
 *   - Server actions that want to reuse the same procedure they'd
 *     otherwise call over RPC
 *
 * Usage:
 *
 * ```ts
 * import { headers } from 'next/headers';
 * import { createServerCaller } from '@modules-fm/orpc/client/server';
 *
 * export default async function Page() {
 *   const caller = await createServerCaller(await headers());
 *   const me = await caller.auth.me();
 *   // ...
 * }
 * ```
 *
 * Two entry points:
 *
 *   - `createServerCaller(headers)` — bound to `coreRouter` only.
 *     Original signature. Most callers (server actions calling
 *     `tenantModules.*`, `pages.*`, etc.) only touch core routes and
 *     keep using this unchanged.
 *   - `createRouterServerCaller(router, headers)` — factory for
 *     callers that need the appRouter (i.e. anything reaching
 *     `caller.modules.<slug>.*`).
 *
 * Note: the resulting caller is a plain nested-function object — call
 * procedures as `caller.foo.bar(input)`, not `caller.foo.bar.query(...)`.
 */

import { createRouterClient, type AnyRouter } from '@orpc/server';

import { buildContext } from '../context';
import { coreRouter, type CoreRouter } from '../router-core';

/**
 * Build a direct in-process caller bound to the current request's
 * headers, scoped to the core router. Callers are per-request — don't
 * cache one across requests, or you'll leak the context.
 */
export async function createServerCaller(headers: Headers) {
  const context = await buildContext({ headers });
  return createRouterClient(coreRouter, { context });
}

/**
 * Factory: build a direct in-process caller bound to an arbitrary
 * router. `apps/web` uses this against the composed appRouter to call
 * `caller.modules.<slug>.*` from RSCs and server actions.
 *
 * `TRouter extends AnyRouter` so the caller's procedures keep their
 * declared types end-to-end. The local `as never` cast on the options
 * bypasses oRPC's `InferRouterInitialContext<T>` constraint that can't
 * statically see "every route in this app composes through
 * `publicProcedure` whose context is `BaseContext`". The runtime
 * behaviour matches the non-generic `createServerCaller` exactly.
 */
export async function createRouterServerCaller<TRouter extends AnyRouter>(
  router: TRouter,
  headers: Headers,
) {
  const context = await buildContext({ headers });
  return createRouterClient(router, { context } as never);
}

export type ServerCaller = Awaited<ReturnType<typeof createServerCaller>>;
export type { CoreRouter };
