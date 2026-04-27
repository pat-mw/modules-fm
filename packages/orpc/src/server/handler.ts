/**
 * Fetch-adapter handler for the Next API route.
 *
 * Two entry points:
 *
 *   - `handleRequest` — bound to `coreRouter` only. Original signature.
 *     Apps that don't compose module routers in (or care to) keep using
 *     it unchanged.
 *   - `createRequestHandler(router)` — factory for apps that need the
 *     handler bound to a composed router (e.g. `coreRouter +
 *     moduleRouters`). `apps/web` uses this so module-contributed
 *     procedures are reachable through `/api/orpc`.
 *
 * The `RPCHandler` class comes from `@orpc/server/fetch` — Next.js route
 * handlers run on the Web Fetch `Request` / `Response` primitives, so
 * that's the adapter we use (not the Node `IncomingMessage` one).
 */

import { RPCHandler } from '@orpc/server/fetch';

import { buildContext } from '../context';
import { coreRouter } from '../router-core';

const coreHandlerInstance = new RPCHandler(coreRouter);

/**
 * Handle one oRPC request against the core router. Returns a
 * `Response`, or a 404 if the path didn't match a known procedure.
 *
 * Kept for back-compat — most existing callers don't touch module
 * surfaces. New `apps/web` code should use `createRequestHandler`.
 */
export async function handleRequest(request: Request): Promise<Response> {
  const { matched, response } = await coreHandlerInstance.handle(request, {
    prefix: '/api/orpc',
    context: await buildContext({ headers: request.headers }),
  });
  if (!matched) {
    return new Response('Not found', { status: 404 });
  }
  return response;
}

/**
 * Factory: build a fetch handler bound to an arbitrary router. The
 * intended consumer is `apps/web`, which composes the appRouter from
 * `coreRouter` + `@modules-fm/modules/routers`'s `moduleRouters` and
 * mounts the result on `/api/orpc/[[...orpc]]/route.ts`.
 *
 * Generic over `TRouter` — the cast to `never` is local to the
 * RPCHandler instantiation. Procedures retain their full type when
 * accessed through the per-app react-query / RouterClient surface.
 */
export function createRequestHandler<TRouter>(router: TRouter) {
  const handler = new RPCHandler(router as never);
  return async function handleRouterRequest(request: Request): Promise<Response> {
    const { matched, response } = await handler.handle(request, {
      prefix: '/api/orpc',
      context: await buildContext({ headers: request.headers }),
    });
    if (!matched) {
      return new Response('Not found', { status: 404 });
    }
    return response;
  };
}

export { coreRouter };
export type { CoreRouter } from '../router-core';
